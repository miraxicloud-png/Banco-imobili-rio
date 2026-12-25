import { Fingerprint, Palette, ShieldCheck } from 'lucide-react';
import { CARD_COLOR_LIST } from '../../domain/constants';
import { formatMoney } from '../../domain/money';
import type { CardColorId, ConnectionState, PublicRoomSnapshot } from '../../domain/types';
import { VirtualCard } from '../components/VirtualCard';

interface CardScreenProps {
  snapshot: PublicRoomSnapshot;
  playerId: string;
  connectionState: ConnectionState;
  onChangeCardColor: (color: CardColorId) => Promise<void>;
}

export function CardScreen({
  snapshot,
  playerId,
  connectionState,
  onChangeCardColor,
}: CardScreenProps) {
  const player = snapshot.players.find((p) => p.id === playerId);
  if (!player) return null;

  return (
    <div className="space-y-5 animate-enter">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Cartão virtual</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Saldo e identificação vinculados criptograficamente a este navegador.
        </p>
      </div>

      <VirtualCard
        playerName={player.name}
        cardVisualId={player.cardVisualId}
        roomName={snapshot.name}
        shortCode={snapshot.shortCode}
        balance={player.balance}
        currencySymbol={snapshot.settings.currencySymbol}
        cardColor={player.cardColor}
        role={player.role}
        connectionState={connectionState}
      />

      {/* Card Color Customization */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          <Palette className="size-4" />
          <span>Personalizar cor do cartão</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {CARD_COLOR_LIST.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => void onChangeCardColor(theme.id)}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium cursor-pointer ${
                player.cardColor === theme.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              <span
                className="size-3.5 rounded-full border border-white/25 shrink-0"
                style={{ backgroundColor: theme.swatchHex }}
              />
              <span className="truncate">{theme.label.split(' ')[0]}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Account Security Info */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          <ShieldCheck className="size-4 text-[var(--accent)]" />
          <span>Dados da conta na partida</span>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-[var(--text-tertiary)]">Identificador visual</dt>
            <dd className="mt-0.5 font-mono-num font-semibold">•••• {player.cardVisualId}</dd>
          </div>
          <div>
            <dt className="text-[var(--text-tertiary)]">Saldo inicial</dt>
            <dd className="mt-0.5 font-mono-num font-semibold">
              {formatMoney(snapshot.settings.initialBalance, snapshot.settings.currencySymbol)}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="flex items-center gap-1 text-[var(--text-tertiary)]">
              <Fingerprint className="size-3.5" />
              <span>Impressão digital da chave (ECDSA P-256)</span>
            </dt>
            <dd className="mt-0.5 font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
              {player.keyFingerprint}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
