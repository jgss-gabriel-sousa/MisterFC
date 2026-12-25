import { useEffect, type ReactNode } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  ListOrdered,
  Lock,
  Mail,
  Save,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useGame, type ScreenId } from '../state/game-store.js';
import { ClubBadge } from './ClubBadge.js';

export const FIXED_NAV_SCREENS: ReadonlyArray<{
  id: Exclude<ScreenId, 'matchday'>;
  label: string;
  shortLabel: string;
  shortcut: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'hub', label: 'Painel', shortLabel: 'Painel', shortcut: '1', icon: LayoutDashboard },
  { id: 'messages', label: 'Mensagens', shortLabel: 'Msgs', shortcut: '2', icon: Mail },
  { id: 'squad', label: 'Elenco & Tática', shortLabel: 'Elenco', shortcut: '3', icon: Users },
  { id: 'market', label: 'Mercado & Olheiros', shortLabel: 'Mercado', shortcut: '4', icon: Briefcase },
  { id: 'finances', label: 'Finanças', shortLabel: 'Finanças', shortcut: '5', icon: Wallet },
  { id: 'youth', label: 'Categorias de Base', shortLabel: 'Base', shortcut: '6', icon: GraduationCap },
  { id: 'club', label: 'Clube', shortLabel: 'Clube', shortcut: '7', icon: Building2 },
  { id: 'standings', label: 'Classificação', shortLabel: 'Tabela', shortcut: '8', icon: ListOrdered },
  { id: 'world', label: 'Histórico & Troféus', shortLabel: 'Troféus', shortcut: '9', icon: Award },
];

const UNEMPLOYED_NAV_IDS = new Set<Exclude<ScreenId, 'matchday'>>([
  'hub',
  'messages',
  'standings',
  'world',
]);

export const TOAST_AUTO_DISMISS_MS = 4500;

