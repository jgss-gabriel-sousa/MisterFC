import { AlertTriangle, Calendar, Flame, MapPin, Play, ShieldAlert, Trophy } from 'lucide-react';
import {
  calculatePlayerAbility,
  computeLeagueStandings,
  estimatePlayerAbilityRange,
  getClubFixtureForWeek,
  getContractAlertLevel,
  getNextClubFixture,
} from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { useGame, type ScreenId } from '../state/game-store.js';
import { formatAbilityRange, getAbilityBadgeClass } from '../utils/formatters.js';

interface CriticalAlert {
  id: string;
  title: string;
  detail: string;
  severity: 'danger' | 'warning';
  targetScreen: Exclude<ScreenId, 'matchday'>;
  actionLabel: string;
}

function getFanMoodMeta(trust: number): { label: string; colorClass: string; barClass: string } {
  if (trust >= 80) {
    return { label: 'Êxtase nas Arquibancadas', colorClass: 'text-emerald-400', barClass: 'bg-emerald-500' };
  }
  if (trust >= 60) {
    return { label: 'Apoio Firme', colorClass: 'text-sky-400', barClass: 'bg-sky-500' };
  }
  if (trust >= 40) {
    return { label: 'Torcida Exigente', colorClass: 'text-amber-400', barClass: 'bg-amber-500' };
  }
  return { label: 'Clima de Pressão', colorClass: 'text-rose-400', barClass: 'bg-rose-500' };
}

