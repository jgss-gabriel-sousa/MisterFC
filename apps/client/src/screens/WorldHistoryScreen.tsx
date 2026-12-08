import { useMemo, useState } from 'react';
import { Crown, Medal, Swords, Trophy } from 'lucide-react';
import {
  computeLeagueStandings,
  sortClubPointsRanking,
  sortManagerRanking,
} from '@misterfc/world';
import { useGame } from '../state/game-store.js';
import { formatMatchRating, ZONE_COLOR_STYLES } from '../utils/formatters.js';

type WorldTab = 'standings' | 'awards' | 'rankings' | 'hall';

export function WorldHistoryScreen() {
  const { save, humanClub } = useGame();
  const [tab, setTab] = useState<WorldTab>('standings');

  const leagues = useMemo(
    () => save.database.competitions.filter((c) => c.type === 'league'),
    [save.database.competitions],
  );
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(leagues[0]?.id ?? '');
  const [h2hOpponentId, setH2hOpponentId] = useState<string>('');

  const clubById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );
  const playerById = useMemo(
    () => new Map(save.database.players.map((p) => [p.id, p])),
    [save.database.players],
  );

  const activeLeague = leagues.find((l) => l.id === selectedLeagueId) ?? leagues[0];
  const standings = useMemo(
    () => (activeLeague ? computeLeagueStandings(activeLeague, save.season.fixtures) : []),
    [activeLeague, save.season.fixtures],
  );

  const seasonTrackers = useMemo(
    () => Object.values(save.playerSeasonStats),
    [save.playerSeasonStats],
  );
  const topScorers = useMemo(
    () =>
      [...seasonTrackers]
        .filter((t) => t.goals > 0)
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
        .slice(0, 15),
    [seasonTrackers],
  );
  const topRatings = useMemo(
    () =>
      [...seasonTrackers]
        .filter((t) => t.ratingCount > 0)
        .sort((a, b) => b.ratingSum / b.ratingCount - a.ratingSum / a.ratingCount)
        .slice(0, 10),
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

  const h2hEntries = useMemo(() => {
    return Object.values(save.headToHead)
      .filter((r) => r.clubAId === humanClub.id || r.clubBId === humanClub.id)
      .filter((r) =>
        h2hOpponentId ? r.clubAId === h2hOpponentId || r.clubBId === h2hOpponentId : true,
      );
  }, [h2hOpponentId, humanClub.id, save.headToHead]);

  return (
    <div className="space-y-4">
      {/* Sub-abas 1 clique */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1">
        {(
          [
            { id: 'standings', label: 'Classificação & Zonas', icon: Trophy },
            { id: 'awards', label: 'Artilheiros & Prêmios', icon: Medal },
            { id: 'rankings', label: 'Rankings & Mural', icon: Crown },
            { id: 'hall', label: 'Hall da Fama & Confrontos', icon: Swords },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition ${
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

      {tab === 'standings' && activeLeague && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-100">{activeLeague.name}</h2>
              {leagues.length > 1 && (
                <select
                  aria-label="Selecionar liga"
                  value={activeLeague.id}
                  onChange={(e) => setSelectedLeagueId(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                >
                  {leagues.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 px-2">Clube</th>
                    <th className="py-2 px-2 text-right">Pts</th>
                    <th className="py-2 px-2 text-right">J</th>
                    <th className="py-2 px-2 text-right">V</th>
                    <th className="py-2 px-2 text-right">E</th>
                    <th className="py-2 px-2 text-right">D</th>
                    <th className="py-2 px-2 text-right">SG</th>
                    <th className="py-2 pl-2 text-right">GP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {standings.map((row) => {
                    const club = clubById.get(row.clubId);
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
                        <td className="py-2 pl-2 pr-2 tabular-nums text-slate-300">
                          {row.position}
                        </td>
                        <td className="py-2 px-2 text-slate-100">
                          <span>{club?.name ?? row.clubId}</span>
                          {zone && (
                            <span
                              className={`ml-2 hidden rounded border px-1.5 py-0.5 text-[10px] sm:inline-block ${zone.badgeClass}`}
                            >
                              {zone.label}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums font-bold text-emerald-400">
                          {row.points}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-300">
                          {row.played}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-300">
                          {row.wins}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-300">
                          {row.draws}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-300">
                          {row.losses}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-300">
                          {row.goalDiff}
                        </td>
                        <td className="py-2 pl-2 text-right tabular-nums text-slate-300">
                          {row.goalsFor}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {Object.entries(ZONE_COLOR_STYLES).map(([colorKey, meta]) => (
                <span
                  key={colorKey}
                  className={`rounded border px-2 py-0.5 text-[10px] ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
              ))}
            </div>
          </section>

          {save.trophyRoom.length > 0 && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
              <h3 className="mb-2 text-sm font-bold text-slate-100">Galeria de Campeões</h3>
              <div className="grid gap-2 sm:grid-cols-3">
                {save.trophyRoom.slice(-9).reverse().map((t, idx) => (
                  <div
                    key={`${t.year}-${t.competitionId}-${idx}`}
                    className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="font-bold text-amber-400">
                      {t.year} · {t.competitionName}
                    </div>
                    <div className="text-slate-200">{clubById.get(t.clubId)?.name ?? t.clubId}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'awards' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Artilharia da Temporada</h2>
            {topScorers.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum gol marcado ainda na temporada.</p>
            ) : (
              <div className="space-y-1.5">
                {topScorers.map((t, idx) => (
                  <div
                    key={t.playerId}
                    className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <span>
                      <span className="mr-2 font-bold text-slate-400">{idx + 1}.</span>
                      <span className="font-semibold text-slate-100">
                        {playerById.get(t.playerId)?.name ?? t.playerId}
                      </span>
                      <span className="ml-2 text-slate-400">
                        ({clubById.get(t.clubId)?.shortName ?? t.clubId})
                      </span>
                    </span>
                    <span className="tabular-nums font-bold text-emerald-400">
                      {t.goals} gols ({t.assists} ast)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 text-sm font-bold text-slate-100">
              Melhores Notas Médias (Bola de Ouro & Prata · 0.0–10.0)
            </h2>
            {topRatings.length === 0 ? (
              <p className="text-xs text-slate-400">Sem partidas registradas ainda.</p>
            ) : (
              <div className="space-y-1.5">
                {topRatings.map((t, idx) => (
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
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'rankings' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 text-sm font-bold text-slate-100">
              Ranking Histórico de Clubes (Pontos)
            </h2>
            {clubPointsList.length === 0 ? (
              <p className="text-xs text-slate-400">Dispute partidas para pontuar no ranking.</p>
            ) : (
              <div className="space-y-1.5">
                {clubPointsList.slice(0, 15).map((entry, idx) => (
                  <div
                    key={entry.clubId}
                    className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <span>
                      <span className="mr-2 text-slate-400">{idx + 1}.</span>
                      <span className="font-semibold text-slate-100">
                        {clubById.get(entry.clubId)?.name ?? entry.clubId}
                      </span>
                    </span>
                    <span className="tabular-nums font-bold text-emerald-400">
                      {entry.points} pts ({entry.wins}V)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Mural de Técnicos</h2>
            <div className="space-y-1.5">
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
                      {m.clubId ? clubById.get(m.clubId)?.shortName : 'Livre'}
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
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-3 text-sm font-bold text-slate-100">
              Hall da Fama — {humanClub.name}
            </h2>
            {humanClub.hallOfFame.length === 0 ? (
              <p className="text-xs text-slate-400">
                Ídolos são consagrados automaticamente ao encerrar temporadas pelo clube.
              </p>
            ) : (
              <div className="space-y-1.5">
                {humanClub.hallOfFame.map((item) => (
                  <div
                    key={item.playerId}
                    className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-100">{item.playerName}</span>
                    <span className="tabular-nums text-amber-400">
                      {item.matches} jogos · {item.goals} gols · {item.titles} tít.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-100">Confrontos Diretos (H2H)</h2>
              <select
                aria-label="Filtrar adversário nos confrontos diretos"
                value={h2hOpponentId}
                onChange={(e) => setH2hOpponentId(e.target.value)}
                className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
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

            {h2hEntries.length === 0 ? (
              <p className="text-xs text-slate-400">Sem confrontos registrados ainda.</p>
            ) : (
              <div className="space-y-1.5">
                {h2hEntries.map((r) => {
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
                        vs {clubById.get(oppId)?.name ?? oppId} ({r.matches}J)
                      </span>
                      <span className="tabular-nums text-slate-300">
                        <strong className="text-emerald-400">{wins}V</strong> · {r.draws}E ·{' '}
                        <strong className="text-rose-400">{losses}D</strong> ({gf}-{ga})
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
