import {
  clamp,
  createEmptyPlayerCounters,
  roundTo,
  type LivePlayerRatingEntry,
  type PlayerCounters,
} from './match-session-types.js';
import type { PlayerMatchState, PlayerMatchStats, PlayerTrendBadge } from './schemas.js';

function computePlayerRatingAndTrends(
  player: PlayerMatchState,
  c: PlayerCounters,
  teamGoals: number,
  teamGoalsConceded: number,
): { rating: number; trends: PlayerTrendBadge[]; goalsPrevented: number } {
  const resultBonus =
    teamGoals > teamGoalsConceded ? 0.25 : teamGoals === teamGoalsConceded ? 0.05 : -0.2;
  const pos = player.assignedPosition ?? player.position;
  const cardPenalty = player.yellowCards * 0.18 + (player.redCard ? 1.25 : 0);
  const errorPenalty = c.errorsLeadingToShot * 0.4;
  const passAcc = c.passesAttempted > 0 ? c.passesCompleted / c.passesAttempted : 0.78;
  const passDelta = clamp((passAcc - 0.78) * 0.9, -0.15, 0.22);
  const duelDelta =
    c.duelsTotal >= 2 ? clamp((c.duelsWon / c.duelsTotal - 0.5) * 0.45, -0.18, 0.25) : 0;
  const cleanSheet = teamGoalsConceded === 0;
  const goalsPrevented = player.isGoalkeeper
    ? roundTo(c.xgotFaced - c.goalsConcededOnPitch, 3)
    : 0;

  let rawRating = 6.3 + resultBonus - cardPenalty - errorPenalty;

  if (pos === 'GOL' || player.isGoalkeeper) {
    rawRating +=
      (cleanSheet ? 0.5 : 0) +
      goalsPrevented * 0.55 +
      c.difficultSaves * 0.24 +
      c.saves * 0.1 +
      c.keeperSweeps * 0.06;
  } else if (pos === 'ZAG') {
    const defCleanBonus = cleanSheet ? 0.26 : teamGoalsConceded === 1 ? 0.04 : -0.09 * (teamGoalsConceded - 1);
    rawRating +=
      defCleanBonus +
      c.tackles * 0.09 +
      c.interceptions * 0.11 +
      c.clearances * 0.06 +
      duelDelta +
      passDelta * 0.5 +
      c.goals * 0.9 +
      c.assists * 0.5;
  } else if (pos === 'LAT') {
    rawRating +=
      (cleanSheet ? 0.16 : teamGoalsConceded === 1 ? 0 : -0.06 * (teamGoalsConceded - 1)) +
      c.tackles * 0.08 +
      c.interceptions * 0.09 +
      c.clearances * 0.04 +
      c.keyPasses * 0.16 +
      c.bigChancesCreated * 0.2 +
      c.assists * 0.55 +
      c.goals * 0.85 +
      duelDelta * 0.7 +
      passDelta * 0.6;
  } else if (pos === 'MEI') {
    rawRating +=
      c.goals * 0.85 +
      c.assists * 0.6 +
      c.bigChancesCreated * 0.26 +
      c.keyPasses * 0.16 +
      c.tackles * 0.08 +
      c.interceptions * 0.09 +
      c.shotsOnTarget * 0.07 +
      duelDelta * 0.6 +
      passDelta;
  } else {
    // ATA
    const conversionDelta = clamp(c.goals - c.xg, -1.2, 1.5);
    rawRating +=
      c.goals * 0.7 +
      conversionDelta * 0.4 +
      c.assists * 0.55 +
      c.bigChancesCreated * 0.22 +
      c.keyPasses * 0.12 +
      c.shotsOnTarget * 0.1 +
      duelDelta * 0.4;
  }

  const rating = roundTo(clamp(rawRating, 0, 10), 1);

  const trends: PlayerTrendBadge[] = [];
  if (rating >= 7.5) {
    trends.push('emAlta');
  }
  if (c.goals >= 1 || c.assists >= 1 || (player.isGoalkeeper && goalsPrevented >= 0.65)) {
    trends.push('decisivo');
  }
  if (player.energy < 55 && !player.redCard) {
    trends.push('quedaFisica');
  }
  if (player.yellowCards >= 1 && !player.redCard) {
    trends.push('riscoCartao');
  }
  if (rating <= 5.6 || (c.xg >= 0.65 && c.goals === 0) || c.errorsLeadingToShot >= 2) {
    trends.push('abaixoEsperado');
  }

  return { rating, trends, goalsPrevented };
}

/**
 * Calcula notas dinamicas (0.0-10.0) e badges de tendencia durante a partida ao vivo.
 */
export function computeLivePlayerRatings(
  homeStarters: ReadonlyArray<PlayerMatchState>,
  awayStarters: ReadonlyArray<PlayerMatchState>,
  homeGoals: number,
  awayGoals: number,
  counters: ReadonlyMap<string, PlayerCounters>,
): Record<string, LivePlayerRatingEntry> {
  const result: Record<string, LivePlayerRatingEntry> = {};

  for (const player of homeStarters) {
    const c = counters.get(player.id) ?? createEmptyPlayerCounters();
    const { rating, trends } = computePlayerRatingAndTrends(player, c, homeGoals, awayGoals);
    result[player.id] = { rating, trends };
  }
  for (const player of awayStarters) {
    const c = counters.get(player.id) ?? createEmptyPlayerCounters();
    const { rating, trends } = computePlayerRatingAndTrends(player, c, awayGoals, homeGoals);
    result[player.id] = { rating, trends };
  }

  return result;
}

/**
 * Calcula notas (0.0-10.0) e consolida estatisticas individuais dos atletas participantes.
 */
export function buildParticipantStats(
  participants: ReadonlyArray<PlayerMatchState>,
  teamId: string,
  teamGoals: number,
  teamGoalsConceded: number,
  counters: ReadonlyMap<string, PlayerCounters>,
): PlayerMatchStats[] {
  return participants.map((player) => {
    const c = counters.get(player.id) ?? createEmptyPlayerCounters();
    const { rating, trends, goalsPrevented } = computePlayerRatingAndTrends(
      player,
      c,
      teamGoals,
      teamGoalsConceded,
    );

    return {
      playerId: player.id,
      teamId,
      minutesPlayed: c.minutesPlayed,
      goals: c.goals,
      assists: c.assists,
      shots: c.shots,
      shotsOnTarget: c.shotsOnTarget,
      saves: c.saves,
      tackles: c.tackles,
      xg: roundTo(c.xg, 3),
      rating,
      endEnergy: roundTo(player.energy, 1),
      yellowCards: player.yellowCards,
      redCard: player.redCard,
      injured: player.injured,
      bigChancesCreated: c.bigChancesCreated,
      passesAttempted: c.passesAttempted,
      passesCompleted: c.passesCompleted,
      keyPasses: c.keyPasses,
      interceptions: c.interceptions,
      clearances: c.clearances,
      duelsWon: c.duelsWon,
      duelsTotal: c.duelsTotal,
      errorsLeadingToShot: c.errorsLeadingToShot,
      xgotFaced: roundTo(c.xgotFaced, 3),
      goalsPrevented,
      difficultSaves: c.difficultSaves,
      keeperSweeps: c.keeperSweeps,
      trends,
    };
  });
}
