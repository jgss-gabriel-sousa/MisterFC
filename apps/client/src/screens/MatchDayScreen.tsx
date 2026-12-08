import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, FastForward, Pause, Play, Shield, Tv } from 'lucide-react';
import type {
  DefensiveLine,
  MarkingIntensity,
  PassingStyle,
  Posture,
} from '@misterfc/engine';
import { getClubFixtureForWeek } from '@misterfc/world';
import {
  PitchCanvas2D,
  type PitchPlaybackSpeed,
  type PitchViewMode,
} from '../components/PitchCanvas2D.js';
import { useGame } from '../state/game-store.js';
import {
  DEFENSIVE_LINE_LABELS,
  EVENT_TYPE_LABELS,
  formatMatchRating,
  MARKING_INTENSITY_LABELS,
  PASSING_STYLE_LABELS,
  POSTURE_LABELS,
} from '../utils/formatters.js';

const SPEED_INTERVAL_MS: Readonly<Record<PitchPlaybackSpeed, number>> = {
  1: 600,
  2: 360,
  3: 210,
  4: 120,
  5: 65,
};

export function MatchDayScreen() {
  const {
    save,
    humanClub,
    activeMatch,
    startHumanMatchDay,
    startReplayDemo,
    stepLiveMinute,
    applyLiveSubstitution,
    updateLiveTactics,
    finishAndCommitMatch,
    advanceWeekDirect,
  } = useGame();

  const [mode, setMode] = useState<PitchViewMode>('highlights');
  const [speed, setSpeed] = useState<PitchPlaybackSpeed>(3);
  const [isPaused, setIsPaused] = useState(false);

  // Painel rapido de 3 cliques
  const [quickPanelOpen, setQuickPanelOpen] = useState(false);
  const [selectedOutId, setSelectedOutId] = useState('');
  const [selectedInId, setSelectedInId] = useState('');
  const [draftPostura, setDraftPostura] = useState<Posture>('equilibrado');
  const [draftPasse, setDraftPasse] = useState<PassingStyle>('misto');
  const [draftLinha, setDraftLinha] = useState<DefensiveLine>('media');
  const [draftMarcacao, setDraftMarcacao] = useState<MarkingIntensity>('media');

  useEffect(() => {
    if (!activeMatch) return;
    const humanTactics =
      activeMatch.humanSide === 'home'
        ? activeMatch.sessionState.homeTactics
        : activeMatch.sessionState.awayTactics;
    setDraftPostura(humanTactics.postura);
    setDraftPasse(humanTactics.estiloPasse);
    setDraftLinha(humanTactics.linhaDefensiva);
    setDraftMarcacao(humanTactics.intensidadeMarcacao);
  }, [activeMatch]);

  // Timer do loop de simulacao minuto a minuto
  useEffect(() => {
    if (!activeMatch || activeMatch.isReplayDemo || activeMatch.sessionState.isFinished || isPaused) {
      return;
    }
    const timer = window.setInterval(() => {
      stepLiveMinute();
    }, SPEED_INTERVAL_MS[speed]);
    return () => window.clearInterval(timer);
  }, [activeMatch, isPaused, speed, stepLiveMinute]);

  // Atalhos de teclado: Espaco/Enter pausa e F1-F5 muda velocidade
  useEffect(() => {
    if (!activeMatch) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        return;
      }
      if (event.code === 'Space' || event.key === 'Enter') {
        event.preventDefault();
        setIsPaused((prev) => !prev);
      } else if (event.key === 'F1') {
        event.preventDefault();
        setSpeed(1);
      } else if (event.key === 'F2') {
        setSpeed(2);
      } else if (event.key === 'F3') {
        event.preventDefault();
        setSpeed(3);
      } else if (event.key === 'F4') {
        event.preventDefault();
        setSpeed(4);
      } else if (event.key === 'F5') {
        event.preventDefault();
        setSpeed(5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMatch]);

  const playerNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of save.database.players) {
      map[p.id] = p.name;
    }
    return map;
  }, [save.database.players]);

  const weekFixture = getClubFixtureForWeek(save, humanClub.id, save.season.currentWeek);

  if (!activeMatch) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-6 text-center">
        <Tv className="mx-auto mb-3 h-10 w-10 text-emerald-400" />
        <h2 className="text-lg font-bold text-slate-100">
          {weekFixture ? 'Partida Pronta para Iniciar' : `Semana ${save.season.currentWeek} sem jogo do clube`}
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
          {weekFixture
            ? 'Entre em campo com visualizador 2D desacoplado, controle de velocidade e substituições em 3 cliques.'
            : 'Você pode avançar a semana no calendário ou assistir a um Replay Demo do renderizador 2D.'}
        </p>

        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {weekFixture ? (
            <button
              type="button"
              onClick={startHumanMatchDay}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Entrar em Campo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={advanceWeekDirect}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
            >
              <FastForward className="h-4 w-4" />
              <span>Avançar Semana</span>
            </button>
          )}

          <button
            type="button"
            onClick={startReplayDemo}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
          >
            <Tv className="h-4 w-4 text-sky-400" />
            <span>Replay 2D Demo</span>
          </button>
        </div>
      </div>
    );
  }

  const { sessionState, input, completedResult, humanSide, isReplayDemo } = activeMatch;
  const homeClub = save.database.clubs.find((c) => c.id === input.homeTeam.clubId);
  const awayClub = save.database.clubs.find((c) => c.id === input.awayTeam.clubId);

  const humanStarters =
    humanSide === 'home' ? sessionState.homeStarters : sessionState.awayStarters;
  const humanBench = humanSide === 'home' ? sessionState.homeBench : sessionState.awayBench;
  const humanSubsUsed =
    humanSide === 'home' ? sessionState.homeSubsUsed : sessionState.awaySubsUsed;
  const avgEnergy =
    humanStarters.length > 0
      ? Math.round(humanStarters.reduce((acc, p) => acc + p.energy, 0) / humanStarters.length)
      : 100;

  // Clique 1: Abrir painel rapido e pausar partida
  const handleOpenQuickPanel = () => {
    setIsPaused(true);
    setQuickPanelOpen(true);
    if (!selectedOutId && humanStarters.length > 0) {
      const tired = [...humanStarters].sort((a, b) => a.energy - b.energy)[0];
      setSelectedOutId(tired?.id ?? '');
    }
    if (!selectedInId && humanBench.length > 0) {
      setSelectedInId(humanBench[0]?.id ?? '');
    }
  };

  // Clique 3: Confirmar e retomar partida
  const handleConfirmQuickPanel = () => {
    if (selectedOutId && selectedInId) {
      applyLiveSubstitution(selectedOutId, selectedInId);
      setSelectedOutId('');
      setSelectedInId('');
    }
    updateLiveTactics({
      postura: draftPostura,
      estiloPasse: draftPasse,
      linhaDefensiva: draftLinha,
      intensidadeMarcacao: draftMarcacao,
    });
    setQuickPanelOpen(false);
    setIsPaused(false);
  };

  const handleFinishAllRemaining = () => {
    if (sessionState.isFinished) return;
    let safety = 0;
    while (safety < 110) {
      stepLiveMinute();
      safety++;
      if (safety + sessionState.currentMinute >= sessionState.durationMinutes) {
        break;
      }
    }
  };

  const recentFeed = [...sessionState.events].slice(-6).reverse();

  return (
    <div className="space-y-4">
      {/* Placar & Controles */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="rounded-md px-2 py-1 text-xs font-extrabold text-white"
              style={{ backgroundColor: homeClub?.primaryColor ?? '#1e293b' }}
            >
              {homeClub?.shortName ?? input.homeTeam.name}
            </span>
            <span className="tabular-nums text-2xl font-black text-white">
              {sessionState.homeGoals} × {sessionState.awayGoals}
            </span>
            <span
              className="rounded-md px-2 py-1 text-xs font-extrabold text-white"
              style={{ backgroundColor: awayClub?.primaryColor ?? '#334155' }}
            >
              {awayClub?.shortName ?? input.awayTeam.name}
            </span>
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 tabular-nums text-xs font-bold text-emerald-300">
              {sessionState.currentMinute}&apos; / {sessionState.durationMinutes}&apos;
            </span>
          </div>

          {/* Barra de Velocidade, Pausa e Modo */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
              {(
                [
                  { id: 'highlights', label: 'Key Highlights' },
                  { id: 'full', label: 'Jogo Completo' },
                  { id: 'scoreboard', label: 'Placar & Narração' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`min-h-[36px] rounded-md px-2.5 text-xs font-semibold transition ${
                    mode === opt.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
              {([1, 2, 3, 4, 5] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`min-h-[36px] min-w-[36px] rounded-md text-xs font-bold tabular-nums ${
                    speed === s ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-white hover:bg-slate-700"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{isPaused ? 'Retomar' : 'Pausar'}</span>
            </button>

            {!isReplayDemo && !sessionState.isFinished && (
              <>
                <button
                  type="button"
                  data-testid="quick-sub-open"
                  onClick={handleOpenQuickPanel}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-bold text-white hover:bg-amber-500"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Substituir / Tática</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinishAllRemaining}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-300 hover:bg-slate-800"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  <span>Ir ao Fim</span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Painel de 3 Cliques: Substituicoes & Postura */}
      {quickPanelOpen && !sessionState.isFinished && !isReplayDemo && (
        <section
          data-testid="quick-sub-panel"
          className="rounded-xl border border-amber-500/50 bg-slate-900 p-4 shadow-lg"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-amber-300">
              <Shield className="h-4 w-4" />
              Ajuste Rápido em Campo (Substituições: {humanSubsUsed}/5)
            </h3>
            <button
              type="button"
              onClick={() => {
                setQuickPanelOpen(false);
                setIsPaused(false);
              }}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cancelar
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label htmlFor="quick-sub-out" className="mb-1 block text-xs text-slate-400">
                Sai (Titular)
              </label>
              <select
                id="quick-sub-out"
                value={selectedOutId}
                onChange={(e) => setSelectedOutId(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
              >
                <option value="">-- Sem alteração --</option>
                {humanStarters
                  .filter((p) => !p.redCard)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.position} · {p.name} ({Math.round(p.energy)}% energ.)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="quick-sub-in" className="mb-1 block text-xs text-slate-400">
                Entra (Reserva)
              </label>
              <select
                id="quick-sub-in"
                value={selectedInId}
                onChange={(e) => setSelectedInId(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
              >
                <option value="">-- Sem alteração --</option>
                {humanBench
                  .filter((p) => !p.redCard && !p.injured)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.position} · {p.name} ({Math.round(p.energy)}% energ.)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="quick-posture" className="mb-1 block text-xs text-slate-400">
                Postura Tática
              </label>
              <select
                id="quick-posture"
                value={draftPostura}
                onChange={(e) => setDraftPostura(e.target.value as Posture)}
                className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
              >
                {(Object.keys(POSTURE_LABELS) as Posture[]).map((key) => (
                  <option key={key} value={key}>
                    {POSTURE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <select
              aria-label="Estilo de passe ao vivo"
              value={draftPasse}
              onChange={(e) => setDraftPasse(e.target.value as PassingStyle)}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-200"
            >
              {(Object.keys(PASSING_STYLE_LABELS) as PassingStyle[]).map((k) => (
                <option key={k} value={k}>
                  Passe: {PASSING_STYLE_LABELS[k]}
                </option>
              ))}
            </select>
            <select
              aria-label="Linha defensiva ao vivo"
              value={draftLinha}
              onChange={(e) => setDraftLinha(e.target.value as DefensiveLine)}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-200"
            >
              {(Object.keys(DEFENSIVE_LINE_LABELS) as DefensiveLine[]).map((k) => (
                <option key={k} value={k}>
                  {DEFENSIVE_LINE_LABELS[k]}
                </option>
              ))}
            </select>
            <select
              aria-label="Intensidade de marcação ao vivo"
              value={draftMarcacao}
              onChange={(e) => setDraftMarcacao(e.target.value as MarkingIntensity)}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-200"
            >
              {(Object.keys(MARKING_INTENSITY_LABELS) as MarkingIntensity[]).map((k) => (
                <option key={k} value={k}>
                  {MARKING_INTENSITY_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              data-testid="quick-sub-confirm"
              onClick={handleConfirmQuickPanel}
              className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-500"
            >
              Confirmar e Retomar
            </button>
          </div>
        </section>
      )}

      {/* Campo 2D + Estatisticas + Narracao */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <PitchCanvas2D
            events={completedResult?.events ?? sessionState.events}
            homeTeamId={input.homeTeam.clubId}
            homeName={homeClub?.name ?? input.homeTeam.name}
            awayName={awayClub?.name ?? input.awayTeam.name}
            homeColor={homeClub?.primaryColor ?? '#16a34a'}
            homeSecondaryColor={homeClub?.secondaryColor ?? '#ffffff'}
            awayColor={awayClub?.primaryColor ?? '#2563eb'}
            awaySecondaryColor={awayClub?.secondaryColor ?? '#ffffff'}
            playbackSpeed={speed}
            mode={mode}
            isPaused={isPaused}
            currentMinute={sessionState.currentMinute}
            homeScore={sessionState.homeGoals}
            awayScore={sessionState.awayGoals}
            playerNameById={playerNameById}
          />
        </div>

        <div className="space-y-4 lg:col-span-4">
          {/* Estatisticas Essenciais */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h3 className="mb-3 text-sm font-bold text-slate-100">Estatísticas da Partida</h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="tabular-nums font-bold text-emerald-300">
                  {sessionState.liveStats.homePossessionPct.toFixed(0)}%
                </span>
                <span className="text-slate-400">Posse de Bola</span>
                <span className="tabular-nums font-bold text-sky-300">
                  {sessionState.liveStats.awayPossessionPct.toFixed(0)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="tabular-nums font-bold text-slate-100">
                  {sessionState.liveStats.homeShots} ({sessionState.liveStats.homeShotsOnTarget})
                </span>
                <span className="text-slate-400">Chutes (Alvo)</span>
                <span className="tabular-nums font-bold text-slate-100">
                  {sessionState.liveStats.awayShots} ({sessionState.liveStats.awayShotsOnTarget})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="tabular-nums font-bold text-slate-100">
                  {sessionState.liveStats.homeXg.toFixed(2)}
                </span>
                <span className="text-slate-400">xG Esperado</span>
                <span className="tabular-nums font-bold text-slate-100">
                  {sessionState.liveStats.awayXg.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2">
                <span className="text-slate-400">Energia Média (Seu Time)</span>
                <span className="tabular-nums font-bold text-emerald-400">{avgEnergy}%</span>
              </div>
            </div>
          </div>

          {/* Feed de Narracao */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h3 className="mb-2 text-sm font-bold text-slate-100">Lances Recentes</h3>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {recentFeed.map((ev, idx) => (
                <li
                  key={`${ev.minute}-${ev.type}-${idx}`}
                  className={`rounded-md px-2.5 py-1.5 ${
                    ev.type === 'gol' ? 'bg-emerald-950/60 font-semibold text-emerald-300' : 'bg-slate-950/60'
                  }`}
                >
                  <span className="tabular-nums font-bold text-slate-400">{ev.minute}&apos; </span>
                  <span>{EVENT_TYPE_LABELS[ev.type]}</span>
                  {ev.authorPlayerId && playerNameById[ev.authorPlayerId]
                    ? ` — ${playerNameById[ev.authorPlayerId]}`
                    : ''}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Pos-Jogo */}
      {sessionState.isFinished && completedResult && (
        <section className="rounded-xl border border-emerald-500/40 bg-slate-900/95 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-emerald-400">
                Fim de Partida: {completedResult.homeGoals} × {completedResult.awayGoals}
              </h3>
              <p className="text-xs text-slate-400">
                Público: {completedResult.stats.attendance.toLocaleString('pt-BR')} · Notas de 0.0 a 10.0 registradas
              </p>
            </div>
            <button
              type="button"
              onClick={finishAndCommitMatch}
              className="min-h-[46px] rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
            >
              {isReplayDemo ? 'Fechar Replay' : 'Concluir Rodada & Voltar ao Painel'}
            </button>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {completedResult.playerStats
              .filter((s) => s.teamId === humanClub.id)
              .sort((a, b) => b.rating - a.rating)
              .slice(0, 8)
              .map((stat) => (
                <div
                  key={stat.playerId}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <span className="truncate text-slate-200">
                    {playerNameById[stat.playerId] ?? stat.playerId}
                  </span>
                  <span className="tabular-nums font-bold text-amber-400">
                    {formatMatchRating(stat.rating)}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
