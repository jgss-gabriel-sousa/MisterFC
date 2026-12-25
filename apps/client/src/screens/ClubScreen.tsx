import { useMemo, useState } from 'react';
import {
  Building2,
  Flame,
  Hammer,
  Lock,
  MapPin,
  Shield,
  Swords,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import type { PitchCondition } from '@misterfc/engine';
import {
  calculatePlayerAbility,
  canClubDoLimitedConcessionWorks,
  canClubUpgradeStadium,
  canClubUseStadiumNamingRights,
  computeLeagueStandings,
  estimateStadiumBuyoutPrice,
  getClubStadium,
  getClubStadiumAverageAttendance,
  getEffectiveStadiumCapacity,
  quoteStadiumWork,
  type StadiumLeaseModel,
  type StadiumOwnership,
} from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { StadiumMiniature } from '../components/StadiumMiniature.js';
import { useGame } from '../state/game-store.js';
import { formatCurrency } from '../utils/formatters.js';

type ClubTab = 'overview' | 'stadium';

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

const OWNERSHIP_LABELS: Readonly<Record<StadiumOwnership, string>> = {
  proprio: 'Próprio',
  publico: 'Público',
  alugado: 'Alugado',
};

const LEASE_MODEL_LABELS: Readonly<Record<StadiumLeaseModel, string>> = {
  fixoMensal: 'Aluguel Fixo Mensal',
  percentualBilheteria: 'Percentual de Bilheteria',
  porJogo: 'Taxa por Jogo',
};

export function ClubScreen() {
  const {
    save,
    humanClub,
    clubPlayers,
    updateTicketPrice,
    startClubStadiumWork,
    negotiateClubStadiumLease,
    buyClubStadium,
    startNewClubStadiumProject,
    signClubStadiumNamingRights,
    signClubStadiumAdSponsor,
    updateDelegationFlags,
  } = useGame();

  const [activeTab, setActiveTab] = useState<ClubTab>('overview');
  const [ticketInput, setTicketInput] = useState<number>(humanClub.finances.ticketPrice);
  const [nrName, setNrName] = useState<string>('Solaris Arena');
  const [nrValue, setNrValue] = useState<number>(
    Math.round(humanClub.reputation * 35_000),
  );
  const [adName, setAdName] = useState<string>('AtlasBet Placas');
  const [adValue, setAdValue] = useState<number>(
    Math.round(humanClub.reputation * 18_000),
  );
  const [leaseModel, setLeaseModel] = useState<StadiumLeaseModel>(
    humanClub.stadiumUsage.leaseModel,
  );
  const [leaseYears, setLeaseYears] = useState<number>(
    humanClub.stadiumUsage.isLongConcession ? 15 : 4,
  );
  const [newStadiumName, setNewStadiumName] = useState<string>(
    `Arena ${humanClub.shortName}`,
  );
  const [newStadiumCap, setNewStadiumCap] = useState<number>(42_000);

  const stadium = getClubStadium(save.database, humanClub);
  const effectiveCap = getEffectiveStadiumCapacity(stadium);
  const isOwner = canClubUpgradeStadium(humanClub, stadium);
  const hasLongConcession = canClubDoLimitedConcessionWorks(humanClub, stadium);
  const canUseNamingRights = canClubUseStadiumNamingRights(humanClub, stadium);
  const isStadiumDelegated = humanClub.delegation.estadio;
  const attendanceStats = useMemo(
    () => getClubStadiumAverageAttendance(save, humanClub.id),
    [humanClub.id, save],
  );
  const buyoutPrice = estimateStadiumBuyoutPrice(stadium);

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

  const stadiumQuality = Math.round(stadium.structureQuality);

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

  const sharedClubs = save.database.clubs.filter(
    (c) => c.stadiumId === stadium.id && c.id !== humanClub.id,
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Sub-abas: Visão Geral | Estádio */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2">
        <div className="flex gap-1.5" role="tablist" aria-label="Seções do Clube">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            data-testid="club-tab-overview"
            onClick={() => setActiveTab('overview')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
              activeTab === 'overview'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Visão Geral</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stadium'}
            data-testid="club-tab-stadium"
            onClick={() => setActiveTab('stadium')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
              activeTab === 'stadium'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Estádio</span>
          </button>
        </div>

        <span className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
          Posse: <strong className="text-emerald-300">{OWNERSHIP_LABELS[stadium.ownership]}</strong>
        </span>
      </div>

      {/* ABA 1: VISÃO GERAL */}
      {activeTab === 'overview' && (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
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

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Swords className="h-3.5 w-3.5 text-rose-400" />
                Rivalidades ({clubRivalries.length})
              </h3>
              {clubRivalries.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Nenhuma rivalidade registrada para este clube.
                </p>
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
                            <div className="truncate text-[10px] text-slate-400">
                              {rivalry.name}
                            </div>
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

          <section
            data-testid="club-stadium-section"
            className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                  <MapPin className="h-4 w-4 text-emerald-400" />
                  Estádio
                </h2>
                <div className="mt-1.5 text-lg font-bold text-white">{stadium.name}</div>
                <div className="text-[11px] text-slate-400">
                  {stadium.city} · {OWNERSHIP_LABELS[stadium.ownership]}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('stadium')}
                className="min-h-[34px] shrink-0 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-500"
              >
                Gerir Estádio
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-[11px] text-slate-400">Capacidade</div>
                <div className="mt-1 tabular-nums text-base font-black text-white">
                  {effectiveCap.toLocaleString('pt-BR')}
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
                  className={`rounded border px-2 py-0.5 text-[11px] font-bold ${PITCH_CONDITION_CLASSES[stadium.pitchCondition]}`}
                >
                  {PITCH_CONDITION_LABELS[stadium.pitchCondition]}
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
                    <div className="tabular-nums text-sm font-bold text-white">
                      {homeStats.played}
                    </div>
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
      )}

      {/* ABA 2: ESTÁDIO DETALHADO */}
      {activeTab === 'stadium' && (
        <div
          data-testid="club-stadium-tab-panel"
          className="grid min-h-0 flex-1 gap-3 overflow-y-auto lg:grid-cols-12"
        >
          {/* Coluna Esquerda: Miniatura + Indicadores */}
          <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">{stadium.name}</h2>
                <p className="text-[11px] text-slate-400">
                  {stadium.city} ·{' '}
                  {stadium.ownership === 'proprio'
                    ? `Propriedade de ${humanClub.name}`
                    : stadium.ownerEntity ?? 'Terceiros'}
                </p>
              </div>
              {isStadiumDelegated && (
                <button
                  type="button"
                  data-testid="resume-control-estadio"
                  onClick={() => updateDelegationFlags({ estadio: false })}
                  className="min-h-[32px] rounded-lg border border-amber-500/50 bg-amber-950/60 px-2.5 text-[11px] font-bold text-amber-300"
                >
                  Retomar controle
                </button>
              )}
            </div>

            <StadiumMiniature stadium={stadium} club={humanClub} />

            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400">Posse</div>
                <div className="mt-0.5 font-bold text-emerald-300">
                  {OWNERSHIP_LABELS[stadium.ownership]}
                </div>
                {humanClub.stadiumUsage.isLongConcession && (
                  <div className="text-[9px] text-sky-300">Concessão longa</div>
                )}
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400">Capacidade</div>
                <div className="mt-0.5 font-bold text-white tabular-nums">
                  {effectiveCap.toLocaleString('pt-BR')}
                </div>
                {effectiveCap < stadium.capacity && (
                  <div className="text-[9px] text-amber-300 tabular-nums">
                    de {stadium.capacity.toLocaleString('pt-BR')}
                  </div>
                )}
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400">Ocupação Média</div>
                <div className="mt-0.5 font-bold text-sky-400 tabular-nums">
                  {attendanceStats.matchesCount > 0 ? `${attendanceStats.occupancyPct}%` : '—'}
                </div>
                <div className="text-[9px] text-slate-400 tabular-nums">
                  {attendanceStats.matchesCount > 0
                    ? attendanceStats.avgAttendance.toLocaleString('pt-BR')
                    : 'Sem jogos'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400">Qualidade</div>
                <div className="mt-0.5 font-bold text-emerald-300 tabular-nums">
                  {stadiumQuality}%
                </div>
                <div className="text-[9px] text-slate-400">
                  {PITCH_CONDITION_LABELS[stadium.pitchCondition]}
                </div>
              </div>
            </div>

            {sharedClubs.length > 0 && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-950/20 px-3 py-2 text-[11px] text-sky-200">
                Estádio compartilhado com:{' '}
                <strong>{sharedClubs.map((c) => c.name).join(', ')}</strong>
              </div>
            )}

            {/* Controle do Preço do Ingresso */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="ticket-price-input"
                  className="flex items-center gap-1.5 font-semibold text-slate-200"
                >
                  <Ticket className="h-4 w-4 text-sky-400" />
                  Preço do Ingresso
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="ticket-price-input"
                    type="number"
                    min={10}
                    max={500}
                    disabled={isStadiumDelegated}
                    value={ticketInput}
                    onChange={(e) => setTicketInput(Number(e.target.value))}
                    className="h-8 w-24 rounded-md border border-slate-700 bg-slate-900 px-2 text-xs text-white tabular-nums disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={isStadiumDelegated}
                    onClick={() => updateTicketPrice(ticketInput)}
                    className="min-h-[32px] rounded-md bg-sky-600 px-3 text-[11px] font-bold text-white hover:bg-sky-500 disabled:opacity-40"
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Coluna Direita: Contratos, Obras & Ações por Modelo de Posse */}
          <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-6">
            {/* Obra / Projeto Ativo */}
            {(stadium.activeWork || humanClub.stadiumProject) && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-amber-300">
                  <Hammer className="h-4 w-4" />
                  Obras em Andamento
                </div>
                {stadium.activeWork && (
                  <div className="mt-1.5 text-slate-200">
                    <div>{stadium.activeWork.description}</div>
                    <div className="text-[11px] text-amber-200/80 tabular-nums">
                      Restam {stadium.activeWork.monthsRemaining}/{stadium.activeWork.monthsTotal}{' '}
                      mês(es) · {formatCurrency(stadium.activeWork.monthlyCost)}/mês
                    </div>
                  </div>
                )}
                {humanClub.stadiumProject && (
                  <div className="mt-1.5 text-slate-200">
                    <div>{humanClub.stadiumProject.description}</div>
                    <div className="text-[11px] text-amber-200/80 tabular-nums">
                      Restam {humanClub.stadiumProject.monthsRemaining}/
                      {humanClub.stadiumProject.monthsTotal} mês(es) ·{' '}
                      {formatCurrency(humanClub.stadiumProject.monthlyCost)}/mês
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Contrato de Arrendamento (nao proprio) */}
            {!isOwner && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                <h3 className="font-bold text-white">Contrato de Uso / Arrendamento</h3>
                <div className="mt-1 grid grid-cols-2 gap-2 text-[11px] text-slate-300 tabular-nums">
                  <span>Modelo: <strong>{LEASE_MODEL_LABELS[humanClub.stadiumUsage.leaseModel]}</strong></span>
                  <span>Cota bilheteria: <strong>{Math.round(humanClub.stadiumUsage.ticketShare * 100)}%</strong></span>
                  <span>Valor fixo: <strong>{formatCurrency(humanClub.stadiumUsage.leaseValue)}</strong></span>
                  <span>Vigência: <strong>{humanClub.stadiumUsage.startYear}–{humanClub.stadiumUsage.endYear}</strong></span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-2">
                  <select
                    aria-label="Modelo de arrendamento"
                    disabled={isStadiumDelegated}
                    value={leaseModel}
                    onChange={(e) => setLeaseModel(e.target.value as StadiumLeaseModel)}
                    className="h-8 rounded-md border border-slate-700 bg-slate-900 px-2 text-[11px] text-white disabled:opacity-50"
                  >
                    <option value="percentualBilheteria">% da Bilheteria</option>
                    <option value="fixoMensal">Fixo Mensal</option>
                    <option value="porJogo">Por Jogo</option>
                  </select>
                  <input
                    aria-label="Duração em anos"
                    type="number"
                    min={1}
                    max={35}
                    disabled={isStadiumDelegated}
                    value={leaseYears}
                    onChange={(e) => setLeaseYears(Number(e.target.value))}
                    className="h-8 w-16 rounded-md border border-slate-700 bg-slate-900 px-2 text-[11px] text-white tabular-nums disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={isStadiumDelegated}
                    onClick={() =>
                      negotiateClubStadiumLease({
                        leaseModel,
                        durationYears: leaseYears,
                        requestLongConcession: false,
                      })
                    }
                    className="min-h-[32px] rounded-md bg-sky-600 px-2.5 text-[11px] font-bold text-white hover:bg-sky-500 disabled:opacity-40"
                  >
                    Renegociar
                  </button>
                  {stadium.ownership === 'publico' && !humanClub.stadiumUsage.isLongConcession && (
                    <button
                      type="button"
                      disabled={isStadiumDelegated}
                      onClick={() =>
                        negotiateClubStadiumLease({
                          leaseModel,
                          durationYears: Math.max(10, leaseYears),
                          requestLongConcession: true,
                        })
                      }
                      className="min-h-[32px] rounded-md border border-emerald-500/40 bg-emerald-950/60 px-2.5 text-[11px] font-bold text-emerald-300 disabled:opacity-40"
                    >
                      Concessão Longa
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Naming Rights & Placas */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 font-bold text-white">
                  {!canUseNamingRights && <Lock className="h-3.5 w-3.5 text-amber-400" />}
                  Naming Rights & Placas
                </h3>
                {!canUseNamingRights && (
                  <span className="text-[10px] text-amber-300">Exclusivo proprietário/concessão</span>
                )}
              </div>

              {canUseNamingRights ? (
                <div className="space-y-2.5">
                  <div className="rounded-md bg-slate-900/70 p-2">
                    <div className="text-[11px] text-slate-300">
                      Naming Rights atual:{' '}
                      <strong className="text-emerald-300">
                        {stadium.namingRights
                          ? `${stadium.namingRights.sponsorName} (${formatCurrency(stadium.namingRights.annualValue)}/ano até ${stadium.namingRights.endYear})`
                          : 'Livre'}
                      </strong>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <input
                        aria-label="Patrocinador naming rights"
                        disabled={isStadiumDelegated}
                        value={nrName}
                        onChange={(e) => setNrName(e.target.value)}
                        className="h-8 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 text-[11px] text-white"
                      />
                      <input
                        aria-label="Valor anual naming rights"
                        type="number"
                        step={250_000}
                        disabled={isStadiumDelegated}
                        value={nrValue}
                        onChange={(e) => setNrValue(Number(e.target.value))}
                        className="h-8 w-28 rounded-md border border-slate-700 bg-slate-950 px-2 text-[11px] text-white tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={isStadiumDelegated}
                        onClick={() =>
                          signClubStadiumNamingRights({
                            sponsorName: nrName,
                            annualValue: nrValue,
                            durationYears: 5,
                          })
                        }
                        className="min-h-[32px] rounded-md bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                      >
                        Assinar NR
                      </button>
                    </div>
                  </div>

                  <div className="rounded-md bg-slate-900/70 p-2">
                    <div className="text-[11px] text-slate-300">
                      Placas do Estádio:{' '}
                      <strong className="text-sky-300">
                        {stadium.stadiumSponsor
                          ? `${stadium.stadiumSponsor.sponsorName} (${formatCurrency(stadium.stadiumSponsor.annualValue)}/ano)`
                          : 'Livre'}
                      </strong>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <input
                        aria-label="Patrocinador placas"
                        disabled={isStadiumDelegated}
                        value={adName}
                        onChange={(e) => setAdName(e.target.value)}
                        className="h-8 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 text-[11px] text-white"
                      />
                      <input
                        aria-label="Valor anual placas"
                        type="number"
                        step={100_000}
                        disabled={isStadiumDelegated}
                        value={adValue}
                        onChange={(e) => setAdValue(Number(e.target.value))}
                        className="h-8 w-28 rounded-md border border-slate-700 bg-slate-950 px-2 text-[11px] text-white tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={isStadiumDelegated}
                        onClick={() =>
                          signClubStadiumAdSponsor({
                            sponsorName: adName,
                            annualValue: adValue,
                            durationYears: 3,
                          })
                        }
                        className="min-h-[32px] rounded-md bg-sky-600 px-2.5 text-[11px] font-bold text-white hover:bg-sky-500 disabled:opacity-40"
                      >
                        Fechar Placas
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Negocie uma concessão longa (estádio público) ou adquira/construa um estádio
                  próprio para liberar esta receita.
                </p>
              )}
            </div>

            {/* Obras Estruturais / Compra / Construção */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
              <h3 className="mb-2 flex items-center gap-1.5 font-bold text-white">
                <Hammer className="h-4 w-4 text-amber-400" />
                Obras & Projetos Patrimoniais
              </h3>

              {(isOwner || hasLongConcession) && (
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      { kind: 'modernizacao', label: 'Modernizar', allowed: true },
                      { kind: 'cobertura', label: 'Cobertura', allowed: isOwner && !stadium.hasRoof },
                      { kind: 'expansaoCapacidade', label: 'Expandir', allowed: isOwner },
                    ] as const
                  ).map((item) => {
                    const q = quoteStadiumWork(stadium, item.kind);
                    return (
                      <button
                        key={item.kind}
                        type="button"
                        data-testid={`stadium-work-${item.kind}`}
                        disabled={!item.allowed || Boolean(stadium.activeWork) || isStadiumDelegated}
                        onClick={() => startClubStadiumWork(item.kind)}
                        className="flex flex-col items-start rounded-lg border border-slate-700 bg-slate-900 p-2 text-left hover:border-emerald-500/60 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <span className="font-bold text-white">{item.label}</span>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {formatCurrency(q.totalCost)} · {q.monthsTotal}m
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {!isOwner && (
                <div className="mt-2.5 space-y-2 border-t border-slate-800 pt-2.5">
                  {stadium.ownership === 'alugado' && (
                    <button
                      type="button"
                      disabled={isStadiumDelegated}
                      data-testid="buy-stadium-btn"
                      onClick={buyClubStadium}
                      className="min-h-[36px] w-full rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      Comprar Estádio ({formatCurrency(buyoutPrice)})
                    </button>
                  )}

                  {!humanClub.stadiumProject && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        aria-label="Nome do novo estádio"
                        disabled={isStadiumDelegated}
                        value={newStadiumName}
                        onChange={(e) => setNewStadiumName(e.target.value)}
                        className="h-8 flex-1 rounded-md border border-slate-700 bg-slate-900 px-2 text-[11px] text-white"
                      />
                      <input
                        aria-label="Capacidade desejada"
                        type="number"
                        min={15000}
                        max={85000}
                        step={5000}
                        disabled={isStadiumDelegated}
                        value={newStadiumCap}
                        onChange={(e) => setNewStadiumCap(Number(e.target.value))}
                        className="h-8 w-24 rounded-md border border-slate-700 bg-slate-900 px-2 text-[11px] text-white tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={isStadiumDelegated}
                        onClick={() => startNewClubStadiumProject(newStadiumName, newStadiumCap)}
                        className="min-h-[32px] rounded-md bg-amber-600 px-2.5 text-[11px] font-bold text-white hover:bg-amber-500 disabled:opacity-40"
                      >
                        Construir Próprio
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
