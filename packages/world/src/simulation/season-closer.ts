import {
  SCHEMA_VERSION,
  createSeededRng,
  simulateMatch,
  type SeededRng,
} from '@misterfc/engine';
import {
  buildProportionalContinentalPool,
  computeDynamicContinentalTargetSize,
  computeLeagueStandings,
  evaluateNationalTeamOffers,
  filterEligibleStateAndRegionalCompetitions,
  processSeasonNationalTeams,
  progressDeclarativeCompetitions,
  progressLiveTournaments,
  resolveContinentalQualifiers,
  resolveDynamicNationalCupParticipants,
  resolveFixtureAllowPenalties,
  resolveLeaguePromotionRelegation,
  simulateDynamicContinentalTournament,
  simulateKnockoutTournament,
  simulateSingleMatchTrophy,
  type ContinentalQualificationResult,
  type LeagueStandingRow,
} from '../competitions/index.js';
import {
  compressOldArchives,
  computeSeasonAwards,
  getClubTitlePoints,
  getManagerPlacementBonus,
  promoteAwardWinnersStarTier,
  recordClubPointsMatch,
  recordHeadToHead,
  updateClubHallOfFame,
} from '../history/index.js';
import {
  calculateSeasonPrizeMoney,
  compactOldFinanceTransactions,
  evaluateSeasonBoardAndJobOffers,
  fillClubManagerVacancies,
  getClubStadium,
  getEffectiveStadiumCapacity,
  postFinanceTransaction,
  processAnnualSquadRenewal,
  processAnnualSponsorshipRollover,
  resolveEndOfSeasonLoans,
  upsertAllClubsMonthlyFinanceSummaries,
} from '../management/index.js';
import type {
  CalendarFixture,
  Club,
  CompetitionRule,
  Continent,
  Manager,
  Player,
  PlayerSeasonTracker,
  SaveGame,
} from '../schemas/index.js';
import { addTitlePoints, indexPlayersByClub } from './match-effects.js';
import { buildInitialBoardGoals, buildSeasonCalendar } from './season-calendar.js';
import { buildClubTeamSheet } from './team-sheet-builder.js';

type RunMatchFn = (
  homeClubId: string,
  awayClubId: string,
  options: {
    neutralVenue: boolean;
    allowPenalties: boolean;
    isKnockout: boolean;
    isFinal: boolean;
    stageName: string;
  },
) => { homeGoals: number; awayGoals: number; winnerClubId?: string };

function closeStateAndRegionalCompetitions(
  save: SaveGame,
  year: number,
  managersByClubId: ReadonlyMap<string, Manager>,
): void {
  const stateRegionalComps = filterEligibleStateAndRegionalCompetitions(
    save.database.competitions,
    save.database.clubs,
  ).filter((c) => (c.type === 'state' || c.type === 'regional') && c.clubIds.length >= 2);

  for (const comp of stateRegionalComps) {
    const pipeline = save.season.stagePipelines?.[comp.id];
    const table = computeLeagueStandings(comp, save.season.fixtures, {
      pointsSystem: comp.pointsSystem ?? save.database.manifest.eraRules.pointsSystem,
    });
    if (table.length < 2 && !pipeline?.championClubId) continue;
    const champId = pipeline?.championClubId ?? table[0]!.clubId;
    const runnerUpId = pipeline?.runnerUpClubId ?? table[1]?.clubId ?? champId;

    const cmgr = managersByClubId.get(champId);
    if (cmgr) {
      cmgr.titlesCount++;
      cmgr.rankingPoints += getManagerPlacementBonus('state', 1, 1);
    }
    const rmgr = managersByClubId.get(runnerUpId);
    if (rmgr) {
      rmgr.rankingPoints += getManagerPlacementBonus('state', 1, 2);
    }
    addTitlePoints(save.clubTitlesRanking, champId, getClubTitlePoints('state', 1, 1));
    addTitlePoints(save.clubTitlesRanking, runnerUpId, getClubTitlePoints('state', 1, 2));

    save.defendingChampions[comp.id] = champId;
    save.trophyRoom.push({
      year,
      competitionId: comp.id,
      competitionName: comp.name,
      clubId: champId,
      managerId: cmgr?.id,
    });
    save.archives.push({
      year,
      competitionId: comp.id,
      championClubId: champId,
      runnerUpClubId: runnerUpId,
      silverBallPlayerIds: {},
      standings: table.map((r) => ({
        clubId: r.clubId,
        position: r.position,
        points: r.points,
        played: r.played,
        wins: r.wins,
        draws: r.draws,
        losses: r.losses,
        goalsFor: r.goalsFor,
        goalsAgainst: r.goalsAgainst,
      })),
      topScorers: [],
      detailedFixtures: save.season.fixtures.filter((f) => f.competitionId === comp.id),
      isPrimaryLeague: false,
      isCompressed: false,
      detailedFixtureCount: 0,
    });
  }
}

