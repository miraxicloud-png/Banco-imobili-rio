import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildPublicSnapshot,
  createPaymentRequest,
  createRoom,
  executeBankPayment,
  executeTransfer,
  removePlayerFromRoom,
  requestOrExecuteBankCredit,
  resolveBankCreditRequest,
  resolvePaymentRequest,
  reverseTransaction,
  updatePlayerCardColor,
  updateRoomSettings,
  updateRoomStatus,
} from '../domain/ledger';
import type {
  AppPreferences,
  CardColorId,
  ClientRoomMembership,
  ConnectionState,
  DeviceIdentity,
  PublicRoomSnapshot,
  RoomSettings,
  RoomState,
  RoomStatus,
  Transaction,
} from '../domain/types';
import { ClientSessionPeer, LeaderSessionHost } from '../net/webrtcManager';
import { exportRoomBackup, parseAndValidateRoomBackup } from '../storage/backup';
import {
  DEFAULT_PREFERENCES,
  deleteClientMembership,
  getAppPreferences,
  getOrCreateDeviceIdentity,
  listClientMemberships,
  saveAppPreferences,
  saveClientMembership,
  saveDeviceIdentity,
} from '../storage/clientStore';
import {
  deleteLeaderRoom,
  getLeaderRoom,
  listLeaderRooms,
  saveLeaderRoom,
} from '../storage/leaderStore';
import { triggerFeedback } from '../utils/feedback';
import { AppShell, type ActiveTab } from './components/AppShell';
import { BackupScreen } from './screens/BackupScreen';
import { CardScreen } from './screens/CardScreen';
import { ConnectPeerScreen } from './screens/ConnectPeerScreen';
import { CreateRoomScreen } from './screens/CreateRoomScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { HomeScreen } from './screens/HomeScreen';
import { JoinRoomScreen } from './screens/JoinRoomScreen';
import { LeaderPanelScreen } from './screens/LeaderPanelScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { MyRoomsScreen } from './screens/MyRoomsScreen';
import { POSTerminalScreen, type POSOperationMode } from './screens/POSTerminalScreen';
import { ReceiptModal } from './screens/ReceiptModal';
import { RequestsScreen } from './screens/RequestsScreen';
import { RoomSettingsScreen } from './screens/RoomSettingsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TransferScreen } from './screens/TransferScreen';

