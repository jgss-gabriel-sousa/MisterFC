import { useMemo } from 'react';
import { Award, CheckCircle2, Flame, Shield, Sparkles, Target, X } from 'lucide-react';
import type { MatchEvent, MatchResult, MatchTelemetry, PlayerMatchStats } from '@misterfc/engine';
import type { MonthlyTrainingFocus } from '@misterfc/world';
import { EVENT_TYPE_LABELS, formatMatchRating, TRAINING_FOCUS_LABELS } from '../../utils/formatters.js';
import {
  getMinuteWindowLabel,
  getRatingBadgeClass,
  shortPlayerName,
} from './match-center-utils.js';

export interface MatchOverviewTabProps {
  events: ReadonlyArray<MatchEvent>;
  telemetry?: MatchTelemetry;
  playerStats?: ReadonlyArray<PlayerMatchStats>;
  completedResult?: MatchResult | null;
  homeTeamId: string;
  homeShortName: string;
  awayShortName: string;
  humanClubId: string;
  playerNameById: Readonly<Record<string, string>>;
  selectedEventIndex: number | null;
  onSelectEvent: (index: number | null) => void;
  onSelectPlayer: (playerId: string) => void;
  trainingSuggestion?: { focus: MonthlyTrainingFocus; reason: string } | null;
  onApplyTrainingFocus?: (focus: MonthlyTrainingFocus) => void;
  isHistoricalInspection?: boolean;
}

const CRITICAL_EVENT_TYPES = new Set<MatchEvent['type']>([
  'gol',
  'penalti',
  'cartaoAmarelo',
  'cartaoVermelho',
  'substituicao',
  'lesao',
  'defesaGoleiro',
]);

