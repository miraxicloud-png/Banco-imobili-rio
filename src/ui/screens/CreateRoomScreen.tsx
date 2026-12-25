import { useState } from 'react';
import { ArrowLeft, Check, Crown } from 'lucide-react';
import {
  BALANCE_PRESETS,
  CARD_COLOR_LIST,
  DEFAULT_ROOM_SETTINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
} from '../../domain/constants';
import { formatMoney, parseIntegerInput } from '../../domain/money';
import type { CardColorId, RoomSettings } from '../../domain/types';

interface CreateRoomScreenProps {
  onBack: () => void;
  onCreate: (input: {
    roomName: string;
    leaderName: string;
    leaderCardColor: CardColorId;
    settings: RoomSettings;
  }) => Promise<void>;
}

export function CreateRoomScreen({ onBack, onCreate }: CreateRoomScreenProps) {
  const [roomName, setRoomName] = useState('Super Banco da Noite');
  const [leaderName, setLeaderName] = useState('');
  const [leaderColor, setLeaderColor] = useState<CardColorId>('emerald');
  const [selectedPreset, setSelectedPreset] = useState('super-estrela');
  const [maxPlayers, setMaxPlayers] = useState(DEFAULT_ROOM_SETTINGS.maxPlayers);
  const [initialBalanceText, setInitialBalanceText] = useState(
    String(DEFAULT_ROOM_SETTINGS.initialBalance)
  );
  const [passGoText, setPassGoText] = useState(String(DEFAULT_ROOM_SETTINGS.passGoBonus));
  const [currencySymbol, setCurrencySymbol] = useState<'R$' | 'M$'>('R$');
  const [allowPlayerCharges, setAllowPlayerCharges] = useState(true);
  const [requireLeaderApprovalForCredits, setRequireLeaderApprovalForCredits] = useState(true);
  const [allowNegativeBalance, setAllowNegativeBalance] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (presetId: string) => {
    const preset = BALANCE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPreset(presetId);
    setInitialBalanceText(String(preset.initialBalance));
    setPassGoText(String(preset.passGoBonus));
    setCurrencySymbol(preset.currencySymbol);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedInitial = parseIntegerInput(initialBalanceText);
    const parsedPassGo =
      passGoText.trim() === '0' ? 0 : parseIntegerInput(passGoText);

    if (!roomName.trim()) {
      setError('Informe o nome da partida.');
      return;
    }
    if (!leaderName.trim()) {
      setError('Informe o nome do líder (banqueiro).');
      return;
    }
    if (parsedInitial === null) {
      setError('Saldo inicial deve ser um inteiro positivo (ex: 25000000 ou 25M).');
      return;
    }
    if (parsedPassGo === null) {
      setError('Pró-labore deve ser zero ou um inteiro positivo.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        roomName: roomName.trim(),
        leaderName: leaderName.trim(),
        leaderCardColor: leaderColor,
        settings: {
          maxPlayers,
          initialBalance: parsedInitial,
          passGoBonus: parsedPassGo,
          currencySymbol,
          allowPlayerCharges,
          requireLeaderApprovalForCredits,
          allowNegativeBalance,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar sala.');
      setSubmitting(false);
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
          <h1 className="text-xl font-bold tracking-tight">Criar nova sala</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Este dispositivo será o banco autoritativo da partida.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="room-name" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Nome da partida
            </label>
            <input
              id="room-name"
              type="text"
              maxLength={40}
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Ex: Banco Imobiliário de Sexta"
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="leader-name" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Seu nome (Líder / Banqueiro)
            </label>
            <input
              id="leader-name"
              type="text"
              maxLength={24}
              value={leaderName}
              onChange={(e) => setLeaderName(e.target.value)}
              placeholder="Ex: Rafael"
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Cor do seu cartão
            </span>
            <div className="grid grid-cols-4 gap-2">
              {CARD_COLOR_LIST.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setLeaderColor(theme.id)}
                  className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium cursor-pointer ${
                    leaderColor === theme.id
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
          </div>
        </div>

        {/* Balance Presets */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Edição / Padrão de valores
          </span>
          <div className="grid grid-cols-1 gap-2">
            {BALANCE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`flex items-center justify-between rounded-xl border p-3 text-left cursor-pointer ${
                  selectedPreset === preset.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{preset.label}</p>
                  <p className="text-xs text-[var(--text-secondary)]">{preset.description}</p>
                </div>
                {selectedPreset === preset.id && (
                  <Check className="size-4 text-[var(--accent)] shrink-0" />
                )}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="max-players" className="block text-xs font-medium text-[var(--text-secondary)]">
                Máx. jogadores ({MIN_PLAYERS}-{MAX_PLAYERS})
              </label>
              <input
                id="max-players"
                type="number"
                min={MIN_PLAYERS}
                max={MAX_PLAYERS}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number.parseInt(e.target.value, 10) || MIN_PLAYERS)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-mono-num text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="initial-balance" className="block text-xs font-medium text-[var(--text-secondary)]">
                Saldo inicial ({currencySymbol})
              </label>
              <input
                id="initial-balance"
                type="text"
                value={initialBalanceText}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setInitialBalanceText(e.target.value);
                }}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-mono-num text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {parseIntegerInput(initialBalanceText) !== null && (
                <p className="text-[11px] font-mono-num text-[var(--text-tertiary)]">
                  {formatMoney(parseIntegerInput(initialBalanceText)!, currencySymbol)}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pass-go" className="block text-xs font-medium text-[var(--text-secondary)]">
                Pró-labore / Início
              </label>
              <input
                id="pass-go"
                type="text"
                value={passGoText}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setPassGoText(e.target.value);
                }}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-mono-num text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm text-[var(--text-primary)]">
                Exigir autorização do líder para receber do banco
              </span>
              <input
                type="checkbox"
                checked={requireLeaderApprovalForCredits}
                onChange={(e) => setRequireLeaderApprovalForCredits(e.target.checked)}
                className="size-5 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm text-[var(--text-primary)]">
                Permitir cobranças entre jogadores
              </span>
              <input
                type="checkbox"
                checked={allowPlayerCharges}
                onChange={(e) => setAllowPlayerCharges(e.target.checked)}
                className="size-5 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm text-[var(--text-primary)]">
                Permitir saldo negativo
              </span>
              <input
                type="checkbox"
                checked={allowNegativeBalance}
                onChange={(e) => setAllowNegativeBalance(e.target.checked)}
                className="size-5 accent-emerald-500"
              />
            </label>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 text-base font-bold text-[var(--accent-ink)] hover:brightness-105 cursor-pointer disabled:opacity-60"
        >
          <Crown className="size-5" aria-hidden="true" />
          <span>{submitting ? 'Criando sala...' : 'Criar sala e abrir painel'}</span>
        </button>
      </form>
    </div>
  );
}
