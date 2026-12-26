import { computeImprovisationFactor } from './player-effectiveness.js';
import type { SeededRng } from './rng.js';
import type { PlayerMatchState } from './schemas.js';

export interface TeamSelectionCache {
  players: ReadonlyArray<PlayerMatchState>;
  shooterCumulative: Float64Array;
  shooterTotal: number;
  defenderCumulative: Float64Array;
  defenderTotal: number;
  lastEligible: PlayerMatchState | undefined;
  goalkeeper: PlayerMatchState | undefined;
  penaltyTaker: PlayerMatchState | undefined;
}

function shooterWeight(p: PlayerMatchState): number {
  if (p.redCard || p.injured) {
    return 0;
  }
  if (p.isGoalkeeper) {
    return 0.01;
  }
  const posMult = p.position === 'ATA' ? 3.2 : p.position === 'MEI' ? 1.5 : 0.4;
  const roleMult =
    p.role === 'atacanteProfundidade' || p.role === 'pivo'
      ? 1.35
      : p.role === 'falso9' || p.role === 'armador'
        ? 1.15
        : 1;
  const weight =
    (p.attributes.finalizacao * 0.7 + p.attributes.velocidade * 0.3) *
    posMult *
    roleMult *
    computeImprovisationFactor(p);

  return Math.max(0.01, weight);
}

function defenderWeight(p: PlayerMatchState): number {
  if (p.redCard || p.injured) {
    return 0;
  }
  if (p.isGoalkeeper) {
    return 0.02;
  }
  const posMult =
    p.position === 'ZAG' || p.position === 'LAT' ? 2.2 : p.position === 'MEI' ? 1.3 : 0.35;
  const roleMult =
    p.role === 'volanteMarcador' || p.role === 'rebatedor' || p.role === 'defensivo' ? 1.35 : 1;
  const weight =
    (p.attributes.defesa * 0.65 + p.attributes.fisico * 0.35) *
    posMult *
    roleMult *
    computeImprovisationFactor(p);
  return Math.max(0.01, weight);
}

export function createTeamSelectionCache(
  players: ReadonlyArray<PlayerMatchState>,
): TeamSelectionCache {
  const len = players.length;
  const cache: TeamSelectionCache = {
    players,
    shooterCumulative: new Float64Array(len),
    shooterTotal: 0,
    defenderCumulative: new Float64Array(len),
    defenderTotal: 0,
    lastEligible: undefined,
    goalkeeper: undefined,
    penaltyTaker: undefined,
  };
  refreshTeamSelectionCache(cache, players);
  return cache;
}

export function refreshTeamSelectionCache(
  cache: TeamSelectionCache,
  players: ReadonlyArray<PlayerMatchState>,
): void {
  cache.players = players;
  if (cache.shooterCumulative.length !== players.length) {
    cache.shooterCumulative = new Float64Array(players.length);
    cache.defenderCumulative = new Float64Array(players.length);
  }

  let shooterAcc = 0;
  let defenderAcc = 0;
  let lastEligible: PlayerMatchState | undefined;
  let goalkeeper: PlayerMatchState | undefined;
  let gkFallback: PlayerMatchState | undefined;
  let penaltyTaker: PlayerMatchState | undefined;
  let bestPenScore = -1;

  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.redCard || p.injured) {
      cache.shooterCumulative[i] = shooterAcc;
      cache.defenderCumulative[i] = defenderAcc;
      continue;
    }

    lastEligible = p;
    shooterAcc += shooterWeight(p);
    defenderAcc += defenderWeight(p);
    cache.shooterCumulative[i] = shooterAcc;
    cache.defenderCumulative[i] = defenderAcc;

    if (p.isGoalkeeper) {
      if (!goalkeeper) {
        goalkeeper = p;
      }
    } else {
      if (!gkFallback) {
        gkFallback = p;
      }
      const penScore = p.attributes.finalizacao * 0.8 + p.attributes.visaoJogo * 0.2;
      if (penScore > bestPenScore) {
        bestPenScore = penScore;
        penaltyTaker = p;
      }
    }
  }

  cache.shooterTotal = shooterAcc;
  cache.defenderTotal = defenderAcc;
  cache.lastEligible = lastEligible;
  cache.goalkeeper = goalkeeper ?? gkFallback;
  cache.penaltyTaker = penaltyTaker ?? lastEligible;
}

