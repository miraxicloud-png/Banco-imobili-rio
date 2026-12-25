import { useState } from 'react';
import { ArrowLeft, PauseCircle, PlayCircle, OctagonX, Save } from 'lucide-react';
import { MAX_PLAYERS, MIN_PLAYERS } from '../../domain/constants';
import { parseIntegerInput } from '../../domain/money';
import type { RoomSettings, RoomState, RoomStatus } from '../../domain/types';
import { AlertDialog } from '../components/AlertDialog';

interface RoomSettingsScreenProps {
  room: RoomState;
  isLeader: boolean;
  onBack: () => void;
  onSaveSettings: (settings: RoomSettings) => Promise<void>;
  onChangeStatus: (status: RoomStatus) => Promise<void>;
}

export function RoomSettingsScreen({
  room,
  isLeader,
  onBack,
  onSaveSettings,
  onChangeStatus,
}: RoomSettingsScreenProps) {
  const [maxPlayers, setMaxPlayers] = useState(room.settings.maxPlayers);
  const [passGoText, setPassGoText] = useState(String(room.settings.passGoBonus));
  const [allowPlayerCharges, setAllowPlayerCharges] = useState(room.settings.allowPlayerCharges);
  const [requireLeaderApprovalForCredits, setRequireLeaderApprovalForCredits] = useState(
    room.settings.requireLeaderApprovalForCredits
  );
  const [allowNegativeBalance, setAllowNegativeBalance] = useState(
    room.settings.allowNegativeBalance
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLeader) return;
    setError(null);
    setSavedNote(null);

    const parsedPassGo = passGoText.trim() === '0' ? 0 : parseIntegerInput(passGoText);
    if (parsedPassGo === null) {
      setError('Pró-labore inválido.');
      return;
    }

    setSaving(true);
    try {
      await onSaveSettings({
        ...room.settings,
        maxPlayers,
        passGoBonus: parsedPassGo,
        allowPlayerCharges,
        requireLeaderApprovalForCredits,
        allowNegativeBalance,
      });
      setSavedNote('Configurações atualizadas e sincronizadas.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 animate-enter">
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
          <h1 className="text-xl font-bold tracking-tight">Configuração da partida</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {room.name} · {room.shortCode}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="cfg-max" className="block text-xs font-medium text-[var(--text-secondary)]">
              Máximo de jogadores ({MIN_PLAYERS}-{MAX_PLAYERS})
            </label>
            <input
              id="cfg-max"
              type="number"
              disabled={!isLeader}
              min={MIN_PLAYERS}
              max={MAX_PLAYERS}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number.parseInt(e.target.value, 10) || MIN_PLAYERS)}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-mono-num text-sm disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cfg-passgo" className="block text-xs font-medium text-[var(--text-secondary)]">
              Pró-labore / Passar pelo Início ({room.settings.currencySymbol})
            </label>
            <input
              id="cfg-passgo"
              type="text"
              disabled={!isLeader}
              value={passGoText}
              onChange={(e) => setPassGoText(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-mono-num text-sm disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm">Exigir autorização do líder para créditos bancários</span>
            <input
              type="checkbox"
              disabled={!isLeader}
              checked={requireLeaderApprovalForCredits}
              onChange={(e) => setRequireLeaderApprovalForCredits(e.target.checked)}
              className="size-5 accent-emerald-500"
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm">Permitir cobranças entre jogadores</span>
            <input
              type="checkbox"
              disabled={!isLeader}
              checked={allowPlayerCharges}
              onChange={(e) => setAllowPlayerCharges(e.target.checked)}
              className="size-5 accent-emerald-500"
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm">Permitir saldo negativo</span>
            <input
              type="checkbox"
              disabled={!isLeader}
              checked={allowNegativeBalance}
              onChange={(e) => setAllowNegativeBalance(e.target.checked)}
              className="size-5 accent-emerald-500"
            />
          </label>
        </div>

        {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
        {savedNote && <p className="text-xs text-[var(--accent)]">{savedNote}</p>}

        {isLeader && (
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-sm font-bold text-[var(--accent-ink)] cursor-pointer disabled:opacity-60"
          >
            <Save className="size-4" />
            <span>{saving ? 'Salvando...' : 'Salvar configurações'}</span>
          </button>
        )}
      </form>

      {isLeader && room.status !== 'ended' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Controle da partida
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {room.status === 'paused' ? (
              <button
                type="button"
                onClick={() => void onChangeStatus('active')}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-sm font-semibold cursor-pointer"
              >
                <PlayCircle className="size-4" />
                <span>Retomar partida</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onChangeStatus('paused')}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--amber-soft)] text-[var(--amber)] text-sm font-semibold cursor-pointer"
              >
                <PauseCircle className="size-4" />
                <span>Pausar transações</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setConfirmEndOpen(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] text-sm font-semibold cursor-pointer"
            >
              <OctagonX className="size-4" />
              <span>Encerrar partida</span>
            </button>
          </div>
        </div>
      )}

      <AlertDialog
        open={confirmEndOpen}
        title="Encerrar esta partida?"
        description="Após encerrar, novas transações e estornos ficarão bloqueados, mas o histórico e o backup continuarão disponíveis."
        confirmLabel="Encerrar partida"
        tone="danger"
        onConfirm={async () => {
          await onChangeStatus('ended');
          setConfirmEndOpen(false);
        }}
        onCancel={() => setConfirmEndOpen(false)}
      />
    </div>
  );
}
