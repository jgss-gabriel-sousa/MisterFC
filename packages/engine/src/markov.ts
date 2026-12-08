import { MAX_MARKOV_STEPS, MIN_TRANSITION_WEIGHT } from './constants.js';
import type { SeededRng } from './rng.js';
import type { MarkovState } from './schemas.js';

export interface PlayContext {
  agressividade: number;
  controle: number;
  pressaoAdversaria: number;
  qualidadeFinalizacao: number;
}

export type TerminalMarkovState = 'gol' | 'defesaGoleiro' | 'finalizacaoFora' | 'desarme';

export type NonTerminalMarkovState =
  | 'posseIntermediaria'
  | 'posseOfensiva'
  | 'posseDefensiva'
  | 'finalizacao';

export interface MarkovTransition {
  to: MarkovState;
  weight: number;
}

export interface PlayOutcome {
  terminalState: TerminalMarkovState;
  authorTeamId: string;
  opponentTeamId: string;
  xg?: number;
  stateSequence: MarkovState[];
}

const TERMINAL_STATES = new Set<MarkovState>([
  'gol',
  'defesaGoleiro',
  'finalizacaoFora',
  'desarme',
]);

type TransitionBuilder = (ctx: PlayContext) => MarkovTransition[];

const TRANSITION_TABLE: Record<NonTerminalMarkovState, TransitionBuilder> = {
  posseIntermediaria: (ctx) => [
    { to: 'posseIntermediaria', weight: 0.28 + ctx.controle * 0.3 },
    { to: 'posseOfensiva', weight: 0.5 + ctx.agressividade * 1.1 },
    { to: 'posseDefensiva', weight: 0.14 - ctx.agressividade * 0.2 },
    { to: 'desarme', weight: 0.03 + ctx.pressaoAdversaria * 0.32 },
  ],
  posseDefensiva: (ctx) => [
    { to: 'posseIntermediaria', weight: 0.58 + ctx.controle * 0.4 },
    { to: 'posseDefensiva', weight: 0.22 },
    { to: 'desarme', weight: 0.03 + ctx.pressaoAdversaria * 0.35 },
  ],
  posseOfensiva: (ctx) => [
    { to: 'finalizacao', weight: 0.54 + ctx.agressividade * 1.15 },
    { to: 'posseOfensiva', weight: 0.2 + ctx.controle * 0.2 },
    { to: 'posseIntermediaria', weight: 0.1 - ctx.agressividade * 0.15 },
    { to: 'desarme', weight: 0.03 + ctx.pressaoAdversaria * 0.36 },
  ],
  finalizacao: (ctx) => [
    { to: 'gol', weight: 0.02 + ctx.qualidadeFinalizacao * 0.4 },
    { to: 'defesaGoleiro', weight: 0.56 - ctx.qualidadeFinalizacao * 0.34 },
    { to: 'finalizacaoFora', weight: 0.42 },
  ],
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
  const transitions = resolveTransitions('finalizacao', ctx);
  let total = 0;
  let goalWeight = 0;

  for (const t of transitions) {
    total += t.weight;
    if (t.to === 'gol') {
      goalWeight = t.weight;
    }
  }

  return total > 0 ? goalWeight / total : 0;
}

export function isTerminalMarkovState(state: MarkovState): state is TerminalMarkovState {
  return TERMINAL_STATES.has(state);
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
): PlayOutcome {
  let current: MarkovState = 'posseIntermediaria';
  const stateSequence: MarkovState[] = recordSequence ? [current] : [];
  let reachedShot = false;

  for (let step = 0; step < MAX_MARKOV_STEPS; step++) {
    if (isTerminalMarkovState(current)) {
      const defenderIsAuthor = current === 'desarme' || current === 'defesaGoleiro';
      return {
        terminalState: current,
        authorTeamId: defenderIsAuthor ? defenderTeamId : attackerTeamId,
        opponentTeamId: defenderIsAuthor ? attackerTeamId : defenderTeamId,
        xg: reachedShot ? computeShotXg(ctx) : undefined,
        stateSequence,
      };
    }

    if (current === 'finalizacao') {
      reachedShot = true;
    }

    const transitions = resolveTransitions(current as NonTerminalMarkovState, ctx);
    const nextState = rng.pickWeighted(
      transitions.map((t) => ({ item: t.to, weight: t.weight })),
    );

    current = nextState;
    if (recordSequence) {
      stateSequence.push(nextState);
    }
  }

  if (isTerminalMarkovState(current)) {
    const defenderIsAuthor = current === 'desarme' || current === 'defesaGoleiro';
    return {
      terminalState: current,
      authorTeamId: defenderIsAuthor ? defenderTeamId : attackerTeamId,
      opponentTeamId: defenderIsAuthor ? attackerTeamId : defenderTeamId,
      xg: reachedShot ? computeShotXg(ctx) : undefined,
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
