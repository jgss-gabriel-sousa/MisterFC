import type { PrimaryPosition, SeededRng } from '@misterfc/engine';
import {
  ScoutReportSchema,
  type Club,
  type Player,
  type SaveGame,
  type ScoutAssignment,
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
 * Converte habilidade/potencial numerico em faixa de 1 a 5 estrelas com margem de erro
 * inversamente proporcional ao nivel de infraestrutura de Olheiros (nunca vaza numero bruto).
 */
export function estimateStarRange(
  trueValue: number,
  scoutingLevel: number,
  rng: SeededRng,
): { minStars: number; maxStars: number; confidence: number } {
  const clampedLevel = Math.max(1, Math.min(5, scoutingLevel));
  const trueStars = Math.max(1, Math.min(5, Math.round(trueValue / 20)));
  // Lv1: spread 2 (+-2 jitter, faixa largura <= 3); Lv3: +-1; Lv5: 0 (exato)
  const maxSpread = Math.max(0, Math.floor((5 - clampedLevel) / 2));
  const maxJitter = clampedLevel <= 2 ? 1 : clampedLevel <= 4 ? 1 : 0;
  const jitter = maxJitter === 0 ? 0 : rng.nextInt(-maxJitter, maxJitter);

  const center = Math.max(1, Math.min(5, trueStars + jitter));
  const minStars = Math.max(1, center - maxSpread);
  const maxStars = Math.min(5, center + maxSpread);
  const confidence = Math.round(Math.min(1, 0.35 + clampedLevel * 0.13) * 100) / 100;

  return { minStars, maxStars, confidence };
}

/**
 * Gera um relatorio de olheiro sem expor hiddenPotential nem currentAbility brutos.
 */
export function generateScoutReport(
  player: Player,
  club: Club,
  currentWeek: number,
  rng: SeededRng,
): ScoutReport {
  const scoutingLevel = club.infrastructure.olheiros;
  const currentEst = estimateStarRange(player.currentAbility, scoutingLevel, rng);
  const potentialEst = estimateStarRange(player.hiddenPotential, scoutingLevel, rng);

  const report = {
    playerId: player.id,
    clubId: club.id,
    currentMinStars: currentEst.minStars,
    currentMaxStars: currentEst.maxStars,
    potentialMinStars: Math.max(currentEst.minStars, potentialEst.minStars),
    potentialMaxStars: Math.max(currentEst.minStars, potentialEst.maxStars),
    confidence: currentEst.confidence,
    generatedWeek: Math.max(1, currentWeek),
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
    const report = generateScoutReport(picked, club, save.season.currentWeek, rng);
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
