import {
  CARD_COLOR_LIST,
  INVITE_TTL_MS,
  MAX_PLAYERS,
  MAX_PROCESSED_REQUEST_IDS,
  MIN_PLAYERS,
  SCHEMA_VERSION,
  BANK_ACTOR_ID,
  BANK_ACTOR_NAME,
} from './constants';
import { isValidNonNegativeInteger, isValidPositiveInteger } from './money';
import type {
  CardColorId,
  ConnectionState,
  CreditRequest,
  InviteRecord,
  PaymentRequest,
  Player,
  PublicRoomSnapshot,
  RoomSettings,
  RoomState,
  RoomStatus,
  Transaction,
} from './types';

export class LedgerError extends Error {
  readonly code:
    | 'INVALID_INPUT'
    | 'INSUFFICIENT_FUNDS'
    | 'UNAUTHORIZED'
    | 'NOT_FOUND'
    | 'ROOM_PAUSED'
    | 'ROOM_ENDED'
    | 'ROOM_FULL'
    | 'ALREADY_REVERSED'
    | 'INVALID_STATE'
    | 'DUPLICATE_REQUEST';

  constructor(code: LedgerError['code'], message: string) {
    super(message);
    this.name = 'LedgerError';
    this.code = code;
  }
}

export interface CreateRoomInput {
  name: string;
  leaderName: string;
  leaderCardColor?: CardColorId;
  leaderPublicKeyJwk: JsonWebKey;
  leaderKeyFingerprint: string;
  settings: RoomSettings;
  now?: number;
}

export interface LedgerActionResult {
  room: RoomState;
  transaction?: Transaction;
  paymentRequest?: PaymentRequest;
  creditRequest?: CreditRequest;
  deduplicated?: boolean;
}

function generateId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()
      : Math.random().toString(36).slice(2, 14).toUpperCase();
  return `${prefix}-${randomPart}`;
}

export function generateShortRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i]! % chars.length];
  }
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

export function generateCardVisualId(): string {
  const bytes = new Uint16Array(1);
  crypto.getRandomValues(bytes);
  const num = (bytes[0]! % 9000) + 1000;
  return String(num);
}

function recordProcessedId(ids: string[], clientRequestId: string): string[] {
  const next = [...ids, clientRequestId];
  if (next.length > MAX_PROCESSED_REQUEST_IDS) {
    return next.slice(next.length - MAX_PROCESSED_REQUEST_IDS);
  }
  return next;
}

function assertRoomAllowsTransactions(room: RoomState): void {
  if (room.status === 'ended') {
    throw new LedgerError('ROOM_ENDED', 'Esta partida já foi encerrada.');
  }
  if (room.status === 'paused') {
    throw new LedgerError('ROOM_PAUSED', 'A partida está pausada pelo líder.');
  }
}

function findActivePlayer(room: RoomState, playerId: string): Player {
  const player = room.players.find((p) => p.id === playerId && p.status === 'active');
  if (!player) {
    throw new LedgerError('NOT_FOUND', 'Jogador não encontrado ou removido da sala.');
  }
  return player;
}

