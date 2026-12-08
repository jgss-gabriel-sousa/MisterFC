import { useEffect, useMemo, useRef, useState } from 'react';
import type { MatchEvent } from '@misterfc/engine';
import { EVENT_TYPE_LABELS } from '../utils/formatters.js';
import { buildPitchTimeline, interpolatePitchFrame } from './pitch-interpolator.js';

export type PitchPlaybackSpeed = 1 | 2 | 3 | 4 | 5;
export type PitchViewMode = 'highlights' | 'full' | 'scoreboard';

export interface PitchCanvas2DProps {
  events: ReadonlyArray<MatchEvent>;
  homeTeamId: string;
  homeName: string;
  awayName: string;
  homeColor: string;
  homeSecondaryColor: string;
  awayColor: string;
  awaySecondaryColor: string;
  playbackSpeed: PitchPlaybackSpeed;
  mode: PitchViewMode;
  isPaused: boolean;
  currentMinute?: number;
  homeScore?: number;
  awayScore?: number;
  playerNameById?: Readonly<Record<string, string>>;
}

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 500;
const PITCH_PAD_X = 36;
const PITCH_PAD_Y = 26;

function toCanvasX(normX: number): number {
  return PITCH_PAD_X + (normX / 100) * (CANVAS_WIDTH - PITCH_PAD_X * 2);
}

function toCanvasY(normY: number): number {
  return PITCH_PAD_Y + (normY / 100) * (CANVAS_HEIGHT - PITCH_PAD_Y * 2);
}

function drawPitchMarkings(ctx: CanvasRenderingContext2D): void {
  const fieldW = CANVAS_WIDTH - PITCH_PAD_X * 2;
  const fieldH = CANVAS_HEIGHT - PITCH_PAD_Y * 2;

  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const stripes = 10;
  const stripeW = fieldW / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#065f46' : '#047857';
    ctx.fillRect(PITCH_PAD_X + i * stripeW, PITCH_PAD_Y, stripeW, fieldH);
  }

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 2;

  ctx.strokeRect(PITCH_PAD_X, PITCH_PAD_Y, fieldW, fieldH);

  // Linha de meio-campo e circulo central
  const midX = PITCH_PAD_X + fieldW / 2;
  const midY = PITCH_PAD_Y + fieldH / 2;
  ctx.beginPath();
  ctx.moveTo(midX, PITCH_PAD_Y);
  ctx.lineTo(midX, PITCH_PAD_Y + fieldH);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(midX, midY, 54, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.beginPath();
  ctx.arc(midX, midY, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Grandes e pequenas areas
  const bigBoxW = fieldW * 0.16;
  const bigBoxH = fieldH * 0.56;
  const bigBoxY = midY - bigBoxH / 2;
  ctx.strokeRect(PITCH_PAD_X, bigBoxY, bigBoxW, bigBoxH);
  ctx.strokeRect(PITCH_PAD_X + fieldW - bigBoxW, bigBoxY, bigBoxW, bigBoxH);

  const smallBoxW = fieldW * 0.06;
  const smallBoxH = fieldH * 0.28;
  const smallBoxY = midY - smallBoxH / 2;
  ctx.strokeRect(PITCH_PAD_X, smallBoxY, smallBoxW, smallBoxH);
  ctx.strokeRect(PITCH_PAD_X + fieldW - smallBoxW, smallBoxY, smallBoxW, smallBoxH);

  // Traves
  const goalH = fieldH * 0.16;
  const goalY = midY - goalH / 2;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH_PAD_X - 8, goalY, 8, goalH);
  ctx.strokeRect(PITCH_PAD_X + fieldW, goalY, 8, goalH);
}

