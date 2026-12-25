import { useState } from 'react';
import { Check, Clock, HandCoins, X } from 'lucide-react';
import { formatMoney } from '../../domain/money';
import type { PublicRoomSnapshot } from '../../domain/types';
import { formatDateTime } from '../../utils/format';

interface RequestsScreenProps {
  snapshot: PublicRoomSnapshot;
  playerId: string;
  isLeader: boolean;
  onResolvePaymentRequest: (
    paymentRequestId: string,
    decision: 'ACCEPTED' | 'REJECTED' | 'CANCELLED'
  ) => Promise<void>;
  onResolveCreditRequest: (
    creditRequestId: string,
    decision: 'APPROVED' | 'REJECTED'
  ) => Promise<void>;
}

export function RequestsScreen({
  snapshot,
  playerId,
  isLeader,
  onResolvePaymentRequest,
  onResolveCreditRequest,
}: RequestsScreenProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const playerName = (id: string) =>
    snapshot.players.find((p) => p.id === id)?.name ?? 'Jogador';

  const incomingCharges = snapshot.paymentRequests.filter(
    (r) => r.toPlayerId === playerId && r.status === 'PENDING'
  );
  const outgoingCharges = snapshot.paymentRequests.filter(
    (r) => r.fromPlayerId === playerId && r.status === 'PENDING'
  );
  const pendingCredits = snapshot.creditRequests.filter(
    (r) => r.status === 'PENDING' && (isLeader || r.playerId === playerId)
  );
  const recentResolved = [
    ...snapshot.paymentRequests
      .filter((r) => r.status !== 'PENDING' && (r.fromPlayerId === playerId || r.toPlayerId === playerId))
      .map((r) => ({
        id: r.id,
        title: `${playerName(r.fromPlayerId)} cobrou ${playerName(r.toPlayerId)}`,
        subtitle: r.description,
        amount: r.amount,
        status: r.status,
        ts: r.resolvedAt ?? r.createdAt,
      })),
    ...snapshot.creditRequests
      .filter((r) => r.status !== 'PENDING' && (isLeader || r.playerId === playerId))
      .map((r) => ({
        id: r.id,
        title: `Crédito do Banco · ${playerName(r.playerId)}`,
        subtitle: r.reason,
        amount: r.amount,
        status: r.status,
        ts: r.resolvedAt ?? r.createdAt,
      })),
  ].sort((a, b) => b.ts - a.ts);

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setError(null);
    setBusyId(id);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar solicitação.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 animate-enter">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Solicitações</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Cobranças entre jogadores e autorizações de crédito do banco.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* Incoming Payment Requests */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Cobranças recebidas ({incomingCharges.length})
        </h2>

        {incomingCharges.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--text-secondary)]">
            Nenhuma cobrança aguardando seu pagamento.
          </div>
        ) : (
          incomingCharges.map((req) => (
            <div
              key={req.id}
              className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-surface)] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold">
                    {playerName(req.fromPlayerId)} está cobrando você
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{req.description}</p>
                </div>
                <span className="font-mono-num text-base font-bold text-[var(--danger)]">
                  {formatMoney(req.amount, snapshot.settings.currencySymbol)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyId === req.id}
                  onClick={() =>
                    void runAction(req.id, () => onResolvePaymentRequest(req.id, 'REJECTED'))
                  }
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] text-xs font-semibold text-[var(--danger)] cursor-pointer disabled:opacity-50"
                >
                  <X className="size-4" />
                  <span>Recusar</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === req.id}
                  onClick={() =>
                    void runAction(req.id, () => onResolvePaymentRequest(req.id, 'ACCEPTED'))
                  }
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] text-xs font-bold text-[var(--accent-ink)] cursor-pointer disabled:opacity-50"
                >
                  <Check className="size-4" />
                  <span>Pagar agora</span>
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      {/* Bank Credit Requests */}
      {pendingCredits.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Créditos do Banco pendentes ({pendingCredits.length})
          </h2>
          {pendingCredits.map((req) => (
            <div
              key={req.id}
              className="rounded-2xl border border-[var(--amber)]/35 bg-[var(--bg-surface)] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold">{playerName(req.playerId)}</p>
                  <p className="text-xs text-[var(--text-secondary)]">{req.reason}</p>
                </div>
                <span className="font-mono-num text-base font-bold text-[var(--accent)]">
                  +{formatMoney(req.amount, snapshot.settings.currencySymbol)}
                </span>
              </div>
              {isLeader ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() =>
                      void runAction(req.id, () => onResolveCreditRequest(req.id, 'REJECTED'))
                    }
                    className="min-h-[40px] rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] text-xs font-semibold text-[var(--danger)] cursor-pointer"
                  >
                    Recusar
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() =>
                      void runAction(req.id, () => onResolveCreditRequest(req.id, 'APPROVED'))
                    }
                    className="min-h-[40px] rounded-xl bg-[var(--accent)] text-xs font-bold text-[var(--accent-ink)] cursor-pointer"
                  >
                    Autorizar
                  </button>
                </div>
              ) : (
                <p className="inline-flex items-center gap-1.5 text-xs text-[var(--amber)]">
                  <Clock className="size-3.5" />
                  <span>Aguardando autorização do líder...</span>
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Outgoing Payment Requests */}
      {outgoingCharges.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Cobranças enviadas ({outgoingCharges.length})
          </h2>
          {outgoingCharges.map((req) => (
            <div
              key={req.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
            >
              <div>
                <p className="text-sm font-semibold">
                  Para {playerName(req.toPlayerId)} ·{' '}
                  <span className="font-mono-num">
                    {formatMoney(req.amount, snapshot.settings.currencySymbol)}
                  </span>
                </p>
                <p className="text-xs text-[var(--text-secondary)]">{req.description}</p>
              </div>
              <button
                type="button"
                disabled={busyId === req.id}
                onClick={() =>
                  void runAction(req.id, () => onResolvePaymentRequest(req.id, 'CANCELLED'))
                }
                className="min-h-[36px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Recent Resolved */}
      {recentResolved.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Recentes
          </h2>
          <div className="space-y-2">
            {recentResolved.slice(0, 12).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold truncate">{item.title}</p>
                  <p className="text-[var(--text-tertiary)] truncate">
                    {item.subtitle} · {formatDateTime(item.ts)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono-num font-bold">
                    {formatMoney(item.amount, snapshot.settings.currencySymbol)}
                  </p>
                  <p className="text-[10px] uppercase text-[var(--text-secondary)]">
                    {item.status}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {incomingCharges.length === 0 &&
        outgoingCharges.length === 0 &&
        pendingCredits.length === 0 &&
        recentResolved.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-tertiary)] flex flex-col items-center gap-2">
            <HandCoins className="size-6 opacity-60" />
            <span>Nenhuma solicitação registrada nesta partida ainda.</span>
          </div>
        )}
    </div>
  );
}
