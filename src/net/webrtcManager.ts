import {
  computeKeyFingerprint,
  generateRandomSecret,
  sha256Hex,
  signChallenge,
  verifyChallengeSignature,
} from '../auth/identity';
import {
  LedgerError,
  addInviteRecord,
  applyPlayerRecoveryKey,
  buildPublicSnapshot,
  createPaymentRequest,
  executeBankPayment,
  executeTransfer,
  markInviteUsed,
  registerPlayerJoin,
  requestOrExecuteBankCredit,
  resolvePaymentRequest,
  updatePlayerCardColor,
} from '../domain/ledger';
import type {
  CardColorId,
  ConnectionState,
  DeviceIdentity,
  PublicRoomSnapshot,
  RoomState,
} from '../domain/types';
import { saveLeaderRoom } from '../storage/leaderStore';
import {
  type ClientCommand,
  type ClientToLeaderMessage,
  type LeaderToClientMessage,
  validateClientMessage,
  validateLeaderMessage,
} from './protocol';
import {
  type AnswerSignalPayload,
  type OfferSignalPayload,
  decodeSignalPayload,
  encodeSignalPayload,
} from './signaling';

const LOCAL_RTC_CONFIG: RTCConfiguration = {
  // Explicitly NO external STUN/TURN servers: local Wi-Fi host/mDNS candidates only
  iceServers: [],
};

const ICE_GATHER_WAIT_MS = 1800;

async function waitForLocalIceGathering(
  pc: RTCPeerConnection
): Promise<{ sdp: string; candidates: string[] }> {
  const candidates: string[] = [];

  await new Promise<void>((resolve) => {
    let settled = false;
    let shortTimer: ReturnType<typeof setTimeout> | null = null;
    const maxTimer = setTimeout(finish, ICE_GATHER_WAIT_MS);

    function finish() {
      if (settled) return;
      settled = true;
      clearTimeout(maxTimer);
      if (shortTimer) clearTimeout(shortTimer);
      pc.removeEventListener('icegatheringstatechange', onState);
      pc.removeEventListener('icecandidate', onCandidate);
      resolve();
    }

    function onState() {
      if (pc.iceGatheringState === 'complete') {
        finish();
      }
    }

    function onCandidate(ev: RTCPeerConnectionIceEvent) {
      if (ev.candidate) {
        candidates.push(ev.candidate.candidate);
        // Once at least one local candidate is collected, wait briefly for siblings then finish
        if (!shortTimer) {
          shortTimer = setTimeout(finish, 450);
        }
      } else {
        finish();
      }
    }

    if (pc.iceGatheringState === 'complete') {
      finish();
      return;
    }

    pc.addEventListener('icegatheringstatechange', onState);
    pc.addEventListener('icecandidate', onCandidate);
  });

  const sdp = pc.localDescription?.sdp ?? '';
  // If SDP already embeds candidate lines, omit duplicate candidate list to keep QR compact
  const hasInlineCandidates = sdp.includes('a=candidate:');
  return {
    sdp,
    candidates: hasInlineCandidates ? [] : candidates,
  };
}

export interface PendingInviteSlot {
  inviteId: string;
  mode: 'join' | 'reconnect' | 'recover';
  targetPlayerId?: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel;
  nonce: string;
  state: ConnectionState;
  createdAt: number;
}

interface AuthenticatedPeerSlot {
  playerId: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel;
  state: ConnectionState;
  lastPongAt: number;
}

export interface LeaderHostCallbacks {
  onRoomUpdated: (room: RoomState, eventNote?: string) => void;
  onConnectionsChanged: (connections: Record<string, ConnectionState>) => void;
  onInviteStateChanged: (inviteId: string, state: ConnectionState, error?: string) => void;
}

export class LeaderSessionHost {
  private room: RoomState;
  private readonly callbacks: LeaderHostCallbacks;
  private pendingInvites = new Map<string, PendingInviteSlot>();
  private peers = new Map<string, AuthenticatedPeerSlot>();
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private mutationQueue: Promise<void> = Promise.resolve();

  constructor(initialRoom: RoomState, callbacks: LeaderHostCallbacks) {
    this.room = initialRoom;
    this.callbacks = callbacks;
    this.pingInterval = setInterval(() => this.heartbeat(), 8000);
  }