function sanitizeText(value: string, maxLen: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

export function validateRoomSettings(settings: RoomSettings): RoomSettings {
  if (
    !Number.isInteger(settings.maxPlayers) ||
    settings.maxPlayers < MIN_PLAYERS ||
    settings.maxPlayers > MAX_PLAYERS
  ) {
    throw new LedgerError(
      'INVALID_INPUT',
      `Quantidade máxima de jogadores deve estar entre ${MIN_PLAYERS} e ${MAX_PLAYERS}.`
    );
  }
  if (!isValidPositiveInteger(settings.initialBalance)) {
    throw new LedgerError('INVALID_INPUT', 'Saldo inicial deve ser um número inteiro positivo.');
  }
  if (!isValidNonNegativeInteger(settings.passGoBonus)) {
    throw new LedgerError('INVALID_INPUT', 'Pró-labore deve ser um número inteiro não negativo.');
  }
  return {
    ...settings,
    currencySymbol: settings.currencySymbol === 'M$' ? 'M$' : 'R$',
    allowPlayerCharges: Boolean(settings.allowPlayerCharges),
    requireLeaderApprovalForCredits: Boolean(settings.requireLeaderApprovalForCredits),
    allowNegativeBalance: Boolean(settings.allowNegativeBalance),
  };
}

export function createRoom(input: CreateRoomInput): RoomState {
  const now = input.now ?? Date.now();
  const roomName = sanitizeText(input.name, 40);
  const leaderName = sanitizeText(input.leaderName, 24);
  if (!roomName) {
    throw new LedgerError('INVALID_INPUT', 'Informe o nome da partida.');
  }
  if (!leaderName) {
    throw new LedgerError('INVALID_INPUT', 'Informe o nome do líder.');
  }
  const settings = validateRoomSettings(input.settings);
  const roomId = crypto.randomUUID();
  const leaderId = crypto.randomUUID();

  const leader: Player = {
    id: leaderId,
    name: leaderName,
    role: 'leader',
    cardColor: input.leaderCardColor ?? 'emerald',
    cardVisualId: generateCardVisualId(),
    balance: settings.initialBalance,
    status: 'active',
    publicKeyJwk: input.leaderPublicKeyJwk,
    keyFingerprint: input.leaderKeyFingerprint,
    createdAt: now,
    lastSeenAt: now,
  };

  return {
    schemaVersion: SCHEMA_VERSION,
    roomId,
    shortCode: generateShortRoomCode(),
    name: roomName,
    leaderPlayerId: leaderId,
    status: 'lobby',
    settings,
    players: [leader],
    transactions: [],
    paymentRequests: [],
    creditRequests: [],
    invites: [],
    processedRequestIds: [],
    stateVersion: 1,
    lastSeq: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function registerPlayerJoin(
  room: RoomState,
  params: {
    name: string;
    cardColor?: CardColorId;
    publicKeyJwk: JsonWebKey;
    keyFingerprint: string;
    now?: number;
  }
): { room: RoomState; player: Player } {
  const now = params.now ?? Date.now();
  if (room.status === 'ended') {
    throw new LedgerError('ROOM_ENDED', 'A partida foi encerrada e não aceita novos jogadores.');
  }
  const activePlayers = room.players.filter((p) => p.status === 'active');
  if (activePlayers.length >= room.settings.maxPlayers) {
    throw new LedgerError('ROOM_FULL', 'A sala atingiu o limite máximo de jogadores.');
  }

  const cleanName = sanitizeText(params.name, 24);
  if (!cleanName) {
    throw new LedgerError('INVALID_INPUT', 'Informe um nome válido para o jogador.');
  }

  const duplicateName = activePlayers.some(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase()
  );
  const finalName = duplicateName ? `${cleanName} #${activePlayers.length + 1}` : cleanName;

  const usedColors = new Set(activePlayers.map((p) => p.cardColor));
  const fallbackColor =
    CARD_COLOR_LIST.find((c) => !usedColors.has(c.id))?.id ??
    CARD_COLOR_LIST[activePlayers.length % CARD_COLOR_LIST.length]!.id;

  const player: Player = {
    id: crypto.randomUUID(),
    name: finalName,
    role: 'player',
    cardColor: params.cardColor ?? fallbackColor,
    cardVisualId: generateCardVisualId(),
    balance: room.settings.initialBalance,
    status: 'active',
    publicKeyJwk: params.publicKeyJwk,
    keyFingerprint: params.keyFingerprint,
    createdAt: now,
    lastSeenAt: now,
  };

  const nextRoom: RoomState = {
    ...room,
    players: [...room.players, player],
    stateVersion: room.stateVersion + 1,
    updatedAt: now,
  };
  return { room: nextRoom, player };
}

export function applyPlayerRecoveryKey(
  room: RoomState,
  params: {
    targetPlayerId: string;
    newPublicKeyJwk: JsonWebKey;
    newKeyFingerprint: string;
    now?: number;
  }
): { room: RoomState; player: Player } {
  const now = params.now ?? Date.now();
  const target = findActivePlayer(room, params.targetPlayerId);
  if (target.role === 'leader') {
    throw new LedgerError('UNAUTHORIZED', 'A chave do líder não pode ser substituída por recuperação de cliente.');
  }

  const updatedPlayer: Player = {
    ...target,
    publicKeyJwk: params.newPublicKeyJwk,
    keyFingerprint: params.newKeyFingerprint,
    lastSeenAt: now,
  };

  return {
    room: {
      ...room,
      players: room.players.map((p) => (p.id === target.id ? updatedPlayer : p)),
      stateVersion: room.stateVersion + 1,
      updatedAt: now,
    },
    player: updatedPlayer,
  };
}

export function addInviteRecord(
  room: RoomState,
  invite: Omit<InviteRecord, 'createdAt' | 'expiresAt' | 'used'>,
  now = Date.now()
): RoomState {
  // Prune expired/used invites older than 1 hour
  const activeInvites = room.invites.filter(
    (inv) => !inv.used && inv.expiresAt > now - 60 * 60 * 1000
  );
  const record: InviteRecord = {
    ...invite,
    createdAt: now,
    expiresAt: now + INVITE_TTL_MS,
    used: false,
  };
  return {
    ...room,
    invites: [...activeInvites, record],
    updatedAt: now,
  };
}

export function markInviteUsed(room: RoomState, inviteId: string, now = Date.now()): RoomState {
  return {
    ...room,
    invites: room.invites.map((inv) =>
      inv.inviteId === inviteId ? { ...inv, used: true } : inv
    ),
    updatedAt: now,
  };
}

export function updatePlayerCardColor(
  room: RoomState,
  playerId: string,
  cardColor: CardColorId,
  now = Date.now()
): RoomState {
  findActivePlayer(room, playerId);
  return {
    ...room,
    players: room.players.map((p) => (p.id === playerId ? { ...p, cardColor } : p)),
    stateVersion: room.stateVersion + 1,
    updatedAt: now,
  };
}

export function updateRoomStatus(
  room: RoomState,
  actorPlayerId: string,
  status: RoomStatus,
  now = Date.now()
): RoomState {
  if (actorPlayerId !== room.leaderPlayerId) {
    throw new LedgerError('UNAUTHORIZED', 'Somente o líder pode alterar o estado da partida.');
  }
  if (room.status === 'ended' && status !== 'ended') {
    throw new LedgerError('ROOM_ENDED', 'Partida encerrada não pode ser reaberta diretamente.');
  }
  return {
    ...room,
    status,
    stateVersion: room.stateVersion + 1,
    updatedAt: now,
  };
}

export function updateRoomSettings(
  room: RoomState,
  actorPlayerId: string,
  settings: RoomSettings,
  now = Date.now()
): RoomState {
  if (actorPlayerId !== room.leaderPlayerId) {
    throw new LedgerError('UNAUTHORIZED', 'Somente o líder pode editar as configurações.');
  }
  const validated = validateRoomSettings(settings);
  const activeCount = room.players.filter((p) => p.status === 'active').length;
  if (validated.maxPlayers < activeCount) {
    throw new LedgerError(
      'INVALID_INPUT',
      `Já existem ${activeCount} jogadores ativos na sala.`
    );
  }
  return {
    ...room,
    settings: validated,
    stateVersion: room.stateVersion + 1,
    updatedAt: now,
  };
}

export function removePlayerFromRoom(
  room: RoomState,
  actorPlayerId: string,
  targetPlayerId: string,
  now = Date.now()
): RoomState {
  if (actorPlayerId !== room.leaderPlayerId) {
    throw new LedgerError('UNAUTHORIZED', 'Somente o líder pode remover jogadores.');
  }
  if (targetPlayerId === room.leaderPlayerId) {
    throw new LedgerError('INVALID_INPUT', 'O líder não pode ser removido da própria sala.');
  }
  findActivePlayer(room, targetPlayerId);
  return {
    ...room,
    players: room.players.map((p) =>
      p.id === targetPlayerId ? { ...p, status: 'removed' } : p
    ),
    paymentRequests: room.paymentRequests.map((req) =>
      req.status === 'PENDING' &&
      (req.fromPlayerId === targetPlayerId || req.toPlayerId === targetPlayerId)
        ? { ...req, status: 'CANCELLED', resolvedAt: now }
        : req
    ),
    stateVersion: room.stateVersion + 1,
    updatedAt: now,
  };
}

function findDeduplicatedTx(room: RoomState, clientRequestId: string): Transaction | undefined {
  if (!room.processedRequestIds.includes(clientRequestId)) return undefined;
  return room.transactions.find((t) => t.clientRequestId === clientRequestId);
}

export function executeTransfer(
  room: RoomState,
  params: {
    actorPlayerId: string;
    fromPlayerId: string;
    toPlayerId: string;
    amount: number;
    kind: 'TRANSFER' | 'RENT';
    description?: string;
    clientRequestId: string;
    now?: number;
  }
): LedgerActionResult {
  const now = params.now ?? Date.now();
  if (!params.clientRequestId) {
    throw new LedgerError('INVALID_INPUT', 'Identificador de requisição obrigatório.');
  }

  const existingTx = findDeduplicatedTx(room, params.clientRequestId);
  if (existingTx) {
    return { room, transaction: existingTx, deduplicated: true };
  }

  assertRoomAllowsTransactions(room);

  // Only the payer themselves (or leader via explicit request acceptance? No: player initiates their own payment)
  if (params.actorPlayerId !== params.fromPlayerId) {
    throw new LedgerError(
      'UNAUTHORIZED',
      'Um jogador não pode debitar a conta de outro sem autorização.'
    );
  }
  if (params.fromPlayerId === params.toPlayerId) {
    throw new LedgerError('INVALID_INPUT', 'Origem e destino devem ser jogadores diferentes.');
  }
  if (!isValidPositiveInteger(params.amount)) {
    throw new LedgerError('INVALID_INPUT', 'Valor inválido. Informe um inteiro positivo.');
  }

  const sender = findActivePlayer(room, params.fromPlayerId);
  const receiver = findActivePlayer(room, params.toPlayerId);

  if (!room.settings.allowNegativeBalance && sender.balance < params.amount) {
    throw new LedgerError('INSUFFICIENT_FUNDS', 'Saldo insuficiente para completar a operação.');
  }

  const seq = room.lastSeq + 1;
  const tx: Transaction = {
    id: generateId('TX'),
    seq,
    clientRequestId: params.clientRequestId,
    type: params.kind,
    fromId: sender.id,
    fromName: sender.name,
    toId: receiver.id,
    toName: receiver.name,
    amount: params.amount,
    description:
      sanitizeText(params.description ?? '', 80) ||
      (params.kind === 'RENT' ? 'Pagamento de aluguel' : 'Transferência entre jogadores'),
    status: 'CONFIRMED',
    createdAt: now,
    createdByPlayerId: params.actorPlayerId,
  };

  const nextPlayers = room.players.map((p) => {
    if (p.id === sender.id) return { ...p, balance: p.balance - params.amount };
    if (p.id === receiver.id) return { ...p, balance: p.balance + params.amount };
    return p;
  });

  return {
    room: {
      ...room,
      players: nextPlayers,
      transactions: [...room.transactions, tx],
      processedRequestIds: recordProcessedId(room.processedRequestIds, params.clientRequestId),
      stateVersion: room.stateVersion + 1,
      lastSeq: seq,
      updatedAt: now,
    },
    transaction: tx,
  };
}

export function executeBankPayment(
  room: RoomState,
  params: {
    actorPlayerId: string;
    playerId: string;
    amount: number;
    description?: string;
    clientRequestId: string;
    now?: number;
  }
): LedgerActionResult {
  const now = params.now ?? Date.now();
  if (!params.clientRequestId) {
    throw new LedgerError('INVALID_INPUT', 'Identificador de requisição obrigatório.');
  }

  const existingTx = findDeduplicatedTx(room, params.clientRequestId);
  if (existingTx) {
    return { room, transaction: existingTx, deduplicated: true };
  }

  assertRoomAllowsTransactions(room);

  if (params.actorPlayerId !== params.playerId) {
    throw new LedgerError('UNAUTHORIZED', 'Somente o titular pode enviar pagamento ao banco.');
  }
  if (!isValidPositiveInteger(params.amount)) {
    throw new LedgerError('INVALID_INPUT', 'Valor inválido. Informe um inteiro positivo.');
  }

  const payer = findActivePlayer(room, params.playerId);
  if (!room.settings.allowNegativeBalance && payer.balance < params.amount) {
    throw new LedgerError('INSUFFICIENT_FUNDS', 'Saldo insuficiente para pagar ao banco.');
  }

  const seq = room.lastSeq + 1;
  const tx: Transaction = {
    id: generateId('TX'),
    seq,
    clientRequestId: params.clientRequestId,
    type: 'BANK_PAYMENT',
    fromId: payer.id,
    fromName: payer.name,
    toId: BANK_ACTOR_ID,
    toName: BANK_ACTOR_NAME,
    amount: params.amount,
    description: sanitizeText(params.description ?? '', 80) || 'Pagamento ao Banco',
    status: 'CONFIRMED',
    createdAt: now,
    createdByPlayerId: params.actorPlayerId,
  };

  return {
    room: {
      ...room,
      players: room.players.map((p) =>
        p.id === payer.id ? { ...p, balance: p.balance - params.amount } : p
      ),
      transactions: [...room.transactions, tx],
      processedRequestIds: recordProcessedId(room.processedRequestIds, params.clientRequestId),
      stateVersion: room.stateVersion + 1,
      lastSeq: seq,
      updatedAt: now,
    },
    transaction: tx,
  };
}

/**
 * Either directly executes a bank credit (when actor is leader OR settings don't require leader approval)
 * or creates a pending CreditRequest for leader authorization.
 */
export function requestOrExecuteBankCredit(
  room: RoomState,
  params: {
    actorPlayerId: string;
    targetPlayerId: string;
    amount: number;
    reason?: string;
    clientRequestId: string;
    now?: number;
  }
): LedgerActionResult {
  const now = params.now ?? Date.now();
  if (!params.clientRequestId) {
    throw new LedgerError('INVALID_INPUT', 'Identificador de requisição obrigatório.');
  }

  const existingTx = findDeduplicatedTx(room, params.clientRequestId);
  if (existingTx) {
    return { room, transaction: existingTx, deduplicated: true };
  }
  const existingReq = room.creditRequests.find(
    (r) => r.clientRequestId === params.clientRequestId
  );
  if (existingReq) {
    return { room, creditRequest: existingReq, deduplicated: true };
  }

  assertRoomAllowsTransactions(room);

  const actor = findActivePlayer(room, params.actorPlayerId);
  const target = findActivePlayer(room, params.targetPlayerId);

  if (actor.id !== target.id && actor.id !== room.leaderPlayerId) {
    throw new LedgerError(
      'UNAUTHORIZED',
      'Apenas o líder pode creditar outro jogador diretamente.'
    );
  }
  if (!isValidPositiveInteger(params.amount)) {
    throw new LedgerError('INVALID_INPUT', 'Valor inválido. Informe um inteiro positivo.');
  }

  const cleanReason = sanitizeText(params.reason ?? '', 80) || 'Crédito do Banco';
  const isLeader = actor.id === room.leaderPlayerId;

  if (isLeader || !room.settings.requireLeaderApprovalForCredits) {
    const seq = room.lastSeq + 1;
    const tx: Transaction = {
      id: generateId('TX'),
      seq,
      clientRequestId: params.clientRequestId,
      type: 'BANK_CREDIT',
      fromId: BANK_ACTOR_ID,
      fromName: BANK_ACTOR_NAME,
      toId: target.id,
      toName: target.name,
      amount: params.amount,
      description: cleanReason,
      status: 'CONFIRMED',
      createdAt: now,
      createdByPlayerId: actor.id,
    };

    return {
      room: {
        ...room,
        players: room.players.map((p) =>
          p.id === target.id ? { ...p, balance: p.balance + params.amount } : p
        ),
        transactions: [...room.transactions, tx],
        processedRequestIds: recordProcessedId(room.processedRequestIds, params.clientRequestId),
        stateVersion: room.stateVersion + 1,
        lastSeq: seq,
        updatedAt: now,
      },
      transaction: tx,
    };
  }

  const creditRequest: CreditRequest = {
    id: generateId('CRD'),
    clientRequestId: params.clientRequestId,
    playerId: target.id,
    amount: params.amount,
    reason: cleanReason,
    status: 'PENDING',
    createdAt: now,
  };

  return {
    room: {
      ...room,
      creditRequests: [...room.creditRequests, creditRequest],
      processedRequestIds: recordProcessedId(room.processedRequestIds, params.clientRequestId),
      stateVersion: room.stateVersion + 1,
      updatedAt: now,
    },
    creditRequest,
  };
}

export function resolveBankCreditRequest(
  room: RoomState,
  params: {
    actorPlayerId: string;
    creditRequestId: string;
    decision: 'APPROVED' | 'REJECTED';
    now?: number;
  }
): LedgerActionResult {
  const now = params.now ?? Date.now();
  if (params.actorPlayerId !== room.leaderPlayerId) {
    throw new LedgerError('UNAUTHORIZED', 'Somente o líder pode autorizar créditos do banco.');
  }

  const req = room.creditRequests.find((r) => r.id === params.creditRequestId);
  if (!req) {
    throw new LedgerError('NOT_FOUND', 'Solicitação de crédito não encontrada.');
  }
  if (req.status !== 'PENDING') {
    return { room, creditRequest: req, deduplicated: true };
  }

  if (params.decision === 'REJECTED') {
    const rejected: CreditRequest = {
      ...req,
      status: 'REJECTED',
      resolvedAt: now,
      resolvedByPlayerId: params.actorPlayerId,
    };
    return {
      room: {
        ...room,
        creditRequests: room.creditRequests.map((r) => (r.id === req.id ? rejected : r)),
        stateVersion: room.stateVersion + 1,
        updatedAt: now,
      },
      creditRequest: rejected,
    };
  }

  assertRoomAllowsTransactions(room);
  const target = findActivePlayer(room, req.playerId);
  const seq = room.lastSeq + 1;
  const tx: Transaction = {
    id: generateId('TX'),
    seq,
    clientRequestId: `${req.clientRequestId}:approved`,
    type: 'BANK_CREDIT',
    fromId: BANK_ACTOR_ID,
    fromName: BANK_ACTOR_NAME,
    toId: target.id,
    toName: target.name,
    amount: req.amount,
    description: req.reason,
    status: 'CONFIRMED',
    createdAt: now,
    createdByPlayerId: params.actorPlayerId,
  };

  const approved: CreditRequest = {
    ...req,
    status: 'APPROVED',
    txId: tx.id,
    resolvedAt: now,
    resolvedByPlayerId: params.actorPlayerId,
  };

  return {
    room: {
      ...room,
      players: room.players.map((p) =>
        p.id === target.id ? { ...p, balance: p.balance + req.amount } : p
      ),
      transactions: [...room.transactions, tx],
      creditRequests: room.creditRequests.map((r) => (r.id === req.id ? approved : r)),
      stateVersion: room.stateVersion + 1,
      lastSeq: seq,
      updatedAt: now,
    },
    transaction: tx,
    creditRequest: approved,
  };
}

export function createPaymentRequest(
  room: RoomState,
  params: {
    actorPlayerId: string;
    fromPlayerId: string; // requester
    toPlayerId: string; // payer
    amount: number;
    kind: 'CHARGE' | 'RENT';
    description?: string;
    clientRequestId: string;
    now?: number;
  }
): LedgerActionResult {
  const now = params.now ?? Date.now();
  if (!params.clientRequestId) {
    throw new LedgerError('INVALID_INPUT', 'Identificador de requisição obrigatório.');
  }

  const existing = room.paymentRequests.find(
    (r) => r.clientRequestId === params.clientRequestId
  );
  if (existing) {
    return { room, paymentRequest: existing, deduplicated: true };
  }

  assertRoomAllowsTransactions(room);

  if (!room.settings.allowPlayerCharges) {
    throw new LedgerError('UNAUTHORIZED', 'Cobranças entre jogadores estão desativadas nesta sala.');
  }
  if (params.actorPlayerId !== params.fromPlayerId) {
    throw new LedgerError('UNAUTHORIZED', 'Você só pode enviar cobranças em seu próprio nome.');
  }
  if (params.fromPlayerId === params.toPlayerId) {
    throw new LedgerError('INVALID_INPUT', 'Não é possível cobrar a si mesmo.');
  }
  if (!isValidPositiveInteger(params.amount)) {
    throw new LedgerError('INVALID_INPUT', 'Valor inválido. Informe um inteiro positivo.');
  }

  findActivePlayer(room, params.fromPlayerId);
  findActivePlayer(room, params.toPlayerId);

  const req: PaymentRequest = {
    id: generateId('REQ'),
    clientRequestId: params.clientRequestId,
    fromPlayerId: params.fromPlayerId,
    toPlayerId: params.toPlayerId,
    amount: params.amount,
    kind: params.kind,
    description:
      sanitizeText(params.description ?? '', 80) ||
      (params.kind === 'RENT' ? 'Cobrança de aluguel' : 'Cobrança entre jogadores'),
    status: 'PENDING',
    createdAt: now,
  };

  return {
    room: {
      ...room,
      paymentRequests: [...room.paymentRequests, req],
      processedRequestIds: recordProcessedId(room.processedRequestIds, params.clientRequestId),
      stateVersion: room.stateVersion + 1,
      updatedAt: now,
    },
    paymentRequest: req,
  };
}

export function resolvePaymentRequest(
  room: RoomState,
  params: {
    actorPlayerId: string;
    paymentRequestId: string;
    decision: 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
    now?: number;
  }
): LedgerActionResult {
  const now = params.now ?? Date.now();
  const req = room.paymentRequests.find((r) => r.id === params.paymentRequestId);
  if (!req) {
    throw new LedgerError('NOT_FOUND', 'Solicitação de pagamento não encontrada.');
  }
  if (req.status !== 'PENDING') {
    return { room, paymentRequest: req, deduplicated: true };
  }

  if (params.decision === 'CANCELLED') {
    if (params.actorPlayerId !== req.fromPlayerId && params.actorPlayerId !== room.leaderPlayerId) {
      throw new LedgerError('UNAUTHORIZED', 'Somente quem cobrou ou o líder pode cancelar.');
    }
    const cancelled: PaymentRequest = { ...req, status: 'CANCELLED', resolvedAt: now };
    return {
      room: {
        ...room,
        paymentRequests: room.paymentRequests.map((r) => (r.id === req.id ? cancelled : r)),
        stateVersion: room.stateVersion + 1,
        updatedAt: now,
      },
      paymentRequest: cancelled,
    };
  }

  if (params.actorPlayerId !== req.toPlayerId) {
    throw new LedgerError(
      'UNAUTHORIZED',
      'Somente o jogador cobrado pode aceitar ou recusar esta cobrança.'
    );
  }

  if (params.decision === 'REJECTED') {
    const rejected: PaymentRequest = { ...req, status: 'REJECTED', resolvedAt: now };
    return {
      room: {
        ...room,
        paymentRequests: room.paymentRequests.map((r) => (r.id === req.id ? rejected : r)),
        stateVersion: room.stateVersion + 1,
        updatedAt: now,
      },
      paymentRequest: rejected,
    };
  }

  // ACCEPTED -> execute authoritative transfer from toPlayerId (payer) to fromPlayerId (requester)
  const transferRes = executeTransfer(room, {
    actorPlayerId: params.actorPlayerId,
    fromPlayerId: req.toPlayerId,
    toPlayerId: req.fromPlayerId,
    amount: req.amount,
    kind: req.kind === 'RENT' ? 'RENT' : 'TRANSFER',
    description: req.description,
    clientRequestId: `${req.clientRequestId}:accepted`,
    now,
  });

  const accepted: PaymentRequest = {
    ...req,
    status: 'ACCEPTED',
    txId: transferRes.transaction?.id,
    resolvedAt: now,
  };

  return {
    room: {
      ...transferRes.room,
      paymentRequests: transferRes.room.paymentRequests.map((r) =>
        r.id === req.id ? accepted : r
      ),
    },
    transaction: transferRes.transaction,
    paymentRequest: accepted,
  };
}

/**
 * Authoritative reversal (estorno) — Leader ONLY.
 * Never deletes the original transaction; marks original as REVERSED and appends a linked REVERSAL entry.
 * Blocks duplicate reversals.
 */
export function reverseTransaction(
  room: RoomState,
  params: {
    actorPlayerId: string;
    transactionId: string;
    reason?: string;
    now?: number;
  }
): LedgerActionResult {
  const now = params.now ?? Date.now();
  if (params.actorPlayerId !== room.leaderPlayerId) {
    throw new LedgerError('UNAUTHORIZED', 'Somente o líder pode estornar transações.');
  }
  if (room.status === 'ended') {
    throw new LedgerError('ROOM_ENDED', 'Não é possível estornar após encerrar a partida.');
  }

  const original = room.transactions.find((t) => t.id === params.transactionId);
  if (!original) {
    throw new LedgerError('NOT_FOUND', 'Transação não encontrada.');
  }
  if (original.type === 'REVERSAL') {
    throw new LedgerError('INVALID_STATE', 'Não é possível estornar uma operação de estorno.');
  }
  if (original.status === 'REVERSED' || original.reversedByTxId) {
    throw new LedgerError('ALREADY_REVERSED', 'Esta transação já foi estornada anteriormente.');
  }

  // Check if a reversal referencing this txId already exists (belt-and-suspenders)
  if (room.transactions.some((t) => t.reversalOfTxId === original.id)) {
    throw new LedgerError('ALREADY_REVERSED', 'Estorno duplicado bloqueado.');
  }

  // Verify receiver has funds to return if negative balance is disallowed
  if (original.toId !== BANK_ACTOR_ID) {
    const receiver = room.players.find((p) => p.id === original.toId && p.status === 'active');
    if (receiver && !room.settings.allowNegativeBalance && receiver.balance < original.amount) {
      throw new LedgerError(
        'INSUFFICIENT_FUNDS',
        `${receiver.name} não possui saldo suficiente para devolver este estorno.`
      );
    }
  }

  const seq = room.lastSeq + 1;
  const reversalTx: Transaction = {
    id: generateId('TX'),
    seq,
    clientRequestId: `REV:${original.id}`,
    type: 'REVERSAL',
    fromId: original.toId,
    fromName: original.toName,
    toId: original.fromId,
    toName: original.fromName,
    amount: original.amount,
    description:
      sanitizeText(params.reason ?? '', 80) || `Estorno de ${original.id}`,
    status: 'CONFIRMED',
    reversalOfTxId: original.id,
    createdAt: now,
    createdByPlayerId: params.actorPlayerId,
  };

  const nextPlayers = room.players.map((p) => {
    let balance = p.balance;
    if (p.id === original.fromId) balance += original.amount;
    if (p.id === original.toId) balance -= original.amount;
    return balance === p.balance ? p : { ...p, balance };
  });

  const nextTransactions = room.transactions.map((t) =>
    t.id === original.id
      ? { ...t, status: 'REVERSED' as const, reversedByTxId: reversalTx.id }
      : t
  );
  nextTransactions.push(reversalTx);

  return {
    room: {
      ...room,
      players: nextPlayers,
      transactions: nextTransactions,
      stateVersion: room.stateVersion + 1,
      lastSeq: seq,
      updatedAt: now,
    },
    transaction: reversalTx,
  };
}

export function buildPublicSnapshot(
  room: RoomState,
  connectionMap: Record<string, ConnectionState> = {}
): PublicRoomSnapshot {
  return {
    schemaVersion: room.schemaVersion,
    roomId: room.roomId,
    shortCode: room.shortCode,
    name: room.name,
    leaderPlayerId: room.leaderPlayerId,
    status: room.status,
    settings: room.settings,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      cardColor: p.cardColor,
      cardVisualId: p.cardVisualId,
      balance: p.balance,
      status: p.status,
      keyFingerprint: p.keyFingerprint,
      createdAt: p.createdAt,
      lastSeenAt: p.lastSeenAt,
    })),
    transactions: room.transactions,
    paymentRequests: room.paymentRequests,
    creditRequests: room.creditRequests,
    stateVersion: room.stateVersion,
    lastSeq: room.lastSeq,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    connectionMap,
  };
}

