import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Map as MapIcon,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  MatchSessionState,
  MatchTelemetry,
  PlayerMatchState,
  PlayerMatchStats,
  PlayerTrendBadge,
} from '@misterfc/engine';
import type { PlayerSeasonTracker } from '@misterfc/world';
import { getFormationSlots } from '../../utils/formations.js';
import { formatMatchRating } from '../../utils/formatters.js';
import {
  getRatingBadgeClass,
  shortPlayerName,
  TREND_BADGE_META,
} from './match-center-utils.js';

export interface MatchLineupsTabProps {
  homeTeamId: string;
  awayTeamId: string;
  homeShortName: string;
  awayShortName: string;
  homeFormation: string;
  awayFormation: string;
  homeColor: string;
  awayColor: string;
  homeStarters: ReadonlyArray<PlayerMatchState>;
  awayStarters: ReadonlyArray<PlayerMatchState>;
  livePlayerRatings?: MatchSessionState['livePlayerRatings'];
  playerStats?: ReadonlyArray<PlayerMatchStats>;
  telemetry?: MatchTelemetry;
  playerNameById: Readonly<Record<string, string>>;
  seasonStatsByPlayerId: Readonly<Record<string, PlayerSeasonTracker>>;
  leagueAvgByPosition: Readonly<Record<string, number>>;
  selectedPlayerId: string | null;
  onSelectPlayer: (playerId: string | null) => void;
  onOpenPlayerOnMap: (playerId: string) => void;
}

function TrendIcon({ badge }: { badge: PlayerTrendBadge }) {
  switch (badge) {
    case 'emAlta':
      return <TrendingUp className="h-3 w-3" />;
    case 'decisivo':
      return <Sparkles className="h-3 w-3" />;
    case 'quedaFisica':
      return <Activity className="h-3 w-3" />;
    case 'riscoCartao':
      return <AlertTriangle className="h-3 w-3" />;
    case 'abaixoEsperado':
      return <ArrowDownRight className="h-3 w-3" />;
  }
}

