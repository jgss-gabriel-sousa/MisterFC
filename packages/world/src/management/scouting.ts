import type { PrimaryPosition, SeededRng } from '@misterfc/engine';
import { ABILITY_PRECISION_TABLE, calculatePlayerAbility } from './ability.js';
import {
  ScoutReportSchema,
  type Club,
  type Player,
  type PlayerSeasonTracker,
  type SaveGame,
  type ScoutAssignment,
  type ScoutPerformanceTag,
  type ScoutRegion,
  type ScoutReport,
} from '../schemas/index.js';

const ALL_REGIONS: ReadonlyArray<ScoutRegion> = [
  'brasil',
  'americaSul',
  'europa',
  'africa',
  'asia',
];

export function getUnlockedScoutRegions(scoutingLevel: number): ScoutRegion[] {
  const count = Math.max(1, Math.min(ALL_REGIONS.length, scoutingLevel));
  return ALL_REGIONS.slice(0, count);
}

export function getMaxScoutAssignments(scoutingLevel: number): number {
  return Math.max(1, Math.min(5, scoutingLevel));
}

/**
 * Estima uma faixa numerica de Habilidade/Potencial (1-100) com margem de erro
 * inversamente proporcional ao nivel de infraestrutura de Olheiros (nunca vaza numero bruto).
 */
export function estimateAbilityRange(
  trueValue: number,
  scoutingLevel: number,
  rng: SeededRng,
  options?: { hideExactValue?: number },
): { minAbility: number; maxAbility: number; confidence: number } {
  const clampedLevel = Math.max(1, Math.min(5, Math.round(scoutingLevel)));
  const cfg = ABILITY_PRECISION_TABLE[clampedLevel]!;
  const jitter = cfg.jitterMax === 0 ? 0 : rng.nextInt(-cfg.jitterMax, cfg.jitterMax);

  const hideTarget = options?.hideExactValue;
  const maxCap = hideTarget === 99 && clampedLevel < 5 ? 98 : 99;
  const center = Math.max(1, Math.min(maxCap, Math.round(trueValue) + jitter));
  let minAbility = Math.max(1, center - cfg.spread);
  let maxAbility = Math.min(maxCap, center + cfg.spread);

  if (hideTarget !== undefined && clampedLevel < 5) {
    if (maxAbility === hideTarget && maxAbility > minAbility + 1) {
      maxAbility--;
    }
    if (minAbility === hideTarget && minAbility < maxAbility - 1) {
      minAbility++;
    }
  }

  if (minAbility >= maxAbility) {
    if (maxAbility < maxCap) {
      maxAbility = minAbility + 1;
    } else {
      minAbility = Math.max(1, maxAbility - 1);
    }
  }

  return { minAbility, maxAbility, confidence: cfg.confidence };
}

/**
 * Gera um relatorio de olheiro com faixas numericas de Habilidade sem expor hiddenPotential bruto,
 * enriquecido com historico agregado de notas e xG quando disponivel.
 */