function finalizePendingLiveTournaments(
  save: SaveGame,
  rng: SeededRng,
  runMatch: RunMatchFn,
): void {
  const hasTournaments = Boolean(save.season.tournaments);
  const hasPipelines = Boolean(save.season.stagePipelines);
  if (!hasTournaments && !hasPipelines) return;
  let safetyRounds = 0;
  while (
    safetyRounds < 24 &&
    (Object.values(save.season.tournaments ?? {}).some((t) => t.phase !== 'finished') ||
      Object.values(save.season.stagePipelines ?? {}).some((p) => p.phase !== 'finished'))
  ) {
    safetyRounds++;
    const activeCompIds = new Set<string>([
      ...Object.values(save.season.tournaments ?? {})
        .filter((t) => t.phase !== 'finished')
        .map((t) => t.competitionId),
      ...Object.values(save.season.stagePipelines ?? {})
        .filter((p) => p.phase !== 'finished')
        .map((p) => p.competitionId),
    ]);
    let simulatedAny = false;
    for (const fixture of save.season.fixtures) {
      if (fixture.played || !activeCompIds.has(fixture.competitionId)) continue;
      const allowPens = resolveFixtureAllowPenalties(save, fixture);
      const res = runMatch(fixture.homeClubId, fixture.awayClubId, {
        neutralVenue: fixture.neutralVenue,
        allowPenalties: allowPens,
        isKnockout: fixture.isKnockout,
        isFinal: Boolean(fixture.isFinal),
        stageName: fixture.stageName ?? `fase_${fixture.round}`,
      });
      fixture.played = true;
      fixture.homeGoals = res.homeGoals;
      fixture.awayGoals = res.awayGoals;
      if (res.winnerClubId) {
        fixture.penaltyWinnerClubId = res.winnerClubId;
      }
      simulatedAny = true;
    }
    progressLiveTournaments(save, rng);
    progressDeclarativeCompetitions(save, rng);
    if (
      !simulatedAny &&
      !Object.values(save.season.stagePipelines ?? {}).some((p) => p.phase !== 'finished')
    ) {
      break;
    }
  }
}

