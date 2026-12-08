import { MAX_MARKOV_STEPS, MIN_TRANSITION_WEIGHT } from './constants.js';
import type { SeededRng } from './rng.js';
import type { MarkovState } from './schemas.js';

export interface PlayContext {
  agressividade: number;
  controle: number;
  pressaoAdversaria: number;
  qualidadeFinalizacao: number;
  foulWeightMultiplier?: number;
  counterAttackQualityBonus?: number;
}

export type TerminalMarkovState = 'gol' | 'defesaGoleiro' | 'finalizacaoFora' | 'desarme' | 'falta';

export type NonTerminalMarkovState =
  | 'posseIntermediaria'
  | 'posseOfensiva'
  | 'posseDefensiva'
  | 'finalizacao'
  | 'contraAtaque'
  | 'bolaParada'
  | 'escanteio';

export interface MarkovTransition {
  to: MarkovState;
  weight: number;
}

export interface PlayOutcome {
  terminalState: TerminalMarkovState;
  authorTeamId: string;
  opponentTeamId: string;
  xg?: number;
  inOffensiveZone?: boolean;
  stateSequence: MarkovState[];
}

const TERMINAL_STATES = new Set<MarkovState>([
  'gol',
  'defesaGoleiro',
  'finalizacaoFora',
  'desarme',
  'falta',
]);

type TransitionBuilder = (ctx: PlayContext) => MarkovTransition[];

const TRANSITION_TABLE: Record<NonTerminalMarkovState, TransitionBuilder> = {
  posseIntermediaria: (ctx) => {
    const foulMult = ctx.foulWeightMultiplier ?? 1;
    return [
      { to: 'posseIntermediaria', weight: 0.28 + ctx.controle * 0.3 },
      { to: 'posseOfensiva', weight: 0.5 + ctx.agressividade * 1.1 },
      { to: 'posseDefensiva', weight: 0.14 - ctx.agressividade * 0.2 },
      { to: 'desarme', weight: 0.03 + ctx.pressaoAdversaria * 0.3 },
      { to: 'falta', weight: 0.025 * foulMult },
    ];
  },
  posseDefensiva: (ctx) => {
    const foulMult = ctx.foulWeightMultiplier ?? 1;
    return [
      { to: 'posseIntermediaria', weight: 0.58 + ctx.controle * 0.4 },
      { to: 'posseDefensiva', weight: 0.22 },
      { to: 'desarme', weight: 0.03 + ctx.pressaoAdversaria * 0.33 },
      { to: 'falta', weight: 0.015 * foulMult },
    ];
  },
  posseOfensiva: (ctx) => {
    const foulMult = ctx.foulWeightMultiplier ?? 1;
    return [
      { to: 'finalizacao', weight: 0.54 + ctx.agressividade * 1.15 },
      { to: 'posseOfensiva', weight: 0.2 + ctx.controle * 0.2 },
      { to: 'posseIntermediaria', weight: 0.1 - ctx.agressividade * 0.15 },
      { to: 'desarme', weight: 0.03 + ctx.pressaoAdversaria * 0.34 },
      { to: 'falta', weight: 0.03 * foulMult },
    ];
  },
  contraAtaque: (ctx) => {
    const foulMult = ctx.foulWeightMultiplier ?? 1;
    return [
      { to: 'finalizacao', weight: 0.68 + ctx.agressividade * 0.8 },
      { to: 'posseOfensiva', weight: 0.12 },
      { to: 'desarme', weight: 0.14 + ctx.pressaoAdversaria * 0.25 },
      { to: 'falta', weight: 0.06 * foulMult },
    ];
  },
  bolaParada: (ctx) => [
    { to: 'finalizacao', weight: 0.68 + ctx.agressividade * 0.3 },
    { to: 'desarme', weight: 0.32 + ctx.pressaoAdversaria * 0.2 },
  ],
  escanteio: (ctx) => [
    { to: 'finalizacao', weight: 0.62 + ctx.agressividade * 0.25 },
    { to: 'desarme', weight: 0.38 + ctx.pressaoAdversaria * 0.2 },
  ],
  finalizacao: (ctx) => {
    const quality = ctx.qualidadeFinalizacao + (ctx.counterAttackQualityBonus ?? 0);
    return [
      { to: 'gol', weight: 0.02 + quality * 0.37 },
      { to: 'defesaGoleiro', weight: 0.56 - quality * 0.31 },
      { to: 'finalizacaoFora', weight: 0.42 },
    ];
  },
};

