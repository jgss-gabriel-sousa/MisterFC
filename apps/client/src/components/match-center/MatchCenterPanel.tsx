import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Map as MapIcon,
  Minimize2,
  Maximize2,
  Swords,
  Users,
} from 'lucide-react';
import type {
  MatchInput,
  MatchResult,
  MatchSessionState,
} from '@misterfc/engine';
import {
  suggestTrainingFocusFromMatch,
  type CalendarFixture,
  type Club,
  type CompetitionRule,
  type MonthlyTrainingFocus,
  type SaveGame,
} from '@misterfc/world';
import { MatchContextTab } from './MatchContextTab.js';
import { MatchLineupsTab } from './MatchLineupsTab.js';
import { MatchMapsTab } from './MatchMapsTab.js';
import { MatchOverviewTab } from './MatchOverviewTab.js';
import { MatchStatsTab } from './MatchStatsTab.js';

export type MatchCenterTabId = 'overview' | 'stats' | 'lineups' | 'maps' | 'context';
export type MatchCenterViewMode = 'compact' | 'detailed';

export interface MatchCenterPanelProps {
  save: SaveGame;
  fixture: CalendarFixture;
  input: MatchInput;
  sessionState: MatchSessionState;
  completedResult: MatchResult | null;
  homeClub: Club | undefined;
  awayClub: Club | undefined;
  comp: CompetitionRule | undefined;
  humanClubId: string;
  playerNameById: Readonly<Record<string, string>>;
  defaultViewMode?: MatchCenterViewMode;
  isHistoricalInspection?: boolean;
  onApplyTrainingFocus?: (focus: MonthlyTrainingFocus) => void;
}

const TABS: ReadonlyArray<{ id: MatchCenterTabId; label: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Resumo', icon: Activity },
  { id: 'stats', label: 'Estatísticas', icon: BarChart3 },
  { id: 'lineups', label: 'Escalações & Notas', icon: Users },
  { id: 'maps', label: 'Mapas', icon: MapIcon },
  { id: 'context', label: 'H2H / Contexto', icon: Swords },
];