  getRoom(): RoomState {
    return this.room;
  }

  getConnectionMap(): Record<string, ConnectionState> {
    const map: Record<string, ConnectionState> = {};
    for (const p of this.room.players) {
      if (p.status !== 'active') continue;
      if (p.id === this.room.leaderPlayerId) {
        map[p.id] = 'connected';
      } else {
        map[p.id] = this.peers.get(p.id)?.state ?? 'disconnected';
      }
    }
    return map;
  }

  setRoomDirect(nextRoom: RoomState, eventNote?: string): void {
    this.room = nextRoom;
    this.callbacks.onRoomUpdated(this.room, eventNote);
    this.broadcastSnapshot(eventNote);
  }

  private enqueueMutation(task: () => Promise<void>): Promise<void> {
    const next = this.mutationQueue.then(task, task);
    this.mutationQueue = next;
    return next;
  }

  async createInviteOffer(params: {
    mode: 'join' | 'reconnect' | 'recover';
    targetPlayerId?: string;
  }): Promise<{ inviteId: string; encodedOffer: string; offer: OfferSignalPayload }> {
    const inviteId = crypto.randomUUID().slice(0, 12);
    const inviteSecret = generateRandomSecret(16);
    const secretHash = await sha256Hex(inviteSecret);
    const nonce = generateRandomSecret(16);

    const targetPlayer = params.targetPlayerId
      ? this.room.players.find((p) => p.id === params.targetPlayerId)
      : undefined;

    if ((params.mode === 'reconnect' || params.mode === 'recover') && !targetPlayer) {
      throw new Error('Jogador alvo não encontrado para reconexão/recuperação.');
    }

    const pc = new RTCPeerConnection(LOCAL_RTC_CONFIG);
    const dc = pc.createDataChannel('banco-digital', { ordered: true });

    const slot: PendingInviteSlot = {
      inviteId,
      mode: params.mode,
      targetPlayerId: params.targetPlayerId,
      pc,
      dc,
      nonce,
      state: 'preparing_invite',
      createdAt: Date.now(),
    };
    this.pendingInvites.set(inviteId, slot);
    this.callbacks.onInviteStateChanged(inviteId, 'preparing_invite');

    this.attachPendingDataChannelHandlers(slot);

    const offerDesc = await pc.createOffer();
    await pc.setLocalDescription(offerDesc);
    const gathered = await waitForLocalIceGathering(pc);

    await this.enqueueMutation(async () => {
      const updated = addInviteRecord(this.room, {
        inviteId,
        mode: params.mode === 'recover' ? 'recover' : 'join',
        targetPlayerId: params.targetPlayerId,
        secretHash,
      });
      await saveLeaderRoom(updated);
      this.room = updated;
      this.callbacks.onRoomUpdated(this.room);
    });

    const leader = this.room.players.find((p) => p.id === this.room.leaderPlayerId);
    const offerPayload: OfferSignalPayload = {
      v: 1,
      kind: 'offer',
      roomId: this.room.roomId,
      shortCode: this.room.shortCode,
      roomName: this.room.name,
      leaderName: leader?.name ?? 'Líder',
      inviteId,
      inviteSecret,
      mode: params.mode,
      targetPlayerId: targetPlayer?.id,
      targetPlayerName: targetPlayer?.name,
      sdp: gathered.sdp,
      candidates: gathered.candidates,
    };

    slot.state = 'awaiting_answer';
    this.callbacks.onInviteStateChanged(inviteId, 'awaiting_answer');

    return {
      inviteId,
      offer: offerPayload,
      encodedOffer: encodeSignalPayload(offerPayload),
    };
  }

