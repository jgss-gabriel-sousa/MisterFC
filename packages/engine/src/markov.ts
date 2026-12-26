import {
  CATCH_AFTER_SAVE_CHANCE,
  CORNER_AFTER_SAVE_CHANCE,
  MAX_MARKOV_STEPS,
  MIN_PENALTY_WEIGHT,
  MIN_TRANSITION_WEIGHT,
  REBOUND_AFTER_SAVE_CHANCE,
} from './constants.js';
import type { SeededRng } from './rng.js';
import type { MarkovState } from './schemas.js';

export interface PlayContext {
  deltaAtk: number;
  deltaCtrl: number;
  deltaFin: number;
  qualidadeMedia: number;
  offensiveBonus?: number;
  counterAttackBonus?: number;
  counterAttackQualityBonus?: number;
  afterDefensiveTackle?: boolean;
  foulWeightMultiplier?: number;
  penaltyChanceMultiplier?: number;
  penaltyDelta?: number;
}

export type FieldZoneState =
  | 'posseDefensiva'
  | 'posseIntermediaria'
  | 'posseOfensiva'
  | 'bolaParada';

export type NonTerminalMarkovState =
  | FieldZoneState
  | 'escanteio'
  | 'contraAtaque'
  | 'penalti'
  | 'finalizacao';

export type RestartMarkovState = 'gol' | 'defesaGoleiro' | 'finalizacaoFora';

export type ClosedLoopState = NonTerminalMarkovState | RestartMarkovState;

export type TerminalMarkovState = 'gol' | 'defesaGoleiro' | 'finalizacaoFora' | 'desarme' | 'falta';

export type MarkovTransitionEvent =
  | 'manutencao'
  | 'avanco'
  | 'recuo'
  | 'desarme'
  | 'falta'
  | 'contra_ataque'
  | 'chute'
  | 'sobra'
  | 'penalti'
  | 'gol'
  | 'defesa_goleiro'
  | 'chute_fora'
  | 'saida_centro'
  | 'tiro_de_meta'
  | 'encaixe'
  | 'escanteio'
  | 'rebote';

export interface MarkovTransition {
  to: MarkovState;
  event: MarkovTransitionEvent;
  flipPossession: boolean;
  weight: number;
}

export type PlaySubEventType =
  | 'contraAtaque'
  | 'falta'
  | 'sobra'
  | 'penalti'
  | 'desarme'
  | 'gol'
  | 'defesaGoleiro'
  | 'finalizacaoFora'
  | 'rebote'
  | 'encaixe'
  | 'escanteio';

export interface PlaySubEvent {
  type: PlaySubEventType;
  authorSide: 'attacker' | 'defender';
  xg?: number;
  inOffensiveZone?: boolean;
  isPenalty?: boolean;
  stateSequence: MarkovState[];
}

export interface PlayOutcome {
  terminalState: TerminalMarkovState;
  authorTeamId: string;
  opponentTeamId: string;
  xg?: number;
  inOffensiveZone?: boolean;
  stateSequence: MarkovState[];
  nextZone: FieldZoneState;
  flipPossession: boolean;
  afterDefensiveTackle: boolean;
  goals: number;
  shots: number;
  shotsOnTarget: number;
  saves: number;
  tackles: number;
  fouls: number;
  penalties: number;
  rebounds: number;
  totalXg: number;
  subEvents: PlaySubEvent[];
}

export interface FastPlayResult {
  nextZone: FieldZoneState;
  flipPossession: boolean;
  afterDefensiveTackle: boolean;
  goals: number;
  shots: number;
  shotsOnTarget: number;
  saves: number;
  tackles: number;
  fouls: number;
  penalties: number;
  rebounds: number;
  totalXg: number;
}

export function createFastPlayResult(): FastPlayResult {
  return {
    nextZone: 'posseIntermediaria',
    flipPossession: false,
    afterDefensiveTackle: false,
    goals: 0,
    shots: 0,
    shotsOnTarget: 0,
    saves: 0,
    tackles: 0,
    fouls: 0,
    penalties: 0,
    rebounds: 0,
    totalXg: 0,
  };
}

function clampFinite(value: number | undefined, min: number, max: number, fallback = 0): number {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return value < min ? min : value > max ? max : value;
}

/**
 * Espelha a zona de campo quando ha inversao de posse sem transicao explicita.
 */
export function mirrorZone(state: MarkovState): FieldZoneState {
  if (state === 'posseDefensiva') {
    return 'posseOfensiva';
  }
  if (
    state === 'posseOfensiva' ||
    state === 'bolaParada' ||
    state === 'escanteio' ||
    state === 'penalti' ||
    state === 'contraAtaque'
  ) {
    return 'posseDefensiva';
  }
  return 'posseIntermediaria';
}

function computeFinishingGoalProb(ctx: PlayContext, fromCounterAttack: boolean): number {
  const deltaFin = clampFinite(ctx.deltaFin, -1, 1);
  const qualMedia = clampFinite(ctx.qualidadeMedia, -1, 1);
  const counterQual = fromCounterAttack ? clampFinite(ctx.counterAttackQualityBonus, 0, 0.25) : 0;
  return clampFinite(0.095 + 0.14 * deltaFin + 0.015 * qualMedia + counterQual * 0.45, 0.04, 0.28);
}

