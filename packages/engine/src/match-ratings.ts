import { clamp, roundTo, type PlayerCounters } from './match-session-types.js';
import type { PlayerMatchState, PlayerMatchStats } from './schemas.js';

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
  const resultBonus =
    teamGoals > teamGoalsConceded ? 0.4 : teamGoals === teamGoalsConceded ? 0.1 : -0.3;

  return participants.map((player) => {
    const c = counters.get(player.id) ?? {
      minutesPlayed: 0,
      goals: 0,
      assists: 0,
      shots: 0,
      shotsOnTarget: 0,
      saves: 0,
      tackles: 0,
      xg: 0,
    };

    const cleanSheetBonus = player.isGoalkeeper && teamGoalsConceded === 0 ? 0.7 : 0;
    const rawRating =
      6.2 +
      resultBonus +
      cleanSheetBonus +
      c.goals * 1.1 +
      c.assists * 0.65 +
      c.saves * 0.22 +
      c.tackles * 0.12 +
      c.shotsOnTarget * 0.12 -
      player.yellowCards * 0.15 -
      (player.redCard ? 1.2 : 0) -
      (player.isGoalkeeper ? teamGoalsConceded * 0.25 : 0);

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
      rating: roundTo(clamp(rawRating, 0, 10), 1),
      endEnergy: roundTo(player.energy, 1),
      yellowCards: player.yellowCards,
      redCard: player.redCard,
      injured: player.injured,
    };
  });
}
