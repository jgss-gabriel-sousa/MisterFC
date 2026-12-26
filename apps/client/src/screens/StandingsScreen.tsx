import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Globe2, Trophy } from 'lucide-react';
import {
  computeLeagueStandings,
  getDeclarativeStageStandings,
  getNextClubFixture,
} from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { SortableTableHeader, type SortDirection } from '../components/SortableTableHeader.js';
import { useGame } from '../state/game-store.js';
import { ZONE_COLOR_STYLES } from '../utils/formatters.js';

type StandingsSortField =
  | 'position'
  | 'clubName'
  | 'points'
  | 'played'
  | 'wins'
  | 'draws'
  | 'losses'
  | 'goalDiff';

const STANDINGS_COLUMNS: ReadonlyArray<{
  field: StandingsSortField;
  label: string;
  align?: 'left' | 'right';
  className: string;
}> = [
  { field: 'position', label: '#', className: 'py-1.5 pr-2' },
  { field: 'clubName', label: 'Clube', className: 'py-1.5 px-2' },
  { field: 'points', label: 'Pts', align: 'right', className: 'py-1.5 px-2 text-right' },
  { field: 'played', label: 'J', align: 'right', className: 'py-1.5 px-2 text-right' },
  { field: 'wins', label: 'V', align: 'right', className: 'py-1.5 px-2 text-right' },
  { field: 'draws', label: 'E', align: 'right', className: 'py-1.5 px-2 text-right' },
  { field: 'losses', label: 'D', align: 'right', className: 'py-1.5 px-2 text-right' },
  { field: 'goalDiff', label: 'SG', align: 'right', className: 'py-1.5 pl-2 text-right' },
];

export const INTERNATIONAL_OPTION_ID = '__international__';

function isInternationalCompetition(comp: {
  countryId: string | null;
  type: string;
}): boolean {
  return (
    comp.countryId === null ||
    comp.type === 'continental' ||
    comp.type === 'clubWorldCup' ||
    comp.type === 'recopa'
  );
}