function computeFinishingSaveProb(ctx: PlayContext): number {
  const deltaFin = clampFinite(ctx.deltaFin, -1, 1);
  return clampFinite(0.28 - 0.08 * deltaFin, 0.15, 0.42);
}

function computePenaltyGoalProb(ctx: PlayContext): number {
  const penDelta = clampFinite(ctx.penaltyDelta ?? ctx.deltaFin, -1, 1);
  return clampFinite(0.76 + 0.12 * penDelta, 0.62, 0.88);
}

function computePenaltySaveProb(ctx: PlayContext): number {
  const penDelta = clampFinite(ctx.penaltyDelta ?? ctx.deltaFin, -1, 1);
  return clampFinite(0.16 - 0.08 * penDelta, 0.07, 0.26);
}

/**
 * Calcula o xG exato de uma finalizacao como a probabilidade normalizada de gol em 'finalizacao'.
 */
export function computeShotXg(ctx: PlayContext, fromCounterAttack = false): number {
  return computeFinishingGoalProb(ctx, fromCounterAttack);
}

/**
 * Calcula o xG exato de uma cobranca de penalti no tempo normal.
 */
export function computePenaltyXg(ctx: PlayContext): number {
  return computePenaltyGoalProb(ctx);
}

/**
 * Resolve as transicoes normalizadas (soma = 1.0) de um estado com clamps bilaterais
 * estritamente positivos e estado residual positivo em todos os extremos.
 */