function closeNationalCupsAndSupercup(
  save: SaveGame,
  year: number,
  leagues: ReadonlyArray<CompetitionRule>,
  primaryLeague: CompetitionRule | undefined,
  standingsByLeagueId: ReadonlyMap<string, LeagueStandingRow[]>,
  clubsById: ReadonlyMap<string, Club>,
  managersByClubId: ReadonlyMap<string, Manager>,
  goldenBallPlayerId: string | undefined,
  runMatch: RunMatchFn,
): { cupChampionsById: Map<string, string>; cupChampionByCountryId: Map<string, string> } {
  const cupChampionsById = new Map<string, string>();
  const cupChampionByCountryId = new Map<string, string>();

  for (const comp of save.database.competitions) {
    if (comp.type !== 'cup') {
      continue;
    }
    const liveCup = save.season.tournaments?.[comp.id];
    const pipelineCup = save.season.stagePipelines?.[comp.id];
    let cupChampionClubId: string;
    let cupRunnerUpClubId: string;
    let cupSemifinalistLoserIds: string[];
    let cupFixtures: CalendarFixture[];

    if (pipelineCup?.phase === 'finished' && pipelineCup.championClubId) {
      cupChampionClubId = pipelineCup.championClubId;
      cupRunnerUpClubId = pipelineCup.runnerUpClubId ?? cupChampionClubId;
      const lastKo = [...pipelineCup.stages]
        .reverse()
        .find((s) => s.roundLosersHistory.length >= 2);
      cupSemifinalistLoserIds = lastKo
        ? lastKo.roundLosersHistory[lastKo.roundLosersHistory.length - 2]!
        : [];
      cupFixtures = save.season.fixtures.filter((f) => f.competitionId === comp.id);
    } else if (liveCup?.phase === 'finished' && liveCup.championClubId) {
      cupChampionClubId = liveCup.championClubId;
      cupRunnerUpClubId = liveCup.runnerUpClubId ?? cupChampionClubId;
      const totalRounds = liveCup.roundLosersHistory.length;
      cupSemifinalistLoserIds = totalRounds >= 2 ? liveCup.roundLosersHistory[totalRounds - 2]! : [];
      cupFixtures = save.season.fixtures.filter((f) => f.competitionId === comp.id);
    } else {
      const cupParticipants = resolveDynamicNationalCupParticipants(
        comp,
        save.database.clubs,
        leagues,
        standingsByLeagueId,
      );
      if (cupParticipants.length < 2) {
        continue;
      }
      const cupRes = simulateKnockoutTournament(comp, cupParticipants, year, 10, runMatch);
      cupChampionClubId = cupRes.championClubId;
      cupRunnerUpClubId = cupRes.runnerUpClubId;
      cupSemifinalistLoserIds = cupRes.semifinalistLoserIds;
      cupFixtures = cupRes.fixtures;
    }

    cupChampionsById.set(comp.id, cupChampionClubId);
    if (comp.countryId) {
      cupChampionByCountryId.set(comp.countryId, cupChampionClubId);
    }

    const mgr = managersByClubId.get(cupChampionClubId);
    if (mgr) {
      mgr.titlesCount++;
      mgr.rankingPoints += getManagerPlacementBonus('cup', 1, 1);
    }
    const runnerMgr = managersByClubId.get(cupRunnerUpClubId);
    if (runnerMgr) {
      runnerMgr.rankingPoints += getManagerPlacementBonus('cup', 1, 2);
    }
    for (const semiId of cupSemifinalistLoserIds) {
      const sm = managersByClubId.get(semiId);
      if (sm) sm.rankingPoints += getManagerPlacementBonus('cup', 1, 'semi');
    }

    addTitlePoints(save.clubTitlesRanking, cupChampionClubId, getClubTitlePoints('cup', 1, 1));
    addTitlePoints(save.clubTitlesRanking, cupRunnerUpClubId, getClubTitlePoints('cup', 1, 2));
    for (const semiId of cupSemifinalistLoserIds) {
      addTitlePoints(save.clubTitlesRanking, semiId, getClubTitlePoints('cup', 1, 'semi'));
    }

    const champClub = clubsById.get(cupChampionClubId);
    if (champClub) {
      const prize = calculateSeasonPrizeMoney('cup', 1, 1);
      if (prize > 0) {
        postFinanceTransaction(save, champClub.id, 'premiacoes', prize, {
          year,
          month: 13,
          refId: comp.id,
          description: `Premiação campeão ${comp.shortName}`,
        });
      }
    }
    const runnerClub = clubsById.get(cupRunnerUpClubId);
    if (runnerClub) {
      const prize = calculateSeasonPrizeMoney('cup', 1, 2);
      if (prize > 0) {
        postFinanceTransaction(save, runnerClub.id, 'premiacoes', prize, {
          year,
          month: 13,
          refId: comp.id,
          description: `Premiação vice ${comp.shortName}`,
        });
      }
    }
    for (const semiId of cupSemifinalistLoserIds) {
      const semiClub = clubsById.get(semiId);
      if (semiClub) {
        const prize = calculateSeasonPrizeMoney('cup', 1, 3);
        if (prize > 0) {
          postFinanceTransaction(save, semiClub.id, 'premiacoes', prize, {
            year,
            month: 13,
            refId: comp.id,
            description: `Premiação semifinalista ${comp.shortName}`,
          });
        }
      }
    }

    save.trophyRoom.push({
      year,
      competitionId: comp.id,
      competitionName: comp.name,
      clubId: cupChampionClubId,
      managerId: mgr?.id,
    });

    save.archives.push({
      year,
      competitionId: comp.id,
      championClubId: cupChampionClubId,
      runnerUpClubId: cupRunnerUpClubId,
      goldenBallPlayerId,
      silverBallPlayerIds: {},
      standings: [],
      topScorers: [],
      detailedFixtures: cupFixtures,
      isPrimaryLeague: false,
      isCompressed: false,
      detailedFixtureCount: cupFixtures.length,
    });
  }

  const firstCup = save.database.competitions.find((c) => c.type === 'cup');
  const prevLeagueChamp = primaryLeague ? save.defendingChampions[primaryLeague.id] : undefined;
  const prevCupChamp = firstCup ? save.defendingChampions[firstCup.id] : undefined;
  if (
    save.archives.length > 0 &&
    prevLeagueChamp &&
    prevCupChamp &&
    prevLeagueChamp !== prevCupChamp
  ) {
    const superRes = simulateSingleMatchTrophy(
      'comp_supercopa',
      prevLeagueChamp,
      prevCupChamp,
      year,
      3,
      true,
      1,
      runMatch,
    );
    const smgr = managersByClubId.get(superRes.winnerClubId);
    if (smgr) {
      smgr.titlesCount++;
      smgr.rankingPoints += getManagerPlacementBonus('supercup', 1, 1);
    }
    save.trophyRoom.push({
      year,
      competitionId: 'comp_supercopa',
      competitionName: 'Supercopa Nacional',
      clubId: superRes.winnerClubId,
      managerId: smgr?.id,
    });
  }

  return { cupChampionsById, cupChampionByCountryId };
}

