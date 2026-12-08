import { useMemo } from 'react';
import { BarChart3, History } from 'lucide-react';
import { ClubBadge } from '../components/ClubBadge.js';
import { useGame } from '../state/game-store.js';
import { formatMatchRating } from '../utils/formatters.js';

export function MatchHistoryScreen() {
  const { save, humanClub } = useGame();

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );
  const compsById = useMemo(
    () => new Map(save.database.competitions.map((c) => [c.id, c])),
    [save.database.competitions],
  );
  const playersById = useMemo(
    () => new Map(save.database.players.map((p) => [p.id, p])),
    [save.database.players],
  );

  const clubMatches = useMemo(
    () =>
      save.season.fixtures
        .filter(
          (f) =>
            f.played &&
            f.homeGoals !== undefined &&
            f.awayGoals !== undefined &&
            (f.homeClubId === humanClub.id || f.awayClubId === humanClub.id),
        )
        .slice()
        .reverse(),
    [humanClub.id, save.season.fixtures],
  );

  const summary = useMemo(() => {
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let gf = 0;
    let ga = 0;

    for (const m of clubMatches) {
      const isHome = m.homeClubId === humanClub.id;
      const scored = isHome ? m.homeGoals! : m.awayGoals!;
      const conceded = isHome ? m.awayGoals! : m.homeGoals!;
      gf += scored;
      ga += conceded;
      if (scored > conceded) wins++;
      else if (scored === conceded) draws++;
      else losses++;
    }
    const played = clubMatches.length;
    const pts = wins * 3 + draws;
    const pct = played > 0 ? Math.round((pts / (played * 3)) * 100) : 0;
    return { played, wins, draws, losses, gf, ga, pct };
  }, [clubMatches, humanClub.id]);

  const squadStats = useMemo(
    () =>
      Object.values(save.playerSeasonStats)
        .filter((t) => t.clubId === humanClub.id && t.matchesInNaturalPos > 0)
        .sort(
          (a, b) =>
            b.goals - a.goals ||
            b.assists - a.assists ||
            b.ratingSum / Math.max(1, b.ratingCount) -
              a.ratingSum / Math.max(1, a.ratingCount),
        ),
    [humanClub.id, save.playerSeasonStats],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Resumo da Temporada */}
      <section className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="text-[11px] text-slate-400">Partidas</div>
          <div className="tabular-nums text-lg font-bold text-white">{summary.played}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="text-[11px] text-slate-400">Campanha (V-E-D)</div>
          <div className="tabular-nums text-lg font-bold text-emerald-400">
            {summary.wins}-{summary.draws}-{summary.losses}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="text-[11px] text-slate-400">Gols Pró</div>
          <div className="tabular-nums text-lg font-bold text-sky-400">{summary.gf}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="text-[11px] text-slate-400">Gols Contra</div>
          <div className="tabular-nums text-lg font-bold text-rose-400">{summary.ga}</div>
        </div>
        <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-900/90 p-3 sm:col-span-1">
          <div className="text-[11px] text-slate-400">Aproveitamento</div>
          <div className="tabular-nums text-lg font-bold text-amber-400">{summary.pct}%</div>
        </div>
      </section>

      <section className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
        {/* Jogos Passados */}
        <div className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-7">
          <h2 className="mb-2.5 flex shrink-0 items-center gap-2 text-sm font-bold text-slate-100">
            <History className="h-4 w-4 text-emerald-400" />
            Jogos Disputados ({clubMatches.length})
          </h2>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
            {clubMatches.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-400">
                Nenhuma partida disputada ainda na temporada {save.season.year}.
              </p>
            ) : (
              clubMatches.map((m) => {
                const hClub = clubsById.get(m.homeClubId);
                const aClub = clubsById.get(m.awayClubId);
                const isHome = m.homeClubId === humanClub.id;
                const gf = isHome ? m.homeGoals! : m.awayGoals!;
                const ga = isHome ? m.awayGoals! : m.homeGoals!;
                const badge = gf > ga ? 'V' : gf === ga ? 'E' : 'D';

                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-400">
                        {compsById.get(m.competitionId)?.shortName ?? m.competitionId} ·{' '}
                        {m.stageName ?? `Rodada ${m.round}`}
                        {m.penaltyWinnerClubId
                          ? ` · Pên: ${clubsById.get(m.penaltyWinnerClubId)?.shortName ?? m.penaltyWinnerClubId}`
                          : ''}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-100">
                        <ClubBadge club={hClub} size="xs" />
                        <span className="truncate">{hClub?.name ?? m.homeClubId}</span>
                        <span className="tabular-nums font-black text-emerald-400">
                          {m.homeGoals} × {m.awayGoals}
                        </span>
                        <span className="truncate">{aClub?.name ?? m.awayClubId}</span>
                        <ClubBadge club={aClub} size="xs" />
                      </div>
                    </div>

                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${
                        badge === 'V'
                          ? 'bg-emerald-600 text-white'
                          : badge === 'E'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-rose-600 text-white'
                      }`}
                    >
                      {badge}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Estatisticas do Elenco */}
        <div className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-5">
          <h2 className="mb-2.5 flex shrink-0 items-center gap-2 text-sm font-bold text-slate-100">
            <BarChart3 className="h-4 w-4 text-sky-400" />
            Desempenho Individual (Notas 0.0–10.0)
          </h2>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {squadStats.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-400">
                As estatísticas individuais aparecerão após o primeiro jogo.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-900 text-slate-400">
                  <tr className="border-b border-slate-800">
                    <th className="py-1.5">Atleta</th>
                    <th className="py-1.5 text-right">J</th>
                    <th className="py-1.5 text-right">G</th>
                    <th className="py-1.5 text-right">A</th>
                    <th className="py-1.5 text-right">Nota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {squadStats.map((t) => (
                    <tr key={t.playerId}>
                      <td className="py-2 font-medium text-slate-100">
                        {playersById.get(t.playerId)?.name ?? t.playerId}
                      </td>
                      <td className="py-2 text-right tabular-nums text-slate-300">
                        {t.matchesInNaturalPos}
                      </td>
                      <td className="py-2 text-right tabular-nums font-bold text-emerald-400">
                        {t.goals}
                      </td>
                      <td className="py-2 text-right tabular-nums text-sky-400">{t.assists}</td>
                      <td className="py-2 text-right tabular-nums font-bold text-amber-400">
                        {formatMatchRating(
                          t.ratingCount > 0 ? t.ratingSum / t.ratingCount : 6.5,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
