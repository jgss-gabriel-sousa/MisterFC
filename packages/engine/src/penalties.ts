import {
  PENALTY_BASE_CONVERSION,
  PENALTY_MAX_CONVERSION,
  PENALTY_MIN_CONVERSION,
} from './constants.js';
import type { SeededRng } from './rng.js';
import type { PenaltyShootout, TeamSheet } from './schemas.js';
import type { TeamRatings } from './team-ratings.js';

function clampProbability(value: number): number {
  return Math.max(PENALTY_MIN_CONVERSION, Math.min(PENALTY_MAX_CONVERSION, value));
}

export function computePenaltyConversionProbability(
  shooterRating: number,
  goalkeeperPenaltyDefense: number,
): number {
  const raw = PENALTY_BASE_CONVERSION + (shooterRating - goalkeeperPenaltyDefense) / 400;
  return clampProbability(raw);
}

/**
 * Simula disputa de penaltis (5 cobrancas iniciais + alternadas em morte subita).
 */
export function simulatePenaltyShootout(
  homeTeam: TeamSheet,
  awayTeam: TeamSheet,
  homeRatings: TeamRatings,
  awayRatings: TeamRatings,
  rng: SeededRng,
): PenaltyShootout {
  const homeProb = computePenaltyConversionProbability(
    homeRatings.penaltyShooting,
    awayRatings.penaltySaving,
  );
  const awayProb = computePenaltyConversionProbability(
    awayRatings.penaltyShooting,
    homeRatings.penaltySaving,
  );

  let homeScore = 0;
  let awayScore = 0;
  let rounds = 0;

  for (let round = 1; round <= 5; round++) {
    rounds = round;
    if (rng.next() < homeProb) {
      homeScore++;
    }
    const homeRemaining = 5 - round;
    const awayRemainingAfter = 5 - (round - 1);
    if (homeScore > awayScore + awayRemainingAfter) {
      break;
    }
    if (awayScore > homeScore + homeRemaining) {
      // Ainda assim executa o chute do visitante se o mandante ainda pode empatar?
      // Como awayScore > homeScore + homeRemaining, visitante ja venceu matematicamente.
      break;
    }

    if (rng.next() < awayProb) {
      awayScore++;
    }
    const awayRemaining = 5 - round;
    if (homeScore > awayScore + awayRemaining || awayScore > homeScore + homeRemaining) {
      break;
    }
  }

  // Garante campo rounds >= 5 conforme PenaltyShootoutSchema e finaliza morte subita se empatado
  rounds = Math.max(5, rounds);

  while (homeScore === awayScore) {
    rounds++;
    if (rng.next() < homeProb) {
      homeScore++;
    }
    if (rng.next() < awayProb) {
      awayScore++;
    }
  }

  return {
    homeScore,
    awayScore,
    rounds,
    winnerTeamId: homeScore > awayScore ? homeTeam.clubId : awayTeam.clubId,
  };
}