function closeContinentalCompetitions(
  save: SaveGame,
  year: number,
  leagues: ReadonlyArray<CompetitionRule>,
  standingsByLeagueId: ReadonlyMap<string, LeagueStandingRow[]>,
  cupChampionByCountryId: ReadonlyMap<string, string>,
  clubsById: ReadonlyMap<string, Club>,
  managersByClubId: ReadonlyMap<string, Manager>,
  goldenBallPlayerId: string | undefined,
  runMatch: RunMatchFn,
): void {
  const countriesById = new Map(save.database.manifest.countries.map((c) => [c.id, c]));
  const isSecondaryContinental = (comp: CompetitionRule): boolean =>
    comp.id.includes('sul_americana') || comp.id.includes('europa');

  const inferContinentalRegion = (comp: CompetitionRule): Continent => {
    if (comp.continent) {
      return comp.continent;
    }
    for (const lg of leagues) {
      if (
        lg.countryId &&
        lg.qualificationZones.some((z) => z.targetCompetitionId === comp.id)
      ) {
        const c = countriesById.get(lg.countryId);
        if (c) return c.continent;
      }
    }
    for (const cid of comp.clubIds) {
      const club = clubsById.get(cid);
      const c = club ? countriesById.get(club.countryId) : undefined;
      if (c) return c.continent;
    }
    return 'americaSul';
  };

  const continentalsByRegion = new Map<Continent, CompetitionRule[]>();
  for (const comp of save.database.competitions) {
    if (comp.type !== 'continental') continue;
    const region = inferContinentalRegion(comp);
    const list = continentalsByRegion.get(region) ?? [];
    list.push(comp);
    continentalsByRegion.set(region, list);
  }

  for (const [region, regionComps] of continentalsByRegion.entries()) {
    const orderedComps = [...regionComps].sort(
      (a, b) => Number(isSecondaryContinental(a)) - Number(isSecondaryContinental(b)),
    );
    const primaryComp = orderedComps.find((c) => !isSecondaryContinental(c)) ?? orderedComps[0];
    const secondaryComp = orderedComps.find((c) => isSecondaryContinental(c));
    if (!primaryComp) continue;

    const regionCountryIds = new Set(
      save.database.manifest.countries.filter((c) => c.continent === region).map((c) => c.id),
    );
    const regionClubs = save.database.clubs
      .filter((c) => regionCountryIds.has(c.countryId))
      .sort((a, b) => b.reputation - a.reputation);
    const regionClubIdsSet = new Set(regionClubs.map((c) => c.id));
    if (regionClubs.length < 2) continue;

    const topDivLeagues = leagues.filter(
      (l) =>
        (l.divisionLevel ?? 1) === 1 &&
        l.countryId !== null &&
        regionCountryIds.has(l.countryId),
    );
    const defendingPrimaryId = save.defendingChampions[primaryComp.id];
    const primaryId = primaryComp.id;
    const secondaryId = secondaryComp?.id ?? primaryComp.id;

    const leagueEntries: Array<{ league: CompetitionRule; standings: LeagueStandingRow[] }> = [];
    const qualifiersByLeagueId = new Map<string, ContinentalQualificationResult>();
    const clubsInTopLeagues = new Set<string>();

    for (const lg of topDivLeagues) {
      const lgStandings = standingsByLeagueId.get(lg.id) ?? [];
      for (const cid of lg.clubIds) {
        clubsInTopLeagues.add(cid);
      }
      leagueEntries.push({ league: lg, standings: lgStandings });
      if (lgStandings.length > 0) {
        const cupChampId = lg.countryId ? cupChampionByCountryId.get(lg.countryId) : undefined;
        const q = resolveContinentalQualifiers(
          lgStandings,
          lg,
          cupChampId,
          defendingPrimaryId && regionClubIdsSet.has(defendingPrimaryId)
            ? defendingPrimaryId
            : undefined,
          primaryId,
          secondaryId,
        );
        qualifiersByLeagueId.set(lg.id, q);
      }
    }

    const nonLeagueRegionClubs = regionClubs
      .filter((c) => !clubsInTopLeagues.has(c.id))
      .map((c) => c.id);

    const primaryParticipants = new Set<string>();
    const droppedByTarget = new Map<string, string[]>();

    for (const comp of orderedComps) {
      const isSecondary = isSecondaryContinental(comp);
      const liveCont = save.season.tournaments?.[comp.id];
      const pipelineCont = save.season.stagePipelines?.[comp.id];

      let contChampId: string;
      let contRunnerId: string;
      let contFixtures: CalendarFixture[];

      if (pipelineCont?.phase === 'finished' && pipelineCont.championClubId) {
        contChampId = pipelineCont.championClubId;
        contRunnerId = pipelineCont.runnerUpClubId ?? contChampId;
        contFixtures = save.season.fixtures.filter((f) => f.competitionId === comp.id);
        if (!isSecondary) {
          for (const cid of comp.clubIds) {
            primaryParticipants.add(cid);
          }
        }
        for (const [targetId, dropped] of Object.entries(pipelineCont.droppedDownByTarget)) {
          const list = droppedByTarget.get(targetId) ?? [];
          for (const did of dropped) {
            if (!list.includes(did)) list.push(did);
          }
          droppedByTarget.set(targetId, list);
        }
      } else if (liveCont?.phase === 'finished' && liveCont.championClubId) {
        contChampId = liveCont.championClubId;
        contRunnerId = liveCont.runnerUpClubId ?? contChampId;
        contFixtures = save.season.fixtures.filter((f) => f.competitionId === comp.id);
        if (!isSecondary) {
          for (const cid of liveCont.participants) {
            primaryParticipants.add(cid);
          }
        }
        for (const [targetId, dropped] of Object.entries(liveCont.droppedDownByTarget)) {
          const list = droppedByTarget.get(targetId) ?? [];
          for (const did of dropped) {
            if (!list.includes(did)) list.push(did);
          }
          droppedByTarget.set(targetId, list);
        }
      } else {
        const droppedIntoThis = droppedByTarget.get(comp.id) ?? [];
        const droppedSet = new Set(droppedIntoThis);

        const excludedClubIds = isSecondary
          ? new Set([...primaryParticipants].filter((cid) => !droppedSet.has(cid)))
          : undefined;

        const availableCount = isSecondary
          ? regionClubs.filter((c) => !excludedClubIds?.has(c.id)).length
          : regionClubs.length;

        const targetSlots = computeDynamicContinentalTargetSize(
          availableCount,
          Math.max(2, comp.minClubsRequired),
          Boolean(secondaryComp && secondaryComp.id !== primaryComp.id),
          isSecondary,
          primaryParticipants.size,
        );
        if (targetSlots < 2) {
          continue;
        }

        const pool = buildProportionalContinentalPool({
          competitionId: comp.id,
          targetSlots,
          leagueEntries,
          qualifiersByLeagueId,
          fallbackClubIds: isSecondary
            ? [...droppedIntoThis, ...nonLeagueRegionClubs]
            : nonLeagueRegionClubs,
          explicitSeedClubIds: comp.clubIds,
          defendingChampionId: !isSecondary ? save.defendingChampions[comp.id] : undefined,
          excludedClubIds,
          allowedClubIds: regionClubIdsSet,
        });

        if (pool.length < 2) {
          continue;
        }

        const contRes = simulateDynamicContinentalTournament(comp, pool, year, 25, runMatch);
        contChampId = contRes.championClubId;
        contRunnerId = contRes.runnerUpClubId;
        contFixtures = contRes.fixtures;

        if (!isSecondary) {
          for (const cid of contRes.participantsUsed) {
            primaryParticipants.add(cid);
          }
        }
        for (const [targetId, dropped] of Object.entries(contRes.droppedDownByTarget)) {
          const list = droppedByTarget.get(targetId) ?? [];
          for (const did of dropped) {
            if (!list.includes(did)) list.push(did);
          }
          droppedByTarget.set(targetId, list);
        }
      }

      save.defendingChampions[comp.id] = contChampId;

      const cmgr = managersByClubId.get(contChampId);
      if (cmgr) {
        cmgr.titlesCount++;
        cmgr.rankingPoints += getManagerPlacementBonus('continental', 1, 1, isSecondary);
      }
      const crunner = managersByClubId.get(contRunnerId);
      if (crunner) {
        crunner.rankingPoints += getManagerPlacementBonus('continental', 1, 2, isSecondary);
      }

      addTitlePoints(
        save.clubTitlesRanking,
        contChampId,
        getClubTitlePoints('continental', 1, 1, isSecondary),
      );
      addTitlePoints(
        save.clubTitlesRanking,
        contRunnerId,
        getClubTitlePoints('continental', 1, 2, isSecondary),
      );

      const contChampClub = clubsById.get(contChampId);
      if (contChampClub) {
        const prize = calculateSeasonPrizeMoney('continental', 1, 1);
        if (prize > 0) {
          postFinanceTransaction(save, contChampClub.id, 'premiacoes', prize, {
            year,
            month: 13,
            refId: comp.id,
            description: `Premiação campeão ${comp.shortName}`,
          });
        }
      }
      const contRunnerClub = clubsById.get(contRunnerId);
      if (contRunnerClub) {
        const prize = calculateSeasonPrizeMoney('continental', 1, 2);
        if (prize > 0) {
          postFinanceTransaction(save, contRunnerClub.id, 'premiacoes', prize, {
            year,
            month: 13,
            refId: comp.id,
            description: `Premiação vice ${comp.shortName}`,
          });
        }
      }

      save.trophyRoom.push({
        year,
        competitionId: comp.id,
        competitionName: comp.name,
        clubId: contChampId,
        managerId: cmgr?.id,
      });

      save.archives.push({
        year,
        competitionId: comp.id,
        championClubId: contChampId,
        runnerUpClubId: contRunnerId,
        goldenBallPlayerId,
        silverBallPlayerIds: {},
        standings: [],
        topScorers: [],
        detailedFixtures: contFixtures,
        isPrimaryLeague: false,
        isCompressed: false,
        detailedFixtureCount: contFixtures.length,
      });
    }
  }
}

