import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { MatchTelemetry } from '@misterfc/engine';
import { shortPlayerName } from './match-center-utils.js';

export type MapViewMode = 'heatmap' | 'zones' | 'shots' | 'passNetwork';

export interface MatchMapsTabProps {
  telemetry: MatchTelemetry;
  homeTeamId: string;
  awayTeamId: string;
  homeShortName: string;
  awayShortName: string;
  homeColor: string;
  awayColor: string;
  playerNameById: Readonly<Record<string, string>>;
  selectedPlayerId: string | null;
  onClearPlayer: () => void;
  onSelectPlayer: (playerId: string) => void;
}

export function MatchMapsTab({
  telemetry,
  homeTeamId,
  awayTeamId,
  homeShortName,
  awayShortName,
  homeColor,
  awayColor,
  playerNameById,
  selectedPlayerId,
  onClearPlayer,
  onSelectPlayer,
}: MatchMapsTabProps) {
  const [mapMode, setMapMode] = useState<MapViewMode>('heatmap');
  const [teamFilter, setTeamFilter] = useState<'both' | 'home' | 'away'>('both');

  const activeTeamFilterId =
    teamFilter === 'home' ? homeTeamId : teamFilter === 'away' ? awayTeamId : null;

  const heatmapCells = useMemo(() => {
    if (selectedPlayerId && telemetry.playerHeatmaps[selectedPlayerId]) {
      return {
        cells: telemetry.playerHeatmaps[selectedPlayerId]!,
        color: '#facc15',
      };
    }
    if (teamFilter === 'away') {
      return { cells: telemetry.teamHeatmaps.away, color: '#0ea5e9' };
    }
    return { cells: telemetry.teamHeatmaps.home, color: '#10b981' };
  }, [selectedPlayerId, teamFilter, telemetry.playerHeatmaps, telemetry.teamHeatmaps]);

  const visibleShots = useMemo(
    () =>
      telemetry.shots.filter((s) => {
        if (activeTeamFilterId && s.teamId !== activeTeamFilterId) return false;
        return true;
      }),
    [activeTeamFilterId, telemetry.shots],
  );

  const visibleNodes = useMemo(() => {
    const targetTeamId = activeTeamFilterId ?? homeTeamId;
    return telemetry.passNodes.filter((n) => n.teamId === targetTeamId);
  }, [activeTeamFilterId, homeTeamId, telemetry.passNodes]);

  const nodePosMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const n of visibleNodes) {
      map.set(n.playerId, { x: n.avgX, y: n.avgY });
    }
    return map;
  }, [visibleNodes]);

  const visibleEdges = useMemo(() => {
    const targetTeamId = activeTeamFilterId ?? homeTeamId;
    return telemetry.passEdges.filter(
      (e) =>
        e.teamId === targetTeamId && nodePosMap.has(e.fromPlayerId) && nodePosMap.has(e.toPlayerId),
    );
  }, [activeTeamFilterId, homeTeamId, nodePosMap, telemetry.passEdges]);

  const activeZones = teamFilter === 'away' ? telemetry.zones.away : telemetry.zones.home;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-700 bg-slate-950 p-0.5">
          {(
            [
              { id: 'heatmap', label: 'Mapa de Calor' },
              { id: 'zones', label: 'Zonas de Ação' },
              { id: 'shots', label: 'Mapa de Chutes' },
              { id: 'passNetwork', label: 'Rede de Passes' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`map-mode-${item.id}`}
              onClick={() => setMapMode(item.id)}
              className={`min-h-[28px] rounded-md px-2.5 text-[11px] font-bold transition ${
                mapMode === item.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {selectedPlayerId && (
            <button
              type="button"
              data-testid="map-player-filter-chip"
              onClick={onClearPlayer}
              className="inline-flex min-h-[26px] items-center gap-1 rounded-full border border-amber-400/50 bg-amber-950/40 px-2.5 text-[11px] font-bold text-amber-200 hover:bg-amber-900/50"
            >
              <span>Atleta: {shortPlayerName(playerNameById[selectedPlayerId])}</span>
              <X className="h-3 w-3" />
            </button>
          )}
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[10px] font-bold">
            {(
              [
                { id: 'both', label: 'Ambos' },
                { id: 'home', label: homeShortName },
                { id: 'away', label: awayShortName },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTeamFilter(opt.id)}
                className={`min-h-[24px] rounded px-2 ${
                  teamFilter === opt.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Palco SVG do Campo Horizontal (0..100 x 0..64) */}
      <div className="overflow-hidden rounded-xl border border-emerald-900/60 bg-slate-950 p-2">
        <svg
          viewBox="0 0 100 64"
          className="mx-auto w-full max-w-[640px]"
          role="img"
          aria-label={`Mapa espacial: ${mapMode}`}
          data-testid="match-map-svg"
        >
          <rect x="0" y="0" width="100" height="64" rx="2" fill="#064e3b" />
          {/* Linhas regulamentares */}
          <rect x="2" y="2" width="96" height="60" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
          <line x1="50" y1="2" x2="50" y2="62" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
          <circle cx="50" cy="32" r="8" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
          <rect x="2" y="15" width="14" height="34" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
          <rect x="84" y="15" width="14" height="34" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />

          {/* 1) MAPA DE CALOR (6x4) */}
          {mapMode === 'heatmap' &&
            heatmapCells.cells.map((cell) => {
              const cw = 96 / 6;
              const ch = 60 / 4;
              return (
                <rect
                  key={`${cell.gx}-${cell.gy}`}
                  x={2 + cell.gx * cw}
                  y={2 + cell.gy * ch}
                  width={cw}
                  height={ch}
                  rx="1"
                  fill={heatmapCells.color}
                  fillOpacity={Math.max(0.08, cell.weight * 0.72)}
                  data-testid="heatmap-cell"
                />
              );
            })}

          {/* 2) ZONAS DE ACAO */}
          {mapMode === 'zones' && (
            <>
              <rect x="2" y="2" width="32" height="60" fill="#0ea5e9" fillOpacity={0.1 + (activeZones.defensiveThird / 100) * 0.45} />
              <rect x="34" y="2" width="32" height="60" fill="#facc15" fillOpacity={0.1 + (activeZones.middleThird / 100) * 0.45} />
              <rect x="66" y="2" width="32" height="60" fill="#10b981" fillOpacity={0.1 + (activeZones.attackingThird / 100) * 0.45} />
              <line x1="34" y1="2" x2="34" y2="62" stroke="#ffffff" strokeOpacity="0.4" strokeDasharray="1.5 1.5" strokeWidth="0.35" />
              <line x1="66" y1="2" x2="66" y2="62" stroke="#ffffff" strokeOpacity="0.4" strokeDasharray="1.5 1.5" strokeWidth="0.35" />
              <text x="18" y="30" textAnchor="middle" fill="#ffffff" fontSize="4.2" fontWeight="bold">
                {activeZones.defensiveThird}%
              </text>
              <text x="18" y="35" textAnchor="middle" fill="#cbd5e1" fontSize="2.4">
                Terço Defensivo
              </text>
              <text x="50" y="30" textAnchor="middle" fill="#ffffff" fontSize="4.2" fontWeight="bold">
                {activeZones.middleThird}%
              </text>
              <text x="50" y="35" textAnchor="middle" fill="#cbd5e1" fontSize="2.4">
                Meio-Campo
              </text>
              <text x="82" y="30" textAnchor="middle" fill="#ffffff" fontSize="4.2" fontWeight="bold">
                {activeZones.attackingThird}%
              </text>
              <text x="82" y="35" textAnchor="middle" fill="#cbd5e1" fontSize="2.4">
                Terço Ofensivo
              </text>
              {/* Faixas laterais no rodape */}
              <text x="50" y="10" textAnchor="middle" fill="#e2e8f0" fontSize="2.4" fontWeight="bold">
                Esq: {activeZones.leftFlank}%  ·  Centro: {activeZones.centerLane}%  ·  Dir: {activeZones.rightFlank}%
              </text>
            </>
          )}

          {/* 3) MAPA DE CHUTES */}
          {mapMode === 'shots' &&
            visibleShots.map((shot) => {
              const cx = 2 + (shot.x / 100) * 96;
              const cy = 2 + (shot.y / 100) * 60;
              const r = Math.max(1.3, Math.min(4.2, 1.3 + shot.xg * 4.2));
              const isHighlighted = !selectedPlayerId || shot.playerId === selectedPlayerId;
              const fill =
                shot.outcome === 'gol'
                  ? '#facc15'
                  : shot.outcome === 'defesaGoleiro'
                    ? '#38bdf8'
                    : '#f43f5e';
              return (
                <circle
                  key={shot.id}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={fill}
                  fillOpacity={isHighlighted ? 0.92 : 0.16}
                  stroke={shot.isBigChance ? '#ffffff' : '#0f172a'}
                  strokeWidth={shot.isBigChance ? 0.65 : 0.35}
                  data-testid={`shot-point-${shot.id}`}
                  data-highlighted={isHighlighted ? 'true' : 'false'}
                  onClick={() => shot.playerId && onSelectPlayer(shot.playerId)}
                  className="cursor-pointer"
                >
                  <title>
                    {shot.minute}&apos; · {shortPlayerName(shot.playerId ? playerNameById[shot.playerId] : undefined)} · xG {shot.xg.toFixed(2)} ({shot.outcome})
                  </title>
                </circle>
              );
            })}

          {/* 4) REDE DE PASSES */}
          {mapMode === 'passNetwork' && (
            <>
              {visibleEdges.map((edge, idx) => {
                const from = nodePosMap.get(edge.fromPlayerId)!;
                const to = nodePosMap.get(edge.toPlayerId)!;
                const isHighlighted =
                  !selectedPlayerId ||
                  edge.fromPlayerId === selectedPlayerId ||
                  edge.toPlayerId === selectedPlayerId;
                return (
                  <line
                    key={`${edge.fromPlayerId}-${edge.toPlayerId}-${idx}`}
                    x1={2 + (from.x / 100) * 96}
                    y1={2 + (from.y / 100) * 60}
                    x2={2 + (to.x / 100) * 96}
                    y2={2 + (to.y / 100) * 60}
                    stroke={isHighlighted ? '#facc15' : '#cbd5e1'}
                    strokeOpacity={isHighlighted ? 0.78 : 0.12}
                    strokeWidth={Math.min(2.2, 0.35 + edge.count * 0.25)}
                  />
                );
              })}
              {visibleNodes.map((node) => {
                const cx = 2 + (node.avgX / 100) * 96;
                const cy = 2 + (node.avgY / 100) * 60;
                const isSelected = selectedPlayerId === node.playerId;
                const dimmed = Boolean(selectedPlayerId && !isSelected);
                const r = Math.max(1.8, Math.min(4.0, 1.6 + node.touches * 0.16));
                return (
                  <g
                    key={node.playerId}
                    onClick={() => onSelectPlayer(node.playerId)}
                    className="cursor-pointer"
                    opacity={dimmed ? 0.32 : 1}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={node.teamId === homeTeamId ? homeColor : awayColor}
                      stroke={isSelected ? '#facc15' : '#ffffff'}
                      strokeWidth={isSelected ? 0.8 : 0.4}
                    />
                    <text
                      x={cx}
                      y={cy + r + 2.6}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="2.2"
                      fontWeight="bold"
                    >
                      {shortPlayerName(playerNameById[node.playerId]).slice(0, 9)}
                    </text>
                  </g>
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* Legenda compacta */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
        {mapMode === 'shots' ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-yellow-400" />Gol</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-400" />No Alvo (Defesa)</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-500" />Para Fora</span>
            <span className="text-slate-300">Borda branca = Grande chance · Tamanho = xG</span>
          </div>
        ) : mapMode === 'passNetwork' ? (
          <span>Mostrando rede de {teamFilter === 'away' ? awayShortName : homeShortName}. Clique em um nó para destacar conexões.</span>
        ) : mapMode === 'heatmap' ? (
          <span>
            {selectedPlayerId
              ? `Mapa de calor individual de ${shortPlayerName(playerNameById[selectedPlayerId])}.`
              : `Mapa de calor coletivo (${teamFilter === 'away' ? awayShortName : homeShortName}).`}
          </span>
        ) : (
          <span>Distribuição territorial de posse e construção ({teamFilter === 'away' ? awayShortName : homeShortName}).</span>
        )}
      </div>
    </div>
  );
}
