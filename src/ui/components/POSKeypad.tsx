import { Delete, RotateCcw } from 'lucide-react';
import { MAX_AMOUNT } from '../../domain/constants';
import { formatMoney } from '../../domain/money';
import type { CurrencySymbol } from '../../domain/types';

interface POSKeypadProps {
  value: number;
  onChange: (next: number) => void;
  currencySymbol: CurrencySymbol;
  onTapFeedback?: () => void;
  disabled?: boolean;
}

export function POSKeypad({
  value,
  onChange,
  currencySymbol,
  onTapFeedback,
  disabled = false,
}: POSKeypadProps) {
  const appendDigit = (digit: string) => {
    if (disabled) return;
    onTapFeedback?.();
    const currentStr = value === 0 ? '' : String(value);
    const nextStr = `${currentStr}${digit}`;
    if (nextStr.length > 12) return;
    const parsed = Number.parseInt(nextStr, 10);
    if (Number.isSafeInteger(parsed) && parsed <= MAX_AMOUNT) {
      onChange(parsed);
    }
  };

  const multiplyBy = (factor: number) => {
    if (disabled) return;
    onTapFeedback?.();
    const base = value === 0 ? 1 : value;
    const next = base * factor;
    if (Number.isSafeInteger(next) && next <= MAX_AMOUNT) {
      onChange(next);
    }
  };

  const handleBackspace = () => {
    if (disabled) return;
    onTapFeedback?.();
    const str = String(value);
    if (str.length <= 1) {
      onChange(0);
    } else {
      onChange(Number.parseInt(str.slice(0, -1), 10) || 0);
    }
  };

  const handleClear = () => {
    if (disabled) return;
    onTapFeedback?.();
    onChange(0);
  };

  return (
    <div className="space-y-3">
      {/* POS OLED Screen */}
      <div className="rounded-2xl border border-[var(--oled-border)] bg-[var(--oled-bg)] px-4 py-3.5 text-right shadow-inner">
        <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-emerald-400/75">
          <span>VISOR MAQUININHA</span>
          <span>INTEIRO EXATO</span>
        </div>
        <div className="mt-1 font-mono-num text-3xl sm:text-4xl font-bold text-emerald-300 truncate">
          {formatMoney(value, currencySymbol)}
        </div>
      </div>

      {/* Quick shortcut chips for Super Banco Imobiliário amounts */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: '+100K', val: 100_000 },
          { label: '+500K', val: 500_000 },
          { label: '+1M', val: 1_000_000 },
          { label: '+2M', val: 2_000_000 },
        ].map((chip) => (
          <button
            key={chip.label}
            type="button"
            disabled={disabled}
            onClick={() => {
              onTapFeedback?.();
              const next = value + chip.val;
              if (Number.isSafeInteger(next) && next <= MAX_AMOUNT) {
                onChange(next);
              }
            }}
            className="pos-key min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold font-mono-num text-[var(--text-primary)] hover:border-[var(--accent)]/50 cursor-pointer disabled:opacity-50"
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Numeric keypad grid */}
      <div className="grid grid-cols-4 gap-2">
        {['1', '2', '3'].map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => appendDigit(d)}
            className="pos-key min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xl font-semibold font-mono-num text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer disabled:opacity-50"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={handleBackspace}
          aria-label="Apagar último dígito"
          className="pos-key min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
        >
          <Delete className="size-5" />
        </button>

        {['4', '5', '6'].map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => appendDigit(d)}
            className="pos-key min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xl font-semibold font-mono-num text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer disabled:opacity-50"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => multiplyBy(1_000)}
          title="Multiplicar por mil (K)"
          className="pos-key min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm font-bold font-mono-num text-[var(--accent)] hover:bg-[var(--bg-muted)] cursor-pointer disabled:opacity-50"
        >
          ×K
        </button>

        {['7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => appendDigit(d)}
            className="pos-key min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xl font-semibold font-mono-num text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer disabled:opacity-50"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => multiplyBy(1_000_000)}
          title="Multiplicar por milhão (M)"
          className="pos-key min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm font-bold font-mono-num text-[var(--accent)] hover:bg-[var(--bg-muted)] cursor-pointer disabled:opacity-50"
        >
          ×M
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={handleClear}
          aria-label="Zerar valor"
          className="pos-key min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--danger-soft)] text-sm font-bold text-[var(--danger)] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className="size-4" />
          <span>C</span>
        </button>
        <button
          key="0"
          type="button"
          disabled={disabled}
          onClick={() => appendDigit('0')}
          className="pos-key min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xl font-semibold font-mono-num text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer disabled:opacity-50"
        >
          0
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => appendDigit('000')}
          className="pos-key col-span-2 min-h-[54px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-lg font-semibold font-mono-num text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer disabled:opacity-50"
        >
          000
        </button>
      </div>
    </div>
  );
}