function archiveLeaguesAndUpdateHistory(
  save: SaveGame,
  year: number,
  leagues: ReadonlyArray<CompetitionRule>,
  standingsByLeagueId: ReadonlyMap<string, LeagueStandingRow[]>,
  cupChampionsById: ReadonlyMap<string, string>,
  clubsById: ReadonlyMap<string, Club>,
  playersById: ReadonlyMap<string, Player>,
  managersByClubId: ReadonlyMap<string, Manager>,
  trackersList: ReadonlyArray<PlayerSeasonTracker>,
  awards: ReturnType<typeof computeSeasonAwards>,
): void {
  const majorChampions = new Set<string>(Array.from(cupChampionsById.values()));

  for (const league of leagues) {
    const table = standingsByLeagueId.get(league.id) ?? [];
    if (table.length < 2) {
      continue;
    }

    const pipeline = save.season.stagePipelines?.[league.id];
    const championClubId = pipeline?.championClubId ?? table[0]!.clubId;
    const runnerUpClubId = pipeline?.runnerUpClubId ?? table[1]!.clubId;
    const divLevel = league.divisionLevel ?? 1;
    save.defendingChampions[league.id] = championClubId;
    if (divLevel === 1) {
      majorChampions.add(championClubId);
    }

    for (const row of table) {
      const leagueClub = clubsById.get(row.clubId);
      if (leagueClub) {
        const prize = calculateSeasonPrizeMoney('league', divLevel, row.position);
        if (prize > 0) {
          postFinanceTransaction(save, leagueClub.id, 'premiacoes', prize, {
            year,
            month: 13,
            refId: league.id,
            description: `Premiação ${row.position}º lugar ${league.shortName}`,
          });
        }
      }
      const mgr = managersByClubId.get(row.clubId);
      if (mgr) {
        if (row.clubId === championClubId) {
          mgr.titlesCount++;
        }
        mgr.rankingPoints += getManagerPlacementBonus('league', divLevel, row.position);
      }
      addTitlePoints(
        save.clubTitlesRanking,
        row.clubId,
        getClubTitlePoints('league', divLevel, row.position),
      );
    }

    const champMgr = managersByClubId.get(championClubId);
    save.trophyRoom.push({
      year,
      competitionId: league.id,
      competitionName: league.name,
      clubId: championClubId,
      managerId: champMgr?.id,
    });

    const leagueFixtures = save.season.fixtures.filter((f) => f.competitionId === league.id);
    save.archives.push({
      year,
      competitionId: league.id,
      championClubId,
      runnerUpClubId,
      goldenBallPlayerId: divLevel === 1 ? awards.goldenBallPlayerId : undefined,
      silverBallPlayerIds:
        divLevel === 1 ? (awards.silverBallPlayerIds as Record<string, string>) : {},
      standings: table.map((r) => ({
        clubId: r.clubId,
        position: r.position,
        points: r.points,
        played: r.played,
        wins: r.wins,
        draws: r.draws,
        losses: r.losses,
        goalsFor: r.goalsFor,
        goalsAgainst: r.goalsAgainst,
      })),
      topScorers: divLevel === 1 ? awards.topScorers : [],
      detailedFixtures: leagueFixtures,
      isPrimaryLeague: divLevel === 1,
      isCompressed: false,
      detailedFixtureCount: leagueFixtures.length,
    });
  }

  for (const [compId, champId] of cupChampionsById.entries()) {
    save.defendingChampions[compId] = champId;
  }

  const trackersByClub = new Map<string, PlayerSeasonTracker[]>();
  for (const tracker of trackersList) {
    let list = trackersByClub.get(tracker.clubId);
    if (!list) {
      list = [];
      trackersByClub.set(tracker.clubId, list);
    }
    list.push(tracker);

    const player = playersById.get(tracker.playerId);
    if (player && tracker.matchesInNaturalPos > 0) {
      player.careerHistory.push({
        seasonYear: year,
        clubId: tracker.clubId,
        matches: tracker.matchesInNaturalPos,
        goals: tracker.goals,
        assists: tracker.assists,
        averageRating:
          tracker.ratingCount > 0
            ? Math.round((tracker.ratingSum / tracker.ratingCount) * 10) / 10
            : 6.5,
      });
    }
  }

  for (const club of save.database.clubs) {
    updateClubHallOfFame(
      club,
      trackersByClub.get(club.id) ?? [],
      playersById,
      majorChampions.has(club.id),
    );
  }
}

