import type { MarkovState, MatchEvent, MatchEventType } from '@misterfc/engine';

export const STATE_ZONES: Readonly<Record<MarkovState, { x: number; spreadY: number }>> = {
  posseDefensiva: { x: 22, spreadY: 28 },
  posseIntermediaria: { x: 50, spreadY: 32 },
  posseOfensiva: { x: 76, spreadY: 24 },
  contraAtaque: { x: 70, spreadY: 20 },
  finalizacao: { x: 90, spreadY: 14 },
  bolaParada: { x: 82, spreadY: 18 },
  escanteio: { x: 98, spreadY: 46 },
  penalti: { x: 89, spreadY: 4 },
  gol: { x: 99, spreadY: 4 },
  defesaGoleiro: { x: 96, spreadY: 6 },
  finalizacaoFora: { x: 99, spreadY: 18 },
  desarme: { x: 50, spreadY: 26 },
  falta: { x: 64, spreadY: 22 },
};

const HIGHLIGHT_EVENT_TYPES = new Set<MatchEventType>([
  'inicioPartida',
  'inicioSegundoTempo',
  'gol',
  'defesaGoleiro',
  'finalizacaoFora',
  'contraAtaque',
  'escanteio',
  'penalti',
  'rebote',
  'cartaoVermelho',
  'lesao',
  'substituicao',
  'fimPartida',
]);

export interface PitchKeyframe {
  minute: number;
  state: MarkovState;
  attackSide: 'home' | 'away';
  ballX: number;
  ballY: number;
  spreadY: number;
  event: MatchEvent;
}

export interface PitchDot {
  number: number;
  x: number;
  y: number;
  isGoalkeeper: boolean;
}

export interface PitchFrame {
  minute: number;
  state: MarkovState;
  attackSide: 'home' | 'away';
  ballX: number;
  ballY: number;
  homeDots: PitchDot[];
  awayDots: PitchDot[];
  activeEvent: MatchEvent | null;
}

function fallbackStateForEvent(event: MatchEvent): MarkovState {
  switch (event.type) {
    case 'gol':
      return 'gol';
    case 'defesaGoleiro':
      return 'defesaGoleiro';
    case 'finalizacaoFora':
      return 'finalizacaoFora';
    case 'contraAtaque':
      return 'contraAtaque';
    case 'escanteio':
      return 'escanteio';
    case 'penalti':
      return 'penalti';
    case 'rebote':
      return 'finalizacao';
    case 'encaixe':
      return 'posseDefensiva';
    case 'sobra':
      return 'posseOfensiva';
    case 'inicioSegundoTempo':
      return 'posseIntermediaria';
    case 'desarme':
      return 'desarme';
    case 'falta':
    case 'cartaoAmarelo':
    case 'cartaoVermelho':
    case 'lesao':
      return 'falta';
    default:
      return 'posseIntermediaria';
  }
}

function deterministicLateralOffset(event: MatchEvent, stepIdx: number): number {
  const seedSignal = event.minute * 7 + stepIdx * 13 + event.homeScore * 3 + event.awayScore * 5;
  return Math.sin(seedSignal * 0.91);
}

/**
 * Converte MatchEvent[] em keyframes deterministicos para o renderizador 2D.
 * Zero aleatoriedade: mesma sequencia de eventos sempre gera exatamente a mesma timeline.
 */
export function buildPitchTimeline(
  events: ReadonlyArray<MatchEvent>,
  homeTeamId: string,
  mode: 'highlights' | 'full' | 'scoreboard',
): PitchKeyframe[] {
  const filtered =
    mode === 'highlights'
      ? events.filter((e) => HIGHLIGHT_EVENT_TYPES.has(e.type))
      : [...events];

  const keyframes: PitchKeyframe[] = [];

  for (const event of filtered) {
    const attackSide: 'home' | 'away' = event.teamId === homeTeamId ? 'home' : 'away';
    const seq =
      event.stateSequence.length > 0 ? event.stateSequence : [fallbackStateForEvent(event)];

    seq.forEach((state, stepIdx) => {
      const zone = STATE_ZONES[state];
      const rawX = attackSide === 'home' ? zone.x : 100 - zone.x;
      const lateralFactor = deterministicLateralOffset(event, stepIdx);
      const rawY =
        state === 'gol' || state === 'defesaGoleiro'
          ? 50 + lateralFactor * zone.spreadY
          : 50 + lateralFactor * (zone.spreadY * 0.72);

      keyframes.push({
        minute: event.minute,
        state,
        attackSide,
        ballX: Math.round(Math.max(2, Math.min(98, rawX)) * 100) / 100,
        ballY: Math.round(Math.max(5, Math.min(95, rawY)) * 100) / 100,
        spreadY: zone.spreadY,
        event,
      });
    });
  }

  return keyframes;
}

