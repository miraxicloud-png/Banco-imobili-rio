import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, ChevronLeft, ChevronRight, Copy, Pause, Play } from 'lucide-react';
import { splitSignalIntoQRChunks } from '../../net/signaling';

interface QRDisplayProps {
  payload: string;
  title: string;
  subtitle?: string;
}

export function QRDisplay({ payload, title, subtitle }: QRDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chunks = useMemo(() => splitSignalIntoQRChunks(payload), [payload]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(chunks.length > 1);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setFrameIndex(0);
    setAutoPlay(chunks.length > 1);
  }, [chunks]);

  useEffect(() => {
    if (chunks.length <= 1 || !autoPlay) return;
    const timer = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % chunks.length);
    }, 1400);
    return () => clearInterval(timer);
  }, [chunks.length, autoPlay]);

  const activeChunk = chunks[frameIndex] ?? chunks[0] ?? '';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeChunk) return;
    void QRCode.toCanvas(canvas, activeChunk, {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: {
        dark: '#0B0E11',
        light: '#FFFFFF',
      },
    });
  }, [activeChunk]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback handled by manual select
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="text-center">
        <p className="text-sm font-semibold text-[var(--text-primary)]">{title}</p>
        {subtitle && (
          <p className="mt-1 text-xs text-[var(--text-secondary)] text-pretty">{subtitle}</p>
        )}
      </div>

      <div className="mt-4 flex flex-col items-center">
        <div className="rounded-2xl bg-white p-3 shadow-md">
          <canvas ref={canvasRef} className="block max-w-full h-auto" />
        </div>

        {chunks.length > 1 && (
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setFrameIndex((prev) => (prev - 1 + chunks.length) % chunks.length);
              }}
              aria-label="QR anterior"
              className="flex size-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] cursor-pointer"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="font-mono-num text-xs font-semibold px-2 text-[var(--text-secondary)]">
              Parte {frameIndex + 1} de {chunks.length}
            </span>
            <button
              type="button"
              onClick={() => setAutoPlay((p) => !p)}
              aria-label={autoPlay ? 'Pausar sequência' : 'Reproduzir sequência'}
              className="flex size-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] cursor-pointer"
            >
              {autoPlay ? <Pause className="size-4" /> : <Play className="size-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setFrameIndex((prev) => (prev + 1) % chunks.length);
              }}
              aria-label="Próximo QR"
              className="flex size-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] cursor-pointer"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 space-y-2">
        <button
          type="button"
          onClick={handleCopy}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="size-4 text-[var(--accent)]" />
              <span>Código copiado</span>
            </>
          ) : (
            <>
              <Copy className="size-4" />
              <span>Copiar código em texto ({payload.length} caracteres)</span>
            </>
          )}
        </button>

        <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs">
          <summary className="cursor-pointer font-medium text-[var(--text-secondary)]">
            Visualizar / selecionar texto manualmente
          </summary>
          <textarea
            readOnly
            value={payload}
            rows={3}
            onClick={(e) => (e.target as HTMLTextAreaElement).select()}
            className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 font-mono-num text-[11px] text-[var(--text-primary)] focus:outline-none"
          />
        </details>
      </div>
    </div>
  );
}