export function PitchCanvas2D({
  events,
  homeTeamId,
  homeName,
  awayName,
  homeColor,
  homeSecondaryColor,
  awayColor,
  awaySecondaryColor,
  playbackSpeed,
  mode,
  isPaused,
  currentMinute,
  homeScore,
  awayScore,
  playerNameById,
}: PitchCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeline = useMemo(
    () => buildPitchTimeline(events, homeTeamId, mode),
    [events, homeTeamId, mode],
  );

  const [frameCursor, setFrameCursor] = useState(0);

  useEffect(() => {
    setFrameCursor((prev) => {
      if (timeline.length === 0) return 0;
      return Math.min(prev, timeline.length - 1);
    });
  }, [timeline.length]);

  useEffect(() => {
    if (mode === 'scoreboard' || isPaused || timeline.length <= 1) {
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const stepPerSec = playbackSpeed * 2.4;

      setFrameCursor((prev) => {
        const next = prev + dtSec * stepPerSec;
        return next >= timeline.length - 1 ? timeline.length - 1 : next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, mode, playbackSpeed, timeline.length]);

  const frame = useMemo(
    () => interpolatePitchFrame(timeline, frameCursor),
    [timeline, frameCursor],
  );

  useEffect(() => {
    if (mode === 'scoreboard') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawPitchMarkings(ctx);

    const drawDots = (
      dots: typeof frame.homeDots,
      fillColor: string,
      borderColor: string,
      gkFill: string,
    ) => {
      for (const dot of dots) {
        const cx = toCanvasX(dot.x);
        const cy = toCanvasY(dot.y);

        ctx.beginPath();
        ctx.arc(cx, cy, 10, 0, Math.PI * 2);
        ctx.fillStyle = dot.isGoalkeeper ? gkFill : fillColor;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = borderColor;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(dot.number), cx, cy);
      }
    };

    drawDots(frame.homeDots, homeColor, homeSecondaryColor, '#f59e0b');
    drawDots(frame.awayDots, awayColor, awaySecondaryColor, '#06b6d4');

    // Bola
    const bx = toCanvasX(frame.ballX);
    const by = toCanvasY(frame.ballY);
    ctx.beginPath();
    ctx.arc(bx + 1.5, by + 2, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();
  }, [awayColor, awaySecondaryColor, frame, homeColor, homeSecondaryColor, mode]);

  const activeEvent = frame.activeEvent ?? events[events.length - 1] ?? null;
  const activeMinute = currentMinute ?? activeEvent?.minute ?? 0;
  const displayHomeScore = homeScore ?? activeEvent?.homeScore ?? 0;
  const displayAwayScore = awayScore ?? activeEvent?.awayScore ?? 0;

  const describeEvent = (ev: MatchEvent | null): string => {
    if (!ev) return 'Aguardando início da partida';
    const label = EVENT_TYPE_LABELS[ev.type] ?? ev.type;
    const teamName = ev.teamId === homeTeamId ? homeName : awayName;
    const playerName = ev.authorPlayerId ? playerNameById?.[ev.authorPlayerId] : undefined;
    return playerName ? `${ev.minute}' · ${label} (${teamName}) — ${playerName}` : `${ev.minute}' · ${label} (${teamName})`;
  };

  if (mode === 'scoreboard') {
    const recentEvents = [...events].slice(-8).reverse();
    return (
      <div
        data-testid="pitch-canvas-2d"
        data-mode={mode}
        data-frame-count={timeline.length}
        data-active-minute={activeMinute}
        data-ball-x={frame.ballX}
        data-ball-y={frame.ballY}
        className="rounded-xl border border-slate-800 bg-slate-900/90 p-5"
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: homeColor }} />
            <span className="font-semibold text-slate-100">{homeName}</span>
          </div>
          <div className="tabular-nums text-2xl font-bold text-emerald-400">
            {displayHomeScore} × {displayAwayScore}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-100">{awayName}</span>
            <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: awayColor }} />
          </div>
        </div>

        <p className="mb-3 rounded-lg bg-slate-950/70 px-3 py-2 text-sm text-emerald-300">
          {describeEvent(activeEvent)}
        </p>

        <ul className="space-y-1.5 text-xs text-slate-300">
          {recentEvents.map((ev, i) => (
            <li key={`${ev.minute}-${ev.type}-${i}`} className="flex items-center justify-between rounded bg-slate-950/40 px-2.5 py-1.5">
              <span>{describeEvent(ev)}</span>
              <span className="tabular-nums text-slate-400">
                {ev.homeScore}-{ev.awayScore}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div
      data-testid="pitch-canvas-2d"
      data-mode={mode}
      data-frame-count={timeline.length}
      data-active-minute={frame.minute}
      data-ball-x={frame.ballX}
      data-ball-y={frame.ballY}
      className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-2 text-xs">
        <span className="font-medium text-emerald-300">{describeEvent(activeEvent)}</span>
        <div className="flex items-center gap-3 text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: homeColor }} />
            {homeName}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: awayColor }} />
            {awayName}
          </span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="block aspect-[16/10] w-full bg-emerald-950"
      />
    </div>
  );
}
