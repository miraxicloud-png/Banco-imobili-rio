import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, ClipboardPaste, ImageUp } from 'lucide-react';
import { QRChunkAccumulator } from '../../net/signaling';

interface QRScannerProps {
  label: string;
  placeholder?: string;
  onDecoded: (payload: string) => void;
}

export function QRScanner({
  label,
  placeholder = 'Cole aqui o código SBI1:... recebido do outro celular',
  onDecoded,
}: QRScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const accumulatorRef = useRef(new QRChunkAccumulator());

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    if (!cameraActive) return;

    let stream: MediaStream | null = null;
    let animId = 0;
    let cancelled = false;

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Navegador sem suporte à câmera neste contexto (verifique HTTPS).');
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const scanLoop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'attemptBoth',
              });
              if (code?.data) {
                try {
                  const res = accumulatorRef.current.feed(code.data);
                  if (res.complete && res.assembled) {
                    setCameraActive(false);
                    setProgressText(null);
                    onDecoded(res.assembled);
                    return;
                  }
                  setProgressText(`Lendo QR sequencial: ${res.receivedCount} de ${res.total}`);
                } catch (err) {
                  setInputError(err instanceof Error ? err.message : 'QR inválido.');
                }
              }
            }
          }
          animId = requestAnimationFrame(scanLoop);
        };
        animId = requestAnimationFrame(scanLoop);
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? err.message
            : 'Não foi possível acessar a câmera. Use a opção de colar texto abaixo.'
        );
        setCameraActive(false);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      cancelAnimationFrame(animId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraActive, onDecoded]);

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setInputError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Falha ao processar imagem.');
      ctx.drawImage(bitmap, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!code?.data) {
        throw new Error('Nenhum QR Code encontrado nesta imagem.');
      }
      const res = accumulatorRef.current.feed(code.data);
      if (res.complete && res.assembled) {
        setProgressText(null);
        onDecoded(res.assembled);
      } else {
        setProgressText(`Parte ${res.receivedCount} de ${res.total} lida. Envie a próxima.`);
      }
    } catch (err) {
      setInputError(err instanceof Error ? err.message : 'Não foi possível ler o QR Code da imagem.');
    }
  };

  const handleManualSubmit = () => {
    setInputError(null);
    const trimmed = manualText.trim();
    if (!trimmed) {
      setInputError('Cole ou digite o código de conexão.');
      return;
    }
    try {
      const res = accumulatorRef.current.feed(trimmed);
      if (res.complete && res.assembled) {
        setProgressText(null);
        onDecoded(res.assembled);
      } else {
        setManualText('');
        setProgressText(`Parte ${res.receivedCount} de ${res.total} recebida.`);
      }
    } catch (err) {
      setInputError(err instanceof Error ? err.message : 'Código inválido.');
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[var(--text-primary)]">{label}</p>
        <div className="flex items-center gap-2">
          <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-muted)]">
            <ImageUp className="size-4" />
            <span>Imagem</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleImageUpload(e.target.files?.[0])}
            />
          </label>

          <button
            type="button"
            onClick={() => {
              setCameraError(null);
              setInputError(null);
              setCameraActive((prev) => !prev);
            }}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold cursor-pointer ${
              cameraActive
                ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                : 'bg-[var(--accent)] text-[var(--accent-ink)]'
            }`}
          >
            {cameraActive ? (
              <>
                <CameraOff className="size-4" />
                <span>Parar câmera</span>
              </>
            ) : (
              <>
                <Camera className="size-4" />
                <span>Usar câmera</span>
              </>
            )}
          </button>
        </div>
      </div>

      {cameraActive && (
        <div className="relative overflow-hidden rounded-xl border border-[var(--accent)]/40 bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full max-h-64 object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />
          <div className="pointer-events-none absolute inset-0 border-2 border-emerald-400/50 rounded-xl" />
        </div>
      )}

      {progressText && (
        <div className="rounded-xl border border-[var(--amber)]/30 bg-[var(--amber-soft)] px-3 py-2 text-xs font-medium text-[var(--amber)]">
          {progressText}
        </div>
      )}

      {cameraError && (
        <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {cameraError}
        </div>
      )}

      <div className="space-y-2">
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Ou cole o código em texto
        </label>
        <textarea
          value={manualText}
          onChange={(e) => {
            setManualText(e.target.value);
            if (inputError) setInputError(null);
          }}
          rows={3}
          placeholder={placeholder}
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono-num text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:outline-none"
        />
        {inputError && <p className="text-xs text-[var(--danger)]">{inputError}</p>}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                const clip = await navigator.clipboard.readText();
                setManualText(clip);
              } catch {
                setInputError('Sem permissão para colar automaticamente. Cole manualmente acima.');
              }
            }}
            className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-muted)]"
          >
            <ClipboardPaste className="size-4" />
            <span>Colar</span>
          </button>
          <button
            type="button"
            onClick={handleManualSubmit}
            className="min-h-[42px] rounded-xl bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-ink)] cursor-pointer hover:brightness-110"
          >
            Validar código
          </button>
        </div>
      </div>
    </div>
  );
}