export function generateScoutReport(
  player: Player,
  club: Club,
  currentWeek: number,
  rng: SeededRng,
  seasonTracker?: PlayerSeasonTracker,
): ScoutReport {
  const scoutingLevel = club.infrastructure.olheiros;
  const currentTrue = calculatePlayerAbility(player);
  const currentEst = estimateAbilityRange(currentTrue, scoutingLevel, rng, {
    hideExactValue: currentTrue,
  });
  const potentialEst = estimateAbilityRange(player.hiddenPotential, scoutingLevel, rng, {
    hideExactValue: player.hiddenPotential,
  });

  let seasonAverageRating: number | undefined;
  let seasonXg: number | undefined;
  let seasonGoals: number | undefined;
  let performanceTag: ScoutPerformanceTag = 'semAmostra';

  if (seasonTracker && seasonTracker.ratingCount >= 1) {
    seasonAverageRating =
      Math.round((seasonTracker.ratingSum / seasonTracker.ratingCount) * 10) / 10;
    seasonXg = Math.round((seasonTracker.xg ?? 0) * 100) / 100;
    seasonGoals = seasonTracker.goals;
    if (seasonTracker.ratingCount >= 3) {
      if (seasonAverageRating >= 7.2 || seasonGoals - seasonXg >= 1.5) {
        performanceTag = 'acimaEsperado';
      } else if (seasonAverageRating <= 6.1 || seasonXg - seasonGoals >= 2.0) {
        performanceTag = 'abaixoEsperado';
      } else {
        performanceTag = 'consistente';
      }
    }
  }

  const report = {
    playerId: player.id,
    clubId: club.id,
    currentMinAbility: currentEst.minAbility,
    currentMaxAbility: currentEst.maxAbility,
    potentialMinAbility: Math.max(currentEst.minAbility, potentialEst.minAbility),
    potentialMaxAbility: Math.max(currentEst.maxAbility, potentialEst.maxAbility),
    confidence: currentEst.confidence,
    generatedWeek: Math.max(1, currentWeek),
    ...(seasonAverageRating !== undefined ? { seasonAverageRating } : {}),
    ...(seasonXg !== undefined ? { seasonXg } : {}),
    ...(seasonGoals !== undefined ? { seasonGoals } : {}),
    performanceTag,
  };

  return ScoutReportSchema.parse(report);
}

export function createScoutAssignment(
  save: SaveGame,
  input: {
    id: string;
    clubId: string;
    region: ScoutRegion;
    targetPosition?: PrimaryPosition;
    maxAge?: number;
    durationWeeks?: number;
  },
): { success: boolean; assignment?: ScoutAssignment; reason?: string } {
  const club = save.database.clubs.find((c) => c.id === input.clubId);
  if (!club) {
    return { success: false, reason: 'Clube nao encontrado.' };
  }

  const level = club.infrastructure.olheiros;
  const unlocked = getUnlockedScoutRegions(level);
  if (!unlocked.includes(input.region)) {
    return {
      success: false,
      reason: `Regiao '${input.region}' exige nivel maior de Olheiros.`,
    };
  }

  const activeCount = save.scoutAssignments.filter((a) => a.clubId === club.id).length;
  if (activeCount >= getMaxScoutAssignments(level)) {
    return {
      success: false,
      reason: 'Limite simultaneo de olheiros atingido para o nivel atual.',
    };
  }

  const assignment: ScoutAssignment = {
    id: input.id,
    clubId: club.id,
    region: input.region,
    targetPosition: input.targetPosition,
    maxAge: input.maxAge,
    weeksRemaining: input.durationWeeks ?? 4,
  };
  save.scoutAssignments.push(assignment);
  return { success: true, assignment };
}

export function processWeeklyScouting(save: SaveGame, rng: SeededRng): ScoutReport[] {
  const clubsById = new Map(save.database.clubs.map((c) => [c.id, c]));
  const newReports: ScoutReport[] = [];

  for (const assignment of save.scoutAssignments) {
    if (assignment.weeksRemaining <= 0) {
      continue;
    }
    assignment.weeksRemaining--;

    const club = clubsById.get(assignment.clubId);
    if (!club) {
      continue;
    }

    const candidates = save.database.players.filter(
      (p) =>
        p.clubId !== club.id &&
        (!assignment.targetPosition || p.position === assignment.targetPosition) &&
        (!assignment.maxAge || p.age <= assignment.maxAge),
    );

    if (candidates.length === 0) {
      continue;
    }

    const picked = candidates[rng.nextInt(0, candidates.length - 1)]!;
    const report = generateScoutReport(
      picked,
      club,
      save.season.currentWeek,
      rng,
      save.playerSeasonStats[picked.id],
    );
    newReports.push(report);

    const existingIdx = save.scoutReports.findIndex(
      (r) => r.clubId === club.id && r.playerId === picked.id,
    );
    if (existingIdx >= 0) {
      save.scoutReports[existingIdx] = report;
    } else {
      save.scoutReports.push(report);
    }
  }

  save.scoutAssignments = save.scoutAssignments.filter((a) => a.weeksRemaining > 0);
  return newReports;
}
