import {
  BASE_ENERGY_DRAIN_HIGH_PRESS,
  BASE_ENERGY_DRAIN_LOW,
  BASE_ENERGY_DRAIN_MEDIUM,
  HIGH_PRESS_POST_65_MULTIPLIER,
  RACUDO_DRAIN_MULTIPLIER,
} from './constants.js';
import type { MarkingIntensity, PlayerMatchState } from './schemas.js';

function getBaseDrain(intensity: MarkingIntensity): number {
  switch (intensity) {
    case 'baixa':
      return BASE_ENERGY_DRAIN_LOW;
    case 'media':
      return BASE_ENERGY_DRAIN_MEDIUM;
    case 'pressaoAlta':
      return BASE_ENERGY_DRAIN_HIGH_PRESS;
  }
}

/**
 * Aplica o dreno de energia por minuto aos jogadores em campo (muta apenas os clones internos da sessao).
 */
export function drainTeamEnergyInPlace(
  players: PlayerMatchState[],
  markingIntensity: MarkingIntensity,
  minute: number,
): void {
  const baseDrain = getBaseDrain(markingIntensity);
  const post65PressFactor =
    markingIntensity === 'pressaoAlta' && minute > 65 ? HIGH_PRESS_POST_65_MULTIPLIER : 1;

  for (const player of players) {
    if (player.redCard || player.injured) {
      continue;
    }

    const physicalNormalized = player.attributes.fisico / 100;
    // Jogador com fisico baixo (ex: 55) sofre bem mais desgaste que fisico alto (ex: 85)
    const physicalMitigation = player.isGoalkeeper
      ? 0.25
      : Math.max(0.55, 1.48 - physicalNormalized * 0.78);
    const traitFactor = player.traits.includes('racudo') ? RACUDO_DRAIN_MULTIPLIER : 1;

    const drain = baseDrain * post65PressFactor * physicalMitigation * traitFactor;
    player.energy = Math.max(0, player.energy - drain);
  }
}
