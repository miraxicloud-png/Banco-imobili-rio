import { MAX_AMOUNT } from './constants';
import type { CurrencySymbol } from './types';

export function isValidPositiveInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= MAX_AMOUNT
  );
}

export function isValidNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_AMOUNT
  );
}

/**
 * Parses a user-entered string (digits, dots, commas, or K/M suffixes) into a strict safe integer.
 * Rejects decimals or negative inputs.
 */
export function parseIntegerInput(raw: string): number | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return null;

  let multiplier = 1;
  let body = cleaned;
  if (body.endsWith('M')) {
    multiplier = 1_000_000;
    body = body.slice(0, -1);
  } else if (body.endsWith('K')) {
    multiplier = 1_000;
    body = body.slice(0, -1);
  }

  // Strip Brazilian thousand separators (dots) or spaces, reject decimal comma/negative signs
  if (/[^0-9.]/.test(body)) return null;
  const digits = body.replace(/\./g, '');
  if (!digits || !/^\d+$/.test(digits)) return null;

  const base = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(base)) return null;
  const result = base * multiplier;
  if (!isValidPositiveInteger(result)) return null;
  return result;
}

export function formatMoney(amount: number, symbol: CurrencySymbol = 'R$'): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const absFormatted = Math.abs(safe).toLocaleString('pt-BR');
  return safe < 0 ? `-${symbol} ${absFormatted}` : `${symbol} ${absFormatted}`;
}

export function formatCompactMoney(amount: number, symbol: CurrencySymbol = 'R$'): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 1_000_000 && abs % 1_000_000 === 0) {
    return `${sign}${symbol} ${abs / 1_000_000}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${symbol} ${(abs / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}M`;
  }
  if (abs >= 1_000 && abs % 1_000 === 0) {
    return `${sign}${symbol} ${abs / 1_000}K`;
  }
  return formatMoney(safe, symbol);
}
