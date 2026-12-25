import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Eye,
  EyeOff,
  Flag,
  HandCoins,
  Home,
  Receipt,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { formatMoney } from '../../domain/money';
import type { ConnectionState, PublicRoomSnapshot } from '../../domain/types';
import { VirtualCard } from '../components/VirtualCard';

export type POSOperationMode =
  | 'transfer'
  | 'rent'
  | 'bank_pay'
  | 'bank_receive'
  | 'charge';

interface POSTerminalScreenProps {
  snapshot: PublicRoomSnapshot;
  playerId: string;
  connectionState: ConnectionState;
  onStartOperation: (mode: POSOperationMode) => void;
  onQuickPassGo: () => Promise<void>;
  onOpenLobby: () => void;
  onOpenHistory: () => void;
}

export function POSTerminalScreen({
  snapshot,
  playerId,
  connectionState,
  onStartOperation,
  onQuickPassGo,
  onOpenLobby,
  onOpenHistory,
}: POSTerminalScreenProps) {
  const [hideBalance, setHideBalance] = useState(false);
  const [passGoBusy, setPassGoBusy] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const player = snapshot.players.find((p) => p.id === playerId);
  if (!player) return null;

  const isPausedOrEnded = snapshot.status === 'paused' || snapshot.status === 'ended';
  const activeCount = snapshot.players.filter((p) => p.status === 'active').length;
  const pendingIncomingCount = snapshot.paymentRequests.filter(
    (r) => r.status === 'PENDING' && r.toPlayerId === playerId
  ).length;

  const handlePassGo = async () => {
    if (snapshot.settings.passGoBonus <= 0) return;
    setFeedbackMsg(null);
    setPassGoBusy(true);
    try {
      await onQuickPassGo();
      setFeedbackMsg(
        player.role === 'leader' || !snapshot.settings.requireLeaderApprovalForCredits
          ? `Pró-labore de ${formatMoney(snapshot.settings.passGoBonus, snapshot.settings.currencySymbol)} creditado.`
          : 'Solicitação de pró-labore enviada ao líder.'
      );
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Erro ao solicitar pró-labore.');
    } finally {
      setPassGoBusy(false);
    }
  };

  return (
    <div className="space-y-5 animate-enter">
      {/* Compact Bank Card */}
      <VirtualCard
        playerName={player.name}
        cardVisualId={player.cardVisualId}
        roomName={snapshot.name}
        shortCode={snapshot.shortCode}
        balance={hideBalance ? 0 : player.balance}
        currencySymbol={snapshot.settings.currencySymbol}
        cardColor={player.cardColor}
        role={player.role}
        connectionState={connectionState}
        compact
      />

      {/* Balance Consultation Bar */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            Consulta de saldo em tempo real
          </p>
          <p className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
            {hideBalance
              ? `${snapshot.settings.currencySymbol} ••••••`
              : formatMoney(player.balance, snapshot.settings.currencySymbol)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHideBalance((p) => !p)}
            aria-label={hideBalance ? 'Mostrar saldo' : 'Ocultar saldo'}
            className="flex size-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
          >
            {hideBalance ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenLobby}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold cursor-pointer"
          >
            <Users className="size-4 text-[var(--accent)]" />
            <span>{activeCount}</span>
          </button>
        </div>
      </section>

      {isPausedOrEnded && (
        <div className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-4 py-2.5 text-xs font-medium text-[var(--amber)]">
          {snapshot.status === 'ended'
            ? 'Partida encerrada: apenas consulta de saldo e histórico.'
            : 'Partida pausada pelo líder: novas operações estão temporariamente bloqueadas.'}
        </div>
      )}

      {pendingIncomingCount > 0 && (
        <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--accent)]">
          Você tem {pendingIncomingCount}{' '}
          {pendingIncomingCount === 1 ? 'cobrança pendente' : 'cobranças pendentes'} na aba Pedidos.
        </div>
      )}

      {feedbackMsg && (
        <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)]">
          {feedbackMsg}
        </div>
      )}

      {/* POS Terminal Operations Grid */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Operações da maquininha
        </h2>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isPausedOrEnded}
            onClick={() => onStartOperation('transfer')}
            className="min-h-[76px] flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left hover:border-[var(--accent)]/50 cursor-pointer disabled:opacity-50"
          >
            <ArrowUpRight className="size-5 text-[var(--accent)]" />
            <div>
              <p className="text-sm font-bold">Transferir</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Enviar a jogador</p>
            </div>
          </button>

          <button
            type="button"
            disabled={isPausedOrEnded}
            onClick={() => onStartOperation('rent')}
            className="min-h-[76px] flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left hover:border-[var(--accent)]/50 cursor-pointer disabled:opacity-50"
          >
            <Home className="size-5 text-amber-400" />
            <div>
              <p className="text-sm font-bold">Pagar aluguel</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Ao proprietário</p>
            </div>
          </button>

          <button
            type="button"
            disabled={isPausedOrEnded}
            onClick={() => onStartOperation('bank_pay')}
            className="min-h-[76px] flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left hover:border-[var(--danger)]/50 cursor-pointer disabled:opacity-50"
          >
            <Building2 className="size-5 text-[var(--danger)]" />
            <div>
              <p className="text-sm font-bold">Pagar ao Banco</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Compra ou taxa</p>
            </div>
          </button>

          <button
            type="button"
            disabled={isPausedOrEnded}
            onClick={() => onStartOperation('bank_receive')}
            className="min-h-[76px] flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left hover:border-[var(--accent)]/50 cursor-pointer disabled:opacity-50"
          >
            <ArrowDownLeft className="size-5 text-[var(--accent)]" />
            <div>
              <p className="text-sm font-bold">Receber do Banco</p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {player.role === 'leader' || !snapshot.settings.requireLeaderApprovalForCredits
                  ? 'Crédito direto'
                  : 'Requer líder'}
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={isPausedOrEnded || !snapshot.settings.allowPlayerCharges}
            onClick={() => onStartOperation('charge')}
            className="min-h-[76px] flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left hover:border-[var(--accent)]/50 cursor-pointer disabled:opacity-50"
          >
            <HandCoins className="size-5 text-sky-400" />
            <div>
              <p className="text-sm font-bold">Cobrar jogador</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Enviar pedido</p>
            </div>
          </button>

          <button
            type="button"
            disabled={isPausedOrEnded || snapshot.settings.passGoBonus <= 0 || passGoBusy}
            onClick={() => void handlePassGo()}
            className="min-h-[76px] flex flex-col justify-between rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-3.5 text-left hover:brightness-105 cursor-pointer disabled:opacity-50"
          >
            <Flag className="size-5 text-[var(--accent)]" />
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {passGoBusy ? 'Enviando...' : 'Passar Início'}
              </p>
              <p className="font-mono-num text-[11px] text-[var(--accent)]">
                +{formatMoney(snapshot.settings.passGoBonus, snapshot.settings.currencySymbol)}
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Recent Activity Link */}
      <button
        type="button"
        onClick={onOpenHistory}
        className="w-full min-h-[46px] flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer hover:border-[var(--border-strong)]"
      >
        <span className="flex items-center gap-2">
          <Receipt className="size-4 text-[var(--accent)]" />
          <span>Ver extrato completo ({snapshot.transactions.length} lançamentos)</span>
        </span>
        <span>Abrir →</span>
      </button>
    </div>
  );
}