export function resolveTransitions(state: ClosedLoopState, ctx: PlayContext): MarkovTransition[] {
  const deltaAtk = clampFinite(ctx.deltaAtk, -1, 1);
  const deltaCtrl = clampFinite(ctx.deltaCtrl, -1, 1);
  const bonusOfe = clampFinite(ctx.offensiveBonus, -0.15, 0.15);
  const counterBonus = clampFinite(ctx.counterAttackBonus, 0, 0.35);
  const foulMult = clampFinite(ctx.foulWeightMultiplier, 0.4, 2.5, 1);
  const penMult = clampFinite(ctx.penaltyChanceMultiplier, 0.2, 3.0, 1);
  const afterDefTackle = Boolean(ctx.afterDefensiveTackle);

  switch (state) {
    case 'posseIntermediaria': {
      const po = clampFinite(0.32 + 0.16 * deltaAtk + bonusOfe, 0.18, 0.48);
      const pd = clampFinite(0.11 - 0.05 * deltaAtk - bonusOfe * 0.5, 0.05, 0.2);
      const des = clampFinite(0.14 - 0.1 * deltaCtrl, 0.07, 0.24);
      const falta = clampFinite(0.022 * foulMult, MIN_TRANSITION_WEIGHT, 0.05);
      const pi = 1 - po - pd - des - falta;
      return [
        { to: 'posseIntermediaria', event: 'manutencao', flipPossession: false, weight: pi },
        { to: 'posseOfensiva', event: 'avanco', flipPossession: false, weight: po },
        { to: 'posseDefensiva', event: 'recuo', flipPossession: false, weight: pd },
        { to: 'posseIntermediaria', event: 'desarme', flipPossession: true, weight: des },
        { to: 'bolaParada', event: 'falta', flipPossession: false, weight: falta },
      ];
    }

    case 'posseOfensiva': {
      const fin = clampFinite(0.34 + 0.16 * deltaAtk + bonusOfe, 0.2, 0.45);
      const pi = clampFinite(0.1 - 0.04 * deltaAtk - bonusOfe * 0.4, 0.05, 0.14);
      const des = clampFinite(0.24 - 0.12 * deltaCtrl, 0.14, 0.33);
      const falta = clampFinite(0.022 * foulMult, MIN_TRANSITION_WEIGHT, 0.045);
      const pen = clampFinite(0.0045 * penMult, MIN_PENALTY_WEIGHT, 0.015);
      const po = 1 - fin - pi - des - falta - pen;
      return [
        { to: 'finalizacao', event: 'chute', flipPossession: false, weight: fin },
        { to: 'posseOfensiva', event: 'manutencao', flipPossession: false, weight: po },
        { to: 'posseIntermediaria', event: 'recuo', flipPossession: false, weight: pi },
        { to: 'posseDefensiva', event: 'desarme', flipPossession: true, weight: des },
        { to: 'bolaParada', event: 'falta', flipPossession: false, weight: falta },
        { to: 'penalti', event: 'penalti', flipPossession: false, weight: pen },
      ];
    }

    case 'posseDefensiva': {
      const pi = clampFinite(0.46 + 0.12 * deltaCtrl, 0.3, 0.6);
      const ca = clampFinite(
        0.06 +
          0.04 * deltaAtk +
          bonusOfe * 0.5 +
          (afterDefTackle ? 0.05 : 0) +
          counterBonus * 0.45,
        0.03,
        0.22,
      );
      const des = clampFinite(0.06 - 0.06 * deltaCtrl, 0.03, 0.13);
      const pd = 1 - pi - ca - des;
      return [
        { to: 'posseIntermediaria', event: 'avanco', flipPossession: false, weight: pi },
        { to: 'contraAtaque', event: 'contra_ataque', flipPossession: false, weight: ca },
        { to: 'posseDefensiva', event: 'manutencao', flipPossession: false, weight: pd },
        { to: 'posseOfensiva', event: 'desarme', flipPossession: true, weight: des },
      ];
    }

    case 'contraAtaque': {
      const fin = clampFinite(
        0.56 + 0.14 * deltaAtk + bonusOfe + counterBonus * 0.25,
        0.35,
        0.72,
      );
      const po = 0.1;
      const falta = clampFinite(0.04 * foulMult, 0.015, 0.08);
      const des = 1 - fin - po - falta;
      return [
        { to: 'finalizacao', event: 'chute', flipPossession: false, weight: fin },
        { to: 'posseOfensiva', event: 'avanco', flipPossession: false, weight: po },
        { to: 'bolaParada', event: 'falta', flipPossession: false, weight: falta },
        { to: 'posseDefensiva', event: 'desarme', flipPossession: true, weight: des },
      ];
    }

    case 'bolaParada': {
      const fin = clampFinite(0.45 + 0.15 * deltaAtk, 0.3, 0.65);
      const po = 0.2;
      const corte = 1 - fin - po;
      return [
        { to: 'finalizacao', event: 'chute', flipPossession: false, weight: fin },
        { to: 'posseOfensiva', event: 'sobra', flipPossession: false, weight: po },
        { to: 'posseDefensiva', event: 'desarme', flipPossession: true, weight: corte },
      ];
    }

    case 'escanteio': {
      const fin = clampFinite(0.42 + 0.15 * deltaAtk, 0.28, 0.62);
      const po = 0.2;
      const corte = 1 - fin - po;
      return [
        { to: 'finalizacao', event: 'chute', flipPossession: false, weight: fin },
        { to: 'posseOfensiva', event: 'sobra', flipPossession: false, weight: po },
        { to: 'posseDefensiva', event: 'desarme', flipPossession: true, weight: corte },
      ];
    }

    case 'penalti': {
      const pGol = computePenaltyGoalProb(ctx);
      const pDef = computePenaltySaveProb(ctx);
      const pFora = 1 - pGol - pDef;
      return [
        { to: 'gol', event: 'gol', flipPossession: false, weight: pGol },
        { to: 'defesaGoleiro', event: 'defesa_goleiro', flipPossession: false, weight: pDef },
        { to: 'finalizacaoFora', event: 'chute_fora', flipPossession: false, weight: pFora },
      ];
    }

    case 'finalizacao': {
      const pGol = computeFinishingGoalProb(ctx, false);
      const pDef = computeFinishingSaveProb(ctx);
      const pFora = 1 - pGol - pDef;
      return [
        { to: 'gol', event: 'gol', flipPossession: false, weight: pGol },
        { to: 'defesaGoleiro', event: 'defesa_goleiro', flipPossession: false, weight: pDef },
        { to: 'finalizacaoFora', event: 'chute_fora', flipPossession: false, weight: pFora },
      ];
    }

    case 'gol':
      return [
        { to: 'posseIntermediaria', event: 'saida_centro', flipPossession: true, weight: 1.0 },
      ];

    case 'finalizacaoFora':
      return [
        { to: 'posseDefensiva', event: 'tiro_de_meta', flipPossession: true, weight: 1.0 },
      ];

    case 'defesaGoleiro':
      return [
        {
          to: 'posseDefensiva',
          event: 'encaixe',
          flipPossession: true,
          weight: CATCH_AFTER_SAVE_CHANCE,
        },
        {
          to: 'bolaParada',
          event: 'escanteio',
          flipPossession: false,
          weight: CORNER_AFTER_SAVE_CHANCE,
        },
        {
          to: 'finalizacao',
          event: 'rebote',
          flipPossession: false,
          weight: REBOUND_AFTER_SAVE_CHANCE,
        },
      ];
  }
}

const TERMINAL_STATES = new Set<MarkovState>([
  'gol',
  'defesaGoleiro',
  'finalizacaoFora',
  'desarme',
  'falta',
]);

export function isTerminalMarkovState(state: MarkovState): state is TerminalMarkovState {
  return TERMINAL_STATES.has(state);
}

/**
 * Executa um lance na cadeia de Markov de ciclo fechado sem alocacoes (caminho Fast Sim).
 * Mantem ordem de sorteio e formulas matematicamente identicas a simulatePlay.
 */