export function pickCachedShooter(
  cache: TeamSelectionCache,
  rng: SeededRng,
): PlayerMatchState | undefined {
  const { lastEligible, shooterTotal, shooterCumulative, players } = cache;
  if (!lastEligible || shooterTotal <= 0) {
    return undefined;
  }
  const roll = rng.next() * shooterTotal;
  for (let i = 0; i < players.length; i++) {
    if (roll <= shooterCumulative[i]!) {
      return players[i];
    }
  }
  return lastEligible;
}

export function pickCachedDefender(
  cache: TeamSelectionCache,
  rng: SeededRng,
): PlayerMatchState | undefined {
  const { lastEligible, defenderTotal, defenderCumulative, players } = cache;
  if (!lastEligible || defenderTotal <= 0) {
    return undefined;
  }
  const roll = rng.next() * defenderTotal;
  for (let i = 0; i < players.length; i++) {
    if (roll <= defenderCumulative[i]!) {
      return players[i];
    }
  }
  return lastEligible;
}

function pickWeightedFast(
  players: ReadonlyArray<PlayerMatchState>,
  rng: SeededRng,
  weightFn: (player: PlayerMatchState) => number,
): PlayerMatchState | undefined {
  let total = 0;
  let lastEligible: PlayerMatchState | undefined;

  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.redCard || p.injured) {
      continue;
    }
    lastEligible = p;
    total += weightFn(p);
  }

  if (!lastEligible || total <= 0) {
    return undefined;
  }

  const roll = rng.next() * total;
  let accumulated = 0;
  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.redCard || p.injured) {
      continue;
    }
    accumulated += weightFn(p);
    if (roll <= accumulated) {
      return p;
    }
  }

  return lastEligible;
}

/**
 * Seleciona o finalizador do lance ponderando posicao, funcao, finalizacao e efetividade.
 */
export function selectShooter(
  players: ReadonlyArray<PlayerMatchState>,
  rng: SeededRng,
): PlayerMatchState | undefined {
  return pickWeightedFast(players, rng, shooterWeight);
}

/**
 * Seleciona o criador/assistente da jogada excluindo o autor do gol.
 */
export function selectCreator(
  players: ReadonlyArray<PlayerMatchState>,
  excludePlayerId: string | undefined,
  rng: SeededRng,
): PlayerMatchState | undefined {
  return pickWeightedFast(players, rng, (p) => {
    if (p.id === excludePlayerId) {
      return 0;
    }
    if (p.isGoalkeeper) {
      return 0.05;
    }
    const roleMult =
      p.role === 'armador' || p.role === 'alaOfensivo' || p.role === 'falso9'
        ? 1.5
        : p.role === 'boxToBox'
          ? 1.25
          : 1;
    const weight =
      (p.attributes.visaoJogo * 0.55 + p.attributes.passe * 0.45) *
      roleMult *
      computeImprovisationFactor(p);
    return Math.max(0.01, weight);
  });
}

/**
 * Seleciona o defensor envolvido em desarme ou falta.
 */
export function selectDefender(
  players: ReadonlyArray<PlayerMatchState>,
  rng: SeededRng,
): PlayerMatchState | undefined {
  return pickWeightedFast(players, rng, defenderWeight);
}

export function selectGoalkeeper(
  players: ReadonlyArray<PlayerMatchState>,
): PlayerMatchState | undefined {
  let fallback: PlayerMatchState | undefined;
  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.redCard || p.injured) {
      continue;
    }
    if (p.isGoalkeeper) {
      return p;
    }
    if (!fallback) {
      fallback = p;
    }
  }
  return fallback;
}

/**
 * Seleciona deterministicamente o melhor cobrador de penalti ativo da equipe.
 */
export function selectPenaltyTaker(
  players: ReadonlyArray<PlayerMatchState>,
): PlayerMatchState | undefined {
  let best: PlayerMatchState | undefined;
  let bestScore = -1;
  let fallback: PlayerMatchState | undefined;

  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.redCard || p.injured) {
      continue;
    }
    if (!fallback) {
      fallback = p;
    }
    if (p.isGoalkeeper) {
      continue;
    }
    const score = p.attributes.finalizacao * 0.8 + p.attributes.visaoJogo * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return best ?? fallback;
}
