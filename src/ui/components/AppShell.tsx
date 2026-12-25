import type { ReactNode } from 'react';
import {
  Bell,
  Calculator,
  CreditCard,
  Crown,
  History,
  Home,
  Moon,
  Settings,
  Sun,
  Users,
  WifiOff,
} from 'lucide-react';

export type ActiveTab = 'pos' | 'card' | 'requests' | 'history' | 'leader' | 'lobby';

interface AppShellProps {
  children: ReactNode;
  inRoom: boolean;
  isLeader: boolean;
  roomTitle?: string;
  roomShortCode?: string;
  activeTab?: ActiveTab;
  pendingRequestsCount?: number;
  isBrowserOffline: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onGoHome: () => void;
  onOpenSettings: () => void;
  onSelectTab?: (tab: ActiveTab) => void;
}

export function AppShell({
  children,
  inRoom,
  isLeader,
  roomTitle,
  roomShortCode,
  activeTab,
  pendingRequestsCount = 0,
  isBrowserOffline,
  isDark,
  onToggleTheme,
  onGoHome,
  onOpenSettings,
  onSelectTab,
}: AppShellProps) {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-bold text-sm">
              BD
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">
                {inRoom && roomTitle ? roomTitle : 'Banco Digital'}
              </p>
              <p className="font-mono-num text-[11px] text-[var(--text-secondary)] truncate">
                {inRoom && roomShortCode ? `SALA ${roomShortCode}` : 'Maquininha Multiplayer'}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {inRoom && (
              <button
                type="button"
                onClick={onGoHome}
                aria-label="Ir para tela inicial"
                className="flex size-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Home className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
              className="flex size-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Abrir configurações"
              className="flex size-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Settings className="size-4" />
            </button>
          </div>
        </div>

        {isBrowserOffline && (
          <div className="border-t border-[var(--amber)]/30 bg-[var(--amber-soft)] px-4 py-1.5 text-center text-[11px] font-medium text-[var(--amber)] flex items-center justify-center gap-1.5">
            <WifiOff className="size-3.5" />
            <span>Navegador sem acesso à internet (modo cache local ativo).</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        className={`mx-auto w-full max-w-2xl flex-1 px-4 pt-5 ${
          inRoom ? 'pb-24' : 'pb-10'
        }`}
      >
        {children}
      </main>

      {/* Bottom Tab Navigation inside active room */}
      {inRoom && onSelectTab && (
        <nav
          aria-label="Navegação da partida"
          className="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="mx-auto grid max-w-2xl grid-cols-5">
            {(
              [
                { id: 'pos', label: 'Maquininha', Icon: Calculator },
                { id: 'card', label: 'Cartão', Icon: CreditCard },
                {
                  id: 'requests',
                  label: 'Pedidos',
                  Icon: Bell,
                  badge: pendingRequestsCount,
                },
                { id: 'history', label: 'Extrato', Icon: History },
                isLeader
                  ? { id: 'leader', label: 'Líder', Icon: Crown }
                  : { id: 'lobby', label: 'Mesa', Icon: Users },
              ] as Array<{
                id: ActiveTab;
                label: string;
                Icon: typeof Calculator;
                badge?: number;
              }>
            ).map(({ id, label, Icon, badge }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
                    active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="relative">
                    <Icon className="size-5" aria-hidden="true" />
                    {badge !== undefined && badge > 0 && (
                      <span className="absolute -right-2 -top-1.5 flex min-w-[16px] h-4 items-center justify-center rounded-full bg-[var(--danger)] px-1 font-mono-num text-[10px] font-bold text-white">
                        {badge}
                      </span>
                    )}
                  </div>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
