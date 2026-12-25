import { Crown, Wifi } from 'lucide-react';
import { CARD_THEMES } from '../../domain/constants';
import { formatMoney } from '../../domain/money';
import type { CardColorId, ConnectionState, CurrencySymbol, PlayerRole } from '../../domain/types';
import { ConnectionBadge } from './ConnectionBadge';

interface VirtualCardProps {
  playerName: string;
  cardVisualId: string;
  roomName: string;
  shortCode: string;
  balance: number;
  currencySymbol: CurrencySymbol;
  cardColor: CardColorId;
  role: PlayerRole;
  connectionState: ConnectionState;
  compact?: boolean;
}

export function VirtualCard({
  playerName,
  cardVisualId,
  roomName,
  shortCode,
  balance,
  currencySymbol,
  cardColor,
  role,
  connectionState,
  compact = false,
}: VirtualCardProps) {
  const theme = CARD_THEMES[cardColor] ?? CARD_THEMES.obsidian;

  return (
    <section
      aria-label={`Cartão virtual de ${playerName}`}
      style={{
        background: theme.gradient,
        boxShadow: 'var(--shadow-card)',
      }}
      className={`card-sheen relative w-full rounded-2xl border border-white/15 text-white select-none ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      }`}
    >
      {/* Top row: brand, role, connection state */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-white/65 truncate">
            {roomName} · {shortCode}
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            {role === 'leader' && (
              <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                <Crown className="size-3" aria-hidden="true" />
                BANQUEIRO
              </span>
            )}
            <span className="text-[11px] font-medium text-white/75">PRIVATE CARD</span>
          </div>
        </div>
        <ConnectionBadge state={connectionState} compact onDarkCard />
      </div>

      {/* EMV chip & contactless icon */}
      <div className={`relative z-10 flex items-center justify-between ${compact ? 'my-3' : 'my-5'}`}>
        <div className="flex items-center gap-3">
          {/* Metallic EMV chip SVG */}
          <svg
            width="38"
            height="28"
            viewBox="0 0 38 28"
            fill="none"
            aria-hidden="true"
            className="rounded-md shadow-xs"
          >
            <rect width="38" height="28" rx="5" fill="url(#chipGrad)" stroke="rgba(255,255,255,0.35)" />
            <path d="M12 1v26M26 1v26M1 10h11M1 18h11M26 10h11M26 18h11" stroke="rgba(30,25,15,0.45)" strokeWidth="1.2" />
            <defs>
              <linearGradient id="chipGrad" x1="0" y1="0" x2="38" y2="28" gradientUnits="userSpaceOnUse">
                <stop stopColor="#FDE68A" />
                <stop offset="0.5" stopColor="#D97706" />
                <stop offset="1" stopColor="#FBBF24" />
              </linearGradient>
            </defs>
          </svg>
          <Wifi className="size-4 rotate-90 text-white/60" aria-hidden="true" />
        </div>
        <span className="font-mono-num text-xs tracking-widest text-white/75">
          •••• {cardVisualId}
        </span>
      </div>

      {/* Balance */}
      <div className="relative z-10">
        <p className="text-[11px] uppercase tracking-wider text-white/65">Saldo disponível</p>
        <p
          className={`font-mono-num font-bold tracking-tight text-white ${
            compact ? 'text-2xl mt-0.5' : 'text-3xl sm:text-4xl mt-1'
          }`}
        >
          {formatMoney(balance, currencySymbol)}
        </p>
      </div>

      {/* Cardholder footer */}
      <div className="relative z-10 mt-4 flex items-end justify-between border-t border-white/15 pt-3">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-white/55">Titular</p>
          <p className="truncate text-sm font-semibold tracking-wide text-white uppercase">
            {playerName}
          </p>
        </div>
        <span
          className="text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: theme.accentHex }}
        >
          Banco Digital
        </span>
      </div>
    </section>
  );
}
