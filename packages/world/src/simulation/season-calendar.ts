import {
  filterEligibleStateAndRegionalCompetitions,
  generateRoundRobinFixtures,
  initializeDeclarativeCompetitions,
  initializeSeasonTournaments,
  type InitializeTournamentsOptions,
} from '../competitions/index.js';
import { generateBoardGoal } from '../management/index.js';
import type { CalendarFixture, DatabasePack, SaveGame } from '../schemas/index.js';

export function buildInitialBoardGoals(database: DatabasePack, year: number) {
  const clubsById = new Map(database.clubs.map((c) => [c.id, c]));
  const goals = [];
  for (const comp of database.competitions) {
    if (comp.type !== 'league') continue;
    for (const clubId of comp.clubIds) {
      const club = clubsById.get(clubId);
      if (club) {
        goals.push(generateBoardGoal(club, comp.clubIds.length, year));
      }
    }
  }
  return goals;
}

export function buildSeasonCalendar(
  database: DatabasePack,
  year: number,
  options?: InitializeTournamentsOptions,
) {
  const fixtures: CalendarFixture[] = [];
  const stateRegionalComps = filterEligibleStateAndRegionalCompetitions(
    database.competitions,
    database.clubs,
  ).filter(
    (c) =>
      (c.type === 'state' || c.type === 'regional') &&
      c.clubIds.length >= 2 &&
      c.stages.length === 0,
  );

  for (const comp of stateRegionalComps) {
    const startW = comp.calendarWindow?.startWeek ?? 1;
    const endW = comp.calendarWindow?.endWeek ?? 8;
    fixtures.push(...generateRoundRobinFixtures(comp, year, startW, endW));
  }

  const hasStateRegional = stateRegionalComps.length > 0;
  const defaultLeagueStart = hasStateRegional ? 10 : 1;
  const defaultLeagueEnd = hasStateRegional ? 50 : 51;

  for (const comp of database.competitions) {
    if (comp.type === 'league' && comp.clubIds.length >= 2 && comp.stages.length === 0) {
      const startW = comp.calendarWindow?.startWeek ?? defaultLeagueStart;
      const endW = comp.calendarWindow?.endWeek ?? defaultLeagueEnd;
      fixtures.push(...generateRoundRobinFixtures(comp, year, startW, endW));
    }
  }

  const tournamentsInit = initializeSeasonTournaments(database, year, options);
  fixtures.push(...tournamentsInit.fixtures);

  const declarativeInit = initializeDeclarativeCompetitions(database, year, undefined, options);
  fixtures.push(...declarativeInit.fixtures);

  return {
    fixtures,
    tournaments: tournamentsInit.tournaments,
    stagePipelines: declarativeInit.stagePipelines,
  };
}

export function compareScheduledFixtures(a: CalendarFixture, b: CalendarFixture): number {
  return (
    a.week - b.week ||
    Number(b.isKnockout) - Number(a.isKnockout) ||
    a.round - b.round ||
    a.id.localeCompare(b.id)
  );
}

export function getClubFixtureForWeek(
  save: SaveGame,
  clubId: string,
  week = save.season.currentWeek,
): CalendarFixture | undefined {
  return save.season.fixtures
    .filter(
      (f) =>
        !f.played &&
        f.week === week &&
        (f.homeClubId === clubId || f.awayClubId === clubId),
    )
    .sort(compareScheduledFixtures)[0];
}

export function getNextClubFixture(
  save: SaveGame,
  clubId: string,
): CalendarFixture | undefined {
  return save.season.fixtures
    .filter((f) => !f.played && (f.homeClubId === clubId || f.awayClubId === clubId))
    .sort(compareScheduledFixtures)[0];
}