  async acceptAnswer(encodedAnswer: string): Promise<{ inviteId: string }> {
    const decoded = decodeSignalPayload(encodedAnswer);
    if (decoded.kind !== 'answer') {
      throw new Error('O código lido não é uma resposta de conexão de jogador.');
    }
    const answer = decoded as AnswerSignalPayload;
    if (answer.roomId !== this.room.roomId) {
      throw new Error('Esta resposta pertence a outra sala.');
    }
    const slot = this.pendingInvites.get(answer.inviteId);
    if (!slot) {
      throw new Error('Convite não encontrado ou já utilizado. Gere um novo convite.');
    }

    slot.state = 'connecting';
    this.callbacks.onInviteStateChanged(slot.inviteId, 'connecting');

    try {
      await slot.pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
      for (const cand of answer.candidates) {
        if (cand) {
          await slot.pc.addIceCandidate({ candidate: cand, sdpMid: '0', sdpMLineIndex: 0 });
        }
      }
    } catch (err) {
      slot.state = 'failed';
      this.callbacks.onInviteStateChanged(
        slot.inviteId,
        'failed',
        err instanceof Error ? err.message : 'Falha ao aplicar resposta WebRTC.'
      );
      throw err;
    }

    return { inviteId: slot.inviteId };
  }

  cancelInvite(inviteId: string): void {
    const slot = this.pendingInvites.get(inviteId);
    if (!slot) return;
    try {
      slot.dc.close();
      slot.pc.close();
    } catch {
      // ignore close errors
    }
    this.pendingInvites.delete(inviteId);
  }

