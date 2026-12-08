import { AlertTriangle, ArrowRight, Calendar, Play, ShieldAlert, TrendingUp, Wallet } from 'lucide-react';
import {
  computeLeagueStandings,
  getClubFixtureForWeek,
  getContractAlertLevel,
  getNextClubFixture,
} from '@misterfc/world';
import { useGame, type ScreenId } from '../state/game-store.js';
import { abilityToStars, formatCurrency, renderStarsText } from '../utils/formatters.js';

interface CriticalAlert {
  id: string;
  title: string;
  detail: string;
  severity: 'danger' | 'warning';
  targetScreen: ScreenId;
  actionLabel: string;
}

export function HubScreen() {
  const {
    save,
    humanClub,
    clubPlayers,
    setActiveScreen,
    startHumanMatchDay,
    advanceWeekDirect,
  } = useGame();

  const currentWeekFixture = getClubFixtureForWeek(save, humanClub.id, save.season.currentWeek);
  const nextFixture = currentWeekFixture ?? getNextClubFixture(save, humanClub.id);

  const opponentId = nextFixture
    ? nextFixture.homeClubId === humanClub.id
      ? nextFixture.awayClubId
      : nextFixture.homeClubId
    : null;
  const opponentClub = opponentId
    ? save.database.clubs.find((c) => c.id === opponentId)
    : undefined;
  const opponentPlayers = opponentId
    ? save.database.players.filter((p) => p.clubId === opponentId && !p.isYouth)
    : [];
  const opponentAvgAbility =
    opponentPlayers.length > 0
      ? opponentPlayers.reduce((sum, p) => sum + p.currentAbility, 0) / opponentPlayers.length
      : 70;
  const opponentStars = abilityToStars(opponentAvgAbility);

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

  // Construcao de ate 4 alertas criticos acionaveis
  const alerts: CriticalAlert[] = [];

  const pendingCounters = save.activeOffers.filter(
    (o) => o.buyerClubId === humanClub.id && o.status === 'countered',
  );
  if (pendingCounters.length > 0) {
    alerts.push({
      id: 'alert_counters',
      title: `${pendingCounters.length} contraproposta(s) aguardando resposta`,
      detail: 'Negociações na Rodada 2/2 prontas para decisão final.',
      severity: 'warning',
      targetScreen: 'market',
      actionLabel: 'Ir ao Mercado',
    });
  }

  const expiringContracts = clubPlayers.filter(
    (p) => !p.isYouth && (p.status === 'semContrato' || getContractAlertLevel(p.contract.monthsRemaining) !== 'ok'),
  );
  if (expiringContracts.length > 0) {
    alerts.push({
      id: 'alert_contracts',
      title: `${expiringContracts.length} contrato(s) vencendo ou expirado(s)`,
      detail: `${expiringContracts[0]!.name} requer renovação imediata.`,
      severity: expiringContracts.some((p) => p.contract.monthsRemaining <= 1) ? 'danger' : 'warning',
      targetScreen: 'club',
      actionLabel: 'Renovar Agora',
    });
  }

  const unavailablePlayers = clubPlayers.filter(
    (p) => !p.isYouth && (p.status === 'lesionado' || p.status === 'suspenso'),
  );
  if (unavailablePlayers.length > 0) {
    alerts.push({
      id: 'alert_unavailable',
      title: `${unavailablePlayers.length} desfalque(s) no elenco principal`,
      detail: `${unavailablePlayers[0]!.name} (${unavailablePlayers[0]!.status}). Revise os titulares.`,
      severity: 'warning',
      targetScreen: 'squad',
      actionLabel: 'Ajustar Escalação',
    });
  }

  if (humanClub.finances.balance < humanClub.finances.monthlyPayroll * 2) {
    alerts.push({
      id: 'alert_finance',
      title: 'Caixa sob pressão da folha salarial',
      detail: `Saldo atual de ${formatCurrency(humanClub.finances.balance)}.`,
      severity: 'danger',
      targetScreen: 'club',
      actionLabel: 'Ver Finanças',
    });
  }

  if (boardGoal && clubRow && clubRow.position > boardGoal.targetMaxPosition && alerts.length < 4) {
    alerts.push({
      id: 'alert_board_goal',
      title: `Abaixo da meta (${clubRow.position}º / meta Top ${boardGoal.targetMaxPosition})`,
      detail: 'Ajuste sua postura tática ou reforce o time.',
      severity: 'warning',
      targetScreen: 'world',
      actionLabel: 'Ver Tabela',
    });
  }

  const visibleAlerts = alerts.slice(0, 4);

  const recentMatches = save.season.fixtures
    .filter((f) => f.played && (f.homeClubId === humanClub.id || f.awayClubId === humanClub.id))
    .slice(-5)
    .reverse();

  const clubNameMap = new Map(save.database.clubs.map((c) => [c.id, c.shortName]));

  return (
    <div className="space-y-4">
      {/* Linha superior: Proximo Adversario + CTA Primario */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Calendar className="h-3.5 w-3.5" />
              {currentWeekFixture ? `Dia de Jogo · Semana ${save.season.currentWeek}` : `Próximo Compromisso · Semana ${save.season.currentWeek}`}
            </span>
            {nextFixture && (
              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
                {nextFixture.homeClubId === humanClub.id ? 'Mandante (Casa)' : 'Visitante (Fora)'} · Sem {nextFixture.week}
              </span>
            )}
          </div>

          {nextFixture && opponentClub ? (
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 text-base font-extrabold shadow"
                  style={{
                    backgroundColor: opponentClub.primaryColor,
                    borderColor: opponentClub.secondaryColor,
                    color: '#ffffff',
                  }}
                >
                  {opponentClub.shortName}
                </div>
                <div>
                  <div className="text-xs text-slate-400">Próximo adversário</div>
                  <div className="text-lg font-bold text-white">{opponentClub.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                    <span className="text-amber-400" title={`Força: ${opponentStars}/5 estrelas`}>
                      {renderStarsText(opponentStars)}
                    </span>
                    <span>Formação: {opponentClub.defaultTactics.formation}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={currentWeekFixture ? startHumanMatchDay : advanceWeekDirect}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/60 transition hover:bg-emerald-500"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{currentWeekFixture ? 'Jogar / Avançar' : 'Avançar Semana'}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="text-base font-semibold text-slate-200">
                  Sem partidas agendadas nesta semana ({save.season.currentWeek}/52)
                </div>
                <p className="text-xs text-slate-400">
                  Avance o calendário para recuperação física e relatórios dos olheiros.
                </p>
              </div>
              <button
                type="button"
                onClick={advanceWeekDirect}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-500"
              >
                <ArrowRight className="h-4 w-4" />
                <span>Jogar / Avançar</span>
              </button>
            </div>
          )}
        </div>

        {/* Caixa e Metas */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div>
            <div className="flex items-center gap-1 text-xs text-slate-400">
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              Caixa Atual
            </div>
            <div className="mt-1 tabular-nums text-lg font-bold text-emerald-400">
              {formatCurrency(humanClub.finances.balance)}
            </div>
            <div className="text-[11px] text-slate-400">
              Folha: {formatCurrency(humanClub.finances.monthlyPayroll)}/mês
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1 text-xs text-slate-400">
              <TrendingUp className="h-3.5 w-3.5 text-sky-400" />
              Posição & Meta
            </div>
            <div className="mt-1 tabular-nums text-lg font-bold text-slate-100">
              {clubRow ? `${clubRow.position}º` : '—'}
              {boardGoal ? (
                <span className="ml-1 text-xs font-normal text-slate-400">
                  / Top {boardGoal.targetMaxPosition}
                </span>
              ) : null}
            </div>
            <div className="text-[11px] text-slate-400">
              Torcida: {humanClub.fanTrust}% · Rep: {humanClub.reputation}
            </div>
          </div>
        </div>
      </section>

      {/* Alertas Criticos (Maximo 4) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            Alertas Críticos ({visibleAlerts.length}/4)
          </h2>
          <span className="text-xs text-slate-400">Ação direta em 1 clique</span>
        </div>

        {visibleAlerts.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5 text-xs text-slate-400">
            Nenhum alerta crítico pendente no momento. Elenco e finanças sob controle.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {visibleAlerts.map((alert) => (
              <div
                key={alert.id}
                data-testid="hub-alert-item"
                className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 ${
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
                  className="min-h-[38px] shrink-0 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                >
                  {alert.actionLabel}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Ultimos Jogos */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <h2 className="mb-2.5 text-sm font-bold text-slate-100">Últimos Resultados</h2>
        {recentMatches.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhuma partida disputada ainda nesta temporada.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {recentMatches.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
              >
                <span className="font-semibold text-slate-200">
                  {clubNameMap.get(m.homeClubId) ?? m.homeClubId} × {clubNameMap.get(m.awayClubId) ?? m.awayClubId}
                </span>
                <span className="tabular-nums font-bold text-emerald-400">
                  {m.homeGoals}-{m.awayGoals}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
