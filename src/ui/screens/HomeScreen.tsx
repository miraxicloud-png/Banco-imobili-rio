import {
  PlusCircle,
  QrCode,
  FolderKanban,
  HardDriveDownload,
  Settings,
  ShieldCheck,
  Wifi,
  Smartphone,
} from 'lucide-react';

interface HomeScreenProps {
  leaderRoomsCount: number;
  joinedRoomsCount: number;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onNavigate: (
    screen: 'create_room' | 'join_room' | 'my_rooms' | 'backup' | 'settings'
  ) => void;
}

export function HomeScreen({
  leaderRoomsCount,
  joinedRoomsCount,
  canInstallPwa,
  onInstallPwa,
  onNavigate,
}: HomeScreenProps) {
  const totalRooms = leaderRoomsCount + joinedRoomsCount;

  return (
    <div className="space-y-6 animate-enter">
      {/* Asymmetric Fintech Hero */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
            <Wifi className="size-3.5" aria-hidden="true" />
            P2P Local via WebRTC
          </span>
          <span className="font-mono-num text-[11px] font-medium text-[var(--text-tertiary)]">
            100% OFFLINE-FIRST
          </span>
        </div>

        <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-balance text-[var(--text-primary)]">
          Maquininha Digital do Banco Imobiliário
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)] text-pretty">
          Substitua a maquininha física usando apenas os celulares dos jogadores na mesma rede Wi-Fi.
          Sem cadastro, sem servidores externos e com histórico auditável.
        </p>

        {/* Primary Actions */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('create_room')}
            className="min-h-[54px] flex items-center justify-between rounded-2xl bg-[var(--accent)] px-4 py-3 text-left text-[var(--accent-ink)] font-semibold shadow-sm hover:brightness-105 cursor-pointer"
          >
            <div>
              <span className="block text-base font-bold">Criar sala</span>
              <span className="block text-xs opacity-80">Seja o banqueiro líder da partida</span>
            </div>
            <PlusCircle className="size-6 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('join_room')}
            className="min-h-[54px] flex items-center justify-between rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-3 text-left text-[var(--text-primary)] font-semibold hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <div>
              <span className="block text-base font-bold">Entrar em sala</span>
              <span className="block text-xs text-[var(--text-secondary)]">
                Escanear QR Code ou colar convite
              </span>
            </div>
            <QrCode className="size-6 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* PWA Install Callout when available */}
      {canInstallPwa && (
        <section className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4">
          <div className="flex items-center gap-3 min-w-0">
            <Smartphone className="size-5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Instalar aplicativo na tela inicial
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Acesso em tela cheia e carregamento offline garantido.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onInstallPwa}
            className="min-h-[40px] shrink-0 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-ink)] cursor-pointer"
          >
            Instalar
          </button>
        </section>
      )}

      {/* Secondary Navigation Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('my_rooms')}
          className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--border-strong)] cursor-pointer"
        >
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Minhas salas</p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {totalRooms === 0
                ? 'Nenhuma partida salva'
                : `${totalRooms} ${totalRooms === 1 ? 'partida salva' : 'partidas salvas'}`}
            </p>
          </div>
          <FolderKanban className="size-5 text-[var(--accent)]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('backup')}
          className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--border-strong)] cursor-pointer"
        >
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Backup e recuperação</p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Exportar ou importar JSON
            </p>
          </div>
          <HardDriveDownload className="size-5 text-[var(--text-secondary)]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--border-strong)] cursor-pointer"
        >
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Configurações</p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Tema, sons, vibração e rede
            </p>
          </div>
          <Settings className="size-5 text-[var(--text-secondary)]" aria-hidden="true" />
        </button>
      </section>

      {/* Architecture Transparency Card */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="size-5 shrink-0 text-[var(--accent)] mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Como funciona a conexão local
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              O celular do líder guarda o livro-razão oficial no navegador (IndexedDB) e valida todas
              as transações. A conexão com os demais celulares usa WebRTC Data Channels diretamente na
              mesma rede Wi-Fi, com troca manual de QR Code ou texto — sem servidores de sinalização,
              nuvem ou STUN/TURN externos.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
