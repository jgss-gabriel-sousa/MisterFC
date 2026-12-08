import type { SeededRng } from '@misterfc/engine';
import type {
  Club,
  InfrastructureInvestment,
  InfrastructureLevel,
  InfrastructureLevels,
  InfrastructureQuality,
} from '../schemas/index.js';

export type InfrastructurePillar = keyof InfrastructureLevels;

export const INFRASTRUCTURE_MAX_MONTHLY_INVESTMENT = 400_000;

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

export function qualityToInfrastructureLevel(quality: number): InfrastructureLevel {
  const clamped = Math.max(0, Math.min(100, quality));
  if (clamped <= 20) return 1;
  if (clamped <= 40) return 2;
  if (clamped <= 60) return 3;
  if (clamped <= 80) return 4;
  return 5;
}

export function getInfrastructureNeutralUpkeep(quality: number): number {
  const clamped = Math.max(0, Math.min(100, quality));
  return Math.round(15_000 + clamped * 800);
}

export function getInfrastructureQuality(club: Club): InfrastructureQuality {
  if (club.infrastructureQuality) {
    return club.infrastructureQuality;
  }
  return {
    estadio: club.infrastructure.estadio * 20,
    base: club.infrastructure.base * 20,
    dm: club.infrastructure.dm * 20,
    olheiros: club.infrastructure.olheiros * 20,
  };
}

export function getInfrastructureInvestment(club: Club): InfrastructureInvestment {
  if (club.infrastructureInvestment) {
    return club.infrastructureInvestment;
  }
  const q = getInfrastructureQuality(club);
  return {
    estadio: getInfrastructureNeutralUpkeep(q.estadio),
    base: getInfrastructureNeutralUpkeep(q.base),
    dm: getInfrastructureNeutralUpkeep(q.dm),
    olheiros: getInfrastructureNeutralUpkeep(q.olheiros),
  };
}

export function estimateMonthlyQualityDelta(quality: number, monthlyInvestment: number): number {
  const q = Math.max(0, Math.min(100, quality));
  const upkeep = getInfrastructureNeutralUpkeep(q);

  if (monthlyInvestment < upkeep * 0.8) {
    const shortfall = Math.max(0, (upkeep * 0.8 - monthlyInvestment) / Math.max(1, upkeep * 0.8));
    const decay = 0.2 + shortfall * 2.8;
    return -Math.round(Math.min(3.0, decay) * 10) / 10;
  }

  if (monthlyInvestment > upkeep * 1.1 && q < 100) {
    const headroom = Math.max(1, INFRASTRUCTURE_MAX_MONTHLY_INVESTMENT - upkeep * 1.1);
    const surplusRatio = Math.min(1, (monthlyInvestment - upkeep * 1.1) / headroom);
    const diminishing = Math.max(0.2, 1 - q / 135);
    const growth = (0.3 + surplusRatio * 4.2) * diminishing;
    return Math.round(Math.max(0.1, Math.min(4.5, growth)) * 10) / 10;
  }

  return 0;
}

export function setInfrastructureInvestment(
  club: Club,
  pillar: InfrastructurePillar,
  monthlyAmount: number,
): void {
  if (!club.infrastructureQuality) {
    club.infrastructureQuality = getInfrastructureQuality(club);
  }
  if (!club.infrastructureInvestment) {
    club.infrastructureInvestment = getInfrastructureInvestment(club);
  }
  club.infrastructureInvestment[pillar] = Math.max(
    0,
    Math.min(INFRASTRUCTURE_MAX_MONTHLY_INVESTMENT, Math.round(monthlyAmount)),
  );
}

export function processMonthlyInfrastructureProgress(club: Club): {
  totalInvestmentCost: number;
  deltas: Record<InfrastructurePillar, number>;
} {
  if (!club.infrastructureQuality) {
    club.infrastructureQuality = getInfrastructureQuality(club);
  }
  if (!club.infrastructureInvestment) {
    club.infrastructureInvestment = getInfrastructureInvestment(club);
  }

  const pillars: InfrastructurePillar[] = ['estadio', 'base', 'dm', 'olheiros'];
  const deltas: Record<InfrastructurePillar, number> = {
    estadio: 0,
    base: 0,
    dm: 0,
    olheiros: 0,
  };

  let totalInvestmentCost = 0;

  for (const pillar of pillars) {
    const q = club.infrastructureQuality[pillar];
    const invest = club.infrastructureInvestment[pillar];
    totalInvestmentCost += invest;

    const delta = estimateMonthlyQualityDelta(q, invest);
    deltas[pillar] = delta;

    const nextQ = Math.max(0, Math.min(100, Math.round((q + delta) * 10) / 10));
    club.infrastructureQuality[pillar] = nextQ;
    club.infrastructure[pillar] = qualityToInfrastructureLevel(nextQ);

    if (pillar === 'estadio') {
      if (delta > 0) {
        club.stadiumCapacity = Math.min(120_000, club.stadiumCapacity + Math.round(delta * 200));
      }
      if (nextQ >= 82) {
        club.pitchCondition = 'excelente';
      } else if (nextQ >= 55) {
        club.pitchCondition = 'muitoBom';
      } else if (nextQ < 25) {
        club.pitchCondition = 'ruim';
      }
    }
  }

  return { totalInvestmentCost, deltas };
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
