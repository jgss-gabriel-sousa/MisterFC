import { useMemo, useState } from 'react';
import { Globe2, Trophy, X } from 'lucide-react';
import type { SeasonSummaryData } from '../state/game-store.js';
import { useGame } from '../state/game-store.js';
import { ClubBadge } from './ClubBadge.js';

export function SeasonSummaryModal({ summary }: { summary: SeasonSummaryData | null }) {
  const { save, humanClub, dismissSeasonSummary } = useGame();

  const [selectedCountryId, setSelectedCountryId] = useState<string>(
    humanClub.countryId ?? save.database.manifest.countries[0]?.id ?? 'country_bra',
  );

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );
  const compsById = useMemo(
    () => new Map(save.database.competitions.map((c) => [c.id, c])),
    [save.database.competitions],
  );
  const mgrsById = useMemo(
    () => new Map(save.database.managers.map((m) => [m.id, m])),
    [save.database.managers],
  );

  const selectedCountry = useMemo(
    () => save.database.manifest.countries.find((c) => c.id === selectedCountryId),
    [save.database.manifest.countries, selectedCountryId],
  );

  const playableCountries = useMemo(() => {
    const filtered = save.database.manifest.countries.filter((country) =>
      save.database.competitions.some((comp) => comp.countryId === country.id),
    );
    return filtered.length > 0 ? filtered : save.database.manifest.countries;
  }, [save.database.competitions, save.database.manifest.countries]);

  if (!summary) return null;

  const archivesByCompId = new Map(summary.archives.map((a) => [a.competitionId, a]));

  const nationalTitles = summary.trophies.filter((t) => {
    const comp = compsById.get(t.competitionId);
    if (!comp) return false;
    const isNationalType =
      comp.type === 'league' ||
      comp.type === 'cup' ||
      comp.type === 'supercup' ||
      comp.type === 'state' ||
      comp.type === 'regional';
    return isNationalType && comp.countryId === selectedCountryId;
  });

  const internationalTitles = summary.trophies.filter((t) => {
    const comp = compsById.get(t.competitionId);
    if (!comp) return false;
    const isIntl =
      comp.type === 'continental' ||
      comp.type === 'recopa' ||
      comp.type === 'clubWorldCup';
    if (!isIntl) return false;
    if (comp.type === 'clubWorldCup') return true;
    if (comp.continent && selectedCountry) {
      return comp.continent === selectedCountry.continent;
    }
    const championClub = clubsById.get(t.clubId);
    return (
      comp.countryId === selectedCountryId ||
      championClub?.countryId === selectedCountryId ||
      !comp.continent
    );
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Resumo de Títulos da Temporada ${summary.year}`}
      data-testid="season-summary-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl border border-amber-500/40 bg-slate-900 p-5 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-6 w-6 text-amber-400" />
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Campeões da Temporada {summary.year}
              </h2>
              <p className="text-xs text-slate-400">
                Conquistas nacionais e internacionais encerradas no calendário
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-emerald-400" />
            <select
              aria-label="País do resumo da temporada"
              value={selectedCountryId}
              onChange={(e) => setSelectedCountryId(e.target.value)}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
            >
              {playableCountries.map((country) => (
                <option key={country.id} value={country.id}>
                  {country.name} ({country.code})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={dismissSeasonSummary}
              aria-label="Fechar resumo da temporada"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid min-h-0 flex-1 gap-4 overflow-y-auto sm:grid-cols-2">
          {/* Nacionais */}
          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
              Campeonatos Nacionais — {selectedCountry?.name ?? selectedCountryId}
            </h3>
            {nationalTitles.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhum título nacional registrado neste país na temporada {summary.year}.
              </p>
            ) : (
              <div className="space-y-2">
                {nationalTitles.map((t, idx) => {
                  const champ = clubsById.get(t.clubId);
                  const archive = archivesByCompId.get(t.competitionId);
                  const runner = archive ? clubsById.get(archive.runnerUpClubId) : undefined;
                  const mgr = t.managerId ? mgrsById.get(t.managerId) : undefined;
                  return (
                    <div
                      key={`${t.competitionId}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ClubBadge club={champ} size="sm" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-amber-300">
                            {t.competitionName}
                          </div>
                          <div className="truncate font-bold text-white">
                            {champ?.name ?? t.clubId}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {runner ? `Vice: ${runner.shortName}` : ''}
                            {mgr ? `${runner ? ' · ' : ''}Téc: ${mgr.name}` : ''}
                          </div>
                        </div>
                      </div>
                      <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Internacionais */}
          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-sky-400">
              Campeonatos Internacionais Relacionados
            </h3>
            {internationalTitles.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhum torneio internacional encerrado nesta temporada.
              </p>
            ) : (
              <div className="space-y-2">
                {internationalTitles.map((t, idx) => {
                  const champ = clubsById.get(t.clubId);
                  const archive = archivesByCompId.get(t.competitionId);
                  const runner = archive ? clubsById.get(archive.runnerUpClubId) : undefined;
                  return (
                    <div
                      key={`${t.competitionId}-intl-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ClubBadge club={champ} size="sm" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-sky-300">
                            {t.competitionName}
                          </div>
                          <div className="truncate font-bold text-white">
                            {champ?.name ?? t.clubId}
                          </div>
                          {runner && (
                            <div className="truncate text-[10px] text-slate-400">
                              Vice: {runner.name}
                            </div>
                          )}
                        </div>
                      </div>
                      <Trophy className="h-4 w-4 shrink-0 text-sky-400" />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="mt-4 flex justify-end border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={dismissSeasonSummary}
            className="min-h-[42px] rounded-xl bg-emerald-600 px-6 text-xs font-bold text-white hover:bg-emerald-500"
          >
            Iniciar Nova Temporada ({summary.year + 1})
          </button>
        </div>
      </div>
    </div>
  );
}