export function MatchCenterPanel({
  save,
  fixture,
  input,
  sessionState,
  completedResult,
  homeClub,
  awayClub,
  comp,
  humanClubId,
  playerNameById,
  defaultViewMode = 'compact',
  isHistoricalInspection = false,
  onApplyTrainingFocus,
}: MatchCenterPanelProps) {
  const [viewMode, setViewMode] = useState<MatchCenterViewMode>(defaultViewMode);
  const [activeTab, setActiveTab] = useState<MatchCenterTabId>('overview');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedEventIndex, setSelectedEventIndex] = useState<number | null>(null);

  const telemetry = completedResult?.telemetry ?? sessionState.telemetry;
  const events = completedResult?.events ?? sessionState.events;
  const playerStats = completedResult?.playerStats;

  const homeShortName = homeClub?.shortName ?? input.homeTeam.name.slice(0, 3).toUpperCase();
  const awayShortName = awayClub?.shortName ?? input.awayTeam.name.slice(0, 3).toUpperCase();
  const homeColor = homeClub?.primaryColor ?? '#16a34a';
  const awayColor = awayClub?.primaryColor ?? '#2563eb';

  const leagueAvgByPosition = useMemo(() => {
    const sums: Record<string, number> = {};
    const counts: Record<string, number> = {};
    for (const tracker of Object.values(save.playerSeasonStats)) {
      if (tracker.ratingCount <= 0) continue;
      const avg = tracker.ratingSum / tracker.ratingCount;
      sums[tracker.naturalPosition] = (sums[tracker.naturalPosition] ?? 0) + avg;
      counts[tracker.naturalPosition] = (counts[tracker.naturalPosition] ?? 0) + 1;
    }
    const result: Record<string, number> = {};
    for (const pos of ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA']) {
      result[pos] = counts[pos] ? sums[pos]! / counts[pos]! : 6.6;
    }
    return result;
  }, [save.playerSeasonStats]);

  const trainingSuggestion = useMemo(
    () => (completedResult ? suggestTrainingFocusFromMatch(completedResult, humanClubId) : null),
    [completedResult, humanClubId],
  );

  const handleOpenPlayerOnMap = (playerId: string) => {
    setSelectedPlayerId(playerId);
    setActiveTab('maps');
  };

  return (
    <section
      data-testid="match-center-panel"
      data-view-mode={viewMode}
      className="flex shrink-0 flex-col gap-2.5 rounded-xl border border-slate-800 bg-slate-900/95 p-3 shadow-lg"
    >
      {/* Cabecalho: titulo + toggle compacto/detalhado */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100">
            Central de Partida
          </h3>
          {isHistoricalInspection && (
            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
              Análise Pós-Jogo
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="match-center-mode-toggle"
          onClick={() => setViewMode((prev) => (prev === 'compact' ? 'detailed' : 'compact'))}
          className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
        >
          {viewMode === 'compact' ? (
            <>
              <Maximize2 className="h-3 w-3 text-emerald-400" />
              <span>Modo Detalhado</span>
            </>
          ) : (
            <>
              <Minimize2 className="h-3 w-3 text-amber-400" />
              <span>Modo Compacto</span>
            </>
          )}
        </button>
      </div>

      {/* Modo Compacto: resumo rapido de posse/chutes/xG */}
      {viewMode === 'compact' ? (
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
            <div className="text-[10px] text-slate-400">Posse</div>
            <div className="tabular-nums font-bold text-slate-100">
              <span className="text-emerald-300">
                {sessionState.liveStats.homePossessionPct.toFixed(0)}%
              </span>
              {' · '}
              <span className="text-sky-300">
                {sessionState.liveStats.awayPossessionPct.toFixed(0)}%
              </span>
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
            <div className="text-[10px] text-slate-400">Chutes (Alvo)</div>
            <div className="tabular-nums font-bold text-slate-100">
              {sessionState.liveStats.homeShots} ({sessionState.liveStats.homeShotsOnTarget}) ·{' '}
              {sessionState.liveStats.awayShots} ({sessionState.liveStats.awayShotsOnTarget})
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
            <div className="text-[10px] text-slate-400">xG</div>
            <div className="tabular-nums font-bold text-amber-300">
              {sessionState.liveStats.homeXg.toFixed(2)} · {sessionState.liveStats.awayXg.toFixed(2)}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Barra das 5 abas */}
          <div
            role="tablist"
            aria-label="Abas da Central de Partida"
            className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`mc-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition ${
                    isActive
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div role="tabpanel" className="min-h-0 overflow-y-auto">
            {activeTab === 'overview' && (
              <MatchOverviewTab
                events={events}
                telemetry={telemetry}
                playerStats={playerStats}
                completedResult={completedResult}
                homeTeamId={input.homeTeam.clubId}
                homeShortName={homeShortName}
                awayShortName={awayShortName}
                humanClubId={humanClubId}
                playerNameById={playerNameById}
                selectedEventIndex={selectedEventIndex}
                onSelectEvent={setSelectedEventIndex}
                onSelectPlayer={(pid) => {
                  setSelectedPlayerId(pid);
                  setActiveTab('lineups');
                }}
                trainingSuggestion={trainingSuggestion}
                onApplyTrainingFocus={onApplyTrainingFocus}
                isHistoricalInspection={isHistoricalInspection}
              />
            )}

            {activeTab === 'stats' &&
              (telemetry ? (
                <MatchStatsTab
                  telemetry={telemetry}
                  homeShortName={homeShortName}
                  awayShortName={awayShortName}
                />
              ) : (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                  Telemetria detalhada disponível apenas para partidas simuladas em modo completo.
                </div>
              ))}

            {activeTab === 'lineups' && (
              <MatchLineupsTab
                homeTeamId={input.homeTeam.clubId}
                awayTeamId={input.awayTeam.clubId}
                homeShortName={homeShortName}
                awayShortName={awayShortName}
                homeFormation={sessionState.homeTactics.formation}
                awayFormation={sessionState.awayTactics.formation}
                homeColor={homeColor}
                awayColor={awayColor}
                homeStarters={sessionState.homeStarters}
                awayStarters={sessionState.awayStarters}
                livePlayerRatings={sessionState.livePlayerRatings}
                playerStats={playerStats}
                telemetry={telemetry}
                playerNameById={playerNameById}
                seasonStatsByPlayerId={save.playerSeasonStats}
                leagueAvgByPosition={leagueAvgByPosition}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                onOpenPlayerOnMap={handleOpenPlayerOnMap}
              />
            )}

            {activeTab === 'maps' &&
              (telemetry ? (
                <MatchMapsTab
                  telemetry={telemetry}
                  homeTeamId={input.homeTeam.clubId}
                  awayTeamId={input.awayTeam.clubId}
                  homeShortName={homeShortName}
                  awayShortName={awayShortName}
                  homeColor={homeColor}
                  awayColor={awayColor}
                  playerNameById={playerNameById}
                  selectedPlayerId={selectedPlayerId}
                  onClearPlayer={() => setSelectedPlayerId(null)}
                  onSelectPlayer={(pid) => setSelectedPlayerId(pid)}
                />
              ) : (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                  Mapas espaciais disponíveis apenas para partidas simuladas em modo completo.
                </div>
              ))}

            {activeTab === 'context' && (
              <MatchContextTab
                save={save}
                fixture={fixture}
                homeClub={homeClub}
                awayClub={awayClub}
                comp={comp}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}
