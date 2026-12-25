import { useState } from 'react';
import { ArrowLeft, Download, Upload, ShieldCheck, KeyRound } from 'lucide-react';
import type { DeviceIdentity, RoomState } from '../../domain/types';

interface BackupScreenProps {
  leaderRooms: RoomState[];
  identity: DeviceIdentity | null;
  onBack: () => void;
  onExportRoom: (room: RoomState) => Promise<void>;
  onImportRoomJson: (jsonText: string) => Promise<RoomState>;
  onExportIdentity: () => void;
  onImportIdentityJson: (jsonText: string) => Promise<void>;
}

export function BackupScreen({
  leaderRooms,
  identity,
  onBack,
  onExportRoom,
  onImportRoomJson,
  onExportIdentity,
  onImportIdentityJson,
}: BackupScreenProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRoomFile = async (file: File | undefined) => {
    if (!file) return;
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const text = await file.text();
      const restored = await onImportRoomJson(text);
      setStatusMsg(
        `Sala "${restored.name}" (${restored.shortCode}) restaurada e validada com sucesso!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao importar backup.');
    }
  };

  const handleIdentityFile = async (file: File | undefined) => {
    if (!file) return;
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const text = await file.text();
      await onImportIdentityJson(text);
      setStatusMsg('Identidade criptográfica do dispositivo restaurada.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao restaurar identidade.');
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
          <h1 className="text-xl font-bold tracking-tight">Backup e recuperação</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Exporte ou restaure salas completas em JSON com verificação de integridade.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-3 text-xs font-semibold text-[var(--accent)]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--danger)]">
          {errorMsg}
        </div>
      )}

      {/* Import Room Backup */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Upload className="size-4 text-[var(--accent)]" />
          <h2 className="text-sm font-bold">Importar backup de sala (.json)</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Restaura salas, jogadores, saldos, identidades autorizadas e histórico completo. O sistema
          verifica o checksum SHA-256 e a consistência matemática do livro-razão.
        </p>
        <label className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-ink)] cursor-pointer">
          <Upload className="size-4" />
          <span>Selecionar arquivo JSON de backup</span>
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleRoomFile(e.target.files?.[0])}
          />
        </label>
      </section>

      {/* Export Leader Rooms */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-[var(--accent)]" />
          <h2 className="text-sm font-bold">Exportar salas salvas</h2>
        </div>
        {leaderRooms.length === 0 ? (
          <p className="text-xs text-[var(--text-tertiary)]">
            Nenhuma sala hospedada encontrada para exportar.
          </p>
        ) : (
          <div className="space-y-2">
            {leaderRooms.map((room) => (
              <div
                key={room.roomId}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{room.name}</p>
                  <p className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                    {room.shortCode} · {room.transactions.length} transações
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onExportRoom(room)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold cursor-pointer"
                >
                  <Download className="size-3.5" />
                  <span>Baixar</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Device Identity Backup */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4 text-[var(--amber)]" />
          <h2 className="text-sm font-bold">Identidade criptográfica deste navegador</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Guarde um backup da sua chave privada ECDSA P-256 ({identity?.keyFingerprint ?? '—'}) caso
          precise restaurar o mesmo perfil sem pedir recuperação ao líder.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportIdentity}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold cursor-pointer"
          >
            <Download className="size-3.5" />
            <span>Exportar chave</span>
          </button>
          <label className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold cursor-pointer">
            <Upload className="size-3.5" />
            <span>Restaurar chave</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleIdentityFile(e.target.files?.[0])}
            />
          </label>
        </div>
      </section>
    </div>
  );
}