const HOME_FORMATION_BASE: ReadonlyArray<{ x: number; y: number; gk: boolean }> = [
  { x: 6, y: 50, gk: true },
  { x: 22, y: 16, gk: false },
  { x: 20, y: 38, gk: false },
  { x: 20, y: 62, gk: false },
  { x: 22, y: 84, gk: false },
  { x: 40, y: 20, gk: false },
  { x: 38, y: 42, gk: false },
  { x: 38, y: 58, gk: false },
  { x: 40, y: 80, gk: false },
  { x: 56, y: 38, gk: false },
  { x: 56, y: 62, gk: false },
];

function clampCoord(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function computeTeamDots(
  side: 'home' | 'away',
  ballX: number,
  ballY: number,
  attackSide: 'home' | 'away',
  frameFloat: number,
): PitchDot[] {
  const isAttacking = side === attackSide;
  const ballOffsetFromCenter = ballX - 50;

  return HOME_FORMATION_BASE.map((base, idx) => {
    const mirrorX = side === 'home' ? base.x : 100 - base.x;
    const mirrorY = side === 'home' ? base.y : 100 - base.y;

    if (base.gk) {
      const gkX = side === 'home' ? clampCoord(5 + (ballX - 50) * 0.04, 3, 12) : clampCoord(95 + (ballX - 50) * 0.04, 88, 97);
      const gkY = clampCoord(lerp(50, ballY, 0.25), 38, 62);
      return {
        number: 1,
        x: Math.round(gkX * 100) / 100,
        y: Math.round(gkY * 100) / 100,
        isGoalkeeper: true,
      };
    }

    const pushMultiplier = isAttacking ? 0.56 : 0.42;
    const waveX = Math.sin(frameFloat * 0.9 + idx * 1.1) * 1.4;
    const waveY = Math.cos(frameFloat * 0.75 + idx * 1.7) * 1.8;

    const shiftedX = mirrorX + ballOffsetFromCenter * pushMultiplier + waveX;
    const shiftedY = lerp(mirrorY, ballY, 0.22) + waveY;

    return {
      number: idx + 1,
      x: Math.round(clampCoord(shiftedX, 8, 92) * 100) / 100,
      y: Math.round(clampCoord(shiftedY, 7, 93) * 100) / 100,
      isGoalkeeper: false,
    };
  });
}

/**
 * Interpola o frame exato da partida a partir de keyframes e cursor continuo frameFloat.
 */
export function interpolatePitchFrame(
  keyframes: ReadonlyArray<PitchKeyframe>,
  frameFloat: number,
): PitchFrame {
  if (keyframes.length === 0) {
    return {
      minute: 0,
      state: 'posseIntermediaria',
      attackSide: 'home',
      ballX: 50,
      ballY: 50,
      homeDots: computeTeamDots('home', 50, 50, 'home', 0),
      awayDots: computeTeamDots('away', 50, 50, 'home', 0),
      activeEvent: null,
    };
  }

  const maxIdx = keyframes.length - 1;
  const clamped = Math.max(0, Math.min(maxIdx, frameFloat));
  const idxA = Math.floor(clamped);
  const idxB = Math.min(maxIdx, idxA + 1);
  const t = clamped - idxA;

  const kA = keyframes[idxA]!;
  const kB = keyframes[idxB]!;

  const ballX = Math.round(lerp(kA.ballX, kB.ballX, t) * 100) / 100;
  const ballY = Math.round(lerp(kA.ballY, kB.ballY, t) * 100) / 100;
  const currentKeyframe = t < 0.5 ? kA : kB;

  return {
    minute: currentKeyframe.minute,
    state: currentKeyframe.state,
    attackSide: currentKeyframe.attackSide,
    ballX,
    ballY,
    homeDots: computeTeamDots('home', ballX, ballY, currentKeyframe.attackSide, clamped),
    awayDots: computeTeamDots('away', ballX, ballY, currentKeyframe.attackSide, clamped),
    activeEvent: currentKeyframe.event,
  };
}
