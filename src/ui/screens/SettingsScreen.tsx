import { ArrowLeft, Moon, Sun, Monitor, Volume2, VolumeX, Vibrate, Wifi } from 'lucide-react';
import type { AppPreferences, DeviceIdentity } from '../../domain/types';

interface SettingsScreenProps {
  preferences: AppPreferences;
  identity: DeviceIdentity | null;
  onBack: () => void;
  onUpdatePreferences: (next: AppPreferences) => Promise<void>;
}

export function SettingsScreen({
  preferences,
  identity,
  onBack,
  onUpdatePreferences,
}: SettingsScreenProps) {
  const hasWebRTC = typeof RTCPeerConnection !== 'undefined';
  const hasIndexedDB = typeof indexedDB !== 'undefined';
  const hasVibration = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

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
          <h1 className="text-xl font-bold tracking-tight">Configurações</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Preferências locais e diagnóstico do navegador.
          </p>
        </div>
      </div>

      {/* Theme */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Aparência
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'dark', label: 'Escuro', Icon: Moon },
              { id: 'light', label: 'Claro', Icon: Sun },
              { id: 'system', label: 'Sistema', Icon: Monitor },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => void onUpdatePreferences({ ...preferences, theme: id })}
              className={`min-h-[46px] flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                preferences.theme === id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
              }`}
            >
              <Icon className="size-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Sound & Haptics */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Feedback da maquininha
        </h2>

        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="flex items-center gap-2.5 text-sm">
            {preferences.soundEnabled ? (
              <Volume2 className="size-4 text-[var(--accent)]" />
            ) : (
              <VolumeX className="size-4 text-[var(--text-tertiary)]" />
            )}
            <span>Bipes sonoros ao digitar e confirmar</span>
          </span>
          <input
            type="checkbox"
            checked={preferences.soundEnabled}
            onChange={(e) =>
              void onUpdatePreferences({ ...preferences, soundEnabled: e.target.checked })
            }
            className="size-5 accent-emerald-500"
          />
        </label>

        <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-[var(--border-subtle)]">
          <span className="flex items-center gap-2.5 text-sm">
            <Vibrate className="size-4 text-[var(--accent)]" />
            <span>Vibração tátil (quando suportada)</span>
          </span>
          <input
            type="checkbox"
            checked={preferences.hapticsEnabled}
            onChange={(e) =>
              void onUpdatePreferences({ ...preferences, hapticsEnabled: e.target.checked })
            }
            className="size-5 accent-emerald-500"
          />
        </label>
      </section>

      {/* Diagnostics & Technical Limitations */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          <Wifi className="size-4 text-[var(--accent)]" />
          <span>Diagnóstico e limitações técnicas</span>
        </h2>

        <dl className="space-y-2 text-xs">
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">WebRTC Data Channels</dt>
            <dd className="font-mono-num font-semibold">
              {hasWebRTC ? 'Suportado' : 'Indisponível'}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">IndexedDB local</dt>
            <dd className="font-mono-num font-semibold">
              {hasIndexedDB ? 'Suportado' : 'Indisponível'}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">Vibração tátil</dt>
            <dd className="font-mono-num font-semibold">
              {hasVibration ? 'Disponível' : 'Não suportado'}
            </dd>
          </div>
          {identity && (
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Chave do dispositivo</dt>
              <dd className="font-mono-num font-semibold">{identity.keyFingerprint}</dd>
            </div>
          )}
        </dl>

        <ul className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)] text-[11px] leading-relaxed text-[var(--text-tertiary)] list-disc pl-4">
          <li>
            Sem servidores STUN/TURN ou sinalização externa: os dispositivos devem estar no mesmo
            Wi-Fi e sem isolamento de clientes (AP Isolation).
          </li>
          <li>
            Se o sistema operacional do celular suspender o navegador do líder em segundo plano, a
            conexão WebRTC cairá até o líder retornar à aba e reconectar os jogadores.
          </li>
          <li>
            Em navegadores que ocultam IP local via mDNS em redes restritas, o pareamento pode
            exigir permissão de rede local ou uso em Wi-Fi doméstico padrão.
          </li>
        </ul>
      </section>
    </div>
  );
}
