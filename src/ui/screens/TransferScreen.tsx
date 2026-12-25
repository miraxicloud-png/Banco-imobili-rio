import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { CARD_THEMES } from '../../domain/constants';
import { formatMoney } from '../../domain/money';
import type { PublicRoomSnapshot } from '../../domain/types';
import { AlertDialog } from '../components/AlertDialog';
import { POSKeypad } from '../components/POSKeypad';
import type { POSOperationMode } from './POSTerminalScreen';

interface TransferScreenProps {
  snapshot: PublicRoomSnapshot;
  playerId: string;
  initialMode: POSOperationMode;
  onTapFeedback: () => void;
  onBack: () => void;
  onExecute: (params: {
    mode: POSOperationMode;
    targetPlayerId?: string;
    amount: number;
    description: string;
    clientRequestId: string;
  }) => Promise<void>;
}

const MODE_META: Record<
  POSOperationMode,
  { title: string; subtitle: string; needsTarget: boolean; defaultDesc: string }
> = {
  transfer: {
    title: 'Transferir dinheiro',
    subtitle: 'Envio direto de saldo para outro jogador',
    needsTarget: true,
    defaultDesc: 'Transferência entre jogadores',
  },
  rent: {
    title: 'Pagar aluguel',
    subtitle: 'Selecione o proprietário do imóvel e o valor',
    needsTarget: true,
    defaultDesc: 'Pagamento de aluguel',
  },
  bank_pay: {
    title: 'Pagar ao Banco',
    subtitle: 'Compra de propriedade, casas, hipoteca ou imposto',
    needsTarget: false,
    defaultDesc: 'Pagamento ao Banco',
  },
  bank_receive: {
    title: 'Receber do Banco',
    subtitle: 'Crédito bancário ou venda ao banco',
    needsTarget: false,
    defaultDesc: 'Crédito do Banco',
  },
  charge: {
    title: 'Cobrar outro jogador',
    subtitle: 'Envia uma solicitação que o destinatário pode aceitar ou recusar',
    needsTarget: true,
    defaultDesc: 'Cobrança entre jogadores',
  },
};

export function TransferScreen({
  snapshot,
  playerId,
  initialMode,
  onTapFeedback,
  onBack,
  onExecute,
}: TransferScreenProps) {
  const [mode, setMode] = useState<POSOperationMode>(initialMode);
  const [targetPlayerId, setTargetPlayerId] = useState<string>('');
  const [amount, setAmount] = useState<number>(0);
  const [description, setDescription] = useState<string>('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingReqId, setPendingReqId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meta = MODE_META[mode];
  const otherPlayers = snapshot.players.filter(
    (p) => p.status === 'active' && p.id !== playerId
  );
  const selectedTarget = otherPlayers.find((p) => p.id === targetPlayerId);
  const selfPlayer = snapshot.players.find((p) => p.id === playerId);

  const handleOpenConfirm = () => {
    setError(null);
    if (meta.needsTarget && !selectedTarget) {
      setError('Selecione o jogador destinatário.');
      return;
    }
    if (amount <= 0) {
      setError('Digite um valor maior que zero na maquininha.');
      return;
    }
    setPendingReqId(crypto.randomUUID());
    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    if (!pendingReqId || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onExecute({
        mode,
        targetPlayerId: meta.needsTarget ? targetPlayerId : undefined,
        amount,
        description: description.trim() || meta.defaultDesc,
        clientRequestId: pendingReqId,
      });
      setConfirmOpen(false);
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : 'Operação recusada.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 animate-enter">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="flex size-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-pointer"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold tracking-tight">{meta.title}</h1>
          <p className="text-xs text-[var(--text-secondary)]">{meta.subtitle}</p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'transfer', label: 'Transferir' },
            { id: 'rent', label: 'Aluguel' },
            { id: 'bank_pay', label: 'Pagar Banco' },
            { id: 'bank_receive', label: 'Receber Banco' },
            { id: 'charge', label: 'Cobrar' },
          ] as Array<{ id: POSOperationMode; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMode(tab.id);
              setError(null);
            }}
            className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-semibold cursor-pointer ${
              mode === tab.id
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Target Player Selector */}
      {meta.needsTarget && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {mode === 'rent'
              ? 'Proprietário'
              : mode === 'charge'
                ? 'Jogador a cobrar'
                : 'Destinatário'}
          </span>
          {otherPlayers.length === 0 ? (
            <p className="text-xs text-[var(--text-tertiary)]">
              Nenhum outro jogador conectado na sala ainda.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {otherPlayers.map((p) => {
                const theme = CARD_THEMES[p.cardColor] ?? CARD_THEMES.obsidian;
                const selected = targetPlayerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setTargetPlayerId(p.id);
                      setError(null);
                    }}
                    className={`min-h-[48px] flex items-center justify-between gap-2 rounded-xl border px-3 text-left cursor-pointer ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="size-3 rounded-full shrink-0"
                        style={{ backgroundColor: theme.swatchHex }}
                      />
                      <span className="truncate text-xs font-semibold">{p.name}</span>
                    </div>
                    {selected && <Check className="size-4 text-[var(--accent)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* POS Keypad */}
      <POSKeypad
        value={amount}
        onChange={setAmount}
        currencySymbol={snapshot.settings.currencySymbol}
        onTapFeedback={onTapFeedback}
        disabled={submitting}
      />

      {/* Description */}
      <div className="space-y-1.5">
        <label htmlFor="tx-desc" className="block text-xs font-medium text-[var(--text-secondary)]">
          Descrição / Imóvel (opcional)
        </label>
        <input
          id="tx-desc"
          type="text"
          maxLength={80}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={meta.defaultDesc}
          className="w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={handleOpenConfirm}
        disabled={submitting || (meta.needsTarget && otherPlayers.length === 0)}
        className="w-full min-h-[52px] rounded-2xl bg-[var(--accent)] px-5 text-base font-bold text-[var(--accent-ink)] hover:brightness-105 cursor-pointer disabled:opacity-50"
      >
        Continuar para confirmação
      </button>

      <AlertDialog
        open={confirmOpen}
        title={`Confirmar: ${meta.title}`}
        description={
          mode === 'bank_pay'
            ? `Você (${selfPlayer?.name ?? ''}) vai pagar ${formatMoney(amount, snapshot.settings.currencySymbol)} ao Banco Central.`
            : mode === 'bank_receive'
              ? `Solicitar crédito de ${formatMoney(amount, snapshot.settings.currencySymbol)} do Banco Central.${
                  selfPlayer?.role !== 'leader' && snapshot.settings.requireLeaderApprovalForCredits
                    ? ' O líder precisará autorizar esta operação.'
                    : ''
                }`
              : mode === 'charge'
                ? `Enviar cobrança de ${formatMoney(amount, snapshot.settings.currencySymbol)} para ${selectedTarget?.name ?? ''}.`
                : `Transferir ${formatMoney(amount, snapshot.settings.currencySymbol)} para ${selectedTarget?.name ?? ''}.`
        }
        confirmLabel="Confirmar operação"
        loading={submitting}
        onConfirm={() => void handleConfirm()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
