import { useMemo } from 'react';
import {
  Briefcase,
  Check,
  Clock,
  FastForward,
  Flag,
  History,
  Trophy,
  X,
} from 'lucide-react';
import {
  CRISIS_AI_TRUST_THRESHOLD,
  calculateUnemployedOfferChance,
  computeLeagueStandings,
  type CalendarFixture,
  type CompetitionRule,
} from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { useGame } from '../state/game-store.js';

const REASON_LABELS = {
  demitido: 'Demitido',
  contratado: 'Contratado',
  saida: 'Saída',
} as const;

export function UnemployedScreen() {
  const {
    save,
    humanManager,
    unemployedJobOffers,
    isSeasonReadyToClose,
    advanceUnemployedRound,
    acceptUnemployedOffer,
    rejectUnemployedOffers,
    closeCurrentSeason,
  } = useGame();

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );
  const compById = useMemo(
    () => new Map(save.database.competitions.map((c) => [c.id, c])),
    [save.database.competitions],
  );
  const countriesById = useMemo(
    () => new Map(save.database.manifest.countries.map((c) => [c.id, c])),
    [save.database.manifest.countries],
  );
  const managerByClubId = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of save.database.managers) {
      if (m.clubId) map.set(m.clubId, m.id);
    }
    return map;
  }, [save.database.managers]);

  const managerCountryId = humanManager?.nationality ?? 'country_bra';
  const nextOfferChancePct = Math.round(
    calculateUnemployedOfferChance(humanManager?.unemployedWeeks ?? 0) * 100,
  );
  const hasPendingOffers = unemployedJobOffers.length > 0;

  const lastPlayedWeek = useMemo(() => {
    const playedWeeks = save.season.fixtures.filter((f) => f.played).map((f) => f.week);
    return playedWeeks.length > 0 ? Math.max(...playedWeeks) : save.season.currentWeek;
  }, [save.season.currentWeek, save.season.fixtures]);

  const groupedResults = useMemo(() => {
    const isMajorComp = (comp: CompetitionRule): boolean => {
      if (comp.type === 'league' && (comp.divisionLevel ?? 1) === 1) return true;
      if (comp.type === 'cup' && comp.countryId === managerCountryId) return true;
      if (comp.type === 'continental') return true;
      return false;
    };

    const getPriority = (comp: CompetitionRule): number => {
      if (comp.type === 'league' && comp.countryId === managerCountryId && (comp.divisionLevel ?? 1) === 1) {
        return 0;
      }
      if (comp.type === 'cup' && comp.countryId === managerCountryId) return 1;
      if (comp.type === 'continental') return 2;
      return 3;
    };

    const map = new Map<string, { comp: CompetitionRule; fixtures: CalendarFixture[] }>();
    for (const f of save.season.fixtures) {
      if (!f.played || f.week !== lastPlayedWeek) continue;
      const comp = compById.get(f.competitionId);
      if (!comp || !isMajorComp(comp)) continue;
      const existing = map.get(comp.id);
      if (existing) {
        existing.fixtures.push(f);
      } else {
        map.set(comp.id, { comp, fixtures: [f] });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => getPriority(a.comp) - getPriority(b.comp) || a.comp.name.localeCompare(b.comp.name, 'pt-BR'),
    );
  }, [compById, lastPlayedWeek, managerCountryId, save.season.fixtures]);

  const standingsByClubId = useMemo(() => {
    const map = new Map<string, { leagueName: string; position: number; total: number }>();
    for (const offer of unemployedJobOffers) {
      const league = save.database.competitions.find(
        (c) => c.type === 'league' && c.clubIds.includes(offer.clubId),
      );
      if (!league) continue;
      const table = computeLeagueStandings(league, save.season.fixtures);
      const row = table.find((r) => r.clubId === offer.clubId);
      if (row) {
        map.set(offer.clubId, {
          leagueName: league.shortName,
          position: row.position,
          total: league.clubIds.length,
        });
      }
    }
    return map;
  }, [save.database.competitions, save.season.fixtures, unemployedJobOffers]);

  const careerHistory = useMemo(
    () => [...(humanManager?.careerHistory ?? [])].reverse(),
    [humanManager?.careerHistory],
  );

  return (
    <div data-testid="unemployed-screen" className="flex h-full min-h-0 flex-col gap-3">
      {/* Cabecalho Carreira Livre */}
      <section className="shrink-0 rounded-xl border border-amber-500/35 bg-slate-900/95 p-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <Briefcase className="h-3.5 w-3.5" />
                Técnico Desempregado
              </span>
              {humanManager?.nationalTeamId && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  <Flag className="h-3 w-3" />
                  Seleção: {countriesById.get(humanManager.nationalTeamId)?.name ?? humanManager.nationalTeamId}
                </span>
              )}
            </div>

            <h2 className="mt-2 text-lg font-extrabold text-white">
              {humanManager?.name ?? 'Você (Treinador)'}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-300 tabular-nums">
              <span>Ranking: <strong className="text-amber-300">{Math.round(humanManager?.rankingPoints ?? 0)} pts</strong></span>
              <span>Títulos: <strong className="text-emerald-300">{humanManager?.titlesCount ?? 0}</strong></span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                {humanManager?.unemployedWeeks ?? 0} rodada(s) livre
              </span>
              <span>Chance na próxima rodada: <strong className="text-sky-300">{nextOfferChancePct}%</strong></span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-stretch gap-1.5 sm:items-end">
            {isSeasonReadyToClose ? (
              <button
                type="button"
                data-testid="close-season-button"
                onClick={closeCurrentSeason}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-lg transition hover:bg-amber-500"
              >
                <Trophy className="h-4 w-4" />
                <span>Encerrar Temporada</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="advance-unemployed-round-btn"
                disabled={hasPendingOffers}
                onClick={advanceUnemployedRound}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                <FastForward className="h-4 w-4" />
                <span>Avançar Rodada</span>
              </button>
            )}
            {hasPendingOffers && (
              <span className="text-center text-[11px] text-amber-300 sm:text-right">
                Responda às propostas pendentes antes de avançar.
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Corpo: Propostas + Historico (esq) | Resultados da Rodada (dir) */}
      <section className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
        <div className="flex min-h-0 flex-col gap-3 lg:col-span-5">
          {/* Propostas de Contrato */}
          <div
            data-testid="unemployed-job-offers"
            className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5"
          >
            <div className="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100">
                <Briefcase className="h-4 w-4 text-emerald-400" />
                Propostas de Contrato ({unemployedJobOffers.length}/3)
              </h3>
              {hasPendingOffers && (
                <button
                  type="button"
                  data-testid="reject-job-offers-btn"
                  onClick={() => rejectUnemployedOffers()}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <X className="h-3.5 w-3.5 text-rose-400" />
                  <span>Recusar / Continuar esperando</span>
                </button>
              )}
            </div>

            {unemployedJobOffers.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-800 bg-slate-950/50 p-4 text-center text-xs text-slate-400">
                Nenhuma proposta nesta rodada. Clique em Avançar Rodada para simular em Fast Sim e aguardar novos convites.
              </div>
            ) : (
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {unemployedJobOffers.map((offer) => {
                  const club = clubsById.get(offer.clubId);
                  if (!club) return null;
                  const country = countriesById.get(club.countryId);
                  const posInfo = standingsByClubId.get(club.id);
                  const isVacant = !managerByClubId.has(club.id);
                  const inCrisis = !isVacant && club.fanTrust < CRISIS_AI_TRUST_THRESHOLD;

                  return (
                    <div
                      key={offer.id}
                      data-testid={`job-offer-card-${club.id}`}
                      className="rounded-lg border border-emerald-500/35 bg-slate-950/80 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <ClubBadge club={club} size="md" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-white">{club.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {country?.name ?? club.countryId}
                              {posInfo ? ` · ${posInfo.leagueName}: ${posInfo.position}º/${posInfo.total}` : ''}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isVacant
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : inCrisis
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {isVacant ? 'Vaga aberta' : inCrisis ? 'Técnico em crise' : 'Proposta'}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-300 tabular-nums">
                        <span>Rep: <strong>{club.reputation}</strong></span>
                        <span>Torcida: <strong>{club.fanTrust}%</strong></span>
                        <span className="text-amber-300">Expira: Sem {offer.expiresWeek}</span>
                      </div>

                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          data-testid={`accept-job-offer-${club.id}`}
                          onClick={() => acceptUnemployedOffer(offer.id)}
                          className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Aceitar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectUnemployedOffers(offer.id)}
                          className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Historico de Carreira */}
          <div className="flex max-h-44 shrink-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <h3 className="mb-2 flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100">
              <History className="h-4 w-4 text-sky-400" />
              Histórico de Carreira ({careerHistory.length})
            </h3>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {careerHistory.length === 0 ? (
                <p className="text-slate-400">Nenhum vínculo anterior registrado.</p>
              ) : (
                careerHistory.map((entry, idx) => {
                  const club = clubsById.get(entry.clubId);
                  return (
                    <div
                      key={`${entry.clubId}-${entry.fromYear}-${entry.fromWeek}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <ClubBadge club={club} size="xs" />
                        <span className="truncate font-semibold text-slate-100">
                          {club?.name ?? entry.clubId}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[11px] text-slate-400">
                        {entry.fromYear} S{entry.fromWeek} →{' '}
                        {entry.toYear ? `${entry.toYear} S${entry.toWeek}` : 'Atual'} ·{' '}
                        <strong
                          className={
                            entry.reason === 'demitido'
                              ? 'text-rose-400'
                              : entry.reason === 'contratado'
                                ? 'text-emerald-400'
                                : 'text-amber-300'
                          }
                        >
                          {REASON_LABELS[entry.reason]}
                        </strong>{' '}
                        ({entry.matches}J)
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Resultados da Rodada (Fast Sim) */}
        <div
          data-testid="unemployed-round-results"
          className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-7"
        >
          <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100">
              <Trophy className="h-4 w-4 text-amber-400" />
              Principais Resultados — Semana {lastPlayedWeek}/{save.season.year}
            </h3>
            <span className="text-[11px] text-slate-400">Simulação rápida (Fast Sim)</span>
          </div>

          {groupedResults.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-slate-800 bg-slate-950/40 p-4 text-center text-xs text-slate-400">
              Nenhum resultado oficial registrado nesta rodada ainda. Clique em Avançar Rodada para simular.
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              {groupedResults.map(({ comp, fixtures }) => (
                <div key={comp.id} className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    {comp.name}
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {fixtures.slice(0, 10).map((f) => {
                      const hc = clubsById.get(f.homeClubId);
                      const ac = clubsById.get(f.awayClubId);
                      return (
                        <div
                          key={f.id}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-xs"
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium text-slate-100">
                            <ClubBadge club={hc} size="xs" />
                            <span className="truncate">{hc?.shortName ?? f.homeClubId}</span>
                          </span>
                          <span className="mx-2 tabular-nums font-bold text-amber-300">
                            {f.homeGoals} × {f.awayGoals}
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
        </div>
      </section>
    </div>
  );
}