export function simulatePlayFast(
  ctx: PlayContext,
  rng: SeededRng,
  initialState: NonTerminalMarkovState,
  out: FastPlayResult,
): void {
  const deltaAtk = clampFinite(ctx.deltaAtk, -1, 1);
  const deltaCtrl = clampFinite(ctx.deltaCtrl, -1, 1);
  const bonusOfe = clampFinite(ctx.offensiveBonus, -0.15, 0.15);
  const counterBonus = clampFinite(ctx.counterAttackBonus, 0, 0.35);
  const foulMult = clampFinite(ctx.foulWeightMultiplier, 0.4, 2.5, 1);
  const penMult = clampFinite(ctx.penaltyChanceMultiplier, 0.2, 3.0, 1);
  const afterDefTackle = Boolean(ctx.afterDefensiveTackle);

  out.nextZone = initialState === 'posseDefensiva' || initialState === 'posseOfensiva' || initialState === 'bolaParada' ? initialState : 'posseIntermediaria';
  out.flipPossession = false;
  out.afterDefensiveTackle = false;
  out.goals = 0;
  out.shots = 0;
  out.shotsOnTarget = 0;
  out.saves = 0;
  out.tackles = 0;
  out.fouls = 0;
  out.penalties = 0;
  out.rebounds = 0;
  out.totalXg = 0;

  let current: NonTerminalMarkovState = initialState;
  let fromCounterAttack = initialState === 'contraAtaque';
  let isPenaltyShot = initialState === 'penalti';

  for (let step = 0; step < MAX_MARKOV_STEPS; step++) {
    const r = rng.next();

    if (current === 'posseIntermediaria') {
      const po = clampFinite(0.32 + 0.16 * deltaAtk + bonusOfe, 0.18, 0.48);
      const pd = clampFinite(0.11 - 0.05 * deltaAtk - bonusOfe * 0.5, 0.05, 0.2);
      const des = clampFinite(0.14 - 0.1 * deltaCtrl, 0.07, 0.24);
      const falta = clampFinite(0.022 * foulMult, MIN_TRANSITION_WEIGHT, 0.05);
      const pi = 1 - po - pd - des - falta;

      if (r <= pi) {
        current = 'posseIntermediaria';
      } else if (r <= pi + po) {
        current = 'posseOfensiva';
      } else if (r <= pi + po + pd) {
        current = 'posseDefensiva';
      } else if (r <= pi + po + pd + des) {
        out.tackles++;
        out.nextZone = 'posseIntermediaria';
        out.flipPossession = true;
        out.afterDefensiveTackle = false;
        return;
      } else {
        out.fouls++;
        current = 'bolaParada';
      }
      continue;
    }

    if (current === 'posseOfensiva') {
      const fin = clampFinite(0.34 + 0.16 * deltaAtk + bonusOfe, 0.2, 0.45);
      const pi = clampFinite(0.1 - 0.04 * deltaAtk - bonusOfe * 0.4, 0.05, 0.14);
      const des = clampFinite(0.24 - 0.12 * deltaCtrl, 0.14, 0.33);
      const falta = clampFinite(0.022 * foulMult, MIN_TRANSITION_WEIGHT, 0.045);
      const pen = clampFinite(0.0045 * penMult, MIN_PENALTY_WEIGHT, 0.015);
      const po = 1 - fin - pi - des - falta - pen;

      if (r <= fin) {
        isPenaltyShot = false;
        current = 'finalizacao';
      } else if (r <= fin + po) {
        current = 'posseOfensiva';
      } else if (r <= fin + po + pi) {
        current = 'posseIntermediaria';
      } else if (r <= fin + po + pi + des) {
        out.tackles++;
        out.nextZone = 'posseDefensiva';
        out.flipPossession = true;
        out.afterDefensiveTackle = true;
        return;
      } else if (r <= fin + po + pi + des + falta) {
        out.fouls++;
        current = 'bolaParada';
      } else {
        out.penalties++;
        isPenaltyShot = true;
        fromCounterAttack = false;
        current = 'penalti';
      }
      continue;
    }

    if (current === 'posseDefensiva') {
      const pi = clampFinite(0.46 + 0.12 * deltaCtrl, 0.3, 0.6);
      const ca = clampFinite(
        0.06 +
          0.04 * deltaAtk +
          bonusOfe * 0.5 +
          (afterDefTackle ? 0.05 : 0) +
          counterBonus * 0.45,
        0.03,
        0.22,
      );
      const des = clampFinite(0.06 - 0.06 * deltaCtrl, 0.03, 0.13);

      if (r <= pi) {
        current = 'posseIntermediaria';
      } else if (r <= pi + ca) {
        fromCounterAttack = true;
        current = 'contraAtaque';
      } else if (r <= pi + ca + des) {
        out.tackles++;
        out.nextZone = 'posseOfensiva';
        out.flipPossession = true;
        out.afterDefensiveTackle = false;
        return;
      } else {
        current = 'posseDefensiva';
      }
      continue;
    }

    if (current === 'contraAtaque') {
      const fin = clampFinite(
        0.56 + 0.14 * deltaAtk + bonusOfe + counterBonus * 0.25,
        0.35,
        0.72,
      );
      const po = 0.1;
      const falta = clampFinite(0.04 * foulMult, 0.015, 0.08);

      if (r <= fin) {
        isPenaltyShot = false;
        current = 'finalizacao';
      } else if (r <= fin + po) {
        fromCounterAttack = false;
        current = 'posseOfensiva';
      } else if (r <= fin + po + falta) {
        out.fouls++;
        fromCounterAttack = false;
        current = 'bolaParada';
      } else {
        out.tackles++;
        out.nextZone = 'posseDefensiva';
        out.flipPossession = true;
        out.afterDefensiveTackle = true;
        return;
      }
      continue;
    }

    if (current === 'bolaParada' || current === 'escanteio') {
      const fin =
        current === 'bolaParada'
          ? clampFinite(0.45 + 0.15 * deltaAtk, 0.3, 0.65)
          : clampFinite(0.42 + 0.15 * deltaAtk, 0.28, 0.62);
      const po = 0.2;

      if (r <= fin) {
        isPenaltyShot = false;
        fromCounterAttack = false;
        current = 'finalizacao';
      } else if (r <= fin + po) {
        fromCounterAttack = false;
        current = 'posseOfensiva';
      } else {
        out.tackles++;
        out.nextZone = 'posseDefensiva';
        out.flipPossession = true;
        out.afterDefensiveTackle = true;
        return;
      }
      continue;
    }

    // 'finalizacao' ou 'penalti'
    const isPen = current === 'penalti' || isPenaltyShot;
    const pGol = isPen
      ? computePenaltyGoalProb(ctx)
      : computeFinishingGoalProb(ctx, fromCounterAttack);
    const pDef = isPen ? computePenaltySaveProb(ctx) : computeFinishingSaveProb(ctx);

    out.shots++;
    out.totalXg += pGol;

    if (r <= pGol) {
      out.goals++;
      out.shotsOnTarget++;
      out.nextZone = 'posseIntermediaria';
      out.flipPossession = true;
      out.afterDefensiveTackle = false;
      return;
    }

    if (r <= pGol + pDef) {
      out.shotsOnTarget++;
      out.saves++;
      const rPost = rng.next();
      if (rPost < CATCH_AFTER_SAVE_CHANCE) {
        out.nextZone = 'posseDefensiva';
        out.flipPossession = true;
        out.afterDefensiveTackle = false;
        return;
      }
      if (rPost < CATCH_AFTER_SAVE_CHANCE + CORNER_AFTER_SAVE_CHANCE) {
        out.nextZone = 'bolaParada';
        out.flipPossession = false;
        out.afterDefensiveTackle = false;
        return;
      }
      out.rebounds++;
      isPenaltyShot = false;
      fromCounterAttack = false;
      current = 'finalizacao';
      continue;
    }

    out.nextZone = 'posseDefensiva';
    out.flipPossession = true;
    out.afterDefensiveTackle = false;
    return;
  }

  // Protecao contra ciclos: encerra limpo em desarme espelhando a zona atual
  const fallbackZone = mirrorZone(current);
  out.tackles++;
  out.nextZone = fallbackZone;
  out.flipPossession = true;
  out.afterDefensiveTackle = fallbackZone === 'posseDefensiva';
}