export function AppShell({ children }: { children: ReactNode }) {
  const {
    save,
    humanClub,
    humanManager,
    isDebugMode,
    isUnemployed,
    activeScreen,
    setActiveScreen,
    isMatchLocked,
    unreadMessagesCount,
    switchHumanClub,
    saveCareer,
    openStartScreen,
    simulationProgress,
    toast,
    dismissToast,
  } = useGame();

  const visibleNavScreens = isUnemployed
    ? FIXED_NAV_SCREENS.filter((s) => UNEMPLOYED_NAV_IDS.has(s.id)).map((s) =>
        s.id === 'hub' ? { ...s, label: 'Carreira Livre', shortLabel: 'Livre' } : s,
      )
    : FIXED_NAV_SCREENS;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isMatchLocked) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveCareer();
        return;
      }

      if (event.key === 'F2') {
        event.preventDefault();
        void saveCareer();
        return;
      }

      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        return;
      }

      const idx = Number(event.key) - 1;
      if (!event.ctrlKey && !event.metaKey && !event.altKey && idx >= 0 && idx < visibleNavScreens.length) {
        const screen = visibleNavScreens[idx];
        if (screen) {
          setActiveScreen(screen.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMatchLocked, saveCareer, setActiveScreen, visibleNavScreens]);

  useEffect(() => {
    if (!toast) return;
    const timerId = window.setTimeout(() => {
      dismissToast();
    }, TOAST_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timerId);
  }, [dismissToast, toast]);

  const activeLabel =
    activeScreen === 'matchday'
      ? 'Dia de Jogo (Partida em Destaque)'
      : (visibleNavScreens.find((s) => s.id === activeScreen)?.label ?? 'MisterFC');

  return (
    <div className="h-screen overflow-hidden bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Sidebar Desktop (>= 1024px) */}
      <aside
        className={`hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-800 lg:bg-slate-900/95 transition-opacity ${
          isMatchLocked ? 'opacity-50' : 'opacity-100'
        }`}
      >
        <div className="border-b border-slate-800 px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            {isUnemployed ? (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40">
                <Briefcase className="h-4 w-4" />
              </div>
            ) : (
              <ClubBadge club={humanClub} size="md" />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                MisterFC
              </div>
              <div className="truncate text-sm font-bold text-slate-100">
                {isUnemployed ? (humanManager?.name ?? 'Desempregado') : humanClub.name}
              </div>
            </div>
          </div>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 space-y-1 p-2.5 overflow-y-auto">
          {visibleNavScreens.map((screen, navIndex) => {
            const Icon = screen.icon;
            const active = activeScreen === screen.id;
            return (
              <button
                key={screen.id}
                type="button"
                disabled={isMatchLocked}
                aria-disabled={isMatchLocked ? 'true' : undefined}
                onClick={() => setActiveScreen(screen.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[40px] w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                  isMatchLocked
                    ? 'cursor-not-allowed text-slate-500'
                    : active
                      ? 'bg-emerald-600/20 text-emerald-300 ring-1 ring-emerald-500/40'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{screen.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {screen.id === 'messages' && unreadMessagesCount > 0 && (
                    <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 tabular-nums">
                      {unreadMessagesCount}
                    </span>
                  )}
                  <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                    {navIndex + 1}
                  </kbd>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 px-3.5 py-2.5 text-xs text-slate-400">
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
        </div>
      </aside>

      {/* Conteudo Principal sem scroll externo */}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-b border-slate-800 bg-slate-950/95 px-4 py-2">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {isUnemployed ? (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40 lg:hidden">
                  <Briefcase className="h-3.5 w-3.5" />
                </div>
              ) : (
                <ClubBadge club={humanClub} size="sm" className="lg:hidden" />
              )}
              <div>
                <h1 className="flex items-center gap-2 text-sm font-bold text-slate-100 sm:text-base">
                  <span>{activeLabel}</span>
                  {isMatchLocked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <Lock className="h-3 w-3" />
                      Partida ao Vivo
                    </span>
                  )}
                </h1>
                <p className="text-[11px] text-slate-400 tabular-nums lg:hidden">
                  {save.season.year} · Sem {save.season.currentWeek}/52
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isDebugMode ? (
                <>
                  <label className="sr-only" htmlFor="club-switcher">
                    Clube ativo
                  </label>
                  <select
                    id="club-switcher"
                    disabled={isMatchLocked || isUnemployed}
                    value={humanClub.id}
                    onChange={(e) => switchHumanClub(e.target.value)}
                    className="min-h-[34px] max-w-[160px] rounded-lg border border-amber-500/40 bg-slate-900 px-2 py-1 text-xs text-slate-100 disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-none"
                  >
                    {save.database.clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortName} · {c.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <div
                  data-testid="active-club-indicator"
                  data-club-id={isUnemployed ? 'unemployed' : humanClub.id}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-slate-200"
                >
                  {isUnemployed ? (
                    <span className="text-amber-300">Desempregado</span>
                  ) : (
                    <>
                      <span className="text-emerald-400">{humanClub.shortName}</span>
                      <span className="hidden sm:inline">{humanClub.name}</span>
                    </>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={isMatchLocked}
                onClick={() => void saveCareer()}
                title="Salvar progresso (Ctrl+S)"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5 text-emerald-400" />
                <span>Salvar</span>
              </button>

              <button
                type="button"
                disabled={isMatchLocked}
                onClick={openStartScreen}
                title="Carregar slot ou iniciar novo jogo"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Carregar / Menu</span>
              </button>
            </div>
          </div>
        </header>

        {simulationProgress && (
          <div
            data-testid="simulation-progress"
            className="shrink-0 border-b border-emerald-500/30 bg-emerald-950/60 px-4 py-1.5"
          >
            <div className="mx-auto flex max-w-7xl items-center gap-3 text-[11px] text-emerald-200">
              <span className="shrink-0 font-semibold">{simulationProgress.label}</span>
              <div
                role="progressbar"
                aria-label="Progresso da simulação"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={simulationProgress.percent}
                className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800"
              >
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${Math.max(4, Math.min(100, simulationProgress.percent))}%` }}
                />
              </div>
              <span className="shrink-0 tabular-nums font-bold">{simulationProgress.percent}%</span>
            </div>
          </div>
        )}

        {toast && (
          <div className="pointer-events-none absolute inset-x-0 top-14 z-40 flex justify-center px-4">
            <div
              role="status"
              className={`pointer-events-auto flex w-full max-w-lg items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-xs shadow-xl backdrop-blur-md ${
                toast.type === 'error'
                  ? 'border-rose-500/40 bg-rose-950/95 text-rose-200'
                  : toast.type === 'success'
                    ? 'border-emerald-500/40 bg-emerald-950/95 text-emerald-200'
                    : 'border-sky-500/40 bg-sky-950/95 text-sky-200'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Fechar aviso"
                className="rounded p-0.5 hover:bg-black/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col overflow-hidden p-3 pb-16 lg:pb-3">
          {children}
        </main>
      </div>

      {/* Bottom Bar Mobile (< 1024px) */}
      <nav
        aria-label="Navegação mobile"
        className={`fixed inset-x-0 bottom-0 z-30 grid ${isUnemployed ? 'grid-cols-4' : 'grid-cols-9'} border-t border-slate-800 bg-slate-900/95 backdrop-blur lg:hidden ${
          isMatchLocked ? 'opacity-45' : 'opacity-100'
        }`}
      >
        {visibleNavScreens.map((screen) => {
          const Icon = screen.icon;
          const active = activeScreen === screen.id;
          return (
            <button
              key={screen.id}
              type="button"
              disabled={isMatchLocked}
              aria-disabled={isMatchLocked ? 'true' : undefined}
              onClick={() => setActiveScreen(screen.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-0.5 py-1 text-[9px] font-medium ${
                isMatchLocked
                  ? 'cursor-not-allowed text-slate-600'
                  : active
                    ? 'text-emerald-400'
                    : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-full">{screen.shortLabel}</span>
              {screen.id === 'messages' && unreadMessagesCount > 0 && (
                <span className="absolute right-1.5 top-1 h-2 w-2 rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