/**
 * Resolve as transicoes de um estado garantindo piso minimo positivo em todos os pesos.
 */
export function resolveTransitions(
  state: NonTerminalMarkovState,
  ctx: PlayContext,
): MarkovTransition[] {
  const raw = TRANSITION_TABLE[state](ctx);
  return raw.map(({ to, weight }) => ({
    to,
    weight: Math.max(MIN_TRANSITION_WEIGHT, weight),
  }));
}

/**
 * Calcula o xG exato de uma finalizacao como a probabilidade normalizada de gol no estado 'finalizacao'.
 */
export function computeShotXg(ctx: PlayContext): number {
  const quality = ctx.qualidadeFinalizacao + (ctx.counterAttackQualityBonus ?? 0);
  const wGoal = Math.max(MIN_TRANSITION_WEIGHT, 0.02 + quality * 0.37);
  const wSave = Math.max(MIN_TRANSITION_WEIGHT, 0.56 - quality * 0.31);
  const wWide = Math.max(MIN_TRANSITION_WEIGHT, 0.42);
  const total = wGoal + wSave + wWide;
  return total > 0 ? wGoal / total : 0;
}

export function isTerminalMarkovState(state: MarkovState): state is TerminalMarkovState {
  return TERMINAL_STATES.has(state);
}

function clamped(weight: number): number {
  return weight > MIN_TRANSITION_WEIGHT ? weight : MIN_TRANSITION_WEIGHT;
}

function stepMarkovStateFast(
  state: NonTerminalMarkovState,
  ctx: PlayContext,
  rng: SeededRng,
): MarkovState {
  const foulMult = ctx.foulWeightMultiplier ?? 1;
  switch (state) {
    case 'posseIntermediaria': {
      const w0 = clamped(0.28 + ctx.controle * 0.3);
      const w1 = clamped(0.5 + ctx.agressividade * 1.1);
      const w2 = clamped(0.14 - ctx.agressividade * 0.2);
      const w3 = clamped(0.03 + ctx.pressaoAdversaria * 0.3);
      const w4 = clamped(0.025 * foulMult);
      const r = rng.next() * (w0 + w1 + w2 + w3 + w4);
      if (r <= w0) return 'posseIntermediaria';
      if (r <= w0 + w1) return 'posseOfensiva';
      if (r <= w0 + w1 + w2) return 'posseDefensiva';
      if (r <= w0 + w1 + w2 + w3) return 'desarme';
      return 'falta';
    }
    case 'posseDefensiva': {
      const w0 = clamped(0.58 + ctx.controle * 0.4);
      const w1 = 0.22;
      const w2 = clamped(0.03 + ctx.pressaoAdversaria * 0.33);
      const w3 = clamped(0.015 * foulMult);
      const r = rng.next() * (w0 + w1 + w2 + w3);
      if (r <= w0) return 'posseIntermediaria';
      if (r <= w0 + w1) return 'posseDefensiva';
      if (r <= w0 + w1 + w2) return 'desarme';
      return 'falta';
    }
    case 'posseOfensiva': {
      const w0 = clamped(0.54 + ctx.agressividade * 1.15);
      const w1 = clamped(0.2 + ctx.controle * 0.2);
      const w2 = clamped(0.1 - ctx.agressividade * 0.15);
      const w3 = clamped(0.03 + ctx.pressaoAdversaria * 0.34);
      const w4 = clamped(0.03 * foulMult);
      const r = rng.next() * (w0 + w1 + w2 + w3 + w4);
      if (r <= w0) return 'finalizacao';
      if (r <= w0 + w1) return 'posseOfensiva';
      if (r <= w0 + w1 + w2) return 'posseIntermediaria';
      if (r <= w0 + w1 + w2 + w3) return 'desarme';
      return 'falta';
    }
    case 'contraAtaque': {
      const w0 = clamped(0.68 + ctx.agressividade * 0.8);
      const w1 = 0.12;
      const w2 = clamped(0.14 + ctx.pressaoAdversaria * 0.25);
      const w3 = clamped(0.06 * foulMult);
      const r = rng.next() * (w0 + w1 + w2 + w3);
      if (r <= w0) return 'finalizacao';
      if (r <= w0 + w1) return 'posseOfensiva';
      if (r <= w0 + w1 + w2) return 'desarme';
      return 'falta';
    }
    case 'bolaParada': {
      const w0 = clamped(0.68 + ctx.agressividade * 0.3);
      const w1 = clamped(0.32 + ctx.pressaoAdversaria * 0.2);
      return rng.next() * (w0 + w1) <= w0 ? 'finalizacao' : 'desarme';
    }
    case 'escanteio': {
      const w0 = clamped(0.62 + ctx.agressividade * 0.25);
      const w1 = clamped(0.38 + ctx.pressaoAdversaria * 0.2);
      return rng.next() * (w0 + w1) <= w0 ? 'finalizacao' : 'desarme';
    }
    case 'finalizacao': {
      const quality = ctx.qualidadeFinalizacao + (ctx.counterAttackQualityBonus ?? 0);
      const w0 = clamped(0.02 + quality * 0.37);
      const w1 = clamped(0.56 - quality * 0.31);
      const w2 = 0.42;
      const r = rng.next() * (w0 + w1 + w2);
      if (r <= w0) return 'gol';
      if (r <= w0 + w1) return 'defesaGoleiro';
      return 'finalizacaoFora';
    }
  }
}

