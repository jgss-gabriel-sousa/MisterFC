import { useMemo } from 'react';
import { Building2, Flame, MapPin, Shield, Swords, Ticket, Trophy, Users } from 'lucide-react';
import type { PitchCondition } from '@misterfc/engine';
import {
  calculatePlayerAbility,
  computeLeagueStandings,
  getInfrastructureQuality,
} from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { useGame } from '../state/game-store.js';
import { formatCurrency } from '../utils/formatters.js';

const PITCH_CONDITION_LABELS: Readonly<Record<PitchCondition, string>> = {
  excelente: 'Excelente',
  muitoBom: 'Muito Bom',
  ruim: 'Ruim',
  pessimo: 'Péssimo',
};

const PITCH_CONDITION_CLASSES: Readonly<Record<PitchCondition, string>> = {
  excelente: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  muitoBom: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  ruim: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  pessimo: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
};

export function ClubScreen() {
  const { save, humanClub, clubPlayers } = useGame();

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
    [save.database.clubs],
  );

  const countryName =
    save.database.manifest.countries.find((c) => c.id === humanClub.countryId)?.name ??
    humanClub.countryId;

  const managerName =
    save.database.managers.find((m) => m.clubId === humanClub.id)?.name ?? 'Você (Treinador)';

  const primaryLeague = useMemo(
    () =>
      save.database.competitions.find(
        (c) => c.type === 'league' && c.clubIds.includes(humanClub.id),
      ),
    [humanClub.id, save.database.competitions],
  );

  const standings = useMemo(
    () => (primaryLeague ? computeLeagueStandings(primaryLeague, save.season.fixtures) : []),
    [primaryLeague, save.season.fixtures],
  );
  const clubRow = standings.find((r) => r.clubId === humanClub.id);

  const boardGoal = save.boardGoals.find(
    (g) => g.clubId === humanClub.id && g.seasonYear === save.season.year,
  );

  const proPlayers = useMemo(() => clubPlayers.filter((p) => !p.isYouth), [clubPlayers]);
  const youthCount = useMemo(() => clubPlayers.filter((p) => p.isYouth).length, [clubPlayers]);
  const avgAge =
    proPlayers.length > 0
      ? (proPlayers.reduce((sum, p) => sum + p.age, 0) / proPlayers.length).toFixed(1)
      : '—';
  const avgAbility =
    proPlayers.length > 0
      ? Math.round(
          proPlayers.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / proPlayers.length,
        )
      : 0;

  const clubCompetitions = useMemo(
    () => save.database.competitions.filter((c) => c.clubIds.includes(humanClub.id)),
    [humanClub.id, save.database.competitions],
  );

  const clubRivalries = useMemo(
    () =>
      save.database.rivalries
        .filter((r) => r.clubIds.includes(humanClub.id))
        .map((r) => {
          const rivalId = r.clubIds[0] === humanClub.id ? r.clubIds[1] : r.clubIds[0];
          return {
            rivalry: r,
            rivalClub: clubsById.get(rivalId),
            rivalId,
          };
        }),
    [clubsById, humanClub.id, save.database.rivalries],
  );

  const stadiumQuality = Math.round(getInfrastructureQuality(humanClub).estadio);

  const homeStats = useMemo(() => {
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let gf = 0;
    let ga = 0;

    for (const f of save.season.fixtures) {
      if (
        !f.played ||
        f.neutralVenue ||
        f.homeClubId !== humanClub.id ||
        f.homeGoals === undefined ||
        f.awayGoals === undefined
      ) {
        continue;
      }
      gf += f.homeGoals;
      ga += f.awayGoals;
      if (f.homeGoals > f.awayGoals) wins++;
      else if (f.homeGoals === f.awayGoals) draws++;
      else losses++;
    }

    return {
      played: wins + draws + losses,
      wins,
      draws,
      losses,
      gf,
      ga,
    };
  }, [humanClub.id, save.season.fixtures]);

  return (
    <div className="grid h-full min-h-0 gap-3 lg:grid-cols-12">
      {/* Coluna Esquerda: Dados do Clube */}
      <section
        data-testid="club-info-section"
        className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3.5">
            <ClubBadge club={humanClub} size="lg" />
            <div>
              <h2 className="text-lg font-bold text-white">{humanClub.name}</h2>
              <p className="text-xs text-slate-400">
                {humanClub.shortName} · {countryName}
                {humanClub.stateCode ? ` (${humanClub.stateCode})` : ''}
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                Técnico: <strong className="text-emerald-400">{managerName}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span>Cores:</span>
            <span
              title={humanClub.primaryColor}
              className="h-5 w-5 rounded-full border border-slate-600"
              style={{ backgroundColor: humanClub.primaryColor }}
            />
            <span
              title={humanClub.secondaryColor}
              className="h-5 w-5 rounded-full border border-slate-600"
              style={{ backgroundColor: humanClub.secondaryColor }}
            />
          </div>
        </div>

        {/* Indicadores Principais */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Shield className="h-3.5 w-3.5 text-sky-400" />
              Reputação
            </div>
            <div className="mt-1 tabular-nums text-lg font-black text-sky-400">
              {humanClub.reputation}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Torcida
            </div>
            <div className="mt-1 tabular-nums text-lg font-black text-amber-400">
              {humanClub.fanTrust}%
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Trophy className="h-3.5 w-3.5 text-emerald-400" />
              Posição / Meta
            </div>
            <div className="mt-1 tabular-nums text-base font-black text-white">
              {clubRow ? `${clubRow.position}º` : '—'}
              {boardGoal ? ` / Top ${boardGoal.targetMaxPosition}` : ''}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              Elenco
            </div>
            <div className="mt-1 tabular-nums text-base font-black text-white">
              {proPlayers.length} <span className="text-[11px] font-normal text-slate-400">pro</span>
            </div>
            <div className="text-[10px] text-slate-400 tabular-nums">
              {youthCount} base · {avgAge}a · HAB {avgAbility}
            </div>
          </div>
        </div>

        {/* Competições na Temporada */}
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            Competições na Temporada ({clubCompetitions.length})
          </h3>
          {clubCompetitions.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhuma competição vinculada.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {clubCompetitions.map((comp) => (
                <span
                  key={comp.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-200"
                >
                  {comp.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Rivalidades */}
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Swords className="h-3.5 w-3.5 text-rose-400" />
            Rivalidades ({clubRivalries.length})
          </h3>
          {clubRivalries.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhuma rivalidade registrada para este clube.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {clubRivalries.map(({ rivalry, rivalClub, rivalId }) => (
                <div
                  key={rivalry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ClubBadge club={rivalClub} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-100">
                        {rivalClub?.name ?? rivalId}
                      </div>
                      {rivalry.name && (
                        <div className="truncate text-[10px] text-slate-400">{rivalry.name}</div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      rivalry.level === 'historica'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {rivalry.level === 'historica' ? 'Histórica' : 'Regional'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Coluna Direita: Estádio */}
      <section
        data-testid="club-stadium-section"
        className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5"
      >
        <div className="border-b border-slate-800 pb-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <MapPin className="h-4 w-4 text-emerald-400" />
            Estádio
          </h2>
          <div className="mt-2 text-lg font-bold text-white">{humanClub.stadiumName}</div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[11px] text-slate-400">Capacidade</div>
            <div className="mt-1 tabular-nums text-base font-black text-white">
              {humanClub.stadiumCapacity.toLocaleString('pt-BR')}
            </div>
            <div className="text-[10px] text-slate-400">lugares</div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Ticket className="h-3.5 w-3.5 text-sky-400" />
              Ingresso Médio
            </div>
            <div className="mt-1 tabular-nums text-base font-black text-sky-400">
              {formatCurrency(humanClub.finances.ticketPrice)}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">Condição do Gramado</span>
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-bold ${PITCH_CONDITION_CLASSES[humanClub.pitchCondition]}`}
            >
              {PITCH_CONDITION_LABELS[humanClub.pitchCondition]}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Building2 className="h-4 w-4 text-sky-400" />
              Estrutura do Estádio
            </span>
            <span className="tabular-nums font-black text-emerald-300">{stadiumQuality}%</span>
          </div>
          <div className="my-2 h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${
                stadiumQuality >= 75
                  ? 'bg-emerald-500'
                  : stadiumQuality >= 45
                    ? 'bg-sky-500'
                    : 'bg-amber-500'
              }`}
              style={{ width: `${stadiumQuality}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-400">
            Nível {humanClub.infrastructure.estadio}/5
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Desempenho em Casa na Temporada
          </h3>
          {homeStats.played === 0 ? (
            <p className="text-slate-400">Nenhuma partida disputada como mandante ainda.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-md bg-slate-900 p-2">
                <div className="text-[10px] text-slate-400">Jogos</div>
                <div className="tabular-nums text-sm font-bold text-white">{homeStats.played}</div>
              </div>
              <div className="rounded-md bg-slate-900 p-2">
                <div className="text-[10px] text-slate-400">V-E-D</div>
                <div className="tabular-nums text-sm font-bold text-emerald-400">
                  {homeStats.wins}-{homeStats.draws}-{homeStats.losses}
                </div>
              </div>
              <div className="rounded-md bg-slate-900 p-2">
                <div className="text-[10px] text-slate-400">Gols (GP/GC)</div>
                <div className="tabular-nums text-sm font-bold text-sky-400">
                  {homeStats.gf}/{homeStats.ga}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
