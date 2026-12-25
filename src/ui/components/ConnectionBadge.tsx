import { Wifi, WifiOff, Loader2, AlertTriangle, Radio } from 'lucide-react';
import { CONNECTION_STATE_LABELS } from '../../domain/constants';
import type { ConnectionState } from '../../domain/types';

interface ConnectionBadgeProps {
  state: ConnectionState;
  compact?: boolean;
  onDarkCard?: boolean;
}

export function ConnectionBadge({ state, compact = false, onDarkCard = false }: ConnectionBadgeProps) {
  const meta = CONNECTION_STATE_LABELS[state];

  const toneClasses =
    meta.tone === 'emerald'
      ? onDarkCard
        ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
        : 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30'
      : meta.tone === 'amber'
        ? onDarkCard
          ? 'bg-amber-500/25 text-amber-200 border-amber-400/40'
          : 'bg-[var(--amber-soft)] text-[var(--amber)] border-[var(--amber)]/30'
        : meta.tone === 'rose'
          ? onDarkCard
            ? 'bg-rose-500/25 text-rose-200 border-rose-400/40'
            : 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/30'
          : onDarkCard
            ? 'bg-white/15 text-white/85 border-white/25'
            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]';

  const Icon =
    state === 'connected'
      ? Wifi
      : state === 'disconnected' || state === 'awaiting_connection'
        ? state === 'awaiting_connection'
          ? Radio
          : WifiOff
        : state === 'failed'
          ? AlertTriangle
          : Loader2;

  const spinning =
    state === 'preparing_invite' ||
    state === 'connecting' ||
    state === 'reconnecting';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${toneClasses}`}
      title={meta.description}
    >
      <Icon className={`size-3 shrink-0 ${spinning ? 'animate-spin' : ''}`} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
