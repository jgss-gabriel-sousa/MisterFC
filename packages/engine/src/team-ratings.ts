import { computePlayerEffectiveness } from './player-effectiveness.js';
import type { MatchConfig, PlayerMatchState, TeamSheet } from './schemas.js';

export interface TeamRatings {
  attack: number;
  midfield: number;
  defense: number;
  goalkeeping: number;
  penaltyShooting: number;
  penaltySaving: number;
}

const DEFAULT_RATING_CONFIG: MatchConfig = {
  seed: 1,
  neutralVenue: true,
  isFinal: false,
  isKnockout: false,
  allowPenalties: false,
  matchWeight: 1,
  stadiumCapacity: 0,
  pitchCondition: 'muitoBom',
  mode: 'fast',
};

function clampRating(value: number): number {
  if (!Number.isFinite(value)) {
    return 50;
  }
  return Math.max(1, Math.min(100, value));
}

function average(values: ReadonlyArray<number>, fallback = 50): number {
  if (values.length === 0) {
    return fallback;
  }
  let sum = 0;
  for (const v of values) {
    sum += v;
  }
  return sum / values.length;
}

/**
 * Calcula rapidamente forcas setoriais em passagem unica (sem alocacoes de Map/arrays por minuto).
 */
export function computeEffectiveTeamRatings(
  players: ReadonlyArray<PlayerMatchState>,
  config: MatchConfig,
  inconsistentModifiers?: ReadonlyMap<string, number>,
  includePenalties = false,
): TeamRatings {
  let teamHasLeader = false;
  let activeCount = 0;
  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.redCard || p.injured) {
      continue;
    }
    activeCount++;
    if (!teamHasLeader && p.traits.includes('lider')) {
      teamHasLeader = true;
    }
  }

  let atkSum = 0;
  let atkCount = 0;
  let midSum = 0;
  let midCount = 0;
  let defSum = 0;
  let defCount = 0;

  let allOutfieldAtkSum = 0;
  let allOutfieldMidSum = 0;
  let allOutfieldDefSum = 0;
  let allOutfieldOverallSum = 0;
  let outfieldCount = 0;

  let maxGk = -1;
  let maxPenaltyGk = -1;

  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.redCard || p.injured) {
      continue;
    }

    const inc = inconsistentModifiers ? (inconsistentModifiers.get(p.id) ?? 1) : 1;
    const eff = computePlayerEffectiveness(p, config, teamHasLeader, inc);

    if (p.isGoalkeeper) {
      const a = p.attributes;
      const gkRating =
        (a.reflexos * 0.3 + a.posicionamento * 0.3 + a.jogoAereo * 0.2 + a.agilidade * 0.2) * eff;
      if (gkRating > maxGk) {
        maxGk = gkRating;
      }
      if (includePenalties) {
        const penGk = a.defesaPenaltis * 0.7 + a.reflexos * 0.3;
        if (penGk > maxPenaltyGk) {
          maxPenaltyGk = penGk;
        }
      }
      continue;
    }

    const a = p.attributes;
    const atkScore =
      (a.finalizacao * 0.45 + a.velocidade * 0.2 + a.drible * 0.2 + a.visaoJogo * 0.15) * eff;
    const midScore =
      (a.passe * 0.3 + a.visaoJogo * 0.3 + a.fisico * 0.2 + a.drible * 0.1 + a.defesa * 0.1) * eff;
    const defScore =
      (a.defesa * 0.5 + a.fisico * 0.25 + a.velocidade * 0.15 + a.passe * 0.1) * eff;

    outfieldCount++;
    allOutfieldAtkSum += atkScore;
    allOutfieldMidSum += midScore;
    allOutfieldDefSum += defScore;
    if (maxGk < 0) {
      allOutfieldOverallSum +=
        (a.finalizacao + a.passe + a.drible + a.defesa + a.velocidade + a.fisico + a.visaoJogo) / 7;
    }

    const pos = p.assignedPosition ?? p.position;
    if (pos === 'ATA') {
      atkSum += atkScore;
      atkCount++;
    } else if (pos === 'MEI') {
      midSum += midScore;
      midCount++;
    } else if (pos === 'ZAG' || pos === 'LAT') {
      defSum += defScore;
      defCount++;
    }
  }

  const manAdvantageFactor = activeCount < 11 ? Math.max(0.4, activeCount / 11) : 1;

  const rawAttack =
    atkCount > 0 ? atkSum / atkCount : outfieldCount > 0 ? allOutfieldAtkSum / outfieldCount : 50;
  const rawMidfield =
    midCount > 0 ? midSum / midCount : outfieldCount > 0 ? allOutfieldMidSum / outfieldCount : 50;
  const rawDefense =
    defCount > 0 ? defSum / defCount : outfieldCount > 0 ? allOutfieldDefSum / outfieldCount : 50;

  const fallbackOutfieldGk =
    outfieldCount > 0 ? (allOutfieldOverallSum / outfieldCount) * 0.55 : 50;
  const goalkeeping = maxGk >= 0 ? maxGk : fallbackOutfieldGk;

  let penaltyShooting = 50;
  let penaltySaving = 50;

  if (includePenalties) {
    const scores: number[] = [];
    for (let i = 0; i < players.length; i++) {
      const p = players[i]!;
      if (!p.redCard && !p.injured && !p.isGoalkeeper) {
        scores.push(p.attributes.finalizacao * 0.75 + p.attributes.visaoJogo * 0.25);
      }
    }
    scores.sort((a, b) => b - a);
    penaltyShooting = average(scores.slice(0, 5));
    penaltySaving = maxPenaltyGk >= 0 ? maxPenaltyGk : fallbackOutfieldGk;
  }

  return {
    attack: clampRating(rawAttack * manAdvantageFactor),
    midfield: clampRating(rawMidfield * manAdvantageFactor),
    defense: clampRating(rawDefense * manAdvantageFactor),
    goalkeeping: clampRating(goalkeeping),
    penaltyShooting: clampRating(penaltyShooting),
    penaltySaving: clampRating(penaltySaving),
  };
}

/**
 * Versao simplificada retrocompativel para calculo base de forcas setoriais.
 */
export function computeTeamRatings(team: TeamSheet): TeamRatings {
  return computeEffectiveTeamRatings(team.starters, DEFAULT_RATING_CONFIG, undefined, true);
}
