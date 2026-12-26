import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, FastForward, MapPin, Pause, Play, Shield, Tv } from 'lucide-react';
import type {
  DefensiveLine,
  MarkingIntensity,
  PassingStyle,
  Posture,
} from '@misterfc/engine';
import { getClubStadium } from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import {
  PitchCanvas2D,
  type PitchPlaybackSpeed,
  type PitchViewMode,
} from '../components/PitchCanvas2D.js';
import { MatchCenterPanel } from '../components/match-center/MatchCenterPanel.js';
import { MatchTriggersBar } from '../components/match-center/MatchTriggersBar.js';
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
    stepLiveMinute,
    applyLiveSubstitution,
    updateLiveTactics,
    finishAndCommitMatch,
    setTrainingFocus,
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

  useEffect(() => {
    if (
      !activeMatch ||
      activeMatch.isReplayDemo ||
      activeMatch.isHistoricalInspection ||
      activeMatch.sessionState.isFinished ||
      isPaused
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      stepLiveMinute();
    }, SPEED_INTERVAL_MS[speed]);
    return () => window.clearInterval(timer);
  }, [activeMatch, isPaused, speed, stepLiveMinute]);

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

  if (!activeMatch) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 p-6 text-center">
        <div>
          <Tv className="mx-auto mb-3 h-10 w-10 text-emerald-400" />
          <h2 className="text-lg font-bold text-slate-100">Nenhuma partida em andamento</h2>
          <p className="mt-1 text-xs text-slate-400">
            Inicie a próxima partida para entrar em campo no Dia de Jogo.
          </p>
          <button
            type="button"
            onClick={startHumanMatchDay}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white hover:bg-emerald-500"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Jogar Próxima Partida</span>
          </button>
        </div>
      </div>
    );
  }

  const {
    sessionState,
    input,
    completedResult,
    humanSide,
    isReplayDemo,
    isHistoricalInspection,
    fixture,
  } = activeMatch;
  const isReadOnlyMatch = Boolean(isReplayDemo || isHistoricalInspection);
  const humanTeamId = humanSide === 'home' ? input.homeTeam.clubId : input.awayTeam.clubId;
  const liveTelemetry = completedResult?.telemetry ?? sessionState.telemetry;
  const defaultMcMode =
    isHistoricalInspection || fixture.isFinal || fixture.isKnockout ? 'detailed' : 'compact';
  const homeClub = save.database.clubs.find((c) => c.id === input.homeTeam.clubId);
  const awayClub = save.database.clubs.find((c) => c.id === input.awayTeam.clubId);
  const comp = save.database.competitions.find((c) => c.id === fixture.competitionId);
  const firstLegFixture =
    fixture.leg === 2 && fixture.tieId
      ? save.season.fixtures.find(
          (f) => f.tieId === fixture.tieId && f.leg === 1 && f.played,
        )
      : undefined;

  const humanStarters =
    humanSide === 'home' ? sessionState.homeStarters : sessionState.awayStarters;
  const humanBench = humanSide === 'home' ? sessionState.homeBench : sessionState.awayBench;
  const humanSubsUsed =
    humanSide === 'home' ? sessionState.homeSubsUsed : sessionState.awaySubsUsed;
  const maxSubs =
    sessionState.maxSubstitutions ?? save.database.manifest.eraRules.maxSubstitutions;
  const avgEnergy =
    humanStarters.length > 0
      ? Math.round(humanStarters.reduce((acc, p) => acc + p.energy, 0) / humanStarters.length)
      : 100;

  const handleOpenQuickPanel = (preselectOutId?: string) => {
    setIsPaused(true);
    setQuickPanelOpen(true);
    if (preselectOutId) {
      setSelectedOutId(preselectOutId);
    } else if (!selectedOutId && humanStarters.length > 0) {
      const tired = [...humanStarters].sort((a, b) => a.energy - b.energy)[0];
      setSelectedOutId(tired?.id ?? '');
    }
    if (!selectedInId && humanBench.length > 0) {
      setSelectedInId(humanBench[0]?.id ?? '');
    }
  };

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

  const recentFeed = [...sessionState.events].slice(-5).reverse();

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5">
      {/* Placar em Destaque */}
      <section className="shrink-0 rounded-xl border border-emerald-500/35 bg-slate-900/95 p-3 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <ClubBadge club={homeClub} size="sm" />
            <span className="text-sm font-bold text-white">
              {homeClub?.shortName ?? input.homeTeam.name}
            </span>
            <span className="rounded-lg bg-slate-950 px-3 py-1 tabular-nums text-2xl font-black text-emerald-400">
              {sessionState.homeGoals} × {sessionState.awayGoals}
            </span>
            <span className="text-sm font-bold text-white">
              {awayClub?.shortName ?? input.awayTeam.name}
            </span>
            <ClubBadge club={awayClub} size="sm" />

            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 tabular-nums text-xs font-bold text-emerald-300">
              {sessionState.currentMinute}&apos; / {sessionState.durationMinutes}&apos;
            </span>

            <span className="hidden items-center gap-1 text-[11px] text-slate-400 sm:inline-flex">
              <MapPin className="h-3 w-3 text-emerald-400" />
              {fixture.neutralVenue
                ? 'Campo Neutro'
                : homeClub
                  ? getClubStadium(save.database, homeClub).name
                  : 'Estádio'}
              {comp ? ` · ${comp.shortName}` : ''}
              {fixture.stageName ? ` · ${fixture.stageName}` : ''}
              {firstLegFixture
                ? ` · Ida: ${firstLegFixture.homeGoals ?? 0}×${firstLegFixture.awayGoals ?? 0}`
                : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
              {(
                [
                  { id: 'highlights', label: 'Highlights' },
                  { id: 'full', label: 'Completo' },
                  { id: 'scoreboard', label: 'Placar' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`min-h-[32px] rounded-md px-2 text-xs font-semibold ${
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
                  className={`min-h-[32px] min-w-[30px] rounded-md text-xs font-bold tabular-nums ${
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
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{isPaused ? 'Retomar' : 'Pausar'}</span>
            </button>

            {!isReadOnlyMatch && !sessionState.isFinished && (
              <>
                <button
                  type="button"
                  data-testid="quick-sub-open"
                  onClick={() => handleOpenQuickPanel()}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-600 px-2.5 text-xs font-bold text-white hover:bg-amber-500"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Substituir / Tática</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinishAllRemaining}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  <span>Fim</span>
                </button>
              </>
            )}
            {isHistoricalInspection && (
              <button
                type="button"
                data-testid="close-historical-match-btn"
                onClick={finishAndCommitMatch}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Voltar
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Gatilhos de Decisao ao Vivo / Intervalo */}
      {liveTelemetry && liveTelemetry.triggers.length > 0 && (
        <MatchTriggersBar
          triggers={liveTelemetry.triggers}
          humanTeamId={humanTeamId}
          playerNameById={playerNameById}
          isReadOnly={isReadOnlyMatch || sessionState.isFinished}
          onQuickAction={(playerId) => handleOpenQuickPanel(playerId)}
        />
      )}

      {/* Painel rapido de 3 cliques */}
      {quickPanelOpen && !sessionState.isFinished && !isReadOnlyMatch && (
        <section
          data-testid="quick-sub-panel"
          className="shrink-0 rounded-xl border border-amber-500/50 bg-slate-900 p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Shield className="h-3.5 w-3.5" />
              Ajuste Rápido em Campo (Substituições: {humanSubsUsed}/{maxSubs})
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

          <div className="grid gap-2 sm:grid-cols-4">
            <select
              aria-label="Sai (Titular)"
              value={selectedOutId}
              disabled={humanSubsUsed >= maxSubs}
              onChange={(e) => setSelectedOutId(e.target.value)}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-white disabled:opacity-50"
            >
              <option value="">-- Sai --</option>
              {humanStarters
                .filter((p) => !p.redCard)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.position} · {p.name} ({Math.round(p.energy)}%)
                  </option>
                ))}
            </select>

            <select
              aria-label="Entra (Reserva)"
              value={selectedInId}
              disabled={humanSubsUsed >= maxSubs}
              onChange={(e) => setSelectedInId(e.target.value)}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-white disabled:opacity-50"
            >
              <option value="">-- Entra --</option>
              {humanBench
                .filter((p) => !p.redCard && !p.injured)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.position} · {p.name} ({Math.round(p.energy)}%)
                  </option>
                ))}
            </select>

            <select
              aria-label="Postura Tática"
              value={draftPostura}
              onChange={(e) => setDraftPostura(e.target.value as Posture)}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-white"
            >
              {(Object.keys(POSTURE_LABELS) as Posture[]).map((key) => (
                <option key={key} value={key}>
                  Postura: {POSTURE_LABELS[key]}
                </option>
              ))}
            </select>

            <button
              type="button"
              data-testid="quick-sub-confirm"
              onClick={handleConfirmQuickPanel}
              className="min-h-[36px] rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
            >
              Confirmar e Retomar
            </button>
          </div>

          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <select
              aria-label="Estilo de passe ao vivo"
              value={draftPasse}
              onChange={(e) => setDraftPasse(e.target.value as PassingStyle)}
              className="min-h-[32px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-[11px] text-slate-200"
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
              className="min-h-[32px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-[11px] text-slate-200"
            >
              {(Object.keys(DEFENSIVE_LINE_LABELS) as DefensiveLine[]).map((k) => (
                <option key={k} value={k}>
                  Linha: {DEFENSIVE_LINE_LABELS[k]}
                </option>
              ))}
            </select>
            <select
              aria-label="Intensidade de marcação ao vivo"
              value={draftMarcacao}
              onChange={(e) => setDraftMarcacao(e.target.value as MarkingIntensity)}
              className="min-h-[32px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-[11px] text-slate-200"
            >
              {(Object.keys(MARKING_INTENSITY_LABELS) as MarkingIntensity[]).map((k) => (
                <option key={k} value={k}>
                  Marcação: {MARKING_INTENSITY_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </section>
      )}

      {/* Palco Principal: Campo 2D + Estatisticas */}
      <section className="grid shrink-0 gap-3 lg:grid-cols-12">
        <div className="flex min-h-0 flex-col justify-center lg:col-span-8">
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

        <div className="flex min-h-0 flex-col gap-3 lg:col-span-4">
          <div className="shrink-0 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-100">
              Estatísticas ao Vivo
            </h3>
            <div className="space-y-2 text-xs">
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
              <div className="flex justify-between border-t border-slate-800 pt-1.5">
                <span className="text-slate-400">Energia Média (Seu Time)</span>
                <span className="tabular-nums font-bold text-emerald-400">{avgEnergy}%</span>
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <h3 className="mb-2 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-100">
              Lances Recentes
            </h3>
            <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto text-xs text-slate-300">
              {recentFeed.map((ev, idx) => (
                <li
                  key={`${ev.minute}-${ev.type}-${idx}`}
                  className={`rounded-md px-2.5 py-1.5 ${
                    ev.type === 'gol'
                      ? 'bg-emerald-950/60 font-semibold text-emerald-300'
                      : 'bg-slate-950/60'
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

      {/* Pos-Jogo compacto (visivel acima da Central ao encerrar) */}
      {sessionState.isFinished && completedResult && !isHistoricalInspection && (
        <section className="shrink-0 rounded-xl border border-emerald-500/50 bg-slate-900/95 p-3.5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-emerald-400">
                Fim de Partida: {completedResult.homeGoals} × {completedResult.awayGoals}
              </h3>
              <p className="text-[11px] text-slate-400">
                Público: {completedResult.stats.attendance.toLocaleString('pt-BR')} · Notas médias{' '}
                {completedResult.playerStats
                  .filter((s) => s.teamId === humanClub.id)
                  .sort((a, b) => b.rating - a.rating)
                  .slice(0, 3)
                  .map((s) => `${playerNameById[s.playerId]?.split(' ').slice(-1)[0]} (${formatMatchRating(s.rating)})`)
                  .join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={finishAndCommitMatch}
              className="min-h-[42px] rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-500"
            >
              {isReplayDemo ? 'Fechar Replay' : 'Concluir Partida & Voltar ao Painel'}
            </button>
          </div>
        </section>
      )}

      {/* Central de Partida (5 abas + modos compacto/detalhado) */}
      <MatchCenterPanel
        key={`${fixture.id}_${defaultMcMode}`}
        save={save}
        fixture={fixture}
        input={input}
        sessionState={sessionState}
        completedResult={completedResult}
        homeClub={homeClub}
        awayClub={awayClub}
        comp={comp}
        humanClubId={humanTeamId}
        playerNameById={playerNameById}
        defaultViewMode={defaultMcMode}
        isHistoricalInspection={isHistoricalInspection}
        onApplyTrainingFocus={setTrainingFocus}
      />
    </div>
  );
}