  private attachPendingDataChannelHandlers(slot: PendingInviteSlot): void {
    const { pc, dc, inviteId } = slot;

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        slot.state = 'failed';
        this.callbacks.onInviteStateChanged(
          inviteId,
          'failed',
          'Falha na conexão WebRTC. Verifique se ambos os celulares estão no mesmo Wi-Fi sem isolamento de clientes.'
        );
      } else if (pc.connectionState === 'disconnected') {
        slot.state = 'reconnecting';
        this.callbacks.onInviteStateChanged(inviteId, 'reconnecting');
      }
    };

    dc.onopen = () => {
      const challenge: LeaderToClientMessage = {
        type: 'AUTH_CHALLENGE',
        nonce: slot.nonce,
        roomId: this.room.roomId,
        roomName: this.room.name,
        shortCode: this.room.shortCode,
        mode: slot.mode,
        targetPlayerId: slot.targetPlayerId,
      };
      dc.send(JSON.stringify(challenge));
    };

    dc.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      const msg = validateClientMessage(ev.data);
      if (!msg) {
        this.sendToChannel(dc, {
          type: 'AUTH_ERROR',
          code: 'MALFORMED',
          message: 'Mensagem malformada rejeitada pelo líder.',
        });
        return;
      }

      if (msg.type === 'AUTH_JOIN' || msg.type === 'AUTH_RECONNECT' || msg.type === 'AUTH_RECOVER') {
        void this.handlePeerAuthentication(slot, msg);
      }
    };
  }

  private async handlePeerAuthentication(
    slot: PendingInviteSlot,
    msg: Extract<ClientToLeaderMessage, { type: 'AUTH_JOIN' | 'AUTH_RECONNECT' | 'AUTH_RECOVER' }>
  ): Promise<void> {
    await this.enqueueMutation(async () => {
      try {
        let authenticatedPlayerId = '';
        let eventNote = '';

        if (msg.type === 'AUTH_JOIN') {
          const invite = this.room.invites.find((i) => i.inviteId === msg.inviteId);
          const providedHash = await sha256Hex(msg.inviteSecret);
          if (
            !invite ||
            invite.used ||
            invite.mode !== 'join' ||
            invite.expiresAt < Date.now() ||
            invite.secretHash !== providedHash
          ) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'INVALID_INVITE',
              message: 'Convite inválido, expirado ou já utilizado.',
            });
            return;
          }

          if (msg.nonce !== slot.nonce) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'INVALID_NONCE',
              message: 'Desafio de autenticação expirado.',
            });
            return;
          }

          const payloadToVerify = `JOIN:${this.room.roomId}:${msg.inviteId}:${msg.deviceId}:${msg.nonce}`;
          const validSig = await verifyChallengeSignature(
            msg.publicKeyJwk,
            payloadToVerify,
            msg.signature
          );
          if (!validSig) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'BAD_SIGNATURE',
              message: 'Assinatura criptográfica inválida.',
            });
            return;
          }

          const fingerprint = await computeKeyFingerprint(msg.publicKeyJwk);
          const joined = registerPlayerJoin(this.room, {
            name: msg.playerName,
            cardColor: msg.cardColor,
            publicKeyJwk: msg.publicKeyJwk,
            keyFingerprint: fingerprint,
          });
          const nextRoom = markInviteUsed(joined.room, invite.inviteId);
          await saveLeaderRoom(nextRoom);
          this.room = nextRoom;
          authenticatedPlayerId = joined.player.id;
          eventNote = `${joined.player.name} entrou na sala.`;
        } else if (msg.type === 'AUTH_RECONNECT') {
          if (msg.nonce !== slot.nonce) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'INVALID_NONCE',
              message: 'Desafio de reconexão inválido.',
            });
            return;
          }

          const existingPlayer = this.room.players.find(
            (p) => p.id === msg.playerId && p.status === 'active'
          );
          if (!existingPlayer) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'PLAYER_NOT_FOUND',
              message: 'Jogador não encontrado ou removido desta sala.',
            });
            return;
          }

          const payloadToVerify = `RECONNECT:${this.room.roomId}:${msg.playerId}:${msg.deviceId}:${msg.nonce}`;
          const validSig = await verifyChallengeSignature(
            existingPlayer.publicKeyJwk,
            payloadToVerify,
            msg.signature
          );
          if (!validSig) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'IMPERSONATION_BLOCKED',
              message:
                'Credencial criptográfica não corresponde ao titular original. Solicite recuperação ao líder.',
            });
            return;
          }

          const updatedRoom: RoomState = {
            ...this.room,
            players: this.room.players.map((p) =>
              p.id === existingPlayer.id ? { ...p, lastSeenAt: Date.now() } : p
            ),
            updatedAt: Date.now(),
          };
          await saveLeaderRoom(updatedRoom);
          this.room = updatedRoom;
          authenticatedPlayerId = existingPlayer.id;
          eventNote = `${existingPlayer.name} reconectou.`;
        } else {
          // AUTH_RECOVER
          const invite = this.room.invites.find((i) => i.inviteId === msg.inviteId);
          const providedHash = await sha256Hex(msg.inviteSecret);
          if (
            !invite ||
            invite.used ||
            invite.mode !== 'recover' ||
            invite.targetPlayerId !== msg.targetPlayerId ||
            invite.expiresAt < Date.now() ||
            invite.secretHash !== providedHash
          ) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'INVALID_RECOVERY',
              message: 'Token de recuperação inválido, expirado ou de outro jogador.',
            });
            return;
          }

          if (msg.nonce !== slot.nonce) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'INVALID_NONCE',
              message: 'Desafio de recuperação expirado.',
            });
            return;
          }

          const payloadToVerify = `RECOVER:${this.room.roomId}:${msg.inviteId}:${msg.targetPlayerId}:${msg.deviceId}:${msg.nonce}`;
          const validSig = await verifyChallengeSignature(
            msg.publicKeyJwk,
            payloadToVerify,
            msg.signature
          );
          if (!validSig) {
            this.sendToChannel(slot.dc, {
              type: 'AUTH_ERROR',
              code: 'BAD_SIGNATURE',
              message: 'Assinatura do novo dispositivo inválida.',
            });
            return;
          }

          const newFingerprint = await computeKeyFingerprint(msg.publicKeyJwk);
          const recovered = applyPlayerRecoveryKey(this.room, {
            targetPlayerId: msg.targetPlayerId,
            newPublicKeyJwk: msg.publicKeyJwk,
            newKeyFingerprint: newFingerprint,
          });
          const nextRoom = markInviteUsed(recovered.room, invite.inviteId);
          await saveLeaderRoom(nextRoom);
          this.room = nextRoom;
          authenticatedPlayerId = recovered.player.id;
          eventNote = `${recovered.player.name} recuperou o acesso em novo dispositivo.`;
        }

        // Promote pending slot to authenticated peer
        this.pendingInvites.delete(slot.inviteId);
        const previousPeer = this.peers.get(authenticatedPlayerId);
        if (previousPeer) {
          try {
            previousPeer.dc.close();
            previousPeer.pc.close();
          } catch {
            // ignore
          }
        }

        const authPeer: AuthenticatedPeerSlot = {
          playerId: authenticatedPlayerId,
          pc: slot.pc,
          dc: slot.dc,
          state: 'connected',
          lastPongAt: Date.now(),
        };
        this.peers.set(authenticatedPlayerId, authPeer);
        this.attachAuthenticatedPeerHandlers(authPeer);

        const snapshot = buildPublicSnapshot(this.room, this.getConnectionMap());
        this.sendToChannel(slot.dc, {
          type: 'AUTH_OK',
          playerId: authenticatedPlayerId,
          snapshot,
        });

        slot.state = 'connected';
        this.callbacks.onInviteStateChanged(slot.inviteId, 'connected');
        this.callbacks.onConnectionsChanged(this.getConnectionMap());
        this.callbacks.onRoomUpdated(this.room, eventNote);
        this.broadcastSnapshot(eventNote, authenticatedPlayerId);
      } catch (err) {
        const message = err instanceof LedgerError ? err.message : 'Erro interno ao autenticar jogador.';
        this.sendToChannel(slot.dc, {
          type: 'AUTH_ERROR',
          code: 'AUTH_FAILED',
          message,
        });
      }
    });
  }

  private attachAuthenticatedPeerHandlers(peer: AuthenticatedPeerSlot): void {
    const { pc, dc } = peer;

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        peer.state = 'connected';
      } else if (pc.connectionState === 'disconnected') {
        peer.state = 'reconnecting';
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        peer.state = 'disconnected';
      }
      this.callbacks.onConnectionsChanged(this.getConnectionMap());
      this.broadcastSnapshot();
    };

    dc.onclose = () => {
      peer.state = 'disconnected';
      this.callbacks.onConnectionsChanged(this.getConnectionMap());
      this.broadcastSnapshot();
    };

    dc.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      const msg = validateClientMessage(ev.data);
      if (!msg) {
        this.sendToChannel(dc, {
          type: 'ACTION_RESULT',
          clientRequestId: 'unknown',
          ok: false,
          message: 'Mensagem inválida ou fora do protocolo.',
        });
        return;
      }

      if (msg.type === 'PONG') {
        peer.lastPongAt = Date.now();
        if (peer.state !== 'connected') {
          peer.state = 'connected';
          this.callbacks.onConnectionsChanged(this.getConnectionMap());
        }
        return;
      }

      if (msg.type === 'COMMAND') {
        void this.handleClientCommand(peer, msg.command);
      }
    };
  }

  private async handleClientCommand(
    peer: AuthenticatedPeerSlot,
    command: ClientCommand
  ): Promise<void> {
    if (command.action === 'SYNC_REQUEST') {
      const snapshot = buildPublicSnapshot(this.room, this.getConnectionMap());
      this.sendToChannel(peer.dc, { type: 'SNAPSHOT', snapshot });
      return;
    }

    await this.enqueueMutation(async () => {
      try {
        let nextRoom = this.room;
        let txId: string | undefined;
        let note: string | undefined;

        switch (command.action) {
          case 'TRANSFER': {
            const res = executeTransfer(this.room, {
              actorPlayerId: peer.playerId,
              fromPlayerId: peer.playerId,
              toPlayerId: command.toPlayerId,
              amount: command.amount,
              kind: command.kind,
              description: command.description,
              clientRequestId: command.clientRequestId,
            });
            nextRoom = res.room;
            txId = res.transaction?.id;
            note = res.deduplicated ? undefined : 'Transferência confirmada.';
            break;
          }
          case 'BANK_PAYMENT': {
            const res = executeBankPayment(this.room, {
              actorPlayerId: peer.playerId,
              playerId: peer.playerId,
              amount: command.amount,
              description: command.description,
              clientRequestId: command.clientRequestId,
            });
            nextRoom = res.room;
            txId = res.transaction?.id;
            note = res.deduplicated ? undefined : 'Pagamento ao banco confirmado.';
            break;
          }
          case 'BANK_CREDIT_REQUEST': {
            const res = requestOrExecuteBankCredit(this.room, {
              actorPlayerId: peer.playerId,
              targetPlayerId: peer.playerId,
              amount: command.amount,
              reason: command.reason,
              clientRequestId: command.clientRequestId,
            });
            nextRoom = res.room;
            txId = res.transaction?.id;
            note = res.creditRequest
              ? 'Solicitação de crédito enviada ao líder.'
              : 'Crédito bancário confirmado.';
            break;
          }
          case 'CREATE_PAYMENT_REQUEST': {
            const res = createPaymentRequest(this.room, {
              actorPlayerId: peer.playerId,
              fromPlayerId: peer.playerId,
              toPlayerId: command.toPlayerId,
              amount: command.amount,
              kind: command.kind,
              description: command.description,
              clientRequestId: command.clientRequestId,
            });
            nextRoom = res.room;
            note = 'Cobrança enviada.';
            break;
          }
          case 'RESOLVE_PAYMENT_REQUEST': {
            const res = resolvePaymentRequest(this.room, {
              actorPlayerId: peer.playerId,
              paymentRequestId: command.paymentRequestId,
              decision: command.decision,
            });
            nextRoom = res.room;
            txId = res.transaction?.id;
            note =
              command.decision === 'ACCEPTED'
                ? 'Cobrança paga.'
                : command.decision === 'REJECTED'
                  ? 'Cobrança recusada.'
                  : 'Cobrança cancelada.';
            break;
          }
          case 'UPDATE_CARD_COLOR': {
            nextRoom = updatePlayerCardColor(this.room, peer.playerId, command.cardColor);
            break;
          }
        }

        // Persist BEFORE notifying any connected clients
        await saveLeaderRoom(nextRoom);
        this.room = nextRoom;

        const snapshot = buildPublicSnapshot(this.room, this.getConnectionMap());
        this.sendToChannel(peer.dc, {
          type: 'ACTION_RESULT',
          clientRequestId: command.clientRequestId,
          ok: true,
          message: note,
          txId,
          snapshot,
        });

        this.callbacks.onRoomUpdated(this.room, note);
        this.broadcastSnapshot(note, peer.playerId);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Falha ao processar operação.';
        this.sendToChannel(peer.dc, {
          type: 'ACTION_RESULT',
          clientRequestId: command.clientRequestId,
          ok: false,
          message,
        });
      }
    });
  }

  private broadcastSnapshot(eventNote?: string, excludePlayerId?: string): void {
    const snapshot = buildPublicSnapshot(this.room, this.getConnectionMap());
    const payload: LeaderToClientMessage = {
      type: 'SNAPSHOT',
      snapshot,
      eventNote,
    };
    const serialized = JSON.stringify(payload);
    for (const [playerId, peer] of this.peers.entries()) {
      if (excludePlayerId && playerId === excludePlayerId) continue;
      if (peer.dc.readyState === 'open') {
        try {
          peer.dc.send(serialized);
        } catch {
          // ignore transient send errors
        }
      }
    }
  }

  private sendToChannel(dc: RTCDataChannel, msg: LeaderToClientMessage): void {
    if (dc.readyState === 'open') {
      dc.send(JSON.stringify(msg));
    }
  }

  private heartbeat(): void {
    const now = Date.now();
    let changed = false;
    for (const peer of this.peers.values()) {
      if (peer.dc.readyState === 'open') {
        try {
          peer.dc.send(JSON.stringify({ type: 'PING', ts: now }));
        } catch {
          peer.state = 'disconnected';
          changed = true;
        }
        if (now - peer.lastPongAt > 20000 && peer.state === 'connected') {
          peer.state = 'reconnecting';
          changed = true;
        }
      }
    }
    if (changed) {
      this.callbacks.onConnectionsChanged(this.getConnectionMap());
    }
  }

  destroy(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    for (const slot of this.pendingInvites.values()) {
      try {
        slot.dc.close();
        slot.pc.close();
      } catch {
        // ignore
      }
    }
    this.pendingInvites.clear();
    for (const peer of this.peers.values()) {
      try {
        peer.dc.close();
        peer.pc.close();
      } catch {
        // ignore
      }
    }
    this.peers.clear();
  }
}

