import type { CalendarFixture, CompetitionRule } from '../schemas/index.js';
import { generateRoundRobinFixtures } from './league.js';

export function scheduleFriendlyFixture(
  homeClubId: string,
  awayClubId: string,
  year: number,
  week: number,
  sequence = 1,
): CalendarFixture {
  if (homeClubId === awayClubId) {
    throw new Error('Um amistoso requer dois clubes distintos.');
  }

  return {
    id: `fix_friendly_${year}_w${week}_${sequence}`,
    competitionId: 'comp_friendly',
    round: 1,
    week: Math.max(1, Math.min(52, week)),
    homeClubId,
    awayClubId,
    neutralVenue: false,
    isKnockout: false,
    played: false,
  };
}

export function generateFriendlyTournamentFixtures(
  tournamentId: string,
  clubIds: ReadonlyArray<string>,
  year: number,
  startWeek = 1,
): CalendarFixture[] {
  const rule: CompetitionRule = {
    id: tournamentId,
    name: 'Torneio Amistoso',
    shortName: 'Amistoso',
    countryId: null,
    type: 'friendly',
    minClubsRequired: 2,
    roundRobinTurns: 1,
    tiebreakers: ['points', 'goalDiff', 'goalsFor'],
    matchWeight: 0.7,
    clubIds: [...clubIds],
    qualificationZones: [],
    cupStages: [],
    stages: [],
    usePromedioRelegation: false,
  };

  return generateRoundRobinFixtures(rule, year, startWeek);
}
