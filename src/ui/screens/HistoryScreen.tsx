import { useMemo, useState } from 'react';
import { RotateCcw, Receipt } from 'lucide-react';
import { formatMoney } from '../../domain/money';
import type { PublicRoomSnapshot, Transaction } from '../../domain/types';
import { formatDateTime, getTransactionTypeLabel } from '../../utils/format';
import { AlertDialog } from '../components/AlertDialog';

interface HistoryScreenProps {
  snapshot: PublicRoomSnapshot;
  playerId: string;
  isLeader: boolean;
  onOpenReceipt: (tx: Transaction) => void;
  onReverseTransaction: (transactionId: string) => Promise<void>;
}

export function HistoryScreen({
  snapshot,
  playerId,
  isLeader,
  onOpenReceipt,
  onReverseTransaction,
}: HistoryScreenProps) {
  const [filter, setFilter] = useState<'all' | 'mine' | 'reversals'>('all');
  const [reverseTarget, setReverseTarget] = useState<Transaction | null>(null);
  const [reversing, setReversing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const list = [...snapshot.transactions].reverse();
    if (filter === 'mine') {
      return list.filter((t) => t.fromId === playerId || t.toId === playerId);
    }
    if (filter === 'reversals') {
      return list.filter((t) => t.type === 'REVERSAL' || t.status === 'REVERSED');
    }
    return list;
  }, [snapshot.transactions, filter, playerId]);

  const handleConfirmReverse = async () => {
    if (!reverseTarget) return;
    setError(null);
    setReversing(true);
    try {
      await onReverseTransaction(reverseTarget.id);
      setReverseTarget(null);
    } catch (err) {
      setReverseTarget(null);
      setError(err instanceof Error ? err.message : 'Não foi possível estornar.');
    } finally {
      setReversing(false);
    }
  };

  return (
    <div className="space-y-4 animate-enter">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Histórico imutável</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Todas as transações ficam registradas permanentemente. Toque em um item para ver o
          comprovante.
        </p>
      </div>

      <div className="flex gap-2">
        {(
          [
            { id: 'all', label: `Todas (${snapshot.transactions.length})` },
            { id: 'mine', label: 'Minhas' },
            { id: 'reversals', label: 'Estornos' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold cursor-pointer ${
              filter === tab.id
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-tertiary)] flex flex-col items-center gap-2">
          <Receipt className="size-6 opacity-60" />
          <span>Nenhuma transação encontrada neste filtro.</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((tx) => {
            const isCreditToMe = tx.toId === playerId;
            const isDebitFromMe = tx.fromId === playerId;
            const canReverse =
              isLeader &&
              snapshot.status !== 'ended' &&
              tx.type !== 'REVERSAL' &&
              tx.status === 'CONFIRMED' &&
              !tx.reversedByTxId;

            return (
              <article
                key={tx.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2"
              >
                <button
                  type="button"
                  onClick={() => onOpenReceipt(tx)}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          {getTransactionTypeLabel(tx.type)}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            tx.status === 'REVERSED'
                              ? 'bg-[var(--amber-soft)] text-[var(--amber)]'
                              : tx.type === 'REVERSAL'
                                ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          }`}
                        >
                          {tx.status === 'REVERSED' ? 'ESTORNADA' : 'CONFIRMADA'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)] truncate">
                        {tx.fromName} → {tx.toName}
                      </p>
                      <p className="text-[11px] text-[var(--text-tertiary)] truncate">
                        {tx.description}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono-num text-sm font-bold ${
                          isCreditToMe
                            ? 'text-[var(--accent)]'
                            : isDebitFromMe
                              ? 'text-[var(--danger)]'
                              : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {isCreditToMe ? '+' : isDebitFromMe ? '-' : ''}
                        {formatMoney(tx.amount, snapshot.settings.currencySymbol)}
                      </p>
                      <p className="font-mono-num text-[10px] text-[var(--text-tertiary)]">
                        #{tx.seq} · {tx.id}
                      </p>
                    </div>
                  </div>
                </button>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-tertiary)]">
                  <span>{formatDateTime(tx.createdAt)}</span>
                  <div className="flex items-center gap-2">
                    {tx.reversalOfTxId && (
                      <span className="font-mono-num text-[var(--amber)]">
                        Ref: {tx.reversalOfTxId}
                      </span>
                    )}
                    {canReverse && (
                      <button
                        type="button"
                        onClick={() => setReverseTarget(tx)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--amber)] cursor-pointer"
                      >
                        <RotateCcw className="size-3" />
                        <span>Estornar</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AlertDialog
        open={reverseTarget !== null}
        title="Estornar transação?"
        description={
          reverseTarget
            ? `O registro original (${reverseTarget.id}) não será apagado. Será criada uma nova operação de estorno de ${formatMoney(reverseTarget.amount, snapshot.settings.currencySymbol)} devolvendo o valor de ${reverseTarget.toName} para ${reverseTarget.fromName}.`
            : ''
        }
        confirmLabel="Confirmar estorno"
        tone="danger"
        loading={reversing}
        onConfirm={() => void handleConfirmReverse()}
        onCancel={() => setReverseTarget(null)}
      />
    </div>
  );
}