/**
 * Simula um lance completo na Cadeia de Markov de ciclo fechado com registro opcional
 * de sequencia de estados e sub-eventos estruturados para mode: 'full'.
 */
export function simulatePlay(
  ctx: PlayContext,
  attackerTeamId: string,
  defenderTeamId: string,
  rng: SeededRng,
  recordSequence: boolean,
  initialState: NonTerminalMarkovState = 'posseIntermediaria',
): PlayOutcome {
  if (!recordSequence) {
    const fast = createFastPlayResult();
    simulatePlayFast(ctx, rng, initialState, fast);
    const terminalState: TerminalMarkovState =
      fast.goals > 0
        ? 'gol'
        : fast.saves > 0
          ? 'defesaGoleiro'
          : fast.shots > 0
            ? 'finalizacaoFora'
            : fast.tackles > 0
              ? 'desarme'
              : 'falta';
    const defenderIsAuthor =
      terminalState === 'desarme' || terminalState === 'defesaGoleiro' || terminalState === 'falta';
    return {
      terminalState,
      authorTeamId: defenderIsAuthor ? defenderTeamId : attackerTeamId,
      opponentTeamId: defenderIsAuthor ? attackerTeamId : defenderTeamId,
      xg: fast.shots > 0 ? fast.totalXg : undefined,
      stateSequence: [],
      nextZone: fast.nextZone,
      flipPossession: fast.flipPossession,
      afterDefensiveTackle: fast.afterDefensiveTackle,
      goals: fast.goals,
      shots: fast.shots,
      shotsOnTarget: fast.shotsOnTarget,
      saves: fast.saves,
      tackles: fast.tackles,
      fouls: fast.fouls,
      penalties: fast.penalties,
      rebounds: fast.rebounds,
      totalXg: fast.totalXg,
      subEvents: [],
    };
  }

  const deltaAtk = clampFinite(ctx.deltaAtk, -1, 1);
  const deltaCtrl = clampFinite(ctx.deltaCtrl, -1, 1);
  const bonusOfe = clampFinite(ctx.offensiveBonus, -0.15, 0.15);
  const counterBonus = clampFinite(ctx.counterAttackBonus, 0, 0.35);
  const foulMult = clampFinite(ctx.foulWeightMultiplier, 0.4, 2.5, 1);
  const penMult = clampFinite(ctx.penaltyChanceMultiplier, 0.2, 3.0, 1);
  const afterDefTackle = Boolean(ctx.afterDefensiveTackle);

  const stateSequence: MarkovState[] = [initialState];
  const subEvents: PlaySubEvent[] = [];

  let current: NonTerminalMarkovState = initialState;
  let fromCounterAttack = initialState === 'contraAtaque';
  let isPenaltyShot = initialState === 'penalti';
  let goals = 0;
  let shots = 0;
  let shotsOnTarget = 0;
  let saves = 0;
  let tackles = 0;
  let fouls = 0;
  let penalties = 0;
  let rebounds = 0;
  let totalXg = 0;
  let lastShotXg: number | undefined;
  let lastFoulOffensive = false;

  const pushState = (next: MarkovState) => {
    stateSequence.push(next);
  };

  for (let step = 0; step < MAX_MARKOV_STEPS; step++) {
    const r = rng.next();

    if (current === 'posseIntermediaria') {
      const po = clampFinite(0.32 + 0.16 * deltaAtk + bonusOfe, 0.18, 0.48);
      const pd = clampFinite(0.11 - 0.05 * deltaAtk - bonusOfe * 0.5, 0.05, 0.2);
      const des = clampFinite(0.14 - 0.1 * deltaCtrl, 0.07, 0.24);
      const falta = clampFinite(0.022 * foulMult, MIN_TRANSITION_WEIGHT, 0.05);
      const pi = 1 - po - pd - des - falta;

      if (r <= pi) {
        current = 'posseIntermediaria';
        pushState(current);
      } else if (r <= pi + po) {
        current = 'posseOfensiva';
        pushState(current);
      } else if (r <= pi + po + pd) {
        current = 'posseDefensiva';
        pushState(current);
      } else if (r <= pi + po + pd + des) {
        tackles++;
        pushState('desarme');
        pushState('posseIntermediaria');
        subEvents.push({
          type: 'desarme',
          authorSide: 'defender',
          stateSequence: [...stateSequence],
        });
        return {
          terminalState: 'desarme',
          authorTeamId: defenderTeamId,
          opponentTeamId: attackerTeamId,
          stateSequence,
          nextZone: 'posseIntermediaria',
          flipPossession: true,
          afterDefensiveTackle: false,
          goals,
          shots,
          shotsOnTarget,
          saves,
          tackles,
          fouls,
          penalties,
          rebounds,
          totalXg,
          subEvents,
        };
      } else {
        fouls++;
        lastFoulOffensive = false;
        pushState('falta');
        pushState('bolaParada');
        subEvents.push({
          type: 'falta',
          authorSide: 'defender',
          inOffensiveZone: false,
          stateSequence: [...stateSequence],
        });
        current = 'bolaParada';
      }
      continue;
    }

    if (current === 'posseOfensiva') {
      const fin = clampFinite(0.34 + 0.16 * deltaAtk + bonusOfe, 0.2, 0.45);
      const pi = clampFinite(0.1 - 0.04 * deltaAtk - bonusOfe * 0.4, 0.05, 0.14);
      const des = clampFinite(0.24 - 0.12 * deltaCtrl, 0.14, 0.33);
      const falta = clampFinite(0.022 * foulMult, MIN_TRANSITION_WEIGHT, 0.045);
      const pen = clampFinite(0.0045 * penMult, MIN_PENALTY_WEIGHT, 0.015);
      const po = 1 - fin - pi - des - falta - pen;

      if (r <= fin) {
        isPenaltyShot = false;
        current = 'finalizacao';
        pushState(current);
      } else if (r <= fin + po) {
        current = 'posseOfensiva';
        pushState(current);
      } else if (r <= fin + po + pi) {
        current = 'posseIntermediaria';
        pushState(current);
      } else if (r <= fin + po + pi + des) {
        tackles++;
        pushState('desarme');
        pushState('posseDefensiva');
        subEvents.push({
          type: 'desarme',
          authorSide: 'defender',
          stateSequence: [...stateSequence],
        });
        return {
          terminalState: 'desarme',
          authorTeamId: defenderTeamId,
          opponentTeamId: attackerTeamId,
          stateSequence,
          nextZone: 'posseDefensiva',
          flipPossession: true,
          afterDefensiveTackle: true,
          goals,
          shots,
          shotsOnTarget,
          saves,
          tackles,
          fouls,
          penalties,
          rebounds,
          totalXg,
          subEvents,
        };
      } else if (r <= fin + po + pi + des + falta) {
        fouls++;
        lastFoulOffensive = true;
        pushState('falta');
        pushState('bolaParada');
        subEvents.push({
          type: 'falta',
          authorSide: 'defender',
          inOffensiveZone: true,
          stateSequence: [...stateSequence],
        });
        current = 'bolaParada';
      } else {
        penalties++;
        isPenaltyShot = true;
        fromCounterAttack = false;
        current = 'penalti';
        pushState('penalti');
        subEvents.push({
          type: 'penalti',
          authorSide: 'attacker',
          stateSequence: [...stateSequence],
        });
      }
      continue;
    }

    if (current === 'posseDefensiva') {
      const pi = clampFinite(0.46 + 0.12 * deltaCtrl, 0.3, 0.6);
      const ca = clampFinite(
        0.06 +
          0.04 * deltaAtk +
          bonusOfe * 0.5 +
          (afterDefTackle ? 0.05 : 0) +
          counterBonus * 0.45,
        0.03,
        0.22,
      );
      const des = clampFinite(0.06 - 0.06 * deltaCtrl, 0.03, 0.13);

      if (r <= pi) {
        current = 'posseIntermediaria';
        pushState(current);
      } else if (r <= pi + ca) {
        fromCounterAttack = true;
        current = 'contraAtaque';
        pushState('contraAtaque');
        subEvents.push({
          type: 'contraAtaque',
          authorSide: 'attacker',
          stateSequence: [...stateSequence],
        });
      } else if (r <= pi + ca + des) {
        tackles++;
        pushState('desarme');
        pushState('posseOfensiva');
        subEvents.push({
          type: 'desarme',
          authorSide: 'defender',
          stateSequence: [...stateSequence],
        });
        return {
          terminalState: 'desarme',
          authorTeamId: defenderTeamId,
          opponentTeamId: attackerTeamId,
          stateSequence,
          nextZone: 'posseOfensiva',
          flipPossession: true,
          afterDefensiveTackle: false,
          goals,
          shots,
          shotsOnTarget,
          saves,
          tackles,
          fouls,
          penalties,
          rebounds,
          totalXg,
          subEvents,
        };
      } else {
        current = 'posseDefensiva';
        pushState(current);
      }
      continue;
    }

    if (current === 'contraAtaque') {
      const fin = clampFinite(
        0.56 + 0.14 * deltaAtk + bonusOfe + counterBonus * 0.25,
        0.35,
        0.72,
      );
      const po = 0.1;
      const falta = clampFinite(0.04 * foulMult, 0.015, 0.08);

      if (r <= fin) {
        isPenaltyShot = false;
        current = 'finalizacao';
        pushState(current);
      } else if (r <= fin + po) {
        fromCounterAttack = false;
        current = 'posseOfensiva';
        pushState(current);
      } else if (r <= fin + po + falta) {
        fouls++;
        lastFoulOffensive = true;
        fromCounterAttack = false;
        pushState('falta');
        pushState('bolaParada');
        subEvents.push({
          type: 'falta',
          authorSide: 'defender',
          inOffensiveZone: true,
          stateSequence: [...stateSequence],
        });
        current = 'bolaParada';
      } else {
        tackles++;
        pushState('desarme');
        pushState('posseDefensiva');
        subEvents.push({
          type: 'desarme',
          authorSide: 'defender',
          stateSequence: [...stateSequence],
        });
        return {
          terminalState: 'desarme',
          authorTeamId: defenderTeamId,
          opponentTeamId: attackerTeamId,
          stateSequence,
          nextZone: 'posseDefensiva',
          flipPossession: true,
          afterDefensiveTackle: true,
          goals,
          shots,
          shotsOnTarget,
          saves,
          tackles,
          fouls,
          penalties,
          rebounds,
          totalXg,
          subEvents,
        };
      }
      continue;
    }

    if (current === 'bolaParada' || current === 'escanteio') {
      const fin =
        current === 'bolaParada'
          ? clampFinite(0.45 + 0.15 * deltaAtk, 0.3, 0.65)
          : clampFinite(0.42 + 0.15 * deltaAtk, 0.28, 0.62);
      const po = 0.2;

      if (r <= fin) {
        isPenaltyShot = false;
        fromCounterAttack = false;
        current = 'finalizacao';
        pushState(current);
      } else if (r <= fin + po) {
        fromCounterAttack = false;
        current = 'posseOfensiva';
        pushState('posseOfensiva');
        subEvents.push({
          type: 'sobra',
          authorSide: 'attacker',
          stateSequence: [...stateSequence],
        });
      } else {
        tackles++;
        pushState('desarme');
        pushState('posseDefensiva');
        subEvents.push({
          type: 'desarme',
          authorSide: 'defender',
          stateSequence: [...stateSequence],
        });
        return {
          terminalState: 'desarme',
          authorTeamId: defenderTeamId,
          opponentTeamId: attackerTeamId,
          stateSequence,
          nextZone: 'posseDefensiva',
          flipPossession: true,
          afterDefensiveTackle: true,
          goals,
          shots,
          shotsOnTarget,
          saves,
          tackles,
          fouls,
          penalties,
          rebounds,
          totalXg,
          subEvents,
        };
      }
      continue;
    }

    // 'finalizacao' ou 'penalti'
    const isPen = current === 'penalti' || isPenaltyShot;
    const pGol = isPen
      ? computePenaltyGoalProb(ctx)
      : computeFinishingGoalProb(ctx, fromCounterAttack);
    const pDef = isPen ? computePenaltySaveProb(ctx) : computeFinishingSaveProb(ctx);

    shots++;
    totalXg += pGol;
    lastShotXg = pGol;

    if (r <= pGol) {
      goals++;
      shotsOnTarget++;
      pushState('gol');
      pushState('posseIntermediaria');
      subEvents.push({
        type: 'gol',
        authorSide: 'attacker',
        xg: pGol,
        isPenalty: isPen,
        stateSequence: [...stateSequence],
      });
      return {
        terminalState: 'gol',
        authorTeamId: attackerTeamId,
        opponentTeamId: defenderTeamId,
        xg: pGol,
        stateSequence,
        nextZone: 'posseIntermediaria',
        flipPossession: true,
        afterDefensiveTackle: false,
        goals,
        shots,
        shotsOnTarget,
        saves,
        tackles,
        fouls,
        penalties,
        rebounds,
        totalXg,
        subEvents,
      };
    }

    if (r <= pGol + pDef) {
      shotsOnTarget++;
      saves++;
      pushState('defesaGoleiro');
      subEvents.push({
        type: 'defesaGoleiro',
        authorSide: 'defender',
        xg: pGol,
        isPenalty: isPen,
        stateSequence: [...stateSequence],
      });

      const rPost = rng.next();
      if (rPost < CATCH_AFTER_SAVE_CHANCE) {
        pushState('posseDefensiva');
        subEvents.push({
          type: 'encaixe',
          authorSide: 'defender',
          stateSequence: ['defesaGoleiro', 'posseDefensiva'],
        });
        return {
          terminalState: 'defesaGoleiro',
          authorTeamId: defenderTeamId,
          opponentTeamId: attackerTeamId,
          xg: pGol,
          stateSequence,
          nextZone: 'posseDefensiva',
          flipPossession: true,
          afterDefensiveTackle: false,
          goals,
          shots,
          shotsOnTarget,
          saves,
          tackles,
          fouls,
          penalties,
          rebounds,
          totalXg,
          subEvents,
        };
      }

      if (rPost < CATCH_AFTER_SAVE_CHANCE + CORNER_AFTER_SAVE_CHANCE) {
        pushState('bolaParada');
        subEvents.push({
          type: 'escanteio',
          authorSide: 'attacker',
          stateSequence: ['defesaGoleiro', 'escanteio', 'bolaParada'],
        });
        return {
          terminalState: 'defesaGoleiro',
          authorTeamId: defenderTeamId,
          opponentTeamId: attackerTeamId,
          xg: pGol,
          stateSequence,
          nextZone: 'bolaParada',
          flipPossession: false,
          afterDefensiveTackle: false,
          goals,
          shots,
          shotsOnTarget,
          saves,
          tackles,
          fouls,
          penalties,
          rebounds,
          totalXg,
          subEvents,
        };
      }

      rebounds++;
      isPenaltyShot = false;
      fromCounterAttack = false;
      pushState('finalizacao');
      subEvents.push({
        type: 'rebote',
        authorSide: 'attacker',
        stateSequence: ['defesaGoleiro', 'finalizacao'],
      });
      current = 'finalizacao';
      continue;
    }

    pushState('finalizacaoFora');
    pushState('posseDefensiva');
    subEvents.push({
      type: 'finalizacaoFora',
      authorSide: 'attacker',
      xg: pGol,
      isPenalty: isPen,
      stateSequence: [...stateSequence],
    });
    return {
      terminalState: 'finalizacaoFora',
      authorTeamId: attackerTeamId,
      opponentTeamId: defenderTeamId,
      xg: pGol,
      stateSequence,
      nextZone: 'posseDefensiva',
      flipPossession: true,
      afterDefensiveTackle: false,
      goals,
      shots,
      shotsOnTarget,
      saves,
      tackles,
      fouls,
      penalties,
      rebounds,
      totalXg,
      subEvents,
    };
  }

  const fallbackZone = mirrorZone(current);
  tackles++;
  pushState('desarme');
  pushState(fallbackZone);
  subEvents.push({
    type: 'desarme',
    authorSide: 'defender',
    stateSequence: [...stateSequence],
  });
  return {
    terminalState: 'desarme',
    authorTeamId: defenderTeamId,
    opponentTeamId: attackerTeamId,
    xg: lastShotXg,
    inOffensiveZone: lastFoulOffensive || undefined,
    stateSequence,
    nextZone: fallbackZone,
    flipPossession: true,
    afterDefensiveTackle: fallbackZone === 'posseDefensiva',
    goals,
    shots,
    shotsOnTarget,
    saves,
    tackles,
    fouls,
    penalties,
    rebounds,
    totalXg,
    subEvents,
  };
}