export interface ClientPeerCallbacks {
  onStateChanged: (state: ConnectionState, message?: string) => void;
  onAuthenticated: (playerId: string, snapshot: PublicRoomSnapshot) => void;
  onSnapshot: (snapshot: PublicRoomSnapshot, eventNote?: string) => void;
  onAuthError: (code: string, message: string) => void;
}

export class ClientSessionPeer {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private state: ConnectionState = 'awaiting_connection';
  private pendingActions = new Map<
    string,
    {
      resolve: (res: Extract<LeaderToClientMessage, { type: 'ACTION_RESULT' }>) => void;
      reject: (err: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private lastVersion = 0;

  private readonly callbacks: ClientPeerCallbacks;
  constructor(callbacks: ClientPeerCallbacks) {
    this.callbacks = callbacks;
  }

  getConnectionState(): ConnectionState {
    return this.state;
  }

  private setState(state: ConnectionState, message?: string): void {
    this.state = state;
    this.callbacks.onStateChanged(state, message);
  }

  async acceptOfferAndCreateAnswer(params: {
    encodedOffer: string;
    identity: DeviceIdentity;
    playerName: string;
    cardColor: CardColorId;
    existingPlayerId?: string;
  }): Promise<{ offer: OfferSignalPayload; encodedAnswer: string }> {
    this.destroy();
    const decoded = decodeSignalPayload(params.encodedOffer);
    if (decoded.kind !== 'offer') {
      throw new Error('O código informado não é um convite de sala.');
    }
    const offer = decoded as OfferSignalPayload;

    this.setState('connecting');

    const pc = new RTCPeerConnection(LOCAL_RTC_CONFIG);
    this.pc = pc;

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        this.setState('connected');
      } else if (pc.connectionState === 'disconnected') {
        this.setState('reconnecting', 'Conexão instável. Aguardando retorno...');
      } else if (pc.connectionState === 'failed') {
        this.setState(
          'failed',
          'Falha na conexão WebRTC. Verifique se os dois celulares estão na mesma rede Wi-Fi.'
        );
      } else if (pc.connectionState === 'closed') {
        this.setState('disconnected');
      }
    };

    pc.ondatachannel = (event) => {
      const dc = event.channel;
      this.dc = dc;
      this.attachChannel(dc, offer, params);
    };

    await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
    for (const cand of offer.candidates) {
      if (cand) {
        await pc.addIceCandidate({ candidate: cand, sdpMid: '0', sdpMLineIndex: 0 });
      }
    }

    const answerDesc = await pc.createAnswer();
    await pc.setLocalDescription(answerDesc);
    const gathered = await waitForLocalIceGathering(pc);

    const answerPayload: AnswerSignalPayload = {
      v: 1,
      kind: 'answer',
      roomId: offer.roomId,
      inviteId: offer.inviteId,
      sdp: gathered.sdp,
      candidates: gathered.candidates,
    };

    this.setState('awaiting_answer', 'Mostre ou envie o código de resposta para o líder.');

    return {
      offer,
      encodedAnswer: encodeSignalPayload(answerPayload),
    };
  }

