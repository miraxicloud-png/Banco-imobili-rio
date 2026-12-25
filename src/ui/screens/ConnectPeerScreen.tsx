import { useState } from 'react';
import { ArrowLeft, CheckCircle2, RefreshCw, ShieldAlert, UserPlus, Wifi } from 'lucide-react';
import { CONNECTION_STATE_LABELS } from '../../domain/constants';
import type { ConnectionState, RoomState } from '../../domain/types';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { QRDisplay } from '../components/QRDisplay';
import { QRScanner } from '../components/QRScanner';

interface ConnectPeerScreenProps {
  room: RoomState;
  initialMode?: 'join' | 'reconnect' | 'recover';
  initialTargetPlayerId?: string;
  inviteState: ConnectionState;
  inviteError?: string;
  onBack: () => void;
  onCreateInvite: (params: {
    mode: 'join' | 'reconnect' | 'recover';
    targetPlayerId?: string;
  }) => Promise<{ inviteId: string; encodedOffer: string }>;
  onAcceptAnswer: (encodedAnswer: string) => Promise<void>;
  onCancelInvite: (inviteId: string) => void;
}

export function ConnectPeerScreen({
  room,
  initialMode = 'join',
  initialTargetPlayerId,
  inviteState,
  inviteError,
  onBack,
  onCreateInvite,
  onAcceptAnswer,
  onCancelInvite,
}: ConnectPeerScreenProps) {
  const [mode, setMode] = useState<'join' | 'reconnect' | 'recover'>(initialMode);
  const [targetPlayerId, setTargetPlayerId] = useState<string>(initialTargetPlayerId ?? '');
  const [activeInvite, setActiveInvite] = useState<{
    inviteId: string;
    encodedOffer: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const nonLeaderPlayers = room.players.filter(
    (p) => p.status === 'active' && p.id !== room.leaderPlayerId
  );

  const handleGenerate = async () => {
    setLocalError(null);
    if ((mode === 'reconnect' || mode === 'recover') && !targetPlayerId) {
      setLocalError('Selecione o jogador para reconexão ou recuperação.');
      return;
    }
    if (activeInvite) {
      onCancelInvite(activeInvite.inviteId);
      setActiveInvite(null);
    }
    setBusy(true);
    try {
      const created = await onCreateInvite({
        mode,
        targetPlayerId: mode === 'join' ? undefined : targetPlayerId,
      });
      setActiveInvite(created);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erro ao preparar convite WebRTC.');
    } finally {
      setBusy(false);
    }
  };

  const handleAnswerDecoded = async (encodedAnswer: string) => {
    setLocalError(null);
    setBusy(true);
    try {
      await onAcceptAnswer(encodedAnswer);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erro ao processar resposta.');
    } finally {
      setBusy(false);
    }
  };

  const stateMeta = CONNECTION_STATE_LABELS[inviteState];

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (activeInvite && inviteState !== 'connected') {
                onCancelInvite(activeInvite.inviteId);
              }
              onBack();
            }}
            aria-label="Voltar"
            className="flex size-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-pointer"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Conexão por QR Code</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Pareamento direto WebRTC Data Channel
            </p>
          </div>
        </div>
        <ConnectionBadge state={inviteState} />
      </div>

      {/* Live Visual State Explainer */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex items-start gap-3">
        <Wifi className="size-5 shrink-0 text-[var(--accent)] mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-semibold">{stateMeta.label}</p>
          <p className="text-xs text-[var(--text-secondary)]">{stateMeta.description}</p>
        </div>
      </div>

      {inviteState === 'connected' ? (
        <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-5 text-center space-y-3">
          <CheckCircle2 className="size-10 text-[var(--accent)] mx-auto" />
          <h2 className="text-lg font-bold text-[var(--text-primary)]">Jogador conectado!</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            O canal P2P está ativo e os saldos foram sincronizados.
          </p>
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                setActiveInvite(null);
                setMode('join');
              }}
              className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold cursor-pointer"
            >
              Conectar outro jogador
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] rounded-xl bg-[var(--accent)] text-xs font-bold text-[var(--accent-ink)] cursor-pointer"
            >
              Concluir
            </button>
          </div>
        </div>
      ) : (
        <>
          {!activeInvite && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Tipo de conexão
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('join')}
                    className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold cursor-pointer ${
                      mode === 'join'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <UserPlus className="size-4" />
                    <span>Novo jogador</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('reconnect')}
                    disabled={nonLeaderPlayers.length === 0}
                    className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                      mode === 'reconnect'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <RefreshCw className="size-4" />
                    <span>Reconectar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('recover')}
                    disabled={nonLeaderPlayers.length === 0}
                    className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                      mode === 'recover'
                        ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <ShieldAlert className="size-4" />
                    <span>Recuperar dispositivo</span>
                  </button>
                </div>
              </div>

              {(mode === 'reconnect' || mode === 'recover') && (
                <div className="space-y-1.5">
                  <label htmlFor="target-player-select" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Selecione o jogador
                  </label>
                  <select
                    id="target-player-select"
                    value={targetPlayerId}
                    onChange={(e) => setTargetPlayerId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                  >
                    <option value="">Escolha um jogador...</option>
                    {nonLeaderPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (•••• {p.cardVisualId})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[var(--text-tertiary)]">
                    {mode === 'recover'
                      ? 'Use apenas se o jogador trocou de celular ou apagou os dados do navegador. A chave antiga será revogada.'
                      : 'O jogador comprovará sua identidade usando a chave salva no mesmo navegador.'}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={busy}
                className="w-full min-h-[48px] rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-ink)] cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Coletando candidatos ICE locais...' : 'Gerar QR Code de convite'}
              </button>
            </div>
          )}

          {activeInvite && (
            <div className="space-y-4">
              <QRDisplay
                title="Passo 1: Jogador lê este QR Code (ou cola o código)"
                subtitle="No celular do jogador, toque em 'Entrar em sala' e leia este código."
                payload={activeInvite.encodedOffer}
              />

              <QRScanner
                label="Passo 2: Leia a resposta do celular do jogador"
                placeholder="Cole aqui a resposta SBI1:... gerada pelo celular do jogador"
                onDecoded={(val) => void handleAnswerDecoded(val)}
              />

              <button
                type="button"
                onClick={() => {
                  onCancelInvite(activeInvite.inviteId);
                  setActiveInvite(null);
                }}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
              >
                Cancelar convite e gerar outro
              </button>
            </div>
          )}
        </>
      )}

      {(localError || inviteError) && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--danger)]">
          {localError ?? inviteError}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-[11px] leading-relaxed text-[var(--text-tertiary)]">
        Observação técnica: como não utilizamos servidores STUN/TURN externos nem sinalização em
        nuvem, ambos os celulares precisam estar na mesma rede Wi-Fi local. Redes corporativas ou
        públicas com <em>AP/Client Isolation</em> bloqueiam conexões diretas entre dispositivos.
      </div>
    </div>
  );
}