export function HubScreen() {
  const {
    save,
    humanClub,
    clubPlayers,
    isSeasonReadyToClose,
    closeCurrentSeason,
    setActiveScreen,
    startHumanMatchDay,
  } = useGame();

  const currentWeekFixture = getClubFixtureForWeek(save, humanClub.id, save.season.currentWeek);
  const nextFixture = currentWeekFixture ?? getNextClubFixture(save, humanClub.id);

  const clubsById = new Map(save.database.clubs.map((c) => [c.id, c]));
  const compById = new Map(save.database.competitions.map((c) => [c.id, c]));

  const opponentId = nextFixture
    ? nextFixture.homeClubId === humanClub.id
      ? nextFixture.awayClubId
      : nextFixture.homeClubId
    : null;
  const opponentClub = opponentId ? clubsById.get(opponentId) : undefined;
  const homeClubForMatch = nextFixture ? clubsById.get(nextFixture.homeClubId) : undefined;
  const matchComp = nextFixture ? compById.get(nextFixture.competitionId) : undefined;

  const opponentPlayers = opponentId
    ? save.database.players.filter((p) => p.clubId === opponentId && !p.isYouth)
    : [];
  const opponentAvgAbility =
    opponentPlayers.length > 0
      ? opponentPlayers.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / opponentPlayers.length
      : 70;
  const opponentStrengthRange = estimatePlayerAbilityRange(
    opponentAvgAbility,
    humanClub.infrastructure.olheiros,
    `${save.seed}_opp_${opponentId ?? 'none'}`,
  );

  // Forma recente do adversario (ultimos 5 jogos disputados)
  const opponentForm = opponentId
    ? save.season.fixtures
        .filter(
          (f) =>
            f.played &&
            f.homeGoals !== undefined &&
            f.awayGoals !== undefined &&
            (f.homeClubId === opponentId || f.awayClubId === opponentId),
        )
        .slice(-5)
        .map((f) => {
          const isHome = f.homeClubId === opponentId;
          const gf = isHome ? f.homeGoals! : f.awayGoals!;
          const ga = isHome ? f.awayGoals! : f.homeGoals!;
          return gf > ga ? 'V' : gf === ga ? 'E' : 'D';
        })
    : [];

  const primaryLeague = save.database.competitions.find(
    (c) => c.type === 'league' && c.clubIds.includes(humanClub.id),
  );
  const standings = primaryLeague
    ? computeLeagueStandings(primaryLeague, save.season.fixtures)
    : [];
  const clubRow = standings.find((r) => r.clubId === humanClub.id);
  const boardGoal = save.boardGoals.find(
    (g) => g.clubId === humanClub.id && g.seasonYear === save.season.year,
  );

  // Ate 4 alertas criticos acionaveis
  const alerts: CriticalAlert[] = [];

  const pendingCounters = save.activeOffers.filter(
    (o) => o.buyerClubId === humanClub.id && o.status === 'countered',
  );
  if (pendingCounters.length > 0) {
    alerts.push({
      id: 'alert_counters',
      title: `${pendingCounters.length} contraproposta(s) aguardando resposta`,
      detail: 'Decisão final disponível na Rodada 2/2.',
      severity: 'warning',
      targetScreen: 'market',
      actionLabel: 'Mercado',
    });
  }

  const expiringContracts = clubPlayers.filter(
    (p) => !p.isYouth && (p.status === 'semContrato' || getContractAlertLevel(p.contract.monthsRemaining) !== 'ok'),
  );
  if (expiringContracts.length > 0) {
    alerts.push({
      id: 'alert_contracts',
      title: `${expiringContracts.length} contrato(s) vencendo ou expirado(s)`,
      detail: `${expiringContracts[0]!.name} exige atenção contratual.`,
      severity: expiringContracts.some((p) => p.contract.monthsRemaining <= 1) ? 'danger' : 'warning',
      targetScreen: 'club',
      actionLabel: 'Renovar',
    });
  }

  const unavailablePlayers = clubPlayers.filter(
    (p) => !p.isYouth && (p.status === 'lesionado' || p.status === 'suspenso'),
  );
  if (unavailablePlayers.length > 0) {
    alerts.push({
      id: 'alert_unavailable',
      title: `${unavailablePlayers.length} desfalque(s) no elenco principal`,
      detail: `${unavailablePlayers[0]!.name} (${unavailablePlayers[0]!.status}).`,
      severity: 'warning',
      targetScreen: 'squad',
      actionLabel: 'Elenco',
    });
  }

  if (boardGoal && clubRow && clubRow.position > boardGoal.targetMaxPosition && alerts.length < 4) {
    alerts.push({
      id: 'alert_board_goal',
      title: `Abaixo da meta (${clubRow.position}º / meta Top ${boardGoal.targetMaxPosition})`,
      detail: 'Ajuste os Comandos Táticos ou reforce o time.',
      severity: 'warning',
      targetScreen: 'standings',
      actionLabel: 'Tabela',
    });
  }

  const visibleAlerts = alerts.slice(0, 4);

  const recentMatches = save.season.fixtures
    .filter((f) => f.played && (f.homeClubId === humanClub.id || f.awayClubId === humanClub.id))
    .slice(-5)
    .reverse();

  const fanMood = getFanMoodMeta(humanClub.fanTrust);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Linha Superior: Proxima Partida + Confianca da Torcida */}
      <section className="grid shrink-0 gap-3 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-8">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Calendar className="h-3.5 w-3.5" />
              {matchComp?.name ?? 'Próxima Partida'}
              {nextFixture?.stageName ? ` · ${nextFixture.stageName}` : ''}
              {' · '}Semana {nextFixture?.week ?? save.season.currentWeek}
            </span>

            {nextFixture && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-slate-200">
                  <MapPin className="h-3 w-3 text-emerald-400" />
                  <span>
                    {nextFixture.neutralVenue
                      ? 'Estádio Neutro'
                      : (homeClubForMatch?.stadiumName ?? 'Estádio Local')}
                  </span>
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
                    nextFixture.neutralVenue
                      ? 'bg-amber-500/20 text-amber-300'
                      : nextFixture.homeClubId === humanClub.id
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {nextFixture.neutralVenue
                    ? 'Campo Neutro'
                    : nextFixture.homeClubId === humanClub.id
                      ? 'Em Casa'
                      : 'Fora de Casa'}
                </span>
              </div>
            )}
          </div>

          {isSeasonReadyToClose || !nextFixture || !opponentClub ? (
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="text-base font-bold text-amber-300">
                  Temporada {save.season.year} Concluída
                </div>
                <p className="text-xs text-slate-400">
                  Todos os jogos do clube nesta temporada foram disputados. Encerre para conferir os campeões e iniciar o próximo ano.
                </p>
              </div>
              <button
                type="button"
                data-testid="close-season-button"
                onClick={closeCurrentSeason}
                className="inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-600 px-6 py-3 text-sm font-extrabold text-white shadow-lg transition hover:bg-amber-500"
              >
                <Trophy className="h-5 w-5" />
                <span>Encerrar Temporada</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                <ClubBadge club={opponentClub} size="lg" />
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Próximo Adversário
                  </div>
                  <div className="text-lg font-bold text-white">{opponentClub.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                    <span
                      data-testid="opponent-strength"
                      className={`rounded border px-2 py-0.5 text-[11px] font-black tabular-nums ${getAbilityBadgeClass(Math.round((opponentStrengthRange.min + opponentStrengthRange.max) / 2))}`}
                    >
                      Força {formatAbilityRange(opponentStrengthRange.min, opponentStrengthRange.max)}
                    </span>
                    <span>Formação: {opponentClub.defaultTactics.formation}</span>
                  </div>

                  {/* Forma Recente do Adversario */}
                  <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400">Forma recente:</span>
                    {opponentForm.length === 0 ? (
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-400">
                        Estreia na temporada
                      </span>
                    ) : (
                      <div className="flex items-center gap-1" data-testid="opponent-form">
                        {opponentForm.map((res, i) => (
                          <span
                            key={`${res}-${i}`}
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
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={startHumanMatchDay}
                className="inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-7 py-3 text-base font-extrabold text-white shadow-lg shadow-emerald-950/70 transition hover:bg-emerald-500"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Jogar</span>
              </button>
            </div>
          )}
        </div>

        {/* Confianca da Torcida + Meta da Diretoria */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Flame className="h-4 w-4 text-amber-400" />
                Confiança da Torcida
              </span>
              <span className={`tabular-nums text-2xl font-black ${fanMood.colorClass}`}>
                {humanClub.fanTrust}%
              </span>
            </div>

            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all ${fanMood.barClass}`}
                style={{ width: `${humanClub.fanTrust}%` }}
              />
            </div>

            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className={`font-semibold ${fanMood.colorClass}`}>{fanMood.label}</span>
              <span className="text-slate-400">Reputação {humanClub.reputation}</span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              Posição & Meta
            </span>
            <span className="tabular-nums font-bold text-white">
              {clubRow ? `${clubRow.position}º` : '—'}
              {boardGoal ? ` / Top ${boardGoal.targetMaxPosition}` : ''}
            </span>
          </div>
        </div>
      </section>

      {/* Corpo Inferior: Alertas Criticos + Ultimos Resultados */}
      <section className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
        <div className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-7">
          <div className="mb-2 flex shrink-0 items-center justify-between">
            <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Alertas Críticos ({visibleAlerts.length}/4)
            </h2>
          </div>

          {visibleAlerts.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-slate-800 bg-slate-950/40 p-4 text-xs text-slate-400">
              Nenhum alerta crítico pendente no momento.
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto sm:grid-cols-2">
              {visibleAlerts.map((alert) => (
                <div
                  key={alert.id}
                  data-testid="hub-alert-item"
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                    alert.severity === 'danger'
                      ? 'border-rose-500/40 bg-rose-950/30'
                      : 'border-amber-500/40 bg-amber-950/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 shrink-0 ${
                          alert.severity === 'danger' ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      />
                      <span className="truncate">{alert.title}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">{alert.detail}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveScreen(alert.targetScreen)}
                    className="min-h-[34px] shrink-0 rounded-lg bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-100 hover:bg-slate-700"
                  >
                    {alert.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-5">
          <h2 className="mb-2 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-200">
            Últimos Jogos
          </h2>
          {recentMatches.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-slate-800 bg-slate-950/40 p-4 text-xs text-slate-400">
              Temporada prestes a começar. Clique em Jogar para disputar a primeira rodada!
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {recentMatches.map((m) => {
                const hClub = clubsById.get(m.homeClubId);
                const aClub = clubsById.get(m.awayClubId);
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 font-semibold text-slate-200">
                      <ClubBadge club={hClub} size="xs" />
                      <span>{hClub?.shortName ?? m.homeClubId}</span>
                      <span className="text-slate-500">×</span>
                      <span>{aClub?.shortName ?? m.awayClubId}</span>
                      <ClubBadge club={aClub} size="xs" />
                    </div>
                    <span className="tabular-nums font-bold text-emerald-400">
                      {m.homeGoals}-{m.awayGoals}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
