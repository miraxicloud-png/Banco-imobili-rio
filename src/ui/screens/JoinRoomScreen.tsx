import { useMemo, useState } from 'react';
import { ArrowLeft, Info, KeyRound, ShieldAlert } from 'lucide-react';
import { CARD_COLOR_LIST } from '../../domain/constants';
import type { CardColorId, ClientRoomMembership, ConnectionState } from '../../domain/types';
import { type OfferSignalPayload, decodeSignalPayload } from '../../net/signaling';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { QRDisplay } from '../components/QRDisplay';
import { QRScanner } from '../components/QRScanner';

interface JoinRoomScreenProps {
  memberships: ClientRoomMembership[];
  connectionState: ConnectionState;
  statusMessage?: string;
  onBack: () => void;
  onGenerateAnswer: (params: {
    encodedOffer: string;
    playerName: string;
    cardColor: CardColorId;
    existingPlayerId?: string;
  }) => Promise<{ offer: OfferSignalPayload; encodedAnswer: string }>;
}

export function JoinRoomScreen({
  memberships,
  connectionState,
  statusMessage,
  onBack,
  onGenerateAnswer,
}: JoinRoomScreenProps) {
  const [encodedOffer, setEncodedOffer] = useState<string | null>(null);
  const [decodedOffer, setDecodedOffer] = useState<OfferSignalPayload | null>(null);
  const [playerName, setPlayerName] = useState('');
  const [cardColor, setCardColor] = useState<CardColorId>('cobalt');
  const [encodedAnswer, setEncodedAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingMembership = useMemo(() => {
    if (!decodedOffer) return undefined;
    return memberships.find((m) => m.roomId === decodedOffer.roomId);
  }, [decodedOffer, memberships]);

  const handleOfferDecoded = (payload: string) => {
    setError(null);
    try {
      const parsed = decodeSignalPayload(payload);
      if (parsed.kind !== 'offer') {
        throw new Error('Este código não é um convite de sala do líder.');
      }
      setEncodedOffer(payload);
      setDecodedOffer(parsed);
      if (parsed.mode === 'reconnect' || parsed.mode === 'recover') {
        if (parsed.targetPlayerName) {
          setPlayerName(parsed.targetPlayerName);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Convite inválido.');
    }
  };

  const handleCreateAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!encodedOffer || !decodedOffer) return;
    setError(null);

    const isReconnect = decodedOffer.mode === 'reconnect';
    const isRecover = decodedOffer.mode === 'recover';

    if (!isReconnect && !isRecover && !playerName.trim()) {
      setError('Informe seu nome para entrar na partida.');
      return;
    }

    if (isReconnect && !existingMembership && !decodedOffer.targetPlayerId) {
      setError('Identidade local para esta sala não encontrada neste navegador. Peça recuperação ao líder.');
      return;
    }

    setBusy(true);
    try {
      const res = await onGenerateAnswer({
        encodedOffer,
        playerName: playerName.trim() || decodedOffer.targetPlayerName || 'Jogador',
        cardColor,
        existingPlayerId:
          isReconnect ? existingMembership?.playerId ?? decodedOffer.targetPlayerId : undefined,
      });
      setEncodedAnswer(res.encodedAnswer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao gerar resposta WebRTC.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex items-center justify-between gap-3">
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
            <h1 className="text-xl font-bold tracking-tight">Entrar em sala</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Pareamento direto WebRTC sem servidor externo.
            </p>
          </div>
        </div>
        <ConnectionBadge state={connectionState} compact />
      </div>

      {/* Important network transparency note */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="size-4 shrink-0 text-[var(--accent)] mt-0.5" aria-hidden="true" />
        <p>
          Um código curto de sala sozinho não descobre outros celulares. Leia o QR Code (ou cole o
          código) gerado pelo líder na tela <strong>Adicionar jogador</strong>.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-[var(--amber)]/30 bg-[var(--amber-soft)] px-4 py-2.5 text-xs font-medium text-[var(--amber)]">
          {statusMessage}
        </div>
      )}

      {!decodedOffer && (
        <QRScanner
          label="Passo 1: Ler convite do líder"
          onDecoded={handleOfferDecoded}
        />
      )}

      {decodedOffer && !encodedAnswer && (
        <form onSubmit={handleCreateAnswer} className="space-y-4">
          <div className="rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Convite validado
              </span>
              <span className="font-mono-num text-xs font-semibold text-[var(--text-secondary)]">
                {decodedOffer.shortCode}
              </span>
            </div>
            <p className="text-base font-bold text-[var(--text-primary)]">{decodedOffer.roomName}</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Líder: <strong>{decodedOffer.leaderName}</strong> · Modo:{' '}
              <strong>
                {decodedOffer.mode === 'recover'
                  ? 'Recuperação de conta autorizada'
                  : decodedOffer.mode === 'reconnect'
                    ? 'Reconexão autenticada'
                    : 'Novo jogador'}
              </strong>
            </p>
          </div>

          {decodedOffer.mode === 'reconnect' && !existingMembership && (
            <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--danger)]">
              <ShieldAlert className="size-4 shrink-0 mt-0.5" />
              <p>
                Este navegador não possui a credencial criptográfica salva para esta sala. Se você
                trocou de celular ou limpou os dados, peça ao líder um convite de{' '}
                <strong>Recuperação de Jogador</strong>.
              </p>
            </div>
          )}

          {decodedOffer.mode === 'join' && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="join-name" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Seu nome na partida
                </label>
                <input
                  id="join-name"
                  type="text"
                  maxLength={24}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Ex: Camila"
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
                      onClick={() => setCardColor(theme.id)}
                      className={`min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium cursor-pointer ${
                        cardColor === theme.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <span
                        className="size-3.5 rounded-full border border-white/25"
                        style={{ backgroundColor: theme.swatchHex }}
                      />
                      <span className="truncate">{theme.label.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {(decodedOffer.mode === 'reconnect' || decodedOffer.mode === 'recover') && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex items-center gap-3">
              <KeyRound className="size-5 text-[var(--accent)] shrink-0" />
              <div className="text-xs text-[var(--text-secondary)]">
                A autenticação usará a chave criptográfica ECDSA P-256 deste dispositivo para provar
                sua identidade ao líder ({decodedOffer.targetPlayerName ?? existingMembership?.playerName}).
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setDecodedOffer(null);
                setEncodedOffer(null);
              }}
              className="min-h-[48px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm font-medium cursor-pointer"
            >
              Ler outro convite
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[48px] rounded-xl bg-[var(--accent)] text-sm font-bold text-[var(--accent-ink)] cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Gerando resposta...' : 'Gerar código de resposta'}
            </button>
          </div>
        </form>
      )}

      {encodedAnswer && (
        <div className="space-y-4">
          <QRDisplay
            title="Passo 2: Mostre este QR Code ao líder"
            subtitle="O líder deve escanear esta resposta (ou colar o texto) para concluir a conexão WebRTC."
            payload={encodedAnswer}
          />
          <button
            type="button"
            onClick={() => {
              setEncodedAnswer(null);
              setDecodedOffer(null);
              setEncodedOffer(null);
            }}
            className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
          >
            Reiniciar tentativa de conexão
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}
    </div>
  );
}