type ScreenView =
  | { kind: 'home' }
  | { kind: 'create_room' }
  | { kind: 'join_room' }
  | { kind: 'my_rooms' }
  | { kind: 'backup' }
  | { kind: 'settings' }
  | { kind: 'room_tab'; tab: ActiveTab }
  | { kind: 'room_settings' }
  | { kind: 'connect_peer'; mode: 'join' | 'reconnect' | 'recover'; targetPlayerId?: string }
  | { kind: 'transfer'; mode: POSOperationMode };

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function App() {
  const [identity, setIdentity] = useState<DeviceIdentity | null>(null);
  const [preferences, setPreferences] = useState<AppPreferences>(DEFAULT_PREFERENCES);
  const [leaderRooms, setLeaderRooms] = useState<RoomState[]>([]);
  const [clientMemberships, setClientMemberships] = useState<ClientRoomMembership[]>([]);
  const [screen, setScreen] = useState<ScreenView>({ kind: 'home' });
  const [prevScreenBeforeSettings, setPrevScreenBeforeSettings] = useState<ScreenView>({
    kind: 'home',
  });

  // Active session state
  const [sessionRole, setSessionRole] = useState<'leader' | 'client' | null>(null);
  const [activeLeaderRoom, setActiveLeaderRoom] = useState<RoomState | null>(null);
  const [leaderConnections, setLeaderConnections] = useState<Record<string, ConnectionState>>({});
  const [inviteState, setInviteState] = useState<ConnectionState>('awaiting_connection');
  const [inviteError, setInviteError] = useState<string | undefined>(undefined);

  const [activeClientSnapshot, setActiveClientSnapshot] = useState<PublicRoomSnapshot | null>(null);
  const [activeClientPlayerId, setActiveClientPlayerId] = useState<string | null>(null);
  const [clientConnectionState, setClientConnectionState] =
    useState<ConnectionState>('awaiting_connection');
  const [clientStatusMsg, setClientStatusMsg] = useState<string | undefined>(undefined);

  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isBrowserOffline, setIsBrowserOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const leaderHostRef = useRef<LeaderSessionHost | null>(null);
  const clientPeerRef = useRef<ClientSessionPeer | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3500);
  }, []);

  const feedbackOpts = useMemo(
    () => ({
      soundEnabled: preferences.soundEnabled,
      hapticsEnabled: preferences.hapticsEnabled,
    }),
    [preferences.soundEnabled, preferences.hapticsEnabled]
  );

  // Resolve Dark vs Light theme
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isDark =
    preferences.theme === 'dark' || (preferences.theme === 'system' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.remove('theme-light');
    else root.classList.add('theme-light');
  }, [isDark]);

  // Initial load from IndexedDB
  const reloadStoredLists = useCallback(async () => {
    const [rooms, memberships] = await Promise.all([
      listLeaderRooms(),
      listClientMemberships(),
    ]);
    setLeaderRooms(rooms);
    setClientMemberships(memberships);
  }, []);

  useEffect(() => {
    void (async () => {
      const [id, prefs] = await Promise.all([
        getOrCreateDeviceIdentity(),
        getAppPreferences(),
      ]);
      setIdentity(id);
      setPreferences(prefs);
      await reloadStoredLists();
    })();
  }, [reloadStoredLists]);

  useEffect(() => {
    const onOnline = () => setIsBrowserOffline(false);
    const onOffline = () => setIsBrowserOffline(true);
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, []);

  useEffect(() => {
    return () => {
      leaderHostRef.current?.destroy();
      clientPeerRef.current?.destroy();
    };
  }, []);

  const closeActiveConnections = useCallback(() => {
    leaderHostRef.current?.destroy();
    leaderHostRef.current = null;
    clientPeerRef.current?.destroy();
    clientPeerRef.current = null;
    setSessionRole(null);
    setActiveLeaderRoom(null);
    setActiveClientSnapshot(null);
    setActiveClientPlayerId(null);
    setClientConnectionState('awaiting_connection');
  }, []);

  const openLeaderRoomSession = useCallback(
    (room: RoomState, initialTab: ActiveTab = 'lobby') => {
      closeActiveConnections();
      const host = new LeaderSessionHost(room, {
        onRoomUpdated: (updatedRoom, note) => {
          setActiveLeaderRoom(updatedRoom);
          setLeaderRooms((prev) => {
            const others = prev.filter((r) => r.roomId !== updatedRoom.roomId);
            return [updatedRoom, ...others].sort((a, b) => b.updatedAt - a.updatedAt);
          });
          if (note) {
            showToast(note);
            triggerFeedback('notify', feedbackOpts);
          }
        },
        onConnectionsChanged: (conns) => {
          setLeaderConnections(conns);
        },
        onInviteStateChanged: (_inviteId, state, err) => {
          setInviteState(state);
          setInviteError(err);
          if (state === 'connected') {
            triggerFeedback('success', feedbackOpts);
          } else if (state === 'failed') {
            triggerFeedback('error', feedbackOpts);
          }
        },
      });
      leaderHostRef.current = host;
      setSessionRole('leader');
      setActiveLeaderRoom(room);
      setLeaderConnections(host.getConnectionMap());
      setScreen({ kind: 'room_tab', tab: initialTab });
    },
    [closeActiveConnections, feedbackOpts, showToast]
  );

  const ensureClientPeer = useCallback(() => {
    if (clientPeerRef.current) return clientPeerRef.current;
    const peer = new ClientSessionPeer({
      onStateChanged: (state, message) => {
        setClientConnectionState(state);
        setClientStatusMsg(message);
      },
      onAuthenticated: (playerId, snapshot) => {
        setSessionRole('client');
        setActiveClientPlayerId(playerId);
        setActiveClientSnapshot(snapshot);
        setClientConnectionState('connected');
        triggerFeedback('success', feedbackOpts);

        const me = snapshot.players.find((p) => p.id === playerId);
        const leader = snapshot.players.find((p) => p.id === snapshot.leaderPlayerId);
        if (me) {
          const membership: ClientRoomMembership = {
            roomId: snapshot.roomId,
            shortCode: snapshot.shortCode,
            roomName: snapshot.name,
            playerId,
            playerName: me.name,
            leaderName: leader?.name ?? 'Líder',
            joinedAt: Date.now(),
            lastSyncedAt: Date.now(),
            lastSnapshot: snapshot,
          };
          void saveClientMembership(membership).then(() => reloadStoredLists());
        }
        setScreen({ kind: 'room_tab', tab: 'pos' });
        showToast('Conectado à partida!');
      },
      onSnapshot: (snapshot, eventNote) => {
        setActiveClientSnapshot(snapshot);
        if (eventNote) {
          showToast(eventNote);
          triggerFeedback('notify', feedbackOpts);
        }
        const meId = snapshot.players.find((p) => p.keyFingerprint === identity?.keyFingerprint)?.id;
        if (meId) {
          const me = snapshot.players.find((p) => p.id === meId);
          const leader = snapshot.players.find((p) => p.id === snapshot.leaderPlayerId);
          if (me) {
            void saveClientMembership({
              roomId: snapshot.roomId,
              shortCode: snapshot.shortCode,
              roomName: snapshot.name,
              playerId: me.id,
              playerName: me.name,
              leaderName: leader?.name ?? 'Líder',
              joinedAt: me.createdAt,
              lastSyncedAt: Date.now(),
              lastSnapshot: snapshot,
            });
          }
        }
      },
      onAuthError: (_code, message) => {
        triggerFeedback('error', feedbackOpts);
        setClientStatusMsg(message);
        showToast(message);
      },
    });
    clientPeerRef.current = peer;
    return peer;
  }, [feedbackOpts, identity?.keyFingerprint, reloadStoredLists, showToast]);

  const executeLeaderMutation = useCallback(
    async (
      mutator: (room: RoomState) => { room: RoomState; tx?: Transaction; note?: string }
    ): Promise<Transaction | undefined> => {
      const host = leaderHostRef.current;
      const current = host?.getRoom() ?? activeLeaderRoom;
      if (!current) throw new Error('Nenhuma sala ativa.');
      const { room: nextRoom, tx, note } = mutator(current);
      await saveLeaderRoom(nextRoom);
      if (host) {
        host.setRoomDirect(nextRoom, note);
      } else {
        setActiveLeaderRoom(nextRoom);
      }
      await reloadStoredLists();
      return tx;
    },
    [activeLeaderRoom, reloadStoredLists]
  );

  // Derived active room snapshot & current player
  const currentSnapshot: PublicRoomSnapshot | null = useMemo(() => {
    if (sessionRole === 'leader' && activeLeaderRoom) {
      return buildPublicSnapshot(activeLeaderRoom, leaderConnections);
    }
    if (sessionRole === 'client' && activeClientSnapshot) {
      return activeClientSnapshot;
    }
    return null;
  }, [sessionRole, activeLeaderRoom, leaderConnections, activeClientSnapshot]);

  const currentPlayerId: string | null = useMemo(() => {
    if (sessionRole === 'leader' && activeLeaderRoom) return activeLeaderRoom.leaderPlayerId;
    if (sessionRole === 'client') return activeClientPlayerId;
    return null;
  }, [sessionRole, activeLeaderRoom, activeClientPlayerId]);

  const currentConnectionState: ConnectionState = useMemo(() => {
    if (sessionRole === 'leader') return 'connected';
    return clientConnectionState;
  }, [sessionRole, clientConnectionState]);

  const pendingRequestsCount = useMemo(() => {
    if (!currentSnapshot || !currentPlayerId) return 0;
    const incoming = currentSnapshot.paymentRequests.filter(
      (r) => r.status === 'PENDING' && r.toPlayerId === currentPlayerId
    ).length;
    const credits =
      sessionRole === 'leader'
        ? currentSnapshot.creditRequests.filter((r) => r.status === 'PENDING').length
        : 0;
    return incoming + credits;
  }, [currentSnapshot, currentPlayerId, sessionRole]);

  const inRoomScreen =
    screen.kind === 'room_tab' ||
    screen.kind === 'room_settings' ||
    screen.kind === 'connect_peer' ||
    screen.kind === 'transfer';

  const handleUpdatePreferences = async (next: AppPreferences) => {
    setPreferences(next);
    await saveAppPreferences(next);
  };

  const handleExportRoomBackup = async (room: RoomState) => {
    const payload = await exportRoomBackup(room);
    const safeName = room.shortCode.toLowerCase();
    downloadJsonFile(`banco-digital-${safeName}.json`, payload);
    showToast('Backup JSON exportado.');
  };

  const handlePOSExecute = async (params: {
    mode: POSOperationMode;
    targetPlayerId?: string;
    amount: number;
    description: string;
    clientRequestId: string;
  }) => {
    if (!currentSnapshot || !currentPlayerId) return;

    if (sessionRole === 'leader') {
      const tx = await executeLeaderMutation((room) => {
        if (params.mode === 'transfer' || params.mode === 'rent') {
          const res = executeTransfer(room, {
            actorPlayerId: room.leaderPlayerId,
            fromPlayerId: room.leaderPlayerId,
            toPlayerId: params.targetPlayerId!,
            amount: params.amount,
            kind: params.mode === 'rent' ? 'RENT' : 'TRANSFER',
            description: params.description,
            clientRequestId: params.clientRequestId,
          });
          return { room: res.room, tx: res.transaction };
        }
        if (params.mode === 'bank_pay') {
          const res = executeBankPayment(room, {
            actorPlayerId: room.leaderPlayerId,
            playerId: room.leaderPlayerId,
            amount: params.amount,
            description: params.description,
            clientRequestId: params.clientRequestId,
          });
          return { room: res.room, tx: res.transaction };
        }
        if (params.mode === 'bank_receive') {
          const res = requestOrExecuteBankCredit(room, {
            actorPlayerId: room.leaderPlayerId,
            targetPlayerId: room.leaderPlayerId,
            amount: params.amount,
            reason: params.description,
            clientRequestId: params.clientRequestId,
          });
          return { room: res.room, tx: res.transaction };
        }
        // charge
        const res = createPaymentRequest(room, {
          actorPlayerId: room.leaderPlayerId,
          fromPlayerId: room.leaderPlayerId,
          toPlayerId: params.targetPlayerId!,
          amount: params.amount,
          kind: 'CHARGE',
          description: params.description,
          clientRequestId: params.clientRequestId,
        });
        return { room: res.room, note: 'Cobrança enviada ao jogador.' };
      });
      triggerFeedback('success', feedbackOpts);
      setScreen({ kind: 'room_tab', tab: 'pos' });
      if (tx) setReceiptTx(tx);
      return;
    }

    // Client mode via WebRTC
    const peer = clientPeerRef.current;
    if (!peer) throw new Error('Sem conexão ativa com o líder.');

    const res = await peer.sendCommand(
      params.mode === 'transfer' || params.mode === 'rent'
        ? {
            action: 'TRANSFER',
            clientRequestId: params.clientRequestId,
            toPlayerId: params.targetPlayerId!,
            amount: params.amount,
            kind: params.mode === 'rent' ? 'RENT' : 'TRANSFER',
            description: params.description,
          }
        : params.mode === 'bank_pay'
          ? {
              action: 'BANK_PAYMENT',
              clientRequestId: params.clientRequestId,
              amount: params.amount,
              description: params.description,
            }
          : params.mode === 'bank_receive'
            ? {
                action: 'BANK_CREDIT_REQUEST',
                clientRequestId: params.clientRequestId,
                amount: params.amount,
                reason: params.description,
              }
            : {
                action: 'CREATE_PAYMENT_REQUEST',
                clientRequestId: params.clientRequestId,
                toPlayerId: params.targetPlayerId!,
                amount: params.amount,
                kind: 'CHARGE',
                description: params.description,
              }
    );

    if (!res.ok) {
      triggerFeedback('error', feedbackOpts);
      throw new Error(res.message ?? 'Operação recusada pelo líder.');
    }

    triggerFeedback('success', feedbackOpts);
    setScreen({ kind: 'room_tab', tab: 'pos' });
    if (res.txId && res.snapshot) {
      const found = res.snapshot.transactions.find((t) => t.id === res.txId);
      if (found) setReceiptTx(found);
    } else if (res.message) {
      showToast(res.message);
    }
  };

  return (
    <AppShell
      inRoom={inRoomScreen && currentSnapshot !== null}
      isLeader={sessionRole === 'leader'}
      roomTitle={currentSnapshot?.name}
      roomShortCode={currentSnapshot?.shortCode}
      activeTab={screen.kind === 'room_tab' ? screen.tab : undefined}
      pendingRequestsCount={pendingRequestsCount}
      isBrowserOffline={isBrowserOffline}
      isDark={isDark}
      onToggleTheme={() =>
        void handleUpdatePreferences({
          ...preferences,
          theme: isDark ? 'light' : 'dark',
        })
      }
      onGoHome={() => {
        closeActiveConnections();
        setScreen({ kind: 'home' });
      }}
      onOpenSettings={() => {
        setPrevScreenBeforeSettings(screen);
        setScreen({ kind: 'settings' });
      }}
      onSelectTab={(tab) => setScreen({ kind: 'room_tab', tab })}
    >
      {toastMsg && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--accent)] animate-enter"
        >
          {toastMsg}
        </div>
      )}

      {screen.kind === 'home' && (
        <HomeScreen
          leaderRoomsCount={leaderRooms.length}
          joinedRoomsCount={clientMemberships.length}
          canInstallPwa={installPrompt !== null}
          onInstallPwa={() => {
            if (!installPrompt) return;
            void installPrompt.prompt().then(() => setInstallPrompt(null));
          }}
          onNavigate={(target) => setScreen({ kind: target })}
        />
      )}

      {screen.kind === 'create_room' && (
        <CreateRoomScreen
          onBack={() => setScreen({ kind: 'home' })}
          onCreate={async ({ roomName, leaderName, leaderCardColor, settings }) => {
            const devIdentity = identity ?? (await getOrCreateDeviceIdentity());
            setIdentity(devIdentity);
            const room = createRoom({
              name: roomName,
              leaderName,
              leaderCardColor,
              leaderPublicKeyJwk: devIdentity.publicKeyJwk,
              leaderKeyFingerprint: devIdentity.keyFingerprint,
              settings,
            });
            await saveLeaderRoom(room);
            await reloadStoredLists();
            triggerFeedback('success', feedbackOpts);
            openLeaderRoomSession(room, 'lobby');
          }}
        />
      )}

      {screen.kind === 'join_room' && (
        <JoinRoomScreen
          memberships={clientMemberships}
          connectionState={clientConnectionState}
          statusMessage={clientStatusMsg}
          onBack={() => {
            clientPeerRef.current?.destroy();
            clientPeerRef.current = null;
            setClientConnectionState('awaiting_connection');
            setScreen({ kind: 'home' });
          }}
          onGenerateAnswer={async ({ encodedOffer, playerName, cardColor, existingPlayerId }) => {
            const devIdentity = identity ?? (await getOrCreateDeviceIdentity());
            setIdentity(devIdentity);
            const peer = ensureClientPeer();
            return peer.acceptOfferAndCreateAnswer({
              encodedOffer,
              identity: devIdentity,
              playerName,
              cardColor,
              existingPlayerId,
            });
          }}
        />
      )}

      {screen.kind === 'my_rooms' && (
        <MyRoomsScreen
          leaderRooms={leaderRooms}
          clientMemberships={clientMemberships}
          onBack={() => setScreen({ kind: 'home' })}
          onCreateNew={() => setScreen({ kind: 'create_room' })}
          onContinueLeaderRoom={(room) => {
            void getLeaderRoom(room.roomId).then((fresh) => {
              openLeaderRoomSession(fresh ?? room, room.status === 'lobby' ? 'lobby' : 'pos');
            });
          }}
          onOpenClientMembership={(m) => {
            closeActiveConnections();
            setSessionRole('client');
            setActiveClientPlayerId(m.playerId);
            setActiveClientSnapshot(m.lastSnapshot);
            setClientConnectionState('disconnected');
            setScreen({ kind: 'room_tab', tab: 'pos' });
          }}
          onExportRoomBackup={handleExportRoomBackup}
          onDeleteLeaderRoom={async (roomId) => {
            await deleteLeaderRoom(roomId);
            await reloadStoredLists();
            showToast('Sala excluída.');
          }}
          onDeleteClientMembership={async (roomId) => {
            await deleteClientMembership(roomId);
            await reloadStoredLists();
            showToast('Histórico removido.');
          }}
        />
      )}

      {screen.kind === 'backup' && (
        <BackupScreen
          leaderRooms={leaderRooms}
          identity={identity}
          onBack={() =>
            setScreen(
              activeLeaderRoom ? { kind: 'room_tab', tab: 'leader' } : { kind: 'home' }
            )
          }
          onExportRoom={handleExportRoomBackup}
          onImportRoomJson={async (jsonText) => {
            const restored = await parseAndValidateRoomBackup(jsonText);
            await saveLeaderRoom(restored);
            await reloadStoredLists();
            triggerFeedback('success', feedbackOpts);
            return restored;
          }}
          onExportIdentity={() => {
            if (!identity) return;
            downloadJsonFile(
              `identidade-banco-${identity.keyFingerprint.toLowerCase()}.json`,
              identity
            );
            showToast('Chave criptográfica exportada.');
          }}
          onImportIdentityJson={async (jsonText) => {
            const parsed = JSON.parse(jsonText) as DeviceIdentity;
            if (!parsed?.deviceId || !parsed?.privateKeyJwk || !parsed?.publicKeyJwk) {
              throw new Error('Arquivo de identidade inválido.');
            }
            await saveDeviceIdentity(parsed);
            setIdentity(parsed);
            triggerFeedback('success', feedbackOpts);
          }}
        />
      )}

      {screen.kind === 'settings' && (
        <SettingsScreen
          preferences={preferences}
          identity={identity}
          onBack={() => setScreen(prevScreenBeforeSettings)}
          onUpdatePreferences={handleUpdatePreferences}
        />
      )}

      {screen.kind === 'room_settings' && activeLeaderRoom && (
        <RoomSettingsScreen
          room={activeLeaderRoom}
          isLeader={sessionRole === 'leader'}
          onBack={() => setScreen({ kind: 'room_tab', tab: 'leader' })}
          onSaveSettings={async (settings: RoomSettings) => {
            await executeLeaderMutation((room) => ({
              room: updateRoomSettings(room, room.leaderPlayerId, settings),
              note: 'Regras da partida atualizadas.',
            }));
          }}
          onChangeStatus={async (status: RoomStatus) => {
            await executeLeaderMutation((room) => ({
              room: updateRoomStatus(room, room.leaderPlayerId, status),
              note: `Partida ${status === 'paused' ? 'pausada' : status === 'ended' ? 'encerrada' : 'retomada'}.`,
            }));
          }}
        />
      )}

      {screen.kind === 'connect_peer' && activeLeaderRoom && leaderHostRef.current && (
        <ConnectPeerScreen
          room={activeLeaderRoom}
          initialMode={screen.mode}
          initialTargetPlayerId={screen.targetPlayerId}
          inviteState={inviteState}
          inviteError={inviteError}
          onBack={() => setScreen({ kind: 'room_tab', tab: 'lobby' })}
          onCreateInvite={async (params) => {
            setInviteError(undefined);
            return leaderHostRef.current!.createInviteOffer(params);
          }}
          onAcceptAnswer={async (encodedAnswer) => {
            await leaderHostRef.current!.acceptAnswer(encodedAnswer);
          }}
          onCancelInvite={(inviteId) => leaderHostRef.current?.cancelInvite(inviteId)}
        />
      )}

      {screen.kind === 'transfer' && currentSnapshot && currentPlayerId && (
        <TransferScreen
          snapshot={currentSnapshot}
          playerId={currentPlayerId}
          initialMode={screen.mode}
          onTapFeedback={() => triggerFeedback('tap', feedbackOpts)}
          onBack={() => setScreen({ kind: 'room_tab', tab: 'pos' })}
          onExecute={handlePOSExecute}
        />
      )}

      {screen.kind === 'room_tab' && currentSnapshot && currentPlayerId && (
        <>
          {screen.tab === 'pos' && (
            <div className="space-y-4">
              {sessionRole === 'client' && currentConnectionState !== 'connected' && (
                <div className="rounded-2xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] p-3.5 flex items-center justify-between gap-3">
                  <p className="text-xs text-[var(--amber)] font-medium">
                    Modo visualização offline (último saldo sincronizado). Reconecte ao líder para
                    transacionar.
                  </p>
                  <button
                    type="button"
                    onClick={() => setScreen({ kind: 'join_room' })}
                    className="shrink-0 min-h-[36px] rounded-xl bg-[var(--amber)] px-3 text-xs font-bold text-black cursor-pointer"
                  >
                    Reconectar
                  </button>
                </div>
              )}

              <POSTerminalScreen
                snapshot={currentSnapshot}
                playerId={currentPlayerId}
                connectionState={currentConnectionState}
                onStartOperation={(mode) => setScreen({ kind: 'transfer', mode })}
                onQuickPassGo={async () => {
                  await handlePOSExecute({
                    mode: 'bank_receive',
                    amount: currentSnapshot.settings.passGoBonus,
                    description: 'Pró-labore (Passou pelo Início)',
                    clientRequestId: crypto.randomUUID(),
                  });
                }}
                onOpenLobby={() => setScreen({ kind: 'room_tab', tab: 'lobby' })}
                onOpenHistory={() => setScreen({ kind: 'room_tab', tab: 'history' })}
              />
            </div>
          )}

          {screen.tab === 'card' && (
            <CardScreen
              snapshot={currentSnapshot}
              playerId={currentPlayerId}
              connectionState={currentConnectionState}
              onChangeCardColor={async (color: CardColorId) => {
                if (sessionRole === 'leader') {
                  await executeLeaderMutation((room) => ({
                    room: updatePlayerCardColor(room, room.leaderPlayerId, color),
                  }));
                } else if (clientPeerRef.current) {
                  await clientPeerRef.current.sendCommand({
                    action: 'UPDATE_CARD_COLOR',
                    clientRequestId: crypto.randomUUID(),
                    cardColor: color,
                  });
                }
              }}
            />
          )}

          {screen.tab === 'requests' && (
            <RequestsScreen
              snapshot={currentSnapshot}
              playerId={currentPlayerId}
              isLeader={sessionRole === 'leader'}
              onResolvePaymentRequest={async (paymentRequestId, decision) => {
                if (sessionRole === 'leader') {
                  const tx = await executeLeaderMutation((room) => {
                    const res = resolvePaymentRequest(room, {
                      actorPlayerId: room.leaderPlayerId,
                      paymentRequestId,
                      decision,
                    });
                    return { room: res.room, tx: res.transaction };
                  });
                  triggerFeedback('success', feedbackOpts);
                  if (tx) setReceiptTx(tx);
                } else if (clientPeerRef.current) {
                  const res = await clientPeerRef.current.sendCommand({
                    action: 'RESOLVE_PAYMENT_REQUEST',
                    clientRequestId: crypto.randomUUID(),
                    paymentRequestId,
                    decision,
                  });
                  if (!res.ok) throw new Error(res.message ?? 'Falha ao responder cobrança.');
                  triggerFeedback('success', feedbackOpts);
                  if (res.txId && res.snapshot) {
                    const found = res.snapshot.transactions.find((t) => t.id === res.txId);
                    if (found) setReceiptTx(found);
                  }
                }
              }}
              onResolveCreditRequest={async (creditRequestId, decision) => {
                if (sessionRole !== 'leader') return;
                const tx = await executeLeaderMutation((room) => {
                  const res = resolveBankCreditRequest(room, {
                    actorPlayerId: room.leaderPlayerId,
                    creditRequestId,
                    decision,
                  });
                  return {
                    room: res.room,
                    tx: res.transaction,
                    note:
                      decision === 'APPROVED'
                        ? 'Crédito bancário autorizado.'
                        : 'Crédito bancário recusado.',
                  };
                });
                triggerFeedback('success', feedbackOpts);
                if (tx) setReceiptTx(tx);
              }}
            />
          )}

          {screen.tab === 'history' && (
            <HistoryScreen
              snapshot={currentSnapshot}
              playerId={currentPlayerId}
              isLeader={sessionRole === 'leader'}
              onOpenReceipt={(tx) => setReceiptTx(tx)}
              onReverseTransaction={async (transactionId) => {
                const tx = await executeLeaderMutation((room) => {
                  const res = reverseTransaction(room, {
                    actorPlayerId: room.leaderPlayerId,
                    transactionId,
                  });
                  return {
                    room: res.room,
                    tx: res.transaction,
                    note: 'Estorno registrado no livro-razão.',
                  };
                });
                triggerFeedback('success', feedbackOpts);
                if (tx) setReceiptTx(tx);
              }}
            />
          )}

          {screen.tab === 'lobby' && (
            <LobbyScreen
              snapshot={currentSnapshot}
              currentPlayerId={currentPlayerId}
              isLeader={sessionRole === 'leader'}
              connections={leaderConnections}
              onAddPlayer={() => setScreen({ kind: 'connect_peer', mode: 'join' })}
              onStartMatch={async () => {
                await executeLeaderMutation((room) => ({
                  room: updateRoomStatus(room, room.leaderPlayerId, 'active'),
                  note: 'Partida iniciada!',
                }));
                setScreen({ kind: 'room_tab', tab: 'pos' });
              }}
              onOpenPOS={() => setScreen({ kind: 'room_tab', tab: 'pos' })}
              onOpenRoomSettings={() => setScreen({ kind: 'room_settings' })}
            />
          )}

          {screen.tab === 'leader' && sessionRole === 'leader' && activeLeaderRoom && (
            <LeaderPanelScreen
              room={activeLeaderRoom}
              connections={leaderConnections}
              onOpenConnectPeer={(mode, targetPlayerId) =>
                setScreen({ kind: 'connect_peer', mode, targetPlayerId })
              }
              onResolveCreditRequest={async (creditRequestId, decision) => {
                const tx = await executeLeaderMutation((room) => {
                  const res = resolveBankCreditRequest(room, {
                    actorPlayerId: room.leaderPlayerId,
                    creditRequestId,
                    decision,
                  });
                  return {
                    room: res.room,
                    tx: res.transaction,
                    note:
                      decision === 'APPROVED'
                        ? 'Crédito autorizado.'
                        : 'Solicitação recusada.',
                  };
                });
                triggerFeedback('success', feedbackOpts);
                if (tx) setReceiptTx(tx);
              }}
              onRemovePlayer={async (playerId) => {
                await executeLeaderMutation((room) => ({
                  room: removePlayerFromRoom(room, room.leaderPlayerId, playerId),
                  note: 'Jogador removido da sala.',
                }));
              }}
              onOpenRoomSettings={() => setScreen({ kind: 'room_settings' })}
              onOpenBackup={() => setScreen({ kind: 'backup' })}
            />
          )}
        </>
      )}

      <ReceiptModal
        transaction={receiptTx}
        roomName={currentSnapshot?.name ?? ''}
        shortCode={currentSnapshot?.shortCode ?? ''}
        currencySymbol={currentSnapshot?.settings.currencySymbol ?? 'R$'}
        onClose={() => setReceiptTx(null)}
      />
    </AppShell>
  );
}
