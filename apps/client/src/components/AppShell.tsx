import { useEffect, type ReactNode } from 'react';
import {
  Briefcase,
  Building2,
  FolderOpen,
  Globe2,
  LayoutDashboard,
  PlayCircle,
  Save,
  Users,
  X,
} from 'lucide-react';
import { useGame, type ScreenId } from '../state/game-store.js';
import { formatCurrency } from '../utils/formatters.js';

export const FIXED_NAV_SCREENS: ReadonlyArray<{
  id: ScreenId;
  label: string;
  shortLabel: string;
  shortcut: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'hub', label: 'Painel', shortLabel: 'Painel', shortcut: '1', icon: LayoutDashboard },
  { id: 'squad', label: 'Elenco & Tática', shortLabel: 'Elenco', shortcut: '2', icon: Users },
  { id: 'matchday', label: 'Dia de Jogo', shortLabel: 'Jogo', shortcut: '3', icon: PlayCircle },
  { id: 'market', label: 'Mercado & Olheiros', shortLabel: 'Mercado', shortcut: '4', icon: Briefcase },
  { id: 'club', label: 'Clube & Base', shortLabel: 'Clube', shortcut: '5', icon: Building2 },
  { id: 'world', label: 'Mundo & Histórico', shortLabel: 'Mundo', shortcut: '6', icon: Globe2 },
];

export function AppShell({ children }: { children: ReactNode }) {
  const {
    save,
    humanClub,
    activeScreen,
    setActiveScreen,
    switchHumanClub,
    saveCareer,
    loadCareer,
    toast,
    dismissToast,
  } = useGame();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        return;
      }

      const idx = Number(event.key) - 1;
      if (!event.ctrlKey && !event.metaKey && !event.altKey && idx >= 0 && idx < FIXED_NAV_SCREENS.length) {
        const screen = FIXED_NAV_SCREENS[idx];
        if (screen) {
          setActiveScreen(screen.id);
        }
      }
      if (event.key === 'F2') {
        event.preventDefault();
        void saveCareer();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveCareer, setActiveScreen]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20 lg:pb-0 lg:flex">
      {/* Sidebar Desktop (>= 1024px) */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-800 lg:bg-slate-900/95">
        <div className="border-b border-slate-800 p-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-lg border-2 text-xs font-extrabold shadow"
              style={{
                backgroundColor: humanClub.primaryColor,
                borderColor: humanClub.secondaryColor,
                color: '#ffffff',
              }}
            >
              {humanClub.shortName}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                MisterFC
              </div>
              <div className="truncate text-sm font-bold text-slate-100">{humanClub.name}</div>
            </div>
          </div>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 space-y-1 p-3">
          {FIXED_NAV_SCREENS.map((screen) => {
            const Icon = screen.icon;
            const active = activeScreen === screen.id;
            return (
              <button
                key={screen.id}
                type="button"
                onClick={() => setActiveScreen(screen.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-600/20 text-emerald-300 ring-1 ring-emerald-500/40'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{screen.label}</span>
                </span>
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                  {screen.shortcut}
                </kbd>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3 text-xs text-slate-400">
          <div className="flex justify-between py-0.5">
            <span>Temporada</span>
            <span className="tabular-nums font-semibold text-slate-200">{save.season.year}</span>
          </div>
          <div className="flex justify-between py-0.5">
            <span>Semana</span>
            <span className="tabular-nums font-semibold text-slate-200">
              {save.season.currentWeek}/52
            </span>
          </div>
          <div className="flex justify-between py-0.5">
            <span>Caixa</span>
            <span className="tabular-nums font-semibold text-emerald-400">
              {formatCurrency(humanClub.finances.balance)}
            </span>
          </div>
        </div>
      </aside>

      {/* Conteudo Principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/95 px-4 py-2.5 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-md border text-[11px] font-bold lg:hidden"
                style={{
                  backgroundColor: humanClub.primaryColor,
                  borderColor: humanClub.secondaryColor,
                  color: '#ffffff',
                }}
              >
                {humanClub.shortName}
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-100 sm:text-base">
                  {FIXED_NAV_SCREENS.find((s) => s.id === activeScreen)?.label ?? 'MisterFC'}
                </h1>
                <p className="text-[11px] text-slate-400 tabular-nums lg:hidden">
                  {save.season.year} · Sem {save.season.currentWeek}/52 ·{' '}
                  <span className="text-emerald-400">{formatCurrency(humanClub.finances.balance)}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="club-switcher">
                Clube ativo
              </label>
              <select
                id="club-switcher"
                value={humanClub.id}
                onChange={(e) => switchHumanClub(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {save.database.clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortName} · {c.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void saveCareer()}
                title="Salvar progresso (F2)"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Save className="h-3.5 w-3.5 text-emerald-400" />
                <span>Salvar</span>
              </button>

              <button
                type="button"
                onClick={() => void loadCareer()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Carregar</span>
              </button>
            </div>
          </div>
        </header>

        {toast && (
          <div className="mx-auto mt-3 w-full max-w-7xl px-4">
            <div
              role="status"
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs sm:text-sm ${
                toast.type === 'error'
                  ? 'border-rose-500/40 bg-rose-950/60 text-rose-200'
                  : toast.type === 'success'
                    ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                    : 'border-sky-500/40 bg-sky-950/60 text-sky-200'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Fechar aviso"
                className="rounded p-1 hover:bg-black/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4">{children}</main>
      </div>

      {/* Bottom Bar Mobile (< 1024px) */}
      <nav
        aria-label="Navegação mobile"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-slate-800 bg-slate-900/95 backdrop-blur lg:hidden"
      >
        {FIXED_NAV_SCREENS.map((screen) => {
          const Icon = screen.icon;
          const active = activeScreen === screen.id;
          return (
            <button
              key={screen.id}
              type="button"
              onClick={() => setActiveScreen(screen.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] font-medium ${
                active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-full">{screen.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