export function verifyLedgerIntegrity(room: RoomState): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  let expectedSeq = 0;
  const seenIds = new Set<string>();
  const reversedTargets = new Set<string>();

  for (const tx of room.transactions) {
    expectedSeq += 1;
    if (tx.seq !== expectedSeq) {
      errors.push(`Sequência inconsistente na transação ${tx.id}: esperado ${expectedSeq}, obtido ${tx.seq}`);
    }
    if (seenIds.has(tx.id)) {
      errors.push(`ID duplicado no histórico: ${tx.id}`);
    }
    seenIds.add(tx.id);

    if (!isValidPositiveInteger(tx.amount)) {
      errors.push(`Valor inválido na transação ${tx.id}: ${tx.amount}`);
    }

    if (tx.type === 'REVERSAL') {
      if (!tx.reversalOfTxId) {
        errors.push(`Estorno ${tx.id} sem vínculo reversalOfTxId`);
      } else if (reversedTargets.has(tx.reversalOfTxId)) {
        errors.push(`Estorno duplicado para ${tx.reversalOfTxId}`);
      } else {
        reversedTargets.add(tx.reversalOfTxId);
      }
    }
  }

  // Recompute balances from initialBalance + active ledger entries
  const computed = new Map<string, number>();
  for (const p of room.players) {
    computed.set(p.id, room.settings.initialBalance);
  }
  for (const tx of room.transactions) {
    if (tx.fromId !== BANK_ACTOR_ID && computed.has(tx.fromId)) {
      computed.set(tx.fromId, computed.get(tx.fromId)! - tx.amount);
    }
    if (tx.toId !== BANK_ACTOR_ID && computed.has(tx.toId)) {
      computed.set(tx.toId, computed.get(tx.toId)! + tx.amount);
    }
  }
  for (const p of room.players) {
    if (p.balance !== computed.get(p.id)) {
      errors.push(
        `Saldo divergente para ${p.name}: armazenado=${p.balance}, recalculado=${computed.get(p.id)}`
      );
    }
  }

  return { valid: errors.length === 0, errors };
}
