import { useMemo } from 'react';
import { AlertCircle, History, Swords, Trophy } from 'lucide-react';
import {
  computeLeagueStandings,
  makeHeadToHeadKey,
  type CalendarFixture,
  type Club,
  type CompetitionRule,
  type SaveGame,
} from '@misterfc/world';
import { ClubBadge } from '../ClubBadge.js';

export interface MatchContextTabProps {
  save: SaveGame;
  fixture: CalendarFixture;
  homeClub: Club | undefined;
  awayClub: Club | undefined;
  comp: CompetitionRule | undefined;
}

export function MatchContextTab({
  save,
  fixture,
  homeClub,
  awayClub,
  comp,
}: MatchContextTabProps) {
  const homeId = fixture.homeClubId;
  const awayId = fixture.awayClubId;

  const h2h = useMemo(() => {
    const key = makeHeadToHeadKey(homeId, awayId);
    const rec = save.headToHead[key];
    if (!rec) return null;
    const homeIsA = rec.clubAId === homeId;
    return {
      matches: rec.matches,
      homeWins: homeIsA ? rec.clubAWins : rec.clubBWins,
      draws: rec.draws,
      awayWins: homeIsA ? rec.clubBWins : rec.clubAWins,
      homeGoals: homeIsA ? rec.clubAGoals : rec.clubBGoals,
      awayGoals: homeIsA ? rec.clubBGoals : rec.clubAGoals,
    };
  }, [awayId, homeId, save.headToHead]);

  const getRecentForm = (clubId: string) =>
    save.season.fixtures
      .filter(
        (f) =>
          f.played &&
          f.homeGoals !== undefined &&
          f.awayGoals !== undefined &&
          (f.homeClubId === clubId || f.awayClubId === clubId),
      )
      .slice(-5)
      .map((f) => {
        const isHome = f.homeClubId === clubId;
        const gf = isHome ? f.homeGoals! : f.awayGoals!;
        const ga = isHome ? f.awayGoals! : f.homeGoals!;
        return gf > ga ? 'V' : gf === ga ? 'E' : 'D';
      });

  const homeForm = useMemo(() => getRecentForm(homeId), [homeId, save.season.fixtures]);
  const awayForm = useMemo(() => getRecentForm(awayId), [awayId, save.season.fixtures]);

  const homeAbsentees = useMemo(
    () =>
      save.database.players.filter(
        (p) =>
          p.clubId === homeId &&
          !p.isYouth &&
          (p.status === 'lesionado' || p.status === 'suspenso'),
      ),
    [homeId, save.database.players],
  );
  const awayAbsentees = useMemo(
    () =>
      save.database.players.filter(
        (p) =>
          p.clubId === awayId &&
          !p.isYouth &&
          (p.status === 'lesionado' || p.status === 'suspenso'),
      ),
    [awayId, save.database.players],
  );

  const standingsContext = useMemo(() => {
    if (!comp || (comp.type !== 'league' && comp.type !== 'state' && comp.type !== 'regional')) {
      return [];
    }
    const table = computeLeagueStandings(comp, save.season.fixtures);
    return table.filter((r) => {
      if (r.clubId === homeId || r.clubId === awayId) return true;
      const homeRow = table.find((x) => x.clubId === homeId);
      const awayRow = table.find((x) => x.clubId === awayId);
      return (
        (homeRow && Math.abs(r.position - homeRow.position) <= 1) ||
        (awayRow && Math.abs(r.position - awayRow.position) <= 1)
      );
    });
  }, [awayId, comp, homeId, save.season.fixtures]);

  const firstLeg = useMemo(() => {
    if (!fixture.tieId || fixture.leg !== 2) return null;
    return (
      save.season.fixtures.find((f) => f.tieId === fixture.tieId && f.leg === 1 && f.played) ??
      null
    );
  }, [fixture.leg, fixture.tieId, save.season.fixtures]);

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {/* H2H */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
        <h4 className="mb-2 flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-200">
          <Swords className="h-3.5 w-3.5 text-amber-400" />
          Confronto Direto (H2H)
        </h4>
        {h2h && h2h.matches > 0 ? (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-emerald-950/40 p-2">
                <div className="text-[10px] text-emerald-300">{homeClub?.shortName ?? 'Casa'}</div>
                <div className="tabular-nums text-lg font-black text-emerald-400">
                  {h2h.homeWins}
                </div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2">
                <div className="text-[10px] text-slate-400">Empates</div>
                <div className="tabular-nums text-lg font-black text-slate-200">{h2h.draws}</div>
              </div>
              <div className="rounded-lg bg-sky-950/40 p-2">
                <div className="text-[10px] text-sky-300">{awayClub?.shortName ?? 'Fora'}</div>
                <div className="tabular-nums text-lg font-black text-sky-400">{h2h.awayWins}</div>
              </div>
            </div>
            <div className="text-center text-[11px] text-slate-400">
              {h2h.matches} jogo(s) · Gols: {h2h.homeGoals} × {h2h.awayGoals}
            </div>
          </div>
        ) : (
          <p className="text-slate-400">Primeiro confronto registrado no histórico recente.</p>
        )}
      </div>

      {/* Forma Recente */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
        <h4 className="mb-2 flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-200">
          <History className="h-3.5 w-3.5 text-emerald-400" />
          Forma Recente (Últimos 5)
        </h4>
        <div className="space-y-2.5">
          {[
            { club: homeClub, form: homeForm, label: 'Mandante' },
            { club: awayClub, form: awayForm, label: 'Visitante' },
          ].map(({ club, form, label }) => (
            <div key={label} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-200">
                <ClubBadge club={club} size="xs" />
                <span className="truncate">{club?.shortName ?? label}</span>
              </span>
              <div className="flex items-center gap-1">
                {form.length === 0 ? (
                  <span className="text-[11px] text-slate-500">Sem jogos</span>
                ) : (
                  form.map((res, idx) => (
                    <span
                      key={`${res}-${idx}`}
                      className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${
                        res === 'V'
                          ? 'bg-emerald-600 text-white'
                          : res === 'E'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-rose-600 text-white'
                      }`}
                    >
                      {res}
                    </span>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Desfalques */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
        <h4 className="mb-2 flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-200">
          <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
          Desfalques (Lesão / Suspensão)
        </h4>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-[10px] font-bold text-emerald-300">
              {homeClub?.shortName ?? 'Casa'}
            </div>
            {homeAbsentees.length === 0 ? (
              <p className="text-[11px] text-slate-500">Elenco completo</p>
            ) : (
              <ul className="space-y-0.5 text-[11px] text-slate-300">
                {homeAbsentees.slice(0, 4).map((p) => (
                  <li key={p.id} className="truncate">
                    {p.name} ({p.status})
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <div className="mb-1 text-[10px] font-bold text-sky-300">
              {awayClub?.shortName ?? 'Fora'}
            </div>
            {awayAbsentees.length === 0 ? (
              <p className="text-[11px] text-slate-500">Elenco completo</p>
            ) : (
              <ul className="space-y-0.5 text-[11px] text-slate-300">
                {awayAbsentees.slice(0, 4).map((p) => (
                  <li key={p.id} className="truncate">
                    {p.name} ({p.status})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Impacto na Tabela / Mata-Mata */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
        <h4 className="mb-2 flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-200">
          <Trophy className="h-3.5 w-3.5 text-amber-400" />
          Contexto na {comp?.shortName ?? 'Competição'}
        </h4>
        {standingsContext.length > 0 ? (
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th scope="col" className="py-1 pr-1">#</th>
                <th scope="col" className="py-1 px-1">Clube</th>
                <th scope="col" className="py-1 px-1 text-right">Pts</th>
                <th scope="col" className="py-1 pl-1 text-right">SG</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {standingsContext.map((row) => {
                const c = clubsById.get(row.clubId);
                const highlight = row.clubId === homeId || row.clubId === awayId;
                return (
                  <tr key={row.clubId} className={highlight ? 'bg-emerald-950/35 font-bold' : ''}>
                    <td className="py-1 pr-1 tabular-nums text-slate-400">{row.position}º</td>
                    <td className="py-1 px-1 text-slate-100">{c?.shortName ?? row.clubId}</td>
                    <td className="py-1 px-1 text-right tabular-nums text-emerald-300">
                      {row.points}
                    </td>
                    <td className="py-1 pl-1 text-right tabular-nums text-slate-300">
                      {row.goalDiff}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : firstLeg ? (
          <p className="text-slate-200">
            Jogo de volta em {fixture.stageName ?? 'Mata-Mata'}. Placar da ida:{' '}
            <strong className="text-amber-300">
              {clubsById.get(firstLeg.homeClubId)?.shortName ?? firstLeg.homeClubId}{' '}
              {firstLeg.homeGoals ?? 0} × {firstLeg.awayGoals ?? 0}{' '}
              {clubsById.get(firstLeg.awayClubId)?.shortName ?? firstLeg.awayClubId}
            </strong>
            .
          </p>
        ) : (
          <p className="text-slate-400">
            {fixture.isKnockout
              ? `Confronto eliminatório (${fixture.stageName ?? 'Mata-Mata'}).`
              : 'Partida oficial do calendário da temporada.'}
          </p>
        )}
      </div>
    </div>
  );
}