/**
 * Simula um lance completo via Cadeia de Markov com limite de passos contra ciclos.
 */
export function simulatePlay(
  ctx: PlayContext,
  attackerTeamId: string,
  defenderTeamId: string,
  rng: SeededRng,
  recordSequence: boolean,
  initialState: NonTerminalMarkovState = 'posseIntermediaria',
): PlayOutcome {
  let current: MarkovState = initialState;
  const stateSequence: MarkovState[] = recordSequence ? [current] : [];
  let reachedShot = initialState === 'finalizacao';
  let lastZoneOffensive =
    initialState === 'contraAtaque' || initialState === 'bolaParada' || initialState === 'escanteio';

  for (let step = 0; step < MAX_MARKOV_STEPS; step++) {
    if (isTerminalMarkovState(current)) {
      const defenderIsAuthor =
        current === 'desarme' || current === 'defesaGoleiro' || current === 'falta';
      return {
        terminalState: current,
        authorTeamId: defenderIsAuthor ? defenderTeamId : attackerTeamId,
        opponentTeamId: defenderIsAuthor ? attackerTeamId : defenderTeamId,
        xg: reachedShot ? computeShotXg(ctx) : undefined,
        inOffensiveZone: current === 'falta' ? lastZoneOffensive : undefined,
        stateSequence,
      };
    }

    if (current === 'finalizacao') {
      reachedShot = true;
    } else if (current === 'posseOfensiva' || current === 'contraAtaque') {
      lastZoneOffensive = true;
    } else if (current === 'posseDefensiva') {
      lastZoneOffensive = false;
    }

    const nextState = stepMarkovStateFast(current as NonTerminalMarkovState, ctx, rng);

    current = nextState;
    if (recordSequence) {
      stateSequence.push(nextState);
    }
  }

  if (isTerminalMarkovState(current)) {
    const defenderIsAuthor =
      current === 'desarme' || current === 'defesaGoleiro' || current === 'falta';
    return {
      terminalState: current,
      authorTeamId: defenderIsAuthor ? defenderTeamId : attackerTeamId,
      opponentTeamId: defenderIsAuthor ? attackerTeamId : defenderTeamId,
      xg: reachedShot ? computeShotXg(ctx) : undefined,
      inOffensiveZone: current === 'falta' ? lastZoneOffensive : undefined,
      stateSequence,
    };
  }

  return {
    terminalState: 'desarme',
    authorTeamId: defenderTeamId,
    opponentTeamId: attackerTeamId,
    stateSequence,
  };
}
