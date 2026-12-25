import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, RotateCcw, X } from 'lucide-react';
import { formatMoney } from '../../domain/money';
import type { CurrencySymbol, Transaction } from '../../domain/types';
import {
  formatDateTime,
  formatReceiptText,
  getTransactionTypeLabel,
} from '../../utils/format';

interface ReceiptModalProps {
  transaction: Transaction | null;
  roomName: string;
  shortCode: string;
  currencySymbol: CurrencySymbol;
  onClose: () => void;
}

export function ReceiptModal({
  transaction,
  roomName,
  shortCode,
  currencySymbol,
  onClose,
}: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [transaction, onClose]);

  if (!transaction) return null;

  const receiptText = formatReceiptText(transaction, roomName, shortCode, currencySymbol);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div className="w-full max-w-md rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden shadow-2xl animate-enter">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            {transaction.status === 'REVERSED' ? (
              <RotateCcw className="size-5 text-[var(--amber)]" />
            ) : (
              <CheckCircle2 className="size-5 text-[var(--accent)]" />
            )}
            <h2 id="receipt-title" className="text-base font-bold">
              Comprovante Digital
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar comprovante"
            className="flex size-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              {getTransactionTypeLabel(transaction.type)}
            </p>
            <p className="mt-1 font-mono-num text-3xl font-bold text-[var(--text-primary)]">
              {formatMoney(transaction.amount, currencySymbol)}
            </p>
            <span
              className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                transaction.status === 'REVERSED'
                  ? 'bg-[var(--amber-soft)] text-[var(--amber)]'
                  : 'bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              {transaction.status === 'REVERSED' ? 'Estornada' : 'Confirmada'}
            </span>
          </div>

          <dl className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-tertiary)]">Remetente</dt>
              <dd className="font-semibold text-right">{transaction.fromName}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-tertiary)]">Destinatário</dt>
              <dd className="font-semibold text-right">{transaction.toName}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-tertiary)]">Descrição</dt>
              <dd className="font-medium text-right">{transaction.description}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-tertiary)]">Data e hora</dt>
              <dd className="font-mono-num text-right">{formatDateTime(transaction.createdAt)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-tertiary)]">ID da transação</dt>
              <dd className="font-mono-num font-semibold text-right">{transaction.id}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-tertiary)]">Sequência</dt>
              <dd className="font-mono-num text-right">#{transaction.seq}</dd>
            </div>
            {transaction.reversalOfTxId && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-tertiary)]">Estorno de</dt>
                <dd className="font-mono-num text-[var(--amber)] text-right">
                  {transaction.reversalOfTxId}
                </dd>
              </div>
            )}
            {transaction.reversedByTxId && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-tertiary)]">Estornada por</dt>
                <dd className="font-mono-num text-[var(--amber)] text-right">
                  {transaction.reversedByTxId}
                </dd>
              </div>
            )}
          </dl>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="size-4 text-[var(--accent)]" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  <span>Copiar texto</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-[var(--accent)] text-xs font-bold text-[var(--accent-ink)] cursor-pointer"
            >
              Concluir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
