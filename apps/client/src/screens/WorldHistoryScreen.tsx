import { useMemo, useState } from 'react';
import { Crown, Flag, Medal, RotateCcw, Swords } from 'lucide-react';
import {
  calculatePlayerAbility,
  getNationalTeamSquad,
  getSeasonNationalEventsLabel,
  sortClubPointsRanking,
  sortManagerRanking,
  sortNationalTeamRanking,
  type Continent,
} from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { useGame } from '../state/game-store.js';
import { formatMatchRating, getAbilityBadgeClass } from '../utils/formatters.js';

type HistoryTab = 'awards' | 'rankings' | 'hall' | 'national';

const CONTINENT_FILTER_LABELS: ReadonlyArray<{ id: 'all' | Continent; label: string }> = [
  { id: 'all', label: 'Mundial' },
  { id: 'americaSul', label: 'América do Sul' },
  { id: 'europa', label: 'Europa' },
  { id: 'americaNorte', label: 'América do Norte' },
  { id: 'africa', label: 'África' },
  { id: 'asia', label: 'Ásia' },
  { id: 'oceania', label: 'Oceania' },
];

export function WorldHistoryScreen() {
  const {
    save,
    humanClub,
    humanManager,
    isUnemployed,
    acceptNationalOffer,
    resignCurrentNationalTeam,
    updateNationalCallUp,
  } = useGame();
  const [tab, setTab] = useState<HistoryTab>('awards');
  const [h2hOpponentId, setH2hOpponentId] = useState<string>('');
  const [ntContinentFilter, setNtContinentFilter] = useState<'all' | Continent>('all');
  const [selectedCountryId, setSelectedCountryId] = useState<string>(
    humanManager?.nationalTeamId ?? (isUnemployed ? (humanManager?.nationality ?? humanClub.countryId) : humanClub.countryId),
  );
  const [editingCallUp, setEditingCallUp] = useState<boolean>(false);

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );
  const playerById = useMemo(
    () => new Map(save.database.players.map((p) => [p.id, p])),
    [save.database.players],
  );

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

  const countriesById = useMemo(
    () => new Map(save.database.manifest.countries.map((c) => [c.id, c])),
    [save.database.manifest.countries],
  );

  const nationalRanking = useMemo(
    () => sortNationalTeamRanking(Object.values(save.nationalTeamRanking), ntContinentFilter),
    [ntContinentFilter, save.nationalTeamRanking],
  );

  const selectedCountry =
    countriesById.get(selectedCountryId) ?? save.database.manifest.countries[0];

  const selectedSquad = useMemo(
    () =>
      selectedCountry
        ? getNationalTeamSquad(
            selectedCountry,
            save.database.players,
            save.nationalTeamCallUps[selectedCountry.id],
          )
        : null,
    [save.database.players, save.nationalTeamCallUps, selectedCountry],
  );

  const countryCandidates = useMemo(() => {
    if (!selectedCountry) return [];
    return save.database.players
      .filter((p) => p.nationality === selectedCountry.id)
      .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a));
  }, [save.database.players, selectedCountry]);

  const humanNationalOffers = useMemo(
    () =>
      humanManager
        ? save.nationalTeamOffers.filter((o) => o.managerId === humanManager.id)
        : [],
    [humanManager, save.nationalTeamOffers],
  );

  const isCoachingSelectedCountry =
    Boolean(humanManager?.nationalTeamId && selectedCountry) &&
    humanManager?.nationalTeamId === selectedCountry?.id;

  const yearNationalEvents = useMemo(
    () => getSeasonNationalEventsLabel(save.season.year),
    [save.season.year],
  );

  const handleToggleCallUpPlayer = (playerId: string) => {
    if (!selectedCountry || !selectedSquad) return;
    const currentIds = selectedSquad.players.map((p) => p.id);
    const exists = currentIds.includes(playerId);
    const nextIds = exists
      ? currentIds.filter((id) => id !== playerId)
      : [...currentIds, playerId].slice(0, 23);
    updateNationalCallUp(selectedCountry.id, nextIds);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Sub-abas */}
      <div className="flex shrink-0 flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
        {(
          [
            { id: 'awards', label: 'Galeria de Troféus & Notas', icon: Medal },
            { id: 'rankings', label: 'Rankings & Mural', icon: Crown },
            { id: 'hall', label: 'Hall da Fama & H2H', icon: Swords },
            { id: 'national', label: 'Seleções', icon: Flag },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={item.id === 'national' ? 'tab-national-teams' : undefined}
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

      {tab === 'awards' && (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 shrink-0 text-sm font-bold text-slate-100">Galeria de Troféus</h2>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {save.trophyRoom.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Os campeões da temporada são registrados na galeria ao encerrar cada temporada.
                </p>
              ) : (
                save.trophyRoom
                  .slice(-20)
                  .reverse()
                  .map((t, idx) => {
                    const champ = clubsById.get(t.clubId);
                    return (
                      <div
                        key={`${t.year}-${t.competitionId}-${idx}`}
                        className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-amber-400">
                          {t.year} · {t.competitionName}
                        </span>
                        <span className="flex items-center gap-2 font-semibold text-slate-100">
                          <ClubBadge club={champ} size="xs" />
                          <span>{champ?.name ?? t.clubId}</span>
                        </span>
                      </div>
                    );
                  })
              )}
            </div>
          </section>

          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 shrink-0 text-sm font-bold text-slate-100">
              Melhores Notas Médias (Bola de Ouro & Prata · 0.0–10.0)
            </h2>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {topRatings.length === 0 ? (
                <p className="text-xs text-slate-400">Sem partidas registradas ainda.</p>
              ) : (
                topRatings.map((t, idx) => {
                  const player = playerById.get(t.playerId);
                  const currentClub = player
                    ? player.clubId
                      ? clubsById.get(player.clubId)
                      : undefined
                    : clubsById.get(t.clubId);
                  const currentClubLabel =
                    currentClub?.name ??
                    (player && player.clubId === null ? 'Sem clube' : t.clubId);

                  return (
                    <div
                      key={t.playerId}
                      data-testid={`top-rating-row-${t.playerId}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 font-bold text-slate-400">{idx + 1}.</span>
                        <span className="truncate font-semibold text-slate-100">
                          {player?.name ?? t.playerId}
                        </span>
                        <span className="shrink-0 text-slate-400">({t.naturalPosition})</span>
                        <span className="flex min-w-0 items-center gap-1.5 text-slate-400">
                          <ClubBadge club={currentClub} size="xs" />
                          <span className="truncate">{currentClubLabel}</span>
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums font-bold text-amber-400">
                        {formatMatchRating(t.ratingSum / t.ratingCount)}
                      </span>
                    </div>
                  );
                })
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

      {tab === 'hall' && isUnemployed && (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 p-6 text-center text-xs text-slate-400">
          Você está desempregado no momento. Assuma um clube para consultar o Hall da Fama e o histórico H2H da equipe.
        </div>
      )}

      {tab === 'hall' && !isUnemployed && (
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

      {tab === 'national' && (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
          {/* Coluna Esquerda: Ranking + Ciclo/Torneios */}
          <div className="flex min-h-0 flex-col gap-3 lg:col-span-5">
            <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
              <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100">
                  <Flag className="h-4 w-4 text-emerald-400" />
                  Ranking de Seleções
                </h2>
                <select
                  aria-label="Continente do ranking de seleções"
                  value={ntContinentFilter}
                  onChange={(e) => setNtContinentFilter(e.target.value as 'all' | Continent)}
                  className="min-h-[30px] rounded-md border border-slate-700 bg-slate-950 px-2 text-[11px] text-white"
                >
                  {CONTINENT_FILTER_LABELS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
                {nationalRanking.map((entry, idx) => {
                  const country = countriesById.get(entry.countryId);
                  const active = selectedCountry?.id === entry.countryId;
                  return (
                    <button
                      key={entry.countryId}
                      type="button"
                      data-testid={`nt-rank-${entry.countryId}`}
                      onClick={() => {
                        setSelectedCountryId(entry.countryId);
                        setEditingCallUp(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                        active
                          ? 'border-emerald-500/60 bg-emerald-950/35 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-5 text-right tabular-nums text-slate-400">{idx + 1}.</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                          {country?.code ?? entry.countryId}
                        </span>
                        <span className="truncate font-semibold">{country?.name ?? entry.countryId}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[11px] font-bold text-amber-400">
                        {entry.points} pts{entry.titles > 0 ? ` · ${entry.titles} tít.` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
              <h2 className="mb-2 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-100">
                Ciclo {save.season.year} & Histórico Internacional
              </h2>
              <div className="mb-2 flex shrink-0 flex-wrap gap-1">
                {yearNationalEvents.map((ev) => (
                  <span
                    key={ev}
                    className="rounded border border-emerald-500/30 bg-emerald-950/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300"
                  >
                    {ev}
                  </span>
                ))}
              </div>
              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {save.nationalTeamHistory.length === 0 ? (
                  <p className="text-slate-400">
                    Os resultados da Copa do Mundo, Copas Continentais e Liga das Nações aparecerão ao encerrar a temporada.
                  </p>
                ) : (
                  save.nationalTeamHistory
                    .slice()
                    .reverse()
                    .slice(0, 20)
                    .map((item) => {
                      const champ = item.championCountryId
                        ? countriesById.get(item.championCountryId)?.name ?? item.championCountryId
                        : null;
                      const runner = item.runnerUpCountryId
                        ? countriesById.get(item.runnerUpCountryId)?.name ?? item.runnerUpCountryId
                        : null;
                      return (
                        <div
                          key={item.id}
                          data-testid={`nt-history-${item.id}`}
                          className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-300">
                              {item.year} · {item.name}
                            </span>
                            {item.kind === 'qualifiers' && (
                              <span className="text-[10px] text-sky-300">
                                {item.qualifiedCountryIds.length} vagas
                              </span>
                            )}
                          </div>
                          {champ && (
                            <div className="mt-0.5 text-[11px] text-slate-200">
                              Campeão: <strong>{champ}</strong>
                              {runner ? ` · Vice: ${runner}` : ''}
                            </div>
                          )}
                          {item.topScorerName && item.topScorerGoals > 0 && (
                            <div className="text-[10px] text-slate-400">
                              Artilheiro: {item.topScorerName} ({item.topScorerGoals}g)
                            </div>
                          )}
                        </div>
                      );
                    })
                )}
              </div>
            </section>
          </div>

          {/* Coluna Direita: Convites/Comando + Convocacao Automatica */}
          <div className="flex min-h-0 flex-col gap-3 lg:col-span-7">
            <section className="shrink-0 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                  Comando de Seleção
                </h2>
                {humanManager?.nationalTeamId && (
                  <button
                    type="button"
                    onClick={() => {
                      resignCurrentNationalTeam();
                      setEditingCallUp(false);
                    }}
                    className="rounded-md border border-rose-500/40 bg-rose-950/40 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-900/50"
                  >
                    Deixar Seleção
                  </button>
                )}
              </div>

              {humanManager?.nationalTeamId ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/25 px-3 py-2 text-xs">
                  <span className="font-semibold text-emerald-200">
                    Você comanda atualmente:{' '}
                    <strong className="text-white">
                      {countriesById.get(humanManager.nationalTeamId)?.name ??
                        humanManager.nationalTeamId}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedCountryId(humanManager.nationalTeamId!)}
                    className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                  >
                    Ver Convocação
                  </button>
                </div>
              ) : humanNationalOffers.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Nenhum convite de seleção disponível no momento. Evolua no ranking de técnicos para receber propostas.
                </p>
              ) : (
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {humanNationalOffers.map((offer) => {
                    const c = countriesById.get(offer.countryId);
                    return (
                      <div
                        key={offer.id}
                        data-testid={`nt-offer-${offer.countryId}`}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs"
                      >
                        <div>
                          <div className="font-bold text-white">{c?.name ?? offer.countryId}</div>
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            {c?.code ?? ''} · {offer.countryRankingPoints} pts no ranking
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (acceptNationalOffer(offer.id)) {
                              setSelectedCountryId(offer.countryId);
                            }
                          }}
                          className="min-h-[30px] rounded-md bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                        >
                          Aceitar Convite
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
              <div className="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Convocação — {selectedCountry?.name ?? 'Seleção'}
                  </h2>
                  {selectedSquad && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span
                        data-testid="nt-squad-mode"
                        className={`rounded px-1.5 py-0.5 font-semibold ${
                          selectedSquad.isCustom
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {selectedSquad.isCustom
                          ? 'Convocação Manual'
                          : 'Seleção Automática (Melhores do País)'}
                      </span>
                      <span className="tabular-nums">
                        {selectedSquad.realPlayerCount} atletas do banco · Média HAB{' '}
                        {selectedSquad.averageAbility}
                      </span>
                    </div>
                  )}
                </div>

                {isCoachingSelectedCountry && selectedCountry && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingCallUp((prev) => !prev)}
                      className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-100 hover:bg-slate-700"
                    >
                      {editingCallUp ? 'Concluir Edição' : 'Ajustar Lista'}
                    </button>
                    {selectedSquad?.isCustom && (
                      <button
                        type="button"
                        onClick={() => updateNationalCallUp(selectedCountry.id, null)}
                        className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-950/40 px-2.5 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-900/50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restaurar Automática
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {editingCallUp && isCoachingSelectedCountry ? (
                  countryCandidates.map((p) => {
                    const called = selectedSquad?.players.some((s) => s.id === p.id) ?? false;
                    const club = p.clubId ? clubsById.get(p.clubId) : undefined;
                    const ability = calculatePlayerAbility(p);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleToggleCallUpPlayer(p.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left ${
                          called
                            ? 'border-emerald-500/50 bg-emerald-950/30 text-white'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            {p.position}
                          </span>
                          <span className="truncate font-semibold">{p.name}</span>
                          <span className="text-[10px] text-slate-400">
                            {club?.shortName ?? 'Livre'}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${getAbilityBadgeClass(ability)}`}
                          >
                            HAB {ability}
                          </span>
                          <span className="text-[10px] font-bold">
                            {called ? 'Convocado' : 'Chamar'}
                          </span>
                        </span>
                      </button>
                    );
                  })
                ) : !selectedSquad || selectedSquad.players.length === 0 ? (
                  <p className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 text-center text-slate-400">
                    Este país ainda não possui atletas cadastrados no banco global; nas competições o motor gera um elenco temporário automaticamente para disputar as partidas.
                  </p>
                ) : (
                  selectedSquad.players.map((p) => {
                    const club = p.clubId ? clubsById.get(p.clubId) : undefined;
                    const ability = calculatePlayerAbility(p);
                    const isStarter = selectedSquad.starterIds.includes(p.id);
                    return (
                      <div
                        key={p.id}
                        data-testid={`nt-player-${p.id}`}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                          isStarter
                            ? 'border-emerald-500/30 bg-emerald-950/20'
                            : 'border-slate-800 bg-slate-950/60'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            {p.position}
                          </span>
                          <span className="truncate font-semibold text-slate-100">{p.name}</span>
                          <span className="text-[10px] text-slate-400">({p.age}a)</span>
                          <span className="flex min-w-0 items-center gap-1 text-[11px] text-slate-400">
                            <ClubBadge club={club} size="xs" />
                            <span className="truncate">{club?.name ?? 'Sem clube'}</span>
                          </span>
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${getAbilityBadgeClass(ability)}`}
                        >
                          HAB {ability}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
