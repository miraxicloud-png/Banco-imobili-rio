import { useState } from 'react';
import {
  Check,
  Crown,
  HardDriveDownload,
  KeyRound,
  RefreshCw,
  Settings,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { formatMoney } from '../../domain/money';
import type { ConnectionState, RoomState } from '../../domain/types';
import { AlertDialog } from '../components/AlertDialog';
import { ConnectionBadge } from '../components/ConnectionBadge';

interface LeaderPanelScreenProps {
  room: RoomState;
  connections: Record<string, ConnectionState>;
  onOpenConnectPeer: (mode: 'join' | 'reconnect' | 'recover', playerId?: string) => void;
  onResolveCreditRequest: (creditRequestId: string, decision: 'APPROVED' | 'REJECTED') => Promise<void>;
  onRemovePlayer: (playerId: string) => Promise<void>;
  onOpenRoomSettings: () => void;
  onOpenBackup: () => void;
}

export function LeaderPanelScreen({
  room,
  connections,
  onOpenConnectPeer,
  onResolveCreditRequest,
  onRemovePlayer,
  onOpenRoomSettings,
  onOpenBackup,
}: LeaderPanelScreenProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);

  const pendingCredits = room.creditRequests.filter((r) => r.status === 'PENDING');
  const activePlayers = room.players.filter((p) => p.status === 'active');

  return (
    <div className="space-y-5 animate-enter">
      {/* Header Summary */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="size-5 text-amber-400" />
            <div>
              <h1 className="text-lg font-bold tracking-tight">Painel do Líder</h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Autoridade bancária · Versão de estado v{room.stateVersion}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenBackup}
              aria-label="Backup da sala"
              className="flex size-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] cursor-pointer"
            >
              <HardDriveDownload className="size-4" />
            </button>
            <button
              type="button"
              onClick={onOpenRoomSettings}
              aria-label="Configurações da sala"
              className="flex size-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] cursor-pointer"
            >
              <Settings className="size-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenConnectPeer('join')}
          disabled={activePlayers.length >= room.settings.maxPlayers}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-ink)] cursor-pointer disabled:opacity-50"
        >
          <UserPlus className="size-4" />
          <span>Conectar novo jogador via QR Code</span>
        </button>
      </section>

      {/* Pending Credit Authorizations */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Autorizações de crédito do Banco ({pendingCredits.length})
        </h2>

        {pendingCredits.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--text-secondary)]">
            Nenhuma solicitação de crédito aguardando sua aprovação.
          </div>
        ) : (
          <div className="space-y-2.5">
            {pendingCredits.map((req) => {
              const requester = room.players.find((p) => p.id === req.playerId);
              return (
                <div
                  key={req.id}
                  className="rounded-2xl border border-[var(--amber)]/35 bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        {requester?.name ?? 'Jogador'} pediu crédito ao Banco
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">{req.reason}</p>
                    </div>
                    <span className="font-mono-num text-base font-bold text-[var(--accent)]">
                      +{formatMoney(req.amount, room.settings.currencySymbol)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={async () => {
                        setBusyId(req.id);
                        try {
                          await onResolveCreditRequest(req.id, 'REJECTED');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] text-xs font-semibold text-[var(--danger)] cursor-pointer disabled:opacity-50"
                    >
                      <X className="size-4" />
                      <span>Recusar</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={async () => {
                        setBusyId(req.id);
                        try {
                          await onResolveCreditRequest(req.id, 'APPROVED');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] text-xs font-bold text-[var(--accent-ink)] cursor-pointer disabled:opacity-50"
                    >
                      <Check className="size-4" />
                      <span>Autorizar crédito</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Player Management & Recovery */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Jogadores e reconexão ({activePlayers.length}/{room.settings.maxPlayers})
        </h2>
        <div className="space-y-2.5">
          {activePlayers.map((player) => {
            const isLeaderPlayer = player.id === room.leaderPlayerId;
            const connState: ConnectionState = isLeaderPlayer
              ? 'connected'
              : connections[player.id] ?? 'disconnected';

            return (
              <div
                key={player.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">
                      {player.name} {isLeaderPlayer ? '(Você)' : ''}
                    </p>
                    <p className="font-mono-num text-xs text-[var(--text-secondary)]">
                      {formatMoney(player.balance, room.settings.currencySymbol)} · Chave{' '}
                      {player.keyFingerprint.slice(0, 6)}
                    </p>
                  </div>
                  <ConnectionBadge state={connState} compact />
                </div>

                {!isLeaderPlayer && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenConnectPeer('reconnect', player.id)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium cursor-pointer"
                    >
                      <RefreshCw className="size-3.5" />
                      <span>Reconectar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenConnectPeer('recover', player.id)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium cursor-pointer"
                    >
                      <KeyRound className="size-3.5 text-[var(--amber)]" />
                      <span>Recuperar celular</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemoveTarget({ id: player.id, name: player.name })}
                      aria-label={`Remover ${player.name}`}
                      className="min-h-[38px] inline-flex items-center justify-center rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-2.5 text-xs text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <AlertDialog
        open={removeTarget !== null}
        title="Remover jogador da sala?"
        description={`O jogador "${removeTarget?.name ?? ''}" perderá acesso à partida e suas solicitações pendentes serão canceladas. O histórico financeiro anterior permanece preservado.`}
        confirmLabel="Remover jogador"
        tone="danger"
        onConfirm={async () => {
          if (!removeTarget) return;
          await onRemovePlayer(removeTarget.id);
          setRemoveTarget(null);
        }}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
