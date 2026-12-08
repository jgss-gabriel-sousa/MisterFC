import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Crown, Globe2, Medal, Swords, Trophy } from 'lucide-react';
import {
  computeLeagueStandings,
  getNextClubFixture,
  sortClubPointsRanking,
  sortManagerRanking,
} from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { useGame } from '../state/game-store.js';
import { formatMatchRating, ZONE_COLOR_STYLES } from '../utils/formatters.js';

type WorldTab = 'standings' | 'awards' | 'rankings' | 'hall';

export function WorldHistoryScreen() {
  const { save, humanClub } = useGame();
  const [tab, setTab] = useState<WorldTab>('standings');

  const nextMatchCompId = useMemo(() => {
    const nextFix = getNextClubFixture(save, humanClub.id);
    if (nextFix) return nextFix.competitionId;
    const primaryLeague = save.database.competitions.find(
      (c) => c.type === 'league' && c.clubIds.includes(humanClub.id),
    );
    return primaryLeague?.id ?? save.database.competitions[0]?.id ?? '';
  }, [humanClub.id, save]);

  const initialComp = useMemo(
    () =>
      save.database.competitions.find((c) => c.id === nextMatchCompId) ??
      save.database.competitions[0],
    [nextMatchCompId, save.database.competitions],
  );

  const [selectedCountryId, setSelectedCountryId] = useState<string>(
    initialComp?.countryId ?? save.database.manifest.countries[0]?.id ?? 'country_bra',
  );
  const [selectedCompId, setSelectedCompId] = useState<string>(nextMatchCompId);
  const [selectedRound, setSelectedRound] = useState<number>(1);
  const [h2hOpponentId, setH2hOpponentId] = useState<string>('');

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );
  const playerById = useMemo(
    () => new Map(save.database.players.map((p) => [p.id, p])),
    [save.database.players],
  );

  const competitionsInCountry = useMemo(
    () =>
      save.database.competitions.filter(
        (c) => c.countryId === selectedCountryId || c.type === 'continental' || c.type === 'clubWorldCup',
      ),
    [save.database.competitions, selectedCountryId],
  );

  const activeComp =
    competitionsInCountry.find((c) => c.id === selectedCompId) ??
    competitionsInCountry[0] ??
    save.database.competitions[0];

  useEffect(() => {
    if (!activeComp) return;
    const compFixtures = save.season.fixtures.filter((f) => f.competitionId === activeComp.id);
    const playedRounds = compFixtures.filter((f) => f.played).map((f) => f.round);
    const latestRound = playedRounds.length > 0 ? Math.max(...playedRounds) : 1;
    setSelectedRound(latestRound);
  }, [activeComp, save.season.fixtures]);

  const standings = useMemo(
    () =>
      activeComp && activeComp.type === 'league'
        ? computeLeagueStandings(activeComp, save.season.fixtures)
        : [],
    [activeComp, save.season.fixtures],
  );

  const compFixtures = useMemo(
    () =>
      activeComp
        ? save.season.fixtures.filter((f) => f.competitionId === activeComp.id)
        : [],
    [activeComp, save.season.fixtures],
  );
  const maxRound = useMemo(
    () => compFixtures.reduce((max, f) => Math.max(max, f.round), 1),
    [compFixtures],
  );
  const roundFixtures = useMemo(
    () => compFixtures.filter((f) => f.round === selectedRound),
    [compFixtures, selectedRound],
  );

  // Artilheiros especificos da competicao em exibicao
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

  const seasonTrackers = useMemo(
    () => Object.values(save.playerSeasonStats),
    [save.playerSeasonStats],
  );
  const topRatings = useMemo(
    () =>
      [...seasonTrackers]
        .filter((t) => t.ratingCount > 0)
        .sort((a, b) => b.ratingSum / b.ratingCount - a.ratingSum / a.ratingCount)
        .slice(0, 12),
    [seasonTrackers],
  );
  const clubPointsList = useMemo(
    () => sortClubPointsRanking(Object.values(save.clubPointsRanking)),
    [save.clubPointsRanking],
  );
  const managersList = useMemo(
    () => sortManagerRanking(save.database.managers).slice(0, 20),
    [save.database.managers],
  );
  const h2hEntries = useMemo(
    () =>
      Object.values(save.headToHead)
        .filter((r) => r.clubAId === humanClub.id || r.clubBId === humanClub.id)
        .filter((r) =>
          h2hOpponentId ? r.clubAId === h2hOpponentId || r.clubBId === h2hOpponentId : true,
        ),
    [h2hOpponentId, humanClub.id, save.headToHead],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Sub-abas */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
          {(
            [
              { id: 'standings', label: 'Classificação', icon: Trophy },
              { id: 'awards', label: 'Prêmios & Notas', icon: Medal },
              { id: 'rankings', label: 'Rankings & Mural', icon: Crown },
              { id: 'hall', label: 'Hall da Fama & H2H', icon: Swords },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                  tab === item.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'standings' && (
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-emerald-400" />
            <select
              aria-label="País da visualização"
              value={selectedCountryId}
              onChange={(e) => {
                const cId = e.target.value;
                setSelectedCountryId(cId);
                const firstComp = save.database.competitions.find((c) => c.countryId === cId);
                if (firstComp) setSelectedCompId(firstComp.id);
              }}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-white"
            >
              {save.database.manifest.countries.map((country) => (
                <option key={country.id} value={country.id}>
                  {country.name} ({country.code})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {tab === 'standings' && activeComp && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          {/* Botoes de selecao de campeonato */}
          <div className="flex shrink-0 flex-wrap gap-1.5" role="group" aria-label="Campeonatos">
            {competitionsInCountry.map((comp) => (
              <button
                key={comp.id}
                type="button"
                data-testid={`comp-select-${comp.id}`}
                onClick={() => setSelectedCompId(comp.id)}
                className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition ${
                  activeComp.id === comp.id
                    ? 'border-emerald-500 bg-emerald-600/25 text-emerald-300'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                }`}
              >
                {comp.name}
              </button>
            ))}
          </div>

          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
            {/* Tabela de Classificacao */}
            <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3 lg:col-span-7">
              <div className="mb-2 flex shrink-0 items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                  {activeComp.name}
                </h2>
                <span className="text-[11px] text-slate-400">
                  {activeComp.clubIds.length} participantes
                </span>
              </div>

              {activeComp.type === 'league' ? (
                <>
                  <div className="min-h-0 flex-1 overflow-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-900 text-slate-400">
                        <tr className="border-b border-slate-800">
                          <th className="py-1.5 pr-2">#</th>
                          <th className="py-1.5 px-2">Clube</th>
                          <th className="py-1.5 px-2 text-right">Pts</th>
                          <th className="py-1.5 px-2 text-right">J</th>
                          <th className="py-1.5 px-2 text-right">V</th>
                          <th className="py-1.5 px-2 text-right">E</th>
                          <th className="py-1.5 px-2 text-right">D</th>
                          <th className="py-1.5 pl-2 text-right">SG</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {standings.map((row) => {
                          const club = clubsById.get(row.clubId);
                          const zone = row.zoneColor ? ZONE_COLOR_STYLES[row.zoneColor] : undefined;
                          const isHuman = row.clubId === humanClub.id;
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
                <div className="flex flex-1 flex-col justify-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs">
                  <p className="font-semibold text-emerald-400">
                    Torneio Mata-Mata / Fase de Grupos ({activeComp.type})
                  </p>
                  <p className="text-slate-300">
                    Os confrontos eliminatórios e títulos de {activeComp.name} são disputados e registrados no encerramento da temporada.
                  </p>
                  {save.trophyRoom.filter((t) => t.competitionId === activeComp.id).length > 0 && (
                    <div className="mt-2 space-y-1">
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

            {/* Direita: Artilharia da Competicao + Resultados por Rodada */}
            <section className="flex min-h-0 flex-col gap-3 lg:col-span-5">
              {/* Artilharia especifica da competicao */}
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

              {/* Resultados da Rodada */}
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
      )}

      {tab === 'awards' && (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 shrink-0 text-sm font-bold text-slate-100">
              Melhores Notas Médias (Bola de Ouro & Prata · 0.0–10.0)
            </h2>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {topRatings.length === 0 ? (
                <p className="text-xs text-slate-400">Sem partidas registradas ainda.</p>
              ) : (
                topRatings.map((t, idx) => (
                  <div
                    key={t.playerId}
                    className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <span>
                      <span className="mr-2 font-bold text-slate-400">{idx + 1}.</span>
                      <span className="font-semibold text-slate-100">
                        {playerById.get(t.playerId)?.name ?? t.playerId}
                      </span>
                      <span className="ml-2 text-slate-400">({t.naturalPosition})</span>
                    </span>
                    <span className="tabular-nums font-bold text-amber-400">
                      {formatMatchRating(t.ratingSum / t.ratingCount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 shrink-0 text-sm font-bold text-slate-100">Galeria de Troféus</h2>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {save.trophyRoom.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Os campeões da temporada são registrados na sala de troféus ao fim de cada ano.
                </p>
              ) : (
                save.trophyRoom
                  .slice(-15)
                  .reverse()
                  .map((t, idx) => (
                    <div
                      key={`${t.year}-${t.competitionId}-${idx}`}
                      className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-amber-400">
                        {t.year} · {t.competitionName}
                      </span>
                      <span className="text-slate-100">
                        {clubsById.get(t.clubId)?.name ?? t.clubId}
                      </span>
                    </div>
                  ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'rankings' && (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 shrink-0 text-sm font-bold text-slate-100">
              Ranking Histórico de Clubes (Pontos)
            </h2>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {clubPointsList.length === 0 ? (
                <p className="text-xs text-slate-400">Dispute partidas para pontuar no ranking.</p>
              ) : (
                clubPointsList.slice(0, 15).map((entry, idx) => (
                  <div
                    key={entry.clubId}
                    className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-slate-400">{idx + 1}.</span>
                      <ClubBadge club={clubsById.get(entry.clubId)} size="xs" />
                      <span className="font-semibold text-slate-100">
                        {clubsById.get(entry.clubId)?.name ?? entry.clubId}
                      </span>
                    </span>
                    <span className="tabular-nums font-bold text-emerald-400">
                      {entry.points} pts ({entry.wins}V)
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 shrink-0 text-sm font-bold text-slate-100">Mural de Técnicos</h2>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {managersList.map((m, idx) => (
                <div
                  key={m.id}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${
                    m.isHuman ? 'border border-emerald-500/40 bg-emerald-950/30' : 'bg-slate-950/60'
                  }`}
                >
                  <span>
                    <span className="mr-2 text-slate-400">{idx + 1}.</span>
                    <span className="font-semibold text-slate-100">{m.name}</span>
                    {m.isHuman && (
                      <span className="ml-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                        Você
                      </span>
                    )}
                    <span className="ml-2 text-slate-400">
                      {m.clubId ? clubsById.get(m.clubId)?.shortName : 'Livre'}
                    </span>
                  </span>
                  <span className="tabular-nums font-bold text-amber-400">
                    {m.rankingPoints} pts · {m.titlesCount} tít.
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'hall' && (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 shrink-0 text-sm font-bold text-slate-100">
              Hall da Fama — {humanClub.name}
            </h2>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {humanClub.hallOfFame.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Ídolos são consagrados automaticamente ao encerrar temporadas pelo clube.
                </p>
              ) : (
                humanClub.hallOfFame.map((item) => (
                  <div
                    key={item.playerId}
                    className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-100">{item.playerName}</span>
                    <span className="tabular-nums text-amber-400">
                      {item.matches} jogos · {item.goals} gols · {item.titles} tít.
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-100">Confrontos Diretos (H2H)</h2>
              <select
                aria-label="Filtrar adversário nos confrontos diretos"
                value={h2hOpponentId}
                onChange={(e) => setH2hOpponentId(e.target.value)}
                className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
              >
                <option value="">Todos Adversários</option>
                {save.database.clubs
                  .filter((c) => c.id !== humanClub.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {h2hEntries.length === 0 ? (
                <p className="text-xs text-slate-400">Sem confrontos registrados ainda.</p>
              ) : (
                h2hEntries.map((r) => {
                  const isA = r.clubAId === humanClub.id;
                  const oppId = isA ? r.clubBId : r.clubAId;
                  const wins = isA ? r.clubAWins : r.clubBWins;
                  const losses = isA ? r.clubBWins : r.clubAWins;
                  const gf = isA ? r.clubAGoals : r.clubBGoals;
                  const ga = isA ? r.clubBGoals : r.clubAGoals;
                  return (
                    <div
                      key={`${r.clubAId}-${r.clubBId}`}
                      className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-100">
                        vs {clubsById.get(oppId)?.name ?? oppId} ({r.matches}J)
                      </span>
                      <span className="tabular-nums text-slate-300">
                        <strong className="text-emerald-400">{wins}V</strong> · {r.draws}E ·{' '}
                        <strong className="text-rose-400">{losses}D</strong> ({gf}-{ga})
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
