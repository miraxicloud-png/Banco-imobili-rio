import { Crown, Play, Settings, UserPlus, Users, CreditCard } from 'lucide-react';
import { CARD_THEMES } from '../../domain/constants';
import { formatMoney } from '../../domain/money';
import type { ConnectionState, PublicRoomSnapshot } from '../../domain/types';
import { getRoomStatusLabel } from '../../utils/format';
import { ConnectionBadge } from '../components/ConnectionBadge';

interface LobbyScreenProps {
  snapshot: PublicRoomSnapshot;
  currentPlayerId: string;
  isLeader: boolean;
  connections: Record<string, ConnectionState>;
  onAddPlayer: () => void;
  onStartMatch: () => Promise<void>;
  onOpenPOS: () => void;
  onOpenRoomSettings: () => void;
}

export function LobbyScreen({
  snapshot,
  currentPlayerId,
  isLeader,
  connections,
  onAddPlayer,
  onStartMatch,
  onOpenPOS,
  onOpenRoomSettings,
}: LobbyScreenProps) {
  const activePlayers = snapshot.players.filter((p) => p.status === 'active');

  return (
    <div className="space-y-5 animate-enter">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono-num text-xs font-semibold text-[var(--accent)]">
              SALA {snapshot.shortCode}
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight">{snapshot.name}</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Estado: <strong>{getRoomStatusLabel(snapshot.status)}</strong> · Saldo inicial:{' '}
              <span className="font-mono-num">
                {formatMoney(snapshot.settings.initialBalance, snapshot.settings.currencySymbol)}
              </span>
            </p>
          </div>
          {isLeader && (
            <button
              type="button"
              onClick={onOpenRoomSettings}
              aria-label="Configurações da partida"
              className="flex size-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] cursor-pointer"
            >
              <Settings className="size-4" />
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {isLeader && (
            <button
              type="button"
              onClick={onAddPlayer}
              disabled={activePlayers.length >= snapshot.settings.maxPlayers}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-ink)] cursor-pointer disabled:opacity-50"
            >
              <UserPlus className="size-4" />
              <span>Adicionar jogador (QR)</span>
            </button>
          )}

          {isLeader && snapshot.status === 'lobby' ? (
            <button
              type="button"
              onClick={() => void onStartMatch()}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-sm font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              <Play className="size-4 text-[var(--accent)]" />
              <span>Iniciar partida</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPOS}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-sm font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              <CreditCard className="size-4 text-[var(--accent)]" />
              <span>Abrir Maquininha</span>
            </button>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <Users className="size-4" />
            <span>
              Jogadores na mesa ({activePlayers.length}/{snapshot.settings.maxPlayers})
            </span>
          </h2>
        </div>

        <div className="space-y-2.5">
          {activePlayers.map((player) => {
            const theme = CARD_THEMES[player.cardColor] ?? CARD_THEMES.obsidian;
            const connState: ConnectionState =
              player.id === snapshot.leaderPlayerId
                ? 'connected'
                : connections[player.id] ?? snapshot.connectionMap[player.id] ?? 'disconnected';
            const isSelf = player.id === currentPlayerId;

            return (
              <div
                key={player.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/15 font-mono-num text-xs font-bold text-white"
                    style={{ background: theme.gradient }}
                  >
                    {player.cardVisualId.slice(-2)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {player.name}
                      </p>
                      {isSelf && (
                        <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                          VOCÊ
                        </span>
                      )}
                      {player.role === 'leader' && (
                        <Crown className="size-3.5 text-amber-400 shrink-0" aria-label="Líder" />
                      )}
                    </div>
                    <p className="font-mono-num text-xs text-[var(--text-secondary)]">
                      {formatMoney(player.balance, snapshot.settings.currencySymbol)} · ••••{' '}
                      {player.cardVisualId}
                    </p>
                  </div>
                </div>
                <ConnectionBadge state={connState} compact />
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
