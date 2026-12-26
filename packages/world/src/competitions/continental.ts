import type { CalendarFixture, CompetitionRule } from '../schemas/index.js';
import {
  computeLeagueStandings,
  generateRoundRobinFixtures,
  type LeagueStandingRow,
} from './league.js';
import {
  largestPowerOfTwoAtMost,
  resolveKnockoutTie,
  selectDynamicCupParticipants,
  simulateKnockoutTournament,
  type KnockoutMatchRunner,
  type KnockoutPenaltyDecider,
  type KnockoutTournamentResult,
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

export interface ContinentalLeagueEntry {
  league: CompetitionRule;
  standings: ReadonlyArray<LeagueStandingRow>;
}

export interface ProportionalContinentalPoolOptions {
  competitionId: string;
  targetSlots: number;
  leagueEntries: ReadonlyArray<ContinentalLeagueEntry>;
  qualifiersByLeagueId?: ReadonlyMap<string, ContinentalQualificationResult>;
  fallbackClubIds?: ReadonlyArray<string>;
  explicitSeedClubIds?: ReadonlyArray<string>;
  defendingChampionId?: string;
  excludedClubIds?: ReadonlySet<string>;
  allowedClubIds?: ReadonlySet<string>;
}

export interface DynamicContinentalTournamentResult extends KnockoutTournamentResult {
  groupTables: LeagueStandingRow[][];
  thirdPlacedClubIds: string[];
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
      stages: [],
      usePromedioRelegation: false,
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

/**
 * Calcula dinamicamente a maior potencia de 2 suportada para uma competicao continental,
 * respeitando a existencia ou nao de torneio secundario no mesmo continente.
 */
export function computeDynamicContinentalTargetSize(
  availableClubsCount: number,
  desiredMax: number,
  hasSecondary: boolean,
  isSecondary: boolean,
  primarySelectedCount = 0,
): number {
  if (availableClubsCount < 2) {
    return 0;
  }

  const normalizedMax = Math.max(2, desiredMax);
  if (!hasSecondary) {
    return largestPowerOfTwoAtMost(Math.min(availableClubsCount, normalizedMax));
  }

  if (!isSecondary) {
    if (availableClubsCount >= normalizedMax * 2) {
      return largestPowerOfTwoAtMost(normalizedMax);
    }
    return largestPowerOfTwoAtMost(Math.max(2, Math.floor(availableClubsCount / 2)));
  }

  const cap = primarySelectedCount > 0 ? Math.min(normalizedMax, primarySelectedCount) : normalizedMax;
  return largestPowerOfTwoAtMost(Math.min(availableClubsCount, cap));
}

/**
 * Monta o pool de clubes para competicao continental de forma proporcional entre todas as
 * ligas/paises do continente (round-robin por posicao), sem duplicatas nem clubes excluidos.
 */
export function buildProportionalContinentalPool(
  options: ProportionalContinentalPoolOptions,
): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (clubId: string | undefined): void => {
    if (!clubId || seen.has(clubId)) return;
    if (options.excludedClubIds?.has(clubId)) return;
    if (options.allowedClubIds && !options.allowedClubIds.has(clubId)) return;
    seen.add(clubId);
    ordered.push(clubId);
  };

  pushUnique(options.defendingChampionId);

  const qualifierQueues: string[][] = [];
  const standingQueues: string[][] = [];

  for (const entry of options.leagueEntries) {
    const q = options.qualifiersByLeagueId?.get(entry.league.id);
    if (q) {
      qualifierQueues.push([
        ...(q.byCompetition[options.competitionId] ?? []),
        ...(q.preliminaryByCompetition[options.competitionId] ?? []),
      ]);
    }
    const standingList =
      entry.standings.length > 0
        ? entry.standings.map((row) => row.clubId)
        : entry.league.clubIds;
    standingQueues.push([...standingList]);
  }

  const maxQualLen = qualifierQueues.reduce((acc, q) => Math.max(acc, q.length), 0);
  for (let slotIdx = 0; slotIdx < maxQualLen; slotIdx++) {
    for (const queue of qualifierQueues) {
      pushUnique(queue[slotIdx]);
    }
  }

  for (const cid of options.fallbackClubIds ?? []) {
    pushUnique(cid);
  }

  const maxStandLen = standingQueues.reduce((acc, q) => Math.max(acc, q.length), 0);
  for (let rankIdx = 0; rankIdx < maxStandLen; rankIdx++) {
    for (const queue of standingQueues) {
      pushUnique(queue[rankIdx]);
    }
  }

  for (const cid of options.explicitSeedClubIds ?? []) {
    pushUnique(cid);
  }

  return selectDynamicCupParticipants(ordered, options.targetSlots);
}

/**
 * Executa competicao continental adaptando fase de grupos + mata-mata ao tamanho dinamico
 * (8+ clubes -> grupos de 4 + mata-mata; 2 ou 4 clubes -> mata-mata direto).
 */
export function simulateDynamicContinentalTournament(
  competition: CompetitionRule,
  participantClubIds: ReadonlyArray<string>,
  year: number,
  startWeek: number,
  matchRunner: KnockoutMatchRunner,
  penaltyDecider?: KnockoutPenaltyDecider,
): DynamicContinentalTournamentResult {
  const active = selectDynamicCupParticipants(participantClubIds);
  if (active.length < 2) {
    throw new Error(`Competicao continental '${competition.id}' exige ao menos 2 clubes.`);
  }

  if (active.length >= 8) {
    const groupRes = simulateGroupStage(
      active,
      4,
      2,
      year,
      startWeek,
      competition.id,
      matchRunner,
    );
    const koStartWeek = Math.min(46, startWeek + 8);
    const koRes = simulateKnockoutTournament(
      competition,
      groupRes.qualifiedClubIds,
      year,
      koStartWeek,
      matchRunner,
      penaltyDecider,
    );

    const dropDownByTarget: Record<string, string[]> = {};
    for (const [target, list] of Object.entries(koRes.droppedDownByTarget)) {
      dropDownByTarget[target] = [...list];
    }

    const configuredDropTarget = competition.cupStages.find(
      (s) => Boolean(s.dropDownToCompetitionId),
    )?.dropDownToCompetitionId;
    if (configuredDropTarget && groupRes.thirdPlacedClubIds.length > 0) {
      const merged = new Set([
        ...(dropDownByTarget[configuredDropTarget] ?? []),
        ...groupRes.thirdPlacedClubIds,
      ]);
      dropDownByTarget[configuredDropTarget] = Array.from(merged);
    }

    return {
      ...koRes,
      participantsUsed: active,
      droppedDownByTarget: dropDownByTarget,
      groupTables: groupRes.groupTables,
      thirdPlacedClubIds: groupRes.thirdPlacedClubIds,
      fixtures: [...groupRes.fixtures, ...koRes.fixtures],
    };
  }

  const koRes = simulateKnockoutTournament(
    competition,
    active,
    year,
    startWeek,
    matchRunner,
    penaltyDecider,
  );
  return {
    ...koRes,
    groupTables: [],
    thirdPlacedClubIds: [],
  };
}
