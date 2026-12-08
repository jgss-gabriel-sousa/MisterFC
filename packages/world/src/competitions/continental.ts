import type { CalendarFixture, CompetitionRule } from '../schemas/index.js';
import {
  computeLeagueStandings,
  generateRoundRobinFixtures,
  type LeagueStandingRow,
} from './league.js';
import {
  resolveKnockoutTie,
  type KnockoutMatchRunner,
  type KnockoutPenaltyDecider,
} from './knockout.js';

export interface ContinentalQualificationResult {
  byCompetition: Record<string, string[]>;
  preliminaryByCompetition: Record<string, string[]>;
}

export interface GroupStageResult {
  groupTables: LeagueStandingRow[][];
  qualifiedClubIds: string[];
  thirdPlacedClubIds: string[];
  fixtures: CalendarFixture[];
}

/**
 * Distribui vagas continentais a partir da tabela da liga nacional, garantindo:
 * 1) vaga automatica para o campeao defensor (se houver);
 * 2) vaga para o campeao da copa nacional na competicao principal;
 * 3) abertura de vaga extra na liga (ex: G-7) caso o campeao da copa ja esteja no G-4/zona principal.
 */
export function resolveContinentalQualifiers(
  leagueStandings: ReadonlyArray<LeagueStandingRow>,
  leagueRule: CompetitionRule,
  cupChampionId?: string,
  defendingPrimaryChampionId?: string,
  primaryContinentalId = 'comp_libertadores',
  secondaryContinentalId = 'comp_sul_americana',
): ContinentalQualificationResult {
  const byCompetition: Record<string, string[]> = {};
  const preliminaryByCompetition: Record<string, string[]> = {};
  const assignedPrimary = new Set<string>();
  const assignedAny = new Set<string>();

  const addUnique = (map: Record<string, string[]>, compId: string, clubId: string) => {
    const list = map[compId] ?? [];
    if (!list.includes(clubId)) {
      list.push(clubId);
    }
    map[compId] = list;
  };

  if (defendingPrimaryChampionId) {
    addUnique(byCompetition, primaryContinentalId, defendingPrimaryChampionId);
    assignedPrimary.add(defendingPrimaryChampionId);
    assignedAny.add(defendingPrimaryChampionId);
  }

  let cupWinnerAlreadyInPrimary = false;
  if (cupChampionId) {
    for (const row of leagueStandings) {
      if (row.clubId === cupChampionId && row.qualificationTargetId === primaryContinentalId) {
        cupWinnerAlreadyInPrimary = true;
        break;
      }
    }
    addUnique(byCompetition, primaryContinentalId, cupChampionId);
    assignedPrimary.add(cupChampionId);
    assignedAny.add(cupChampionId);
  }

  let extraSecondarySlots = cupWinnerAlreadyInPrimary || (
    defendingPrimaryChampionId !== undefined &&
    leagueStandings.some(
      (r) => r.clubId === defendingPrimaryChampionId && r.qualificationTargetId === primaryContinentalId,
    )
  )
    ? 1
    : 0;

  for (const row of leagueStandings) {
    if (assignedAny.has(row.clubId)) {
      continue;
    }

    const zone = leagueRule.qualificationZones.find(
      (z) => row.position >= z.fromRank && row.position <= z.toRank,
    );

    if (zone) {
      if (zone.stage === 'preliminary') {
        addUnique(preliminaryByCompetition, zone.targetCompetitionId, row.clubId);
      } else {
        addUnique(byCompetition, zone.targetCompetitionId, row.clubId);
        if (zone.targetCompetitionId === primaryContinentalId) {
          assignedPrimary.add(row.clubId);
        }
      }
      assignedAny.add(row.clubId);
      continue;
    }

    if (extraSecondarySlots > 0) {
      addUnique(byCompetition, secondaryContinentalId, row.clubId);
      assignedAny.add(row.clubId);
      extraSecondarySlots--;
    }
  }

  return { byCompetition, preliminaryByCompetition };
}

/**
 * Simula uma fase de grupos (ex: 8 grupos de 4 times, avancando os 2 primeiros).
 */
export function simulateGroupStage(
  clubIds: ReadonlyArray<string>,
  groupSize: number,
  qualifiersPerGroup: number,
  year: number,
  startWeek: number,
  competitionId: string,
  matchRunner: KnockoutMatchRunner,
): GroupStageResult {
  const groupTables: LeagueStandingRow[][] = [];
  const qualifiedClubIds: string[] = [];
  const thirdPlacedClubIds: string[] = [];
  const fixtures: CalendarFixture[] = [];

  for (let g = 0; g * groupSize < clubIds.length; g++) {
    const groupClubs = clubIds.slice(g * groupSize, (g + 1) * groupSize);
    if (groupClubs.length < 2) {
      continue;
    }

    const groupRule: CompetitionRule = {
      id: `${competitionId}_g${g + 1}`,
      name: `Grupo ${g + 1}`,
      shortName: `G${g + 1}`,
      countryId: null,
      type: 'continental',
      minClubsRequired: 2,
      roundRobinTurns: 2,
      tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
      matchWeight: 2,
      clubIds: groupClubs,
      qualificationZones: [],
      cupStages: [],
    };

    const groupFixtures = generateRoundRobinFixtures(groupRule, year, startWeek);
    for (const f of groupFixtures) {
      const outcome = matchRunner(f.homeClubId, f.awayClubId, {
        neutralVenue: false,
        allowPenalties: false,
        isKnockout: false,
        isFinal: false,
        stageName: `grupo_${g + 1}`,
      });
      f.played = true;
      f.homeGoals = outcome.homeGoals;
      f.awayGoals = outcome.awayGoals;
    }

    fixtures.push(...groupFixtures);
    const table = computeLeagueStandings(groupRule, groupFixtures);
    groupTables.push(table);

    for (let idx = 0; idx < table.length; idx++) {
      if (idx < qualifiersPerGroup) {
        qualifiedClubIds.push(table[idx]!.clubId);
      } else if (idx === qualifiersPerGroup) {
        thirdPlacedClubIds.push(table[idx]!.clubId);
      }
    }
  }

  return { groupTables, qualifiedClubIds, thirdPlacedClubIds, fixtures };
}

export function simulateSingleMatchTrophy(
  competitionId: string,
  homeClubId: string,
  awayClubId: string,
  year: number,
  week: number,
  neutralVenue: boolean,
  legs: 1 | 2,
  matchRunner: KnockoutMatchRunner,
  penaltyDecider?: KnockoutPenaltyDecider,
) {
  return resolveKnockoutTie(
    {
      stageNumber: 1,
      name: 'Final',
      legs,
      tieResolution: legs === 1 ? 'penalties' : 'aggregateThenPenalties',
      splitGateRevenue: true,
      neutralVenue,
    },
    homeClubId,
    awayClubId,
    competitionId,
    year,
    week,
    1,
    1,
    true,
    matchRunner,
    penaltyDecider,
  );
}
