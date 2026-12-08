import type { SeededRng } from '@misterfc/engine';
import type { Club, InfrastructureLevels } from '../schemas/index.js';

export type InfrastructurePillar = keyof InfrastructureLevels;

export const INFRASTRUCTURE_UPGRADE_COSTS: Readonly<Record<number, number>> = {
  1: 1_500_000,
  2: 3_500_000,
  3: 7_000_000,
  4: 12_000_000,
};

export interface UpgradeInfrastructureResult {
  success: boolean;
  reason?: string;
  cost: number;
  newLevel: number;
}

export function getUpgradeCost(currentLevel: number): number | null {
  if (currentLevel < 1 || currentLevel >= 5) {
    return null;
  }
  return INFRASTRUCTURE_UPGRADE_COSTS[currentLevel] ?? null;
}

export function getInfrastructureMonthlyMaintenance(levels: InfrastructureLevels): number {
  const totalLevels = levels.estadio + levels.base + levels.dm + levels.olheiros;
  return totalLevels * 25_000;
}

/**
 * Executa upgrade de um dos 4 pilares de infraestrutura (Estadio, Base, DM, Olheiros).
 */
export function upgradeInfrastructure(
  club: Club,
  pillar: InfrastructurePillar,
): UpgradeInfrastructureResult {
  const currentLevel = club.infrastructure[pillar];
  const cost = getUpgradeCost(currentLevel);

  if (cost === null) {
    return {
      success: false,
      reason: `Pilar '${pillar}' ja esta no nivel maximo (${currentLevel}).`,
      cost: 0,
      newLevel: currentLevel,
    };
  }

  if (club.finances.balance < cost) {
    return {
      success: false,
      reason: `Saldo insuficiente para evoluir '${pillar}' (necessario: ${cost}).`,
      cost,
      newLevel: currentLevel,
    };
  }

  const newLevel = currentLevel + 1;
  club.finances.balance -= cost;
  club.infrastructure[pillar] = newLevel;

  if (pillar === 'estadio') {
    club.stadiumCapacity = Math.round(club.stadiumCapacity * 1.15) + 2_500;
    if (newLevel >= 5) {
      club.pitchCondition = 'excelente';
    } else if (newLevel >= 3 && (club.pitchCondition === 'ruim' || club.pitchCondition === 'pessimo')) {
      club.pitchCondition = 'muitoBom';
    }
  }

  return {
    success: true,
    cost,
    newLevel,
  };
}

/**
 * Calcula duracao de lesao em dias reduzida pelo nivel do Departamento Medico (DM).
 */
export function computeInjuryDurationDays(
  baseDays: number,
  dmLevel: number,
  rng: SeededRng,
): number {
  const clampedDm = Math.max(1, Math.min(5, dmLevel));
  // DM Lv1 = ~1.0x; DM Lv5 = ~0.52x da duracao base
  const reductionFactor = 1.12 - clampedDm * 0.12;
  const jitter = 0.85 + rng.next() * 0.3;
  return Math.max(3, Math.round(baseDays * reductionFactor * jitter));
}

export function getDmWeeklyInjuryChanceFactor(dmLevel: number): number {
  const clampedDm = Math.max(1, Math.min(5, dmLevel));
  return Math.max(0.5, 1.1 - clampedDm * 0.12);
}

export function getDmWeeklyRecoveryDays(dmLevel: number): number {
  const clampedDm = Math.max(1, Math.min(5, dmLevel));
  return 7 + (clampedDm - 1) * 2;
}

export function getDmEnergyRecoveryBonus(dmLevel: number): number {
  const clampedDm = Math.max(1, Math.min(5, dmLevel));
  return 22 + clampedDm * 4;
}
