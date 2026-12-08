import {
  IMPROVISED_POSITION_FACTOR,
  OUTFIELD_IN_GOAL_FACTOR,
  SECONDARY_POSITION_FACTOR,
  WRONG_SIDE_FACTOR,
  ENERGY_PENALTY_THRESHOLD,
} from './constants.js';
import type {
  MatchConfig,
  PlayerMatchState,
  PlayerRole,
  PrimaryPosition,
} from './schemas.js';

export function getRoleNaturalPosition(role: PlayerRole): PrimaryPosition {
  switch (role) {
    case 'goleiro':
      return 'GOL';
    case 'rebatedor':
    case 'construtor':
      return 'ZAG';
    case 'defensivo':
    case 'alaOfensivo':
      return 'LAT';
    case 'volanteMarcador':
    case 'boxToBox':
    case 'armador':
      return 'MEI';
    case 'pivo':
    case 'falso9':
    case 'atacanteProfundidade':
      return 'ATA';
  }
}

/**
 * Calcula o multiplicador de improvisacao de posicao e lado para um atleta escalado.
 * Improvisacao de posicao penaliza muito mais que lado; posicoes centrais nao sofrem penalidade de lado.
 */
export function computeImprovisationFactor(player: PlayerMatchState): number {
  const effectivePosition = player.assignedPosition ?? getRoleNaturalPosition(player.role);

  let positionFactor = 1;
  if (effectivePosition !== player.position) {
    if ((effectivePosition === 'GOL') !== player.isGoalkeeper) {
      positionFactor = OUTFIELD_IN_GOAL_FACTOR;
    } else if (player.secondaryPositions.includes(effectivePosition)) {
      positionFactor = SECONDARY_POSITION_FACTOR;
    } else {
      positionFactor = IMPROVISED_POSITION_FACTOR;
    }
  }

  let sideFactor = 1;
  const assignedSide = player.assignedSide;
  if (
    (assignedSide === 'direito' || assignedSide === 'esquerdo') &&
    player.preferredSide !== 'centro' &&
    player.preferredSide !== 'ambos' &&
    player.preferredSide !== assignedSide
  ) {
    sideFactor = WRONG_SIDE_FACTOR;
  }

  return positionFactor * sideFactor;
}

/**
 * Calcula impacto da energia atual no desempenho em campo.
 */
export function computeEnergyFactor(energy: number, hasRacudo: boolean): number {
  if (energy >= ENERGY_PENALTY_THRESHOLD) {
    return 1;
  }
  const deficitRatio = (ENERGY_PENALTY_THRESHOLD - Math.max(0, energy)) / ENERGY_PENALTY_THRESHOLD;
  const maxPenalty = hasRacudo ? 0.22 : 0.34;
  return Math.max(0.62, 1 - deficitRatio * maxPenalty);
}

/**
 * Calcula multiplicador total de efetividade individual combinando improvisacao,
 * energia, moral estabilizada por lider e tracos de personalidade.
 */
export function computePlayerEffectiveness(
  player: PlayerMatchState,
  config: MatchConfig,
  teamHasLeader: boolean,
  inconsistentModifier: number,
): number {
  const hasRacudo = player.traits.includes('racudo');
  const hasDecisivo = player.traits.includes('decisivo');

  const improvisation = computeImprovisationFactor(player);
  const energyFactor = computeEnergyFactor(player.energy, hasRacudo);

  // Moral oscila entre ~0.94 (moral 0) e ~1.04 (moral 100); traco 'lider' reduz quedas de moral
  const effectiveMoral = teamHasLeader ? Math.max(player.moral, 62) : player.moral;
  const moralFactor = 0.94 + (effectiveMoral / 100) * 0.1;

  const decisiveFactor = hasDecisivo && (config.isKnockout || config.isFinal) ? 1.06 : 1;

  return improvisation * energyFactor * moralFactor * decisiveFactor * inconsistentModifier;
}