export function MatchOverviewTab({
  events,
  telemetry,
  playerStats,
  homeTeamId,
  homeShortName,
  awayShortName,
  playerNameById,
  selectedEventIndex,
  onSelectEvent,
  onSelectPlayer,
  trainingSuggestion,
  onApplyTrainingFocus,
  isHistoricalInspection = false,
}: MatchOverviewTabProps) {
  const criticalEvents = useMemo(
    () =>
      events
        .map((event, originalIndex) => ({ event, originalIndex }))
        .filter(({ event }) => CRITICAL_EVENT_TYPES.has(event.type)),
    [events],
  );

  const selectedEntry =
    selectedEventIndex !== null && events[selectedEventIndex]
      ? { event: events[selectedEventIndex]!, originalIndex: selectedEventIndex }
      : null;

  const selectedShot = useMemo(() => {
    if (!telemetry || selectedEventIndex === null) return undefined;
    return telemetry.shots.find((s) => s.eventIndex === selectedEventIndex);
  }, [selectedEventIndex, telemetry]);

  const highlights = useMemo(() => {
    if (!playerStats || playerStats.length === 0) return null;
    const mvp = [...playerStats].sort((a, b) => b.rating - a.rating)[0];
    const topXg = [...playerStats].sort((a, b) => b.xg - a.xg)[0];
    const wall = [...playerStats]
      .filter((p) => p.saves > 0 || p.tackles > 0)
      .sort(
        (a, b) =>
          (b.goalsPrevented ?? 0) * 3 + b.saves + b.tackles - ((a.goalsPrevented ?? 0) * 3 + a.saves + a.tackles),
      )[0];
    return { mvp, topXg, wall };
  }, [playerStats]);

  const momentum = telemetry?.momentum ?? [];
  const totalMinutes = Math.max(90, momentum.length);

  return (
    <div className="flex flex-col gap-3">
      {/* Grafico SVG de Momentum / Pressao */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-200">
            <Flame className="h-3.5 w-3.5 text-emerald-400" />
            Momentum &amp; Pressão
          </span>
          <div className="flex items-center gap-3 text-[10px] font-semibold">
            <span className="flex items-center gap-1 text-emerald-300">
              <span className="inline-block h-2 w-2 rounded-sm bg-emerald-500" />
              {homeShortName}
            </span>
            <span className="flex items-center gap-1 text-sky-300">
              <span className="inline-block h-2 w-2 rounded-sm bg-sky-500" />
              {awayShortName}
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${Math.max(90, totalMinutes) * 4} 84`}
          className="h-24 w-full max-w-full"
          role="img"
          aria-label="Gráfico de momentum minuto a minuto"
          data-testid="momentum-chart"
        >
          {/* Linha central */}
          <line
            x1="0"
            y1="42"
            x2={Math.max(90, totalMinutes) * 4}
            y2="42"
            stroke="#334155"
            strokeWidth="1"
          />
          {/* Marcador de intervalo (45') */}
          <line
            x1={45 * 4}
            y1="4"
            x2={45 * 4}
            y2="80"
            stroke="#475569"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text
            x={45 * 4 + 2}
            y="11"
            fill="#94a3b8"
            fontSize="7"
            fontWeight="bold"
          >
            45&apos;
          </text>

          {momentum.map((m) => {
            const x = (m.minute - 1) * 4 + 0.5;
            const barH = Math.min(36, Math.max(2, (Math.abs(m.netMomentum) / 85) * 36));
            const isHome = m.netMomentum >= 0;
            return (
              <rect
                key={m.minute}
                x={x}
                y={isHome ? 42 - barH : 42}
                width="3"
                height={barH}
                rx="0.6"
                fill={isHome ? '#10b981' : '#0ea5e9'}
                opacity={0.85}
              />
            );
          })}

          {events
            .filter((e) => e.type === 'gol' || e.type === 'cartaoVermelho')
            .map((e, idx) => {
              const x = Math.max(3, Math.min(totalMinutes * 4 - 3, e.minute * 4 - 1));
              const isHome = e.teamId === homeTeamId;
              const cy = isHome ? 6 : 78;
              return (
                <circle
                  key={`${e.minute}-${idx}`}
                  cx={x}
                  cy={cy}
                  r="3.2"
                  fill={e.type === 'gol' ? '#facc15' : '#f43f5e'}
                  stroke="#0f172a"
                  strokeWidth="0.8"
                />
              );
            })}
        </svg>
      </div>

      {/* Destaques automaticos */}
      {highlights && (
        <div className="grid gap-2 sm:grid-cols-3">
          {highlights.mvp && (
            <button
              type="button"
              onClick={() => onSelectPlayer(highlights.mvp!.playerId)}
              className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-2 text-left hover:bg-emerald-950/40"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-300">
                  <Award className="h-3 w-3 shrink-0" />
                  <span>Craque do Jogo</span>
                </div>
                <div className="truncate text-xs font-bold text-slate-100">
                  {shortPlayerName(playerNameById[highlights.mvp.playerId])}
                </div>
              </div>
              <span
                className={`rounded px-1.5 py-0.5 tabular-nums text-xs font-black ${getRatingBadgeClass(highlights.mvp.rating)}`}
              >
                {formatMatchRating(highlights.mvp.rating)}
              </span>
            </button>
          )}
          {highlights.topXg && highlights.topXg.xg > 0 && (
            <button
              type="button"
              onClick={() => onSelectPlayer(highlights.topXg!.playerId)}
              className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-950/20 px-2.5 py-2 text-left hover:bg-amber-950/40"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-300">
                  <Target className="h-3 w-3 shrink-0" />
                  <span>Maior xG</span>
                </div>
                <div className="truncate text-xs font-bold text-slate-100">
                  {shortPlayerName(playerNameById[highlights.topXg.playerId])}
                </div>
              </div>
              <span className="tabular-nums text-xs font-black text-amber-300">
                {highlights.topXg.xg.toFixed(2)}
              </span>
            </button>
          )}
          {highlights.wall && (
            <button
              type="button"
              onClick={() => onSelectPlayer(highlights.wall!.playerId)}
              className="flex items-center justify-between rounded-lg border border-sky-500/30 bg-sky-950/20 px-2.5 py-2 text-left hover:bg-sky-950/40"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-sky-300">
                  <Shield className="h-3 w-3 shrink-0" />
                  <span>Muralha</span>
                </div>
                <div className="truncate text-xs font-bold text-slate-100">
                  {shortPlayerName(playerNameById[highlights.wall.playerId])}
                </div>
              </div>
              <span className="tabular-nums text-xs font-bold text-sky-300">
                {highlights.wall.saves > 0
                  ? `${highlights.wall.saves} def.`
                  : `${highlights.wall.tackles} des.`}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Recorte Estatistico do Lance (clique cruzado da timeline) */}
      {selectedEntry && (
        <div
          data-testid="event-detail-card"
          className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-amber-300">
              Recorte do Lance · {selectedEntry.event.minute}&apos; (Janela{' '}
              {getMinuteWindowLabel(selectedEntry.event.minute)})
            </div>
            <button
              type="button"
              onClick={() => onSelectEvent(null)}
              aria-label="Fechar recorte do lance"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            <div>
              <span className="text-slate-400">Evento: </span>
              <span className="font-semibold text-white">
                {EVENT_TYPE_LABELS[selectedEntry.event.type]}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Placar: </span>
              <span className="tabular-nums font-bold text-emerald-300">
                {selectedEntry.event.homeScore} × {selectedEntry.event.awayScore}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Autor: </span>
              <span className="font-semibold text-slate-100">
                {shortPlayerName(
                  selectedEntry.event.authorPlayerId
                    ? playerNameById[selectedEntry.event.authorPlayerId]
                    : undefined,
                )}
              </span>
            </div>
            {selectedEntry.event.assistPlayerId && (
              <div>
                <span className="text-slate-400">Assistência / Sai: </span>
                <span className="font-semibold text-slate-100">
                  {shortPlayerName(playerNameById[selectedEntry.event.assistPlayerId])}
                </span>
              </div>
            )}
            {(selectedShot || selectedEntry.event.xg !== undefined) && (
              <div>
                <span className="text-slate-400">xG / xGOT: </span>
                <span className="tabular-nums font-bold text-amber-300">
                  {(selectedShot?.xg ?? selectedEntry.event.xg ?? 0).toFixed(2)}
                  {selectedShot ? ` / ${selectedShot.xgot.toFixed(2)}` : ''}
                </span>
              </div>
            )}
            {selectedEntry.event.stateSequence.length > 0 && (
              <div className="sm:col-span-2">
                <span className="text-slate-400">Sequência Markov: </span>
                <span className="font-mono text-[10px] text-slate-300">
                  {selectedEntry.event.stateSequence.join(' → ')}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Linha do Tempo de Eventos Criticos */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
        <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-200">
          Linha do Tempo (clique para inspecionar)
        </h4>
        {criticalEvents.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhum evento crítico registrado até o momento.</p>
        ) : (
          <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
            {criticalEvents
              .slice()
              .reverse()
              .map(({ event, originalIndex }) => {
                const isHome = event.teamId === homeTeamId;
                const isSelected = selectedEventIndex === originalIndex;
                return (
                  <button
                    key={`${event.minute}-${event.type}-${originalIndex}`}
                    type="button"
                    data-testid={`timeline-event-${originalIndex}`}
                    onClick={() => onSelectEvent(originalIndex)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                      isSelected
                        ? 'border-amber-400/60 bg-amber-950/30'
                        : event.type === 'gol'
                          ? 'border-emerald-500/30 bg-emerald-950/25 hover:bg-emerald-950/40'
                          : 'border-slate-800 bg-slate-900/60 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-7 shrink-0 tabular-nums font-bold text-slate-400">
                        {event.minute}&apos;
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          isHome
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {isHome ? homeShortName : awayShortName}
                      </span>
                      <span className="truncate font-semibold text-slate-100">
                        {EVENT_TYPE_LABELS[event.type]}
                        {event.authorPlayerId && playerNameById[event.authorPlayerId]
                          ? ` — ${shortPlayerName(playerNameById[event.authorPlayerId])}`
                          : ''}
                      </span>
                    </div>
                    {event.xg !== undefined && (
                      <span className="shrink-0 tabular-nums text-[10px] font-bold text-amber-300">
                        xG {event.xg.toFixed(2)}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        )}
      </div>

      {/* Sugestao de Vestiario & Foco de Treino (pos-jogo) */}
      {trainingSuggestion && (
        <div
          data-testid="training-suggestion-card"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-950/20 px-3 py-2.5 text-xs"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-bold text-sky-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Sugestão de Treino: {TRAINING_FOCUS_LABELS[trainingSuggestion.focus]}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-300">{trainingSuggestion.reason}</p>
          </div>
          {!isHistoricalInspection && onApplyTrainingFocus && (
            <button
              type="button"
              onClick={() => onApplyTrainingFocus(trainingSuggestion.focus)}
              className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-sky-600 px-3 text-[11px] font-bold text-white hover:bg-sky-500"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Aplicar Foco</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
