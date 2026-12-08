import { computeImprovisationFactor } from './player-effectiveness.js';
import type { SeededRng } from './rng.js';
import type { PlayerMatchState } from './schemas.js';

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
  return pickWeightedFast(players, rng, (p) => {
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
  });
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
  return pickWeightedFast(players, rng, (p) => {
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
  });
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