function applyPromotionsAndRelegations(
  leagues: ReadonlyArray<CompetitionRule>,
  standingsByLeagueId: ReadonlyMap<string, LeagueStandingRow[]>,
  runMatch: RunMatchFn,
): void {
  const leaguesByCountry = new Map<string, CompetitionRule[]>();
  for (const lg of leagues) {
    const key = lg.countryId ?? 'global';
    const arr = leaguesByCountry.get(key) ?? [];
    arr.push(lg);
    leaguesByCountry.set(key, arr);
  }

  for (const countryLeagues of leaguesByCountry.values()) {
    for (let i = 0; i < countryLeagues.length - 1; i++) {
      const upper = countryLeagues[i]!;
      const lower = countryLeagues[i + 1]!;
      if (!upper.relegation) {
        continue;
      }
      const upperTable = standingsByLeagueId.get(upper.id) ?? [];
      const lowerTable = standingsByLeagueId.get(lower.id) ?? [];

      const outcome = resolveLeaguePromotionRelegation(
        upper,
        upperTable,
        lower,
        lowerTable,
        (homeId, awayId, legs, neutral) => {
          if (legs === 1) {
            const single = runMatch(homeId, awayId, {
              neutralVenue: neutral,
              allowPenalties: true,
              isKnockout: true,
              isFinal: false,
              stageName: 'playoff_acesso',
            });
            const winner =
              single.homeGoals > single.awayGoals
                ? homeId
                : single.awayGoals > single.homeGoals
                  ? awayId
                  : (single.winnerClubId ?? homeId);
            return {
              winnerClubId: winner,
              loserClubId: winner === homeId ? awayId : homeId,
            };
          }

          const leg1 = runMatch(homeId, awayId, {
            neutralVenue: neutral,
            allowPenalties: false,
            isKnockout: true,
            isFinal: false,
            stageName: 'playoff_ida',
          });
          const leg2 = runMatch(awayId, homeId, {
            neutralVenue: neutral,
            allowPenalties: false,
            isKnockout: true,
            isFinal: false,
            stageName: 'playoff_volta',
          });
          const homeAgg = leg1.homeGoals + leg2.awayGoals;
          const awayAgg = leg1.awayGoals + leg2.homeGoals;
          let winner: string;
          if (homeAgg > awayAgg) {
            winner = homeId;
          } else if (awayAgg > homeAgg) {
            winner = awayId;
          } else {
            const tb = runMatch(awayId, homeId, {
              neutralVenue: true,
              allowPenalties: true,
              isKnockout: true,
              isFinal: false,
              stageName: 'playoff_penaltis',
            });
            winner = tb.winnerClubId ?? homeId;
          }
          return {
            winnerClubId: winner,
            loserClubId: winner === homeId ? awayId : homeId,
          };
        },
      );

      upper.clubIds = outcome.nextUpperClubIds;
      lower.clubIds = outcome.nextLowerClubIds;
    }
  }
}

