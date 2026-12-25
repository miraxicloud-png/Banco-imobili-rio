import { useState } from 'react';
import {
  ArrowLeft,
  Crown,
  Download,
  Play,
  Trash2,
  UserCheck,
  PlusCircle,
} from 'lucide-react';
import type { ClientRoomMembership, RoomState } from '../../domain/types';
import { formatDateTime, getRoomStatusLabel } from '../../utils/format';
import { AlertDialog } from '../components/AlertDialog';

interface MyRoomsScreenProps {
  leaderRooms: RoomState[];
  clientMemberships: ClientRoomMembership[];
  onBack: () => void;
  onCreateNew: () => void;
  onContinueLeaderRoom: (room: RoomState) => void;
  onOpenClientMembership: (membership: ClientRoomMembership) => void;
  onExportRoomBackup: (room: RoomState) => Promise<void>;
  onDeleteLeaderRoom: (roomId: string) => Promise<void>;
  onDeleteClientMembership: (roomId: string) => Promise<void>;
}

export function MyRoomsScreen({
  leaderRooms,
  clientMemberships,
  onBack,
  onCreateNew,
  onContinueLeaderRoom,
  onOpenClientMembership,
  onExportRoomBackup,
  onDeleteLeaderRoom,
  onDeleteClientMembership,
}: MyRoomsScreenProps) {
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'leader' | 'client';
    roomId: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'leader') {
        await onDeleteLeaderRoom(deleteTarget.roomId);
      } else {
        await onDeleteClientMembership(deleteTarget.roomId);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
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
            <h1 className="text-xl font-bold tracking-tight">Minhas salas</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Persistência local automática em IndexedDB.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-ink)] cursor-pointer"
        >
          <PlusCircle className="size-4" />
          <span>Nova</span>
        </button>
      </div>

      {/* Leader Rooms */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Salas hospedadas por você (Líder)
        </h2>

        {leaderRooms.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              Você ainda não criou nenhuma sala neste navegador.
            </p>
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[42px] rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-ink)] cursor-pointer"
            >
              Criar primeira sala
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {leaderRooms.map((room) => {
              const activeCount = room.players.filter((p) => p.status === 'active').length;
              return (
                <article
                  key={room.roomId}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Crown className="size-4 text-amber-400 shrink-0" aria-hidden="true" />
                        <h3 className="text-base font-bold truncate">{room.name}</h3>
                      </div>
                      <p className="mt-0.5 font-mono-num text-xs text-[var(--text-secondary)]">
                        Código: {room.shortCode} · {activeCount}/{room.settings.maxPlayers} jogadores
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      {getRoomStatusLabel(room.status)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--text-tertiary)]">
                    <div>Criada em: {formatDateTime(room.createdAt)}</div>
                    <div className="text-right">Atividade: {formatDateTime(room.updatedAt)}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onContinueLeaderRoom(room)}
                      className="flex-1 min-w-[130px] min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-ink)] cursor-pointer"
                    >
                      <Play className="size-4" />
                      <span>Continuar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void onExportRoomBackup(room)}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-muted)]"
                    >
                      <Download className="size-4" />
                      <span>Exportar backup</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ kind: 'leader', roomId: room.roomId, name: room.name })
                      }
                      aria-label={`Excluir sala ${room.name}`}
                      className="min-h-[42px] inline-flex items-center justify-center rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 text-xs font-medium text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Client Memberships */}
      {clientMemberships.length > 0 && (
        <section className="space-y-3 pt-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Salas que você participa (Jogador)
          </h2>
          <div className="space-y-3">
            {clientMemberships.map((m) => (
              <article
                key={m.roomId}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <UserCheck className="size-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                      <h3 className="text-base font-bold truncate">{m.roomName}</h3>
                    </div>
                    <p className="mt-0.5 font-mono-num text-xs text-[var(--text-secondary)]">
                      {m.shortCode} · Seu cartão: {m.playerName}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--text-tertiary)]">
                    Sync: {formatDateTime(m.lastSyncedAt)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenClientMembership(m)}
                    className="flex-1 min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-muted)]"
                  >
                    Abrir cartão / Reconectar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({ kind: 'client', roomId: m.roomId, name: m.roomName })
                    }
                    aria-label={`Remover histórico da sala ${m.roomName}`}
                    className="min-h-[42px] rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 text-xs font-medium text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <AlertDialog
        open={deleteTarget !== null}
        title="Excluir sala salva?"
        description={
          deleteTarget?.kind === 'leader'
            ? `A sala "${deleteTarget.name}", incluindo todos os saldos, jogadores e histórico de transações, será apagada permanentemente deste navegador.`
            : `Os dados em cache da sala "${deleteTarget?.name ?? ''}" serão removidos deste dispositivo.`
        }
        confirmLabel="Excluir definitivamente"
        tone="danger"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