export function MatchLineupsTab({
  homeTeamId,
  awayTeamId,
  homeShortName,
  awayShortName,
  homeFormation,
  awayFormation,
  homeColor,
  awayColor,
  homeStarters,
  awayStarters,
  livePlayerRatings,
  playerStats,
  telemetry,
  playerNameById,
  seasonStatsByPlayerId,
  leagueAvgByPosition,
  selectedPlayerId,
  onSelectPlayer,
  onOpenPlayerOnMap,
}: MatchLineupsTabProps) {
  const [side, setSide] = useState<'home' | 'away'>('home');

  const statsById = useMemo(() => {
    const map = new Map<string, PlayerMatchStats>();
    for (const s of playerStats ?? []) {
      map.set(s.playerId, s);
    }
    return map;
  }, [playerStats]);

  const activePlayers = side === 'home' ? homeStarters : awayStarters;
  const activeTeamId = side === 'home' ? homeTeamId : awayTeamId;
  const activeFormation = side === 'home' ? homeFormation : awayFormation;
  const activeColor = side === 'home' ? homeColor : awayColor;
  const slots = useMemo(() => getFormationSlots(activeFormation), [activeFormation]);

  const positionedPlayers = useMemo(
    () =>
      activePlayers.slice(0, 11).map((p, idx) => {
        const slot = slots[idx] ?? slots[slots.length - 1]!;
        const finalStat = statsById.get(p.id);
        const live = livePlayerRatings?.[p.id];
        const rating = finalStat?.rating ?? live?.rating ?? 6.3;
        const trends: PlayerTrendBadge[] = finalStat?.trends ?? live?.trends ?? [];
        return {
          player: p,
          x: slot.x,
          y: slot.y,
          rating,
          trends,
          stat: finalStat,
        };
      }),
    [activePlayers, livePlayerRatings, slots, statsById],
  );

  const posMap = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const entry of positionedPlayers) {
      m.set(entry.player.id, { x: entry.x, y: entry.y });
    }
    return m;
  }, [positionedPlayers]);

  const relevantEdges = useMemo(
    () =>
      (telemetry?.passEdges ?? [])
        .filter((e) => e.teamId === activeTeamId && posMap.has(e.fromPlayerId) && posMap.has(e.toPlayerId))
        .slice(0, 16),
    [activeTeamId, posMap, telemetry?.passEdges],
  );

  const selectedPlayer = useMemo(() => {
    if (!selectedPlayerId) return null;
    const all = [...homeStarters, ...awayStarters];
    return all.find((p) => p.id === selectedPlayerId) ?? null;
  }, [awayStarters, homeStarters, selectedPlayerId]);

  const selectedRating = selectedPlayer
    ? (statsById.get(selectedPlayer.id)?.rating ?? livePlayerRatings?.[selectedPlayer.id]?.rating ?? 6.3)
    : 0;
  const selectedTrends: PlayerTrendBadge[] = selectedPlayer
    ? (statsById.get(selectedPlayer.id)?.trends ?? livePlayerRatings?.[selectedPlayer.id]?.trends ?? [])
    : [];
  const selectedFinalStat = selectedPlayer ? statsById.get(selectedPlayer.id) : undefined;
  const selectedSeason = selectedPlayer ? seasonStatsByPlayerId[selectedPlayer.id] : undefined;
  const seasonAvg =
    selectedSeason && selectedSeason.ratingCount > 0
      ? selectedSeason.ratingSum / selectedSeason.ratingCount
      : null;
  const leagueAvg = selectedPlayer
    ? (leagueAvgByPosition[selectedPlayer.position] ?? 6.6)
    : 6.6;
  const prevMatchRating = selectedSeason?.lastMatchRating ?? null;
  const ratingVsLeague = selectedRating - leagueAvg;

  return (
    <div className="grid gap-3 lg:grid-cols-12">
      {/* Campo Tatico SVG com conexoes e notas */}
      <div className="flex flex-col gap-2 lg:col-span-7">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={() => setSide('home')}
              className={`min-h-[30px] rounded-md px-3 text-xs font-bold ${
                side === 'home' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {homeShortName} ({homeFormation})
            </button>
            <button
              type="button"
              onClick={() => setSide('away')}
              className={`min-h-[30px] rounded-md px-3 text-xs font-bold ${
                side === 'away' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {awayShortName} ({awayFormation})
            </button>
          </div>
          <span className="text-[11px] text-slate-400">Clique no atleta para comparar</span>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-emerald-900/60 bg-gradient-to-b from-emerald-950 via-emerald-900/70 to-emerald-950 p-2">
          <svg
            viewBox="0 0 100 112"
            className="mx-auto h-72 w-full max-w-[380px] sm:h-80"
            role="img"
            aria-label={`Escalação tática ${side === 'home' ? homeShortName : awayShortName}`}
          >
            {/* Linhas do campo */}
            <rect x="4" y="4" width="92" height="104" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
            <line x1="4" y1="56" x2="96" y2="56" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
            <circle cx="50" cy="56" r="11" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
            <rect x="24" y="4" width="52" height="16" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
            <rect x="24" y="92" width="52" height="16" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />

            {/* Conexoes sutis de passe */}
            {relevantEdges.map((edge, idx) => {
              const from = posMap.get(edge.fromPlayerId)!;
              const to = posMap.get(edge.toPlayerId)!;
              const highlighted =
                selectedPlayerId &&
                (edge.fromPlayerId === selectedPlayerId || edge.toPlayerId === selectedPlayerId);
              return (
                <line
                  key={`${edge.fromPlayerId}-${edge.toPlayerId}-${idx}`}
                  x1={from.x}
                  y1={from.y * 1.04 + 2}
                  x2={to.x}
                  y2={to.y * 1.04 + 2}
                  stroke={highlighted ? '#facc15' : 'rgba(255,255,255,0.28)'}
                  strokeWidth={highlighted ? Math.min(1.6, 0.5 + edge.count * 0.25) : Math.min(1.1, 0.25 + edge.count * 0.14)}
                  strokeOpacity={selectedPlayerId && !highlighted ? 0.15 : 0.7}
                />
              );
            })}

            {/* Jogadores com nota dinamica */}
            {positionedPlayers.map(({ player, x, y, rating }) => {
              const isSelected = selectedPlayerId === player.id;
              const cy = y * 1.04 + 2;
              const name = shortPlayerName(playerNameById[player.id] ?? player.name).slice(0, 10);
              return (
                <g
                  key={player.id}
                  data-testid={`lineup-player-${player.id}`}
                  onClick={() => onSelectPlayer(player.id)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={x}
                    cy={cy}
                    r={isSelected ? 5.6 : 4.8}
                    fill={activeColor}
                    stroke={isSelected ? '#facc15' : '#0f172a'}
                    strokeWidth={isSelected ? 1.2 : 0.8}
                  />
                  <text
                    x={x}
                    y={cy + 1.4}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="3.4"
                    fontWeight="bold"
                  >
                    {player.position}
                  </text>
                  <rect
                    x={x + 2.8}
                    y={cy - 6.2}
                    width="8.5"
                    height="4.4"
                    rx="1.2"
                    fill={rating >= 7.5 ? '#10b981' : rating >= 6.4 ? '#0284c7' : rating >= 5.7 ? '#f59e0b' : '#e11d48'}
                  />
                  <text
                    x={x + 7.05}
                    y={cy - 2.9}
                    textAnchor="middle"
                    fill="#0f172a"
                    fontSize="3.1"
                    fontWeight="bold"
                  >
                    {formatMatchRating(rating)}
                  </text>
                  <text
                    x={x}
                    y={cy + 8.6}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="3.3"
                    fontWeight="600"
                  >
                    {name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Lista de Notas + Comparador de Desempenho */}
      <div className="flex flex-col gap-2.5 lg:col-span-5">
        {selectedPlayer ? (
          <div
            data-testid="player-comparator"
            className="rounded-xl border border-amber-500/40 bg-slate-950/80 p-3 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">
                  {playerNameById[selectedPlayer.id] ?? selectedPlayer.name}
                </div>
                <div className="text-[11px] text-slate-400">
                  {selectedPlayer.position} · Energia {Math.round(selectedPlayer.energy)}%
                </div>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 tabular-nums text-sm font-black ${getRatingBadgeClass(selectedRating)}`}
              >
                {formatMatchRating(selectedRating)}
              </span>
            </div>

            {selectedTrends.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {selectedTrends.map((badge) => (
                  <span
                    key={badge}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${TREND_BADGE_META[badge].className}`}
                  >
                    <TrendIcon badge={badge} />
                    <span>{TREND_BADGE_META[badge].label}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-1.5">
                <div className="text-[9px] text-slate-400">Hoje</div>
                <div className="tabular-nums text-xs font-black text-white">
                  {formatMatchRating(selectedRating)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-1.5">
                <div className="text-[9px] text-slate-400">Média Liga ({selectedPlayer.position})</div>
                <div className="tabular-nums text-xs font-bold text-slate-200">
                  {formatMatchRating(leagueAvg)}
                </div>
                <div
                  className={`inline-flex items-center gap-0.5 text-[9px] font-bold ${
                    ratingVsLeague >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {ratingVsLeague >= 0 ? (
                    <ArrowUpRight className="h-2.5 w-2.5" />
                  ) : (
                    <ArrowDownRight className="h-2.5 w-2.5" />
                  )}
                  {ratingVsLeague >= 0 ? '+' : ''}
                  {ratingVsLeague.toFixed(1)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-1.5">
                <div className="text-[9px] text-slate-400">
                  {prevMatchRating !== null ? 'Anterior' : 'Temporada'}
                </div>
                <div className="tabular-nums text-xs font-bold text-sky-300">
                  {prevMatchRating !== null
                    ? formatMatchRating(prevMatchRating)
                    : seasonAvg !== null
                      ? formatMatchRating(seasonAvg)
                      : '—'}
                </div>
              </div>
            </div>

            {selectedFinalStat && (
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-[10px] text-slate-300">
                <div>xG: <strong className="text-amber-300">{selectedFinalStat.xg.toFixed(2)}</strong></div>
                <div>Chutes: <strong>{selectedFinalStat.shots}</strong></div>
                <div>Passes: <strong>{selectedFinalStat.passesCompleted ?? 0}/{selectedFinalStat.passesAttempted ?? 0}</strong></div>
                <div>Desarmes: <strong>{selectedFinalStat.tackles}</strong></div>
                <div>Interc.: <strong>{selectedFinalStat.interceptions ?? 0}</strong></div>
                <div>Duelos: <strong>{selectedFinalStat.duelsWon ?? 0}/{selectedFinalStat.duelsTotal ?? 0}</strong></div>
              </div>
            )}

            <button
              type="button"
              data-testid="view-player-on-map-btn"
              onClick={() => onOpenPlayerOnMap(selectedPlayer.id)}
              className="mt-2.5 inline-flex w-full min-h-[32px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>Ver no Mapa</span>
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            Selecione um jogador no campo ou na lista abaixo para abrir o comparador de desempenho.
          </div>
        )}

        <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
          {positionedPlayers
            .slice()
            .sort((a, b) => b.rating - a.rating)
            .map(({ player, rating, trends }) => {
              const isSelected = selectedPlayerId === player.id;
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onSelectPlayer(player.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                    isSelected
                      ? 'border-amber-400/60 bg-amber-950/30'
                      : 'border-slate-800 bg-slate-950/50 hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="w-7 shrink-0 rounded bg-slate-800 px-1 py-0.5 text-center text-[9px] font-bold text-slate-300">
                      {player.position}
                    </span>
                    <span className="truncate font-semibold text-slate-100">
                      {shortPlayerName(playerNameById[player.id] ?? player.name)}
                    </span>
                    {trends.slice(0, 2).map((badge) => (
                      <span
                        key={badge}
                        title={TREND_BADGE_META[badge].label}
                        className={`inline-flex shrink-0 items-center rounded border p-0.5 ${TREND_BADGE_META[badge].className}`}
                      >
                        <TrendIcon badge={badge} />
                      </span>
                    ))}
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 tabular-nums text-[11px] font-black ${getRatingBadgeClass(rating)}`}
                  >
                    {formatMatchRating(rating)}
                  </span>
                </button>
              );
            })}
        </div>
      </div>
    </div>
  );
}