/**
 * Encerra a temporada atual: resolve copas/continentais/supercopa, premiacoes, Hall da Fama,
 * acesso/rebaixamento, compressao de historico pos-5 anos e inicia o proximo ano.
 */
export function closeSeason(save: SaveGame, injectedRng?: SeededRng): SaveGame {
  const rng = injectedRng ?? createSeededRng(save.seed + save.season.year * 997);
  const year = save.season.year;

  const clubsById = new Map<string, Club>(save.database.clubs.map((c) => [c.id, c]));
  const playersById = new Map<string, Player>(save.database.players.map((p) => [p.id, p]));
  const playersByClubId = indexPlayersByClub(save.database.players);
  const managersByClubId = new Map<string, Manager>();
  for (const mgr of save.database.managers) {
    if (mgr.clubId) {
      managersByClubId.set(mgr.clubId, mgr);
    }
  }

  let extraSeed = 1;
  const runMatch: RunMatchFn = (homeClubId, awayClubId, options) => {
    const homeClub = clubsById.get(homeClubId)!;
    const awayClub = clubsById.get(awayClubId)!;
    const homeTeam = buildClubTeamSheet(homeClub, playersByClubId.get(homeClub.id) ?? []);
    const awayTeam = buildClubTeamSheet(awayClub, playersByClubId.get(awayClub.id) ?? []);
    const homeStadium = getClubStadium(save.database, homeClub);
    const res = simulateMatch(
      {
        schemaVersion: SCHEMA_VERSION,
        homeTeam,
        awayTeam,
        config: {
          seed: save.seed + year * 50_000 + extraSeed++,
          neutralVenue: options.neutralVenue,
          isFinal: options.isFinal,
          isKnockout: options.isKnockout,
          allowPenalties: options.allowPenalties,
          matchWeight: options.isFinal ? 2.5 : 1.5,
          stadiumCapacity: getEffectiveStadiumCapacity(homeStadium),
          pitchCondition: homeStadium.pitchCondition,
          maxSubstitutions: save.database.manifest.eraRules.maxSubstitutions,
          mode: 'fast',
        },
      },
      rng,
    );

    recordHeadToHead(save.headToHead, homeClub.id, awayClub.id, res.homeGoals, res.awayGoals);
    recordClubPointsMatch(
      save.clubPointsRanking,
      homeClub.id,
      awayClub.id,
      res.homeGoals,
      res.awayGoals,
    );

    return {
      homeGoals: res.homeGoals,
      awayGoals: res.awayGoals,
      winnerClubId: res.penaltyShootout?.winnerTeamId,
    };
  };

  const leagues = save.database.competitions
    .filter((c) => c.type === 'league' && c.clubIds.length >= 2)
    .sort((a, b) => (a.divisionLevel ?? 99) - (b.divisionLevel ?? 99));

  const standingsByLeagueId = new Map<string, LeagueStandingRow[]>();
  const manifestPoints = save.database.manifest.eraRules.pointsSystem;
  const computeLeaguesStandings = () => {
    for (const league of leagues) {
      const pointsSystem = league.pointsSystem ?? manifestPoints;
      const standingFixtures =
        league.stages.length > 0
          ? save.season.fixtures.filter((f) => {
              if (f.competitionId !== league.id || f.isKnockout) return false;
              const stage = league.stages.find((s) => s.id === f.stageId);
              return stage ? stage.countsForStandings !== false : true;
            })
          : save.season.fixtures;

      let promedioByClubId: Map<string, number> | undefined;
      if (league.usePromedioRelegation) {
        const provisional = computeLeagueStandings(league, standingFixtures, {
          pointsSystem,
        });
        promedioByClubId = new Map<string, number>();
        for (const row of provisional) {
          const hist = save.clubPromedioHistory[row.clubId] ?? [];
          const recent = hist.filter((h) => h.year !== year).slice(-2);
          const totPts = recent.reduce((acc, h) => acc + h.points, 0) + row.points;
          const totPlayed = recent.reduce((acc, h) => acc + h.played, 0) + row.played;
          promedioByClubId.set(
            row.clubId,
            totPlayed > 0 ? Math.round((totPts / totPlayed) * 1000) / 1000 : 0,
          );
        }
      }

      standingsByLeagueId.set(
        league.id,
        computeLeagueStandings(league, standingFixtures, {
          pointsSystem,
          ...(promedioByClubId ? { promedioByClubId } : {}),
        }),
      );
    }
  };
  computeLeaguesStandings();

  const primaryLeague =
    leagues.find((l) => l.countryId === 'country_bra' && (l.divisionLevel ?? 1) === 1) ??
    leagues[0];

  finalizePendingLiveTournaments(save, rng, runMatch);
  // Recalcula classificacoes apos finalizar etapas pendentes de ligas declarativas (ex: Apertura/Clausura)
  computeLeaguesStandings();

  // Persiste historico de promedio para ligas com usePromedioRelegation
  for (const league of leagues) {
    if (!league.usePromedioRelegation) continue;
    const table = standingsByLeagueId.get(league.id) ?? [];
    for (const row of table) {
      const hist = (save.clubPromedioHistory[row.clubId] ?? []).filter(
        (h) => h.year !== year && year - h.year <= 4,
      );
      hist.push({ year, points: row.points, played: row.played });
      save.clubPromedioHistory[row.clubId] = hist;
    }
  }

  closeStateAndRegionalCompetitions(save, year, managersByClubId);

  const trackersList = Object.values(save.playerSeasonStats);
  const awards = computeSeasonAwards(
    trackersList,
    playersById,
    primaryLeague?.clubIds.length ?? 20,
  );
  promoteAwardWinnersStarTier(
    save.database.players,
    awards.goldenBallPlayerId,
    awards.topScorers[0]?.playerId,
  );

  const { cupChampionsById, cupChampionByCountryId } = closeNationalCupsAndSupercup(
    save,
    year,
    leagues,
    primaryLeague,
    standingsByLeagueId,
    clubsById,
    managersByClubId,
    awards.goldenBallPlayerId,
    runMatch,
  );

  closeContinentalCompetitions(
    save,
    year,
    leagues,
    standingsByLeagueId,
    cupChampionByCountryId,
    clubsById,
    managersByClubId,
    awards.goldenBallPlayerId,
    runMatch,
  );

  archiveLeaguesAndUpdateHistory(
    save,
    year,
    leagues,
    standingsByLeagueId,
    cupChampionsById,
    clubsById,
    playersById,
    managersByClubId,
    trackersList,
    awards,
  );

  applyPromotionsAndRelegations(leagues, standingsByLeagueId, runMatch);

  evaluateSeasonBoardAndJobOffers(save, standingsByLeagueId);
  processAnnualSponsorshipRollover(save, standingsByLeagueId, cupChampionByCountryId, rng);
  upsertAllClubsMonthlyFinanceSummaries(save, year, 13);
  compactOldFinanceTransactions(save, year);
  processSeasonNationalTeams(save, rng);
  evaluateNationalTeamOffers(save);
  resolveEndOfSeasonLoans(save);
  processAnnualSquadRenewal(save, rng);
  fillClubManagerVacancies(save, rng, { forceFillAll: true });

  save.archives = compressOldArchives(save.archives, year, 5);
  save.playerSeasonStats = {};
  save.recentMatchReports = [];

  const nextYear = year + 1;
  save.boardGoals = [
    ...save.boardGoals.filter((g) => g.seasonYear >= year - 2),
    ...buildInitialBoardGoals(save.database, nextYear),
  ];
  const nextCalendar = buildSeasonCalendar(save.database, nextYear, {
    standingsByLeagueId,
    cupChampionByCountryId,
    defendingChampions: save.defendingChampions,
  });
  save.season = {
    year: nextYear,
    currentWeek: 1,
    fixtures: nextCalendar.fixtures,
    tournaments: nextCalendar.tournaments,
    stagePipelines: nextCalendar.stagePipelines,
  };

  return save;
}