  private attachChannel(
    dc: RTCDataChannel,
    offer: OfferSignalPayload,
    params: {
      identity: DeviceIdentity;
      playerName: string;
      cardColor: CardColorId;
      existingPlayerId?: string;
    }
  ): void {
    dc.onopen = () => {
      this.setState('connecting', 'Canal aberto, autenticando dispositivo...');
    };

    dc.onclose = () => {
      this.setState('disconnected', 'Conexão com o líder encerrada.');
      for (const pending of this.pendingActions.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('Conexão encerrada antes da confirmação do líder.'));
      }
      this.pendingActions.clear();
    };

    dc.onmessage = async (ev) => {
      if (typeof ev.data !== 'string') return;
      const msg = validateLeaderMessage(ev.data);
      if (!msg) return;

      switch (msg.type) {
        case 'PING':
          if (dc.readyState === 'open') {
            dc.send(JSON.stringify({ type: 'PONG', ts: msg.ts }));
          }
          break;

        case 'AUTH_CHALLENGE': {
          const { identity } = params;
          if (offer.mode === 'recover' && offer.targetPlayerId) {
            const payload = `RECOVER:${offer.roomId}:${offer.inviteId}:${offer.targetPlayerId}:${identity.deviceId}:${msg.nonce}`;
            const signature = await signChallenge(identity.privateKeyJwk, payload);
            const reply: ClientToLeaderMessage = {
              type: 'AUTH_RECOVER',
              inviteId: offer.inviteId,
              inviteSecret: offer.inviteSecret,
              targetPlayerId: offer.targetPlayerId,
              deviceId: identity.deviceId,
              publicKeyJwk: identity.publicKeyJwk,
              nonce: msg.nonce,
              signature,
            };
            dc.send(JSON.stringify(reply));
          } else if (offer.mode === 'reconnect' || params.existingPlayerId) {
            const targetId = offer.targetPlayerId ?? params.existingPlayerId;
            if (!targetId) {
              this.callbacks.onAuthError('MISSING_PLAYER', 'ID de jogador não encontrado para reconexão.');
              return;
            }
            const payload = `RECONNECT:${offer.roomId}:${targetId}:${identity.deviceId}:${msg.nonce}`;
            const signature = await signChallenge(identity.privateKeyJwk, payload);
            const reply: ClientToLeaderMessage = {
              type: 'AUTH_RECONNECT',
              playerId: targetId,
              deviceId: identity.deviceId,
              nonce: msg.nonce,
              signature,
            };
            dc.send(JSON.stringify(reply));
          } else {
            const payload = `JOIN:${offer.roomId}:${offer.inviteId}:${identity.deviceId}:${msg.nonce}`;
            const signature = await signChallenge(identity.privateKeyJwk, payload);
            const reply: ClientToLeaderMessage = {
              type: 'AUTH_JOIN',
              inviteId: offer.inviteId,
              inviteSecret: offer.inviteSecret,
              deviceId: identity.deviceId,
              playerName: params.playerName,
              cardColor: params.cardColor,
              publicKeyJwk: identity.publicKeyJwk,
              nonce: msg.nonce,
              signature,
            };
            dc.send(JSON.stringify(reply));
          }
          break;
        }

        case 'AUTH_OK':
          this.lastVersion = msg.snapshot.stateVersion;
          this.setState('connected');
          this.callbacks.onAuthenticated(msg.playerId, msg.snapshot);
          break;

        case 'AUTH_ERROR':
          this.setState('failed', msg.message);
          this.callbacks.onAuthError(msg.code, msg.message);
          break;

        case 'SNAPSHOT':
          if (msg.snapshot.stateVersion >= this.lastVersion) {
            this.lastVersion = msg.snapshot.stateVersion;
            this.callbacks.onSnapshot(msg.snapshot, msg.eventNote);
          }
          break;

        case 'ACTION_RESULT': {
          const pending = this.pendingActions.get(msg.clientRequestId);
          if (pending) {
            clearTimeout(pending.timer);
            this.pendingActions.delete(msg.clientRequestId);
            if (msg.snapshot && msg.snapshot.stateVersion >= this.lastVersion) {
              this.lastVersion = msg.snapshot.stateVersion;
              this.callbacks.onSnapshot(msg.snapshot, msg.message);
            }
            pending.resolve(msg);
          }
          break;
        }
      }
    };
  }

  sendCommand(
    command: ClientCommand,
    timeoutMs = 10000
  ): Promise<Extract<LeaderToClientMessage, { type: 'ACTION_RESULT' }>> {
    if (!this.dc || this.dc.readyState !== 'open') {
      return Promise.reject(new Error('Sem conexão ativa com o líder da partida.'));
    }

    if (command.action === 'SYNC_REQUEST') {
      this.dc.send(JSON.stringify({ type: 'COMMAND', command }));
      return Promise.resolve({
        type: 'ACTION_RESULT',
        clientRequestId: 'sync',
        ok: true,
      });
    }

    const reqId = command.clientRequestId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingActions.delete(reqId);
        reject(new Error('Tempo limite aguardando confirmação do líder.'));
      }, timeoutMs);

      this.pendingActions.set(reqId, { resolve, reject, timer });
      this.dc!.send(JSON.stringify({ type: 'COMMAND', command }));
    });
  }

  destroy(): void {
    for (const pending of this.pendingActions.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Sessão encerrada.'));
    }
    this.pendingActions.clear();
    try {
      this.dc?.close();
      this.pc?.close();
    } catch {
      // ignore
    }
    this.dc = null;
    this.pc = null;
    this.lastVersion = 0;
  }
}