export function StandingsScreen() {
  const { save, humanClub, humanManager, isUnemployed, inspectCompletedMatch } = useGame();
  const reportFixtureIds = useMemo(
    () => new Set(save.recentMatchReports.map((r) => r.fixtureId)),
    [save.recentMatchReports],
  );

  const nextMatchCompId = useMemo(() => {
    if (isUnemployed) {
      const countryId = humanManager?.nationality ?? 'country_bra';
      const topLeague = save.database.competitions.find(
        (c) => c.type === 'league' && c.countryId === countryId && (c.divisionLevel ?? 1) === 1,
      );
      return topLeague?.id ?? save.database.competitions[0]?.id ?? '';
    }
    const nextFix = getNextClubFixture(save, humanClub.id);
    if (nextFix) return nextFix.competitionId;
    const primaryLeague = save.database.competitions.find(
      (c) => c.type === 'league' && c.clubIds.includes(humanClub.id),
    );
    return primaryLeague?.id ?? save.database.competitions[0]?.id ?? '';
  }, [humanClub.id, humanManager?.nationality, isUnemployed, save]);

  const initialComp = useMemo(
    () =>
      save.database.competitions.find((c) => c.id === nextMatchCompId) ??
      save.database.competitions[0],
    [nextMatchCompId, save.database.competitions],
  );

  const playableCountries = useMemo(() => {
    const filtered = save.database.manifest.countries.filter((country) =>
      save.database.competitions.some((comp) => comp.countryId === country.id),
    );
    return filtered.length > 0 ? filtered : save.database.manifest.countries;
  }, [save.database.competitions, save.database.manifest.countries]);

  const internationalCompetitions = useMemo(
    () => save.database.competitions.filter((c) => isInternationalCompetition(c)),
    [save.database.competitions],
  );

  const [selectedCountryId, setSelectedCountryId] = useState<string>(() => {
    if (initialComp?.countryId) return initialComp.countryId;
    if (initialComp && isInternationalCompetition(initialComp)) {
      return INTERNATIONAL_OPTION_ID;
    }
    return playableCountries[0]?.id ?? 'country_bra';
  });
  const [selectedCompId, setSelectedCompId] = useState<string>(nextMatchCompId);
  const [selectedStageId, setSelectedStageId] = useState<string>('');
  const [selectedRound, setSelectedRound] = useState<number>(1);
  const [sortField, setSortField] = useState<StandingsSortField>('position');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const handleStandingsSort = (field: StandingsSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDir(field === 'position' || field === 'clubName' ? 'asc' : 'desc');
  };

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );
  const playerById = useMemo(
    () => new Map(save.database.players.map((p) => [p.id, p])),
    [save.database.players],
  );

  const competitionsInScope = useMemo(
    () =>
      selectedCountryId === INTERNATIONAL_OPTION_ID
        ? internationalCompetitions
        : save.database.competitions.filter((c) => c.countryId === selectedCountryId),
    [internationalCompetitions, save.database.competitions, selectedCountryId],
  );

  const activeComp =
    competitionsInScope.find((c) => c.id === selectedCompId) ??
    competitionsInScope[0] ??
    save.database.competitions[0];

  const activePipeline = activeComp ? save.season.stagePipelines?.[activeComp.id] : undefined;
  const effectiveStages =
    activeComp && activeComp.stages.length > 0 && activePipeline ? activeComp.stages : [];
  const activeStage =
    effectiveStages.find((s) => s.id === selectedStageId) ??
    effectiveStages.find((s) => {
      const rt = activePipeline?.stages.find((x) => x.stageId === s.id);
      return rt?.phase === 'active';
    }) ??
    effectiveStages[0];

  const effectivePointsSystem =
    activeComp?.pointsSystem ?? save.database.manifest.eraRules.pointsSystem;

  useEffect(() => {
    if (!activeComp) return;
    const compFixtures = save.season.fixtures.filter((f) => f.competitionId === activeComp.id);
    const playedRounds = compFixtures.filter((f) => f.played).map((f) => f.round);
    const latestRound = playedRounds.length > 0 ? Math.max(...playedRounds) : 1;
    setSelectedRound(latestRound);
  }, [activeComp, save.season.fixtures]);

  const standings = useMemo(() => {
    if (!activeComp) return [];
    if (activeStage && activePipeline) {
      if (activeStage.kind === 'roundRobin' || activeStage.kind === 'swissLeague') {
        return getDeclarativeStageStandings(save, activeComp, activeStage.id);
      }
      return [];
    }
    if (
      activeComp.type === 'league' ||
      activeComp.type === 'state' ||
      activeComp.type === 'regional'
    ) {
      return computeLeagueStandings(activeComp, save.season.fixtures, {
        pointsSystem: effectivePointsSystem,
      });
    }
    return [];
  }, [activeComp, activePipeline, activeStage, effectivePointsSystem, save]);

  const sortedStandings = useMemo(() => {
    const factor = sortDir === 'asc' ? 1 : -1;
    return [...standings].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'position':
          cmp = a.position - b.position;
          break;
        case 'clubName': {
          const nameA = clubsById.get(a.clubId)?.name ?? a.clubId;
          const nameB = clubsById.get(b.clubId)?.name ?? b.clubId;
          cmp = nameA.localeCompare(nameB, 'pt-BR');
          break;
        }
        case 'points':
          cmp = a.points - b.points;
          break;
        case 'played':
          cmp = a.played - b.played;
          break;
        case 'wins':
          cmp = a.wins - b.wins;
          break;
        case 'draws':
          cmp = a.draws - b.draws;
          break;
        case 'losses':
          cmp = a.losses - b.losses;
          break;
        case 'goalDiff':
          cmp = a.goalDiff - b.goalDiff;
          break;
      }
      if (cmp !== 0) return cmp * factor;
      return a.position - b.position;
    });
  }, [clubsById, sortDir, sortField, standings]);

  const compFixtures = useMemo(
    () =>
      activeComp
        ? save.season.fixtures.filter((f) => f.competitionId === activeComp.id)
        : [],
    [activeComp, save.season.fixtures],
  );
  const activeTournament = activeComp ? save.season.tournaments?.[activeComp.id] : undefined;

  const groupTables = useMemo(() => {
    if (!activeComp) return [];
    if (activeStage && activePipeline && activeStage.kind === 'groups') {
      const rt = activePipeline.stages.find((s) => s.stageId === activeStage.id);
      return (rt?.groups ?? []).map((_, gIdx) => ({
        letter: String.fromCharCode(65 + gIdx),
        rows: getDeclarativeStageStandings(save, activeComp, activeStage.id, gIdx + 1),
      }));
    }
    if (!activeTournament || activeTournament.groups.length === 0) {
      return [];
    }
    return activeTournament.groups.map((groupClubs, gIdx) => {
      const gFixtures = save.season.fixtures.filter(
        (f) => f.competitionId === activeComp.id && f.groupIndex === gIdx + 1,
      );
      const syntheticRule = {
        ...activeComp,
        clubIds: groupClubs,
      };
      return {
        letter: String.fromCharCode(65 + gIdx),
        rows: computeLeagueStandings(syntheticRule, gFixtures, {
          pointsSystem: effectivePointsSystem,
        }),
      };
    });
  }, [activeComp, activePipeline, activeStage, activeTournament, effectivePointsSystem, save]);

  const knockoutMatchesByStage = useMemo(() => {
    if (!activeComp) return [];
    const ko = save.season.fixtures.filter(
      (f) =>
        f.competitionId === activeComp.id &&
        f.isKnockout &&
        (!activeStage || f.stageId === activeStage.id),
    );
    const byRound = new Map<number, { title: string; fixtures: typeof ko }>();
    for (const f of ko) {
      const groupTitle = (f.stageName ?? `Fase ${f.round}`).replace(/\s*\((Ida|Volta)\)$/i, '');
      const existing = byRound.get(f.round);
      if (existing) {
        existing.fixtures.push(f);
      } else {
        byRound.set(f.round, { title: groupTitle, fixtures: [f] });
      }
    }
    return Array.from(byRound.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v);
  }, [activeComp, save.season.fixtures]);

  const maxRound = useMemo(
    () => compFixtures.reduce((max, f) => Math.max(max, f.round), 1),
    [compFixtures],
  );
  const roundFixtures = useMemo(
    () => compFixtures.filter((f) => f.round === selectedRound),
    [compFixtures, selectedRound],
  );

  const competitionTopScorers = useMemo(() => {
    if (!activeComp) return [];
    const compClubs = new Set(activeComp.clubIds);
    return Object.values(save.playerSeasonStats)
      .filter((t) => {
        const compGoals = t.competitionGoals?.[activeComp.id];
        if (compGoals !== undefined) return compGoals > 0;
        return compClubs.has(t.clubId) && t.goals > 0;
      })
      .map((t) => ({
        ...t,
        compGoals: t.competitionGoals?.[activeComp.id] ?? t.goals,
      }))
      .sort((a, b) => b.compGoals - a.compGoals || b.assists - a.assists)
      .slice(0, 15);
  }, [activeComp, save.playerSeasonStats]);

  if (!activeComp) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 p-6 text-xs text-slate-400">
        Nenhuma competição cadastrada.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Cabecalho: Dois selects encadeados (Pais / Internacional + Campeonato) */}
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <Globe2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <select
            aria-label="País da visualização"
            value={selectedCountryId}
            onChange={(e) => {
              const cId = e.target.value;
              setSelectedCountryId(cId);
              const nextComps =
                cId === INTERNATIONAL_OPTION_ID
                  ? internationalCompetitions
                  : save.database.competitions.filter((c) => c.countryId === cId);
              setSelectedCompId(nextComps[0]?.id ?? '');
            }}
            className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-white"
          >
            {playableCountries.map((country) => (
              <option key={country.id} value={country.id}>
                {country.name} ({country.code})
              </option>
            ))}
            {internationalCompetitions.length > 0 && (
              <option value={INTERNATIONAL_OPTION_ID}>Internacional</option>
            )}
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-slate-300">
          <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
          <select
            aria-label="Campeonato da visualização"
            data-testid="competition-select"
            value={activeComp.id}
            onChange={(e) => setSelectedCompId(e.target.value)}
            className="min-h-[36px] min-w-[220px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-white"
          >
            {competitionsInScope.map((comp) => (
              <option key={comp.id} value={comp.id}>
                {comp.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Tabela (esquerda) + Artilharia e Rodadas (direita) */}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
        <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3 lg:col-span-7">
          <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
              {activeComp.name}
            </h2>
            <span className="text-[11px] text-slate-400">
              {activeComp.clubIds.length} participantes · {effectivePointsSystem.win} pts/V
            </span>
          </div>

          {effectiveStages.length > 0 && (
            <div
              data-testid="stage-selector"
              className="mb-2 flex shrink-0 flex-wrap gap-1.5"
              role="tablist"
              aria-label="Etapas da competição"
            >
              {effectiveStages.map((st) => {
                const isActive = activeStage?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    data-testid={`stage-tab-${st.id}`}
                    onClick={() => setSelectedStageId(st.id)}
                    className={`min-h-[30px] rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-emerald-600/25 text-emerald-200 ring-1 ring-emerald-500/50'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {st.name}
                  </button>
                );
              })}
            </div>
          )}

          {standings.length > 0 ? (
            <>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">Classificação de {activeComp.name}</caption>
                  <thead className="sticky top-0 bg-slate-900 text-slate-400">
                    <tr className="border-b border-slate-800">
                      {STANDINGS_COLUMNS.map((col) => (
                        <SortableTableHeader
                          key={col.field}
                          label={col.label}
                          isActive={sortField === col.field}
                          direction={sortDir}
                          align={col.align}
                          className={col.className}
                          testId={`standings-sort-${col.field}`}
                          onSort={() => handleStandingsSort(col.field)}
                        />
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {sortedStandings.map((row) => {
                      const club = clubsById.get(row.clubId);
                      const zone = row.zoneColor ? ZONE_COLOR_STYLES[row.zoneColor] : undefined;
                      const isHuman = !isUnemployed && row.clubId === humanClub.id;
                      return (
                        <tr
                          key={row.clubId}
                          data-testid={`standing-row-${row.clubId}`}
                          data-zone-color={row.zoneColor ?? 'none'}
                          className={`${zone?.barClass ?? ''} ${
                            isHuman ? 'bg-emerald-950/40 font-semibold' : 'hover:bg-slate-950/50'
                          }`}
                        >
                          <td className="py-1.5 pl-2 pr-2 tabular-nums text-slate-300">
                            {row.position}
                          </td>
                          <td className="py-1.5 px-2 text-slate-100">
                            <span className="inline-flex items-center gap-1.5">
                              <ClubBadge club={club} size="xs" />
                              <span>{club?.name ?? row.clubId}</span>
                            </span>
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums font-bold text-emerald-400">
                            {row.points}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-slate-300">
                            {row.played}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-slate-300">
                            {row.wins}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-slate-300">
                            {row.draws}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-slate-300">
                            {row.losses}
                          </td>
                          <td className="py-1.5 pl-2 text-right tabular-nums text-slate-300">
                            {row.goalDiff}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-2 flex shrink-0 flex-wrap gap-1.5">
                {Object.entries(ZONE_COLOR_STYLES).map(([colorKey, meta]) => (
                  <span
                    key={colorKey}
                    className={`rounded border px-1.5 py-0.5 text-[10px] ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-emerald-400">
                    {activeComp.type === 'continental'
                      ? 'Torneio Continental (Grupos & Mata-Mata no Calendário)'
                      : 'Copa Nacional Mata-Mata (Calendário da Temporada)'}
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    Partidas integradas ao calendário semanal de {save.season.year}.
                  </p>
                </div>
                {activeTournament?.phase === 'finished' && activeTournament.championClubId && (
                  <span className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-1 font-bold text-amber-300">
                    Campeão: {clubsById.get(activeTournament.championClubId)?.name ?? activeTournament.championClubId}
                  </span>
                )}
              </div>

              {groupTables.length > 0 && (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {groupTables.map((group) => (
                    <div
                      key={group.letter}
                      className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5"
                    >
                      <div
                        id={`group-heading-${group.letter}`}
                        className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300"
                      >
                        Grupo {group.letter}
                      </div>
                      <table
                        aria-labelledby={`group-heading-${group.letter}`}
                        className="w-full text-left text-[11px]"
                      >
                        <thead className="border-b border-slate-800 text-slate-400">
                          <tr>
                            <th scope="col" className="py-1 pr-1">#</th>
                            <th scope="col" className="py-1 px-1">Clube</th>
                            <th scope="col" className="py-1 px-1 text-right">Pts</th>
                            <th scope="col" className="py-1 px-1 text-right">J</th>
                            <th scope="col" className="py-1 pl-1 text-right">SG</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {group.rows.map((row) => {
                            const c = clubsById.get(row.clubId);
                            const isQual = row.position <= 2;
                            return (
                              <tr
                                key={row.clubId}
                                className={
                                  !isUnemployed && row.clubId === humanClub.id
                                    ? 'bg-emerald-950/40 font-bold'
                                    : isQual
                                      ? 'border-l-2 border-l-sky-500'
                                      : ''
                                }
                              >
                                <td className="py-1 pl-1 pr-1 tabular-nums text-slate-400">
                                  {row.position}
                                </td>
                                <td className="py-1 px-1 text-slate-100">
                                  <span className="inline-flex items-center gap-1">
                                    <ClubBadge club={c} size="xs" />
                                    <span className="truncate">{c?.shortName ?? row.clubId}</span>
                                  </span>
                                </td>
                                <td className="py-1 px-1 text-right tabular-nums font-bold text-emerald-400">
                                  {row.points}
                                </td>
                                <td className="py-1 px-1 text-right tabular-nums text-slate-300">
                                  {row.played}
                                </td>
                                <td className="py-1 pl-1 text-right tabular-nums text-slate-300">
                                  {row.goalDiff}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {knockoutMatchesByStage.length > 0 && (
                <div className="space-y-2.5">
                  {knockoutMatchesByStage.map((stageGroup, sIdx) => (
                    <div key={`${stageGroup.title}-${sIdx}`} className="space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        {stageGroup.title}
                      </div>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {stageGroup.fixtures.map((f) => {
                          const hc = clubsById.get(f.homeClubId);
                          const ac = clubsById.get(f.awayClubId);
                          return (
                            <div
                              key={f.id}
                              className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium text-slate-100">
                                <ClubBadge club={hc} size="xs" />
                                <span className="truncate">{hc?.shortName ?? f.homeClubId}</span>
                              </span>
                              <span className="mx-1.5 tabular-nums font-bold text-amber-300">
                                {f.played ? `${f.homeGoals}×${f.awayGoals}` : `Sem.${f.week}`}
                              </span>
                              <span className="flex min-w-0 flex-1 items-center justify-end gap-1.5 font-medium text-slate-100">
                                <span className="truncate">{ac?.shortName ?? f.awayClubId}</span>
                                <ClubBadge club={ac} size="xs" />
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <div className="mb-2 font-bold text-slate-200">
                  Clubes Participantes ({activeTournament?.participants.length ?? activeComp.clubIds.length})
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {(activeTournament?.participants ?? activeComp.clubIds).map((cid) => {
                    const c = clubsById.get(cid);
                    return (
                      <div
                        key={cid}
                        className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-900/80 px-2.5 py-1.5"
                      >
                        <span className="flex items-center gap-2 font-medium text-slate-100">
                          <ClubBadge club={c} size="xs" />
                          <span>{c?.name ?? cid}</span>
                        </span>
                        <span className="text-[10px] uppercase text-slate-400">
                          {c?.countryId.replace('country_', '') ?? ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {save.trophyRoom.filter((t) => t.competitionId === activeComp.id).length > 0 && (
                <div className="space-y-1 border-t border-slate-800 pt-2">
                  <div className="font-bold text-amber-400">Últimos Campeões:</div>
                  {save.trophyRoom
                    .filter((t) => t.competitionId === activeComp.id)
                    .slice(-5)
                    .reverse()
                    .map((t, i) => (
                      <div key={`${t.year}-${i}`} className="text-slate-200">
                        {t.year}: {clubsById.get(t.clubId)?.name ?? t.clubId}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="flex min-h-0 flex-col gap-3 lg:col-span-5">
          <div
            data-testid="competition-top-scorers"
            className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3"
          >
            <h3 className="mb-2 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-100">
              Artilharia — {activeComp.shortName}
            </h3>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
              {competitionTopScorers.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Nenhum gol registrado em {activeComp.shortName} até o momento.
                </p>
              ) : (
                competitionTopScorers.map((t, idx) => {
                  const club = clubsById.get(t.clubId);
                  return (
                    <div
                      key={t.playerId}
                      className="flex items-center justify-between rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="text-slate-400">{idx + 1}.</span>
                        <ClubBadge club={club} size="xs" />
                        <span className="truncate font-semibold text-slate-100">
                          {playerById.get(t.playerId)?.name ?? t.playerId}
                        </span>
                      </span>
                      <span className="tabular-nums font-bold text-emerald-400">
                        {t.compGoals} gols
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div
            data-testid="round-results-panel"
            className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3"
          >
            <div className="mb-2 flex shrink-0 items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                Resultados da Rodada
              </h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Rodada anterior"
                  disabled={selectedRound <= 1}
                  onClick={() => setSelectedRound((r) => Math.max(1, r - 1))}
                  className="rounded border border-slate-700 bg-slate-950 p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[82px] text-center tabular-nums text-xs font-bold text-emerald-300">
                  Rodada {selectedRound}/{maxRound}
                </span>
                <button
                  type="button"
                  aria-label="Próxima rodada"
                  disabled={selectedRound >= maxRound}
                  onClick={() => setSelectedRound((r) => Math.min(maxRound, r + 1))}
                  className="rounded border border-slate-700 bg-slate-950 p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
              {roundFixtures.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Sem partidas tabeladas para esta rodada.
                </p>
              ) : (
                roundFixtures.map((f) => {
                  const h = clubsById.get(f.homeClubId);
                  const a = clubsById.get(f.awayClubId);
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <ClubBadge club={h} size="xs" />
                        <span className="truncate font-medium text-slate-200">
                          {h?.shortName ?? f.homeClubId}
                        </span>
                      </div>
                      <span className="mx-2 tabular-nums font-bold text-amber-300">
                        {f.played ? `${f.homeGoals} × ${f.awayGoals}` : 'vs'}
                      </span>
                      <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
                        <span className="truncate font-medium text-slate-200">
                          {a?.shortName ?? f.awayClubId}
                        </span>
                        <ClubBadge club={a} size="xs" />
                        {reportFixtureIds.has(f.id) && (
                          <button
                            type="button"
                            data-testid={`open-match-center-${f.id}`}
                            onClick={() => inspectCompletedMatch(f.id)}
                            className="ml-1 shrink-0 rounded border border-emerald-500/40 bg-emerald-950/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-900/60"
                          >
                            Central
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
