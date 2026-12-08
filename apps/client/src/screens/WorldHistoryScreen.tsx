import { useMemo, useState } from 'react';
import { Crown, Medal, Swords } from 'lucide-react';
import { sortClubPointsRanking, sortManagerRanking } from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { useGame } from '../state/game-store.js';
import { formatMatchRating } from '../utils/formatters.js';

type HistoryTab = 'awards' | 'rankings' | 'hall';

export function WorldHistoryScreen() {
  const { save, humanClub } = useGame();
  const [tab, setTab] = useState<HistoryTab>('awards');
  const [h2hOpponentId, setH2hOpponentId] = useState<string>('');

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

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Sub-abas */}
      <div className="flex shrink-0 flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
        {(
          [
            { id: 'awards', label: 'Galeria de Troféus & Notas', icon: Medal },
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
