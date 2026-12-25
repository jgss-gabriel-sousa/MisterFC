import {
  SCHEMA_VERSION,
  createSeededRng,
  simulateMatch,
  type MatchInput,
  type MatchResult,
  type SeededRng,
  type TeamSheet,
} from '@misterfc/engine';
import {
  buildProportionalContinentalPool,
  computeDynamicContinentalTargetSize,
  computeLeagueStandings,
  evaluateNationalTeamOffers,
  filterEligibleStateAndRegionalCompetitions,
  generateRoundRobinFixtures,
  initializeNationalTeamRanking,
  initializeNationsLeagueDivisions,
  initializeSeasonTournaments,
  processSeasonNationalTeams,
  progressLiveTournaments,
  resolveContinentalQualifiers,
  resolveDynamicNationalCupParticipants,
  resolveFixtureAllowPenalties,
  resolveLeaguePromotionRelegation,
  simulateDynamicContinentalTournament,
  simulateKnockoutTournament,
  simulateSingleMatchTrophy,
  type ContinentalQualificationResult,
  type InitializeTournamentsOptions,
  type LeagueStandingRow,
} from '../competitions/index.js';
import {
  calculateMatchManagerPoints,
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
  SAVE_SCHEMA_VERSION,
  SaveGameSchema,
  type CalendarFixture,
  type Club,
  type CompetitionRule,
  type Continent,
  type DatabasePack,
  type Manager,
  type Player,
  type PlayerSeasonTracker,
  type SaveGame,
} from '../schemas/index.js';
import {
  calculateMatchGateRevenue,
  calculateSeasonPrizeMoney,
  evaluateSeasonBoardAndJobOffers,
  generateBoardGoal,
  getDmEnergyRecoveryBonus,
  getDmWeeklyRecoveryDays,
  processAnnualSquadRenewal,
  processMonthlyClubFinances,
  processMonthlyContracts,
  processMonthlyTraining,
  processWeeklyScouting,
  resolveEndOfSeasonLoans,
  updateAnnualClubSponsorship,
  updatePostMatchReputationAndTrust,
} from '../management/index.js';
import { hydrateDatabasePlayers } from './roster-hydrator.js';
import { buildClubTeamSheet, getRivalryWeightMultiplier } from './team-sheet-builder.js';

export interface CreateSaveOptions {
  saveId: string;
  seed: number;
  startYear?: number;
  humanManagerIds: string[];
  createdAtIso?: string;
}

function buildInitialBoardGoals(database: DatabasePack, year: number) {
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

function buildSeasonCalendar(
  database: DatabasePack,
  year: number,
  options?: InitializeTournamentsOptions,
) {
  const fixtures: CalendarFixture[] = [];
  const stateRegionalComps = filterEligibleStateAndRegionalCompetitions(
    database.competitions,
    database.clubs,
  ).filter((c) => (c.type === 'state' || c.type === 'regional') && c.clubIds.length >= 2);

  for (const comp of stateRegionalComps) {
    fixtures.push(...generateRoundRobinFixtures(comp, year, 1, 8));
  }

  const hasStateRegional = stateRegionalComps.length > 0;
  const leagueStart = hasStateRegional ? 10 : 1;
  const leagueEnd = hasStateRegional ? 50 : 51;

  for (const comp of database.competitions) {
    if (comp.type === 'league' && comp.clubIds.length >= 2) {
      fixtures.push(...generateRoundRobinFixtures(comp, year, leagueStart, leagueEnd));
    }
  }

  const tournamentsInit = initializeSeasonTournaments(database, year, options);
  fixtures.push(...tournamentsInit.fixtures);

  return {
    fixtures,
    tournaments: tournamentsInit.tournaments,
  };
}

/**
 * Cria um novo SaveGame inicializando calendario da temporada e validando o contrato.
 */
export function createSaveGame(database: DatabasePack, options: CreateSaveOptions): SaveGame {
  const year = options.startYear ?? 2026;
  const hydratedDatabase = hydrateDatabasePlayers(
    structuredClone(database),
    createSeededRng(options.seed + 7919),
  );
  const calendar = buildSeasonCalendar(hydratedDatabase, year);
  const nationalTeamRanking = initializeNationalTeamRanking(
    hydratedDatabase.manifest.countries,
    hydratedDatabase.players,
  );
  const nationsLeagueDivisions = initializeNationsLeagueDivisions(
    hydratedDatabase.manifest.countries,
    nationalTeamRanking,
  );
  const createdAtIso = options.createdAtIso ?? '2026-01-01T00:00:00.000Z';
  const save: SaveGame = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    saveId: options.saveId,
    seed: options.seed,
    createdAtIso,
    updatedAtIso: createdAtIso,
    humanManagerIds: [...options.humanManagerIds],
    season: {
      year,
      currentWeek: 1,
      fixtures: calendar.fixtures,
      tournaments: calendar.tournaments,
    },
    database: hydratedDatabase,
    activeOffers: [],
    scoutAssignments: [],
    scoutReports: [],
    archives: [],
    headToHead: {},
    clubPointsRanking: {},
    clubTitlesRanking: {},
    trophyRoom: [],
    playerSeasonStats: {},
    defendingChampions: {},
    boardGoals: buildInitialBoardGoals(hydratedDatabase, year),
    monthlyFinances: [],
    jobOffers: [],
    retiredPlayerIds: [],
    nationalTeamRanking,
    nationalTeamCallUps: {},
    nationalTeamOffers: [],
    nationalTeamHistory: [],
    nationsLeagueDivisions,
    worldCupQualifiersPool: [],
    messages: [],
    customLineups: {},
  };

  evaluateNationalTeamOffers(save);
  return SaveGameSchema.parse(save);
}

function indexPlayersByClub(players: ReadonlyArray<Player>): Map<string, Player[]> {
  const byClub = new Map<string, Player[]>();
  for (const p of players) {
    if (!p.clubId) {
      continue;
    }
    let list = byClub.get(p.clubId);
    if (!list) {
      list = [];
      byClub.set(p.clubId, list);
    }
    list.push(p);
  }
  return byClub;
}

function distributeFastSimPlayerStats(
  trackers: Record<string, PlayerSeasonTracker>,
  startersIds: ReadonlyArray<string>,
  playersById: ReadonlyMap<string, Player>,
  clubId: string,
  competitionId: string,
  goalsScored: number,
  goalsConceded: number,
  rng: SeededRng,
): void {
  const won = goalsScored > goalsConceded;
  const drew = goalsScored === goalsConceded;
  const baseRating = won ? 7.1 : drew ? 6.5 : 5.9;

  const starterPlayers: Player[] = [];
  for (const id of startersIds) {
    const p = playersById.get(id);
    if (p) {
      starterPlayers.push(p);
      let tr = trackers[p.id];
      if (!tr) {
        tr = {
          playerId: p.id,
          clubId,
          naturalPosition: p.position,
          matchesInNaturalPos: 0,
          goals: 0,
          assists: 0,
          ratingSum: 0,
          ratingCount: 0,
        };
        trackers[p.id] = tr;
      }
      tr.matchesInNaturalPos++;
      const perf = Math.max(
        4.5,
        Math.min(9.8, baseRating + (p.currentAbility - 75) / 40 + (rng.next() - 0.5) * 0.8),
      );
      tr.ratingSum += perf;
      tr.ratingCount++;
    }
  }

  const outfield = starterPlayers.filter((p) => !p.isGoalkeeper);
  if (outfield.length === 0) {
    return;
  }

  for (let g = 0; g < goalsScored; g++) {
    const scorer = rng.pickWeighted(
      outfield.map((p) => ({
        item: p,
        weight:
          (p.position === 'ATA' ? 4 : p.position === 'MEI' ? 2 : 0.4) *
          Math.max(10, p.attributes.finalizacao),
      })),
    );
    const scorerTracker = trackers[scorer.id];
    if (scorerTracker) {
      scorerTracker.goals++;
      if (!scorerTracker.competitionGoals) {
        scorerTracker.competitionGoals = {};
      }
      scorerTracker.competitionGoals[competitionId] =
        (scorerTracker.competitionGoals[competitionId] ?? 0) + 1;
      scorerTracker.ratingSum += 0.9;
    }

    const creators = outfield.filter((p) => p.id !== scorer.id);
    if (creators.length > 0) {
      const creator = rng.pickWeighted(
        creators.map((p) => ({
          item: p,
          weight: (p.position === 'MEI' ? 2.5 : 1) * Math.max(10, p.attributes.visaoJogo),
        })),
      );
      const creatorTracker = trackers[creator.id];
      if (creatorTracker) {
        creatorTracker.assists++;
        creatorTracker.ratingSum += 0.4;
      }
    }
  }
}

function addTitlePoints(
  ranking: Record<string, number>,
  clubId: string,
  points: number,
): void {
  if (points <= 0) return;
  ranking[clubId] = (ranking[clubId] ?? 0) + points;
}

function applyMatchEffectsToSave(
  save: SaveGame,
  fixture: CalendarFixture,
  homeClub: Club,
  awayClub: Club,
  comp: CompetitionRule,
  result: MatchResult,
  managersByClubId: ReadonlyMap<string, Manager>,
): void {
  fixture.played = true;
  fixture.homeGoals = result.homeGoals;
  fixture.awayGoals = result.awayGoals;
  if (result.penaltyShootout?.winnerTeamId) {
    fixture.penaltyWinnerClubId = result.penaltyShootout.winnerTeamId;
  }

  recordHeadToHead(
    save.headToHead,
    homeClub.id,
    awayClub.id,
    result.homeGoals,
    result.awayGoals,
  );
  recordClubPointsMatch(
    save.clubPointsRanking,
    homeClub.id,
    awayClub.id,
    result.homeGoals,
    result.awayGoals,
  );

  const splitGate = comp.type !== 'league' || fixture.neutralVenue;
  const gateSplit = calculateMatchGateRevenue(result.stats.attendance, homeClub, splitGate);
  homeClub.finances.balance += gateSplit.homeRevenue;
  awayClub.finances.balance += gateSplit.awayRevenue;

  updatePostMatchReputationAndTrust(
    homeClub,
    awayClub,
    result.homeGoals,
    result.awayGoals,
    comp.matchWeight,
  );

  const divLevel = comp.divisionLevel ?? 1;
  const homeOutcome =
    result.homeGoals > result.awayGoals
      ? 'win'
      : result.homeGoals === result.awayGoals
        ? 'draw'
        : 'loss';
  const awayOutcome =
    result.awayGoals > result.homeGoals
      ? 'win'
      : result.awayGoals === result.homeGoals
        ? 'draw'
        : 'loss';

  const homeMgr = managersByClubId.get(homeClub.id);
  if (homeMgr) {
    homeMgr.rankingPoints += calculateMatchManagerPoints(homeOutcome, divLevel, comp.type, false);
  }
  const awayMgr = managersByClubId.get(awayClub.id);
  if (awayMgr) {
    awayMgr.rankingPoints += calculateMatchManagerPoints(awayOutcome, divLevel, comp.type, true);
  }
}

function compareScheduledFixtures(a: CalendarFixture, b: CalendarFixture): number {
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

export function buildFixtureMatchInput(
  save: SaveGame,
  fixture: CalendarFixture,
  customTeamSheets?: Partial<Record<string, TeamSheet>>,
): MatchInput | null {
  const homeClub = save.database.clubs.find((c) => c.id === fixture.homeClubId);
  const awayClub = save.database.clubs.find((c) => c.id === fixture.awayClubId);
  const comp = save.database.competitions.find((c) => c.id === fixture.competitionId);
  if (!homeClub || !awayClub || !comp) {
    return null;
  }

  const homeTeam =
    customTeamSheets?.[homeClub.id] ??
    buildClubTeamSheet(
      homeClub,
      save.database.players.filter((p) => p.clubId === homeClub.id),
    );
  const awayTeam =
    customTeamSheets?.[awayClub.id] ??
    buildClubTeamSheet(
      awayClub,
      save.database.players.filter((p) => p.clubId === awayClub.id),
    );
  const rivalryMult = getRivalryWeightMultiplier(
    homeClub.id,
    awayClub.id,
    save.database.rivalries,
  );

  return {
    schemaVersion: SCHEMA_VERSION,
    homeTeam,
    awayTeam,
    config: {
      seed: save.seed + save.season.year * 10_000 + fixture.week * 1_000 + fixture.round,
      neutralVenue: fixture.neutralVenue,
      isFinal: Boolean(fixture.isFinal),
      isKnockout: fixture.isKnockout,
      allowPenalties: resolveFixtureAllowPenalties(save, fixture),
      matchWeight: Math.min(5, comp.matchWeight * rivalryMult),
      stadiumCapacity: homeClub.stadiumCapacity,
      pitchCondition: homeClub.pitchCondition,
      mode: 'full',
    },
  };
}

/**
 * Registra o resultado de uma partida simulada interativamente (ex: Dia de Jogo humano),
 * aplicando efeitos economicos, ranking, estatisticas reais e estados clinicos/disciplinares.
 */
export function recordCompletedMatchResult(
  save: SaveGame,
  fixtureId: string,
  result: MatchResult,
): boolean {
  const fixture = save.season.fixtures.find((f) => f.id === fixtureId);
  if (!fixture || fixture.played) {
    return false;
  }

  const homeClub = save.database.clubs.find((c) => c.id === fixture.homeClubId);
  const awayClub = save.database.clubs.find((c) => c.id === fixture.awayClubId);
  const comp = save.database.competitions.find((c) => c.id === fixture.competitionId);
  if (!homeClub || !awayClub || !comp) {
    return false;
  }

  const managersByClubId = new Map<string, Manager>();
  for (const mgr of save.database.managers) {
    if (mgr.clubId) {
      managersByClubId.set(mgr.clubId, mgr);
    }
  }

  applyMatchEffectsToSave(save, fixture, homeClub, awayClub, comp, result, managersByClubId);

  const playersById = new Map<string, Player>(save.database.players.map((p) => [p.id, p]));
  for (const stat of result.playerStats) {
    const player = playersById.get(stat.playerId);
    if (!player) {
      continue;
    }

    player.energy = Math.max(0, Math.min(100, stat.endEnergy));
    if (stat.injured) {
      player.status = 'lesionado';
      player.injuryDaysRemaining = Math.max(player.injuryDaysRemaining, 14);
    }
    if (stat.redCard) {
      player.status = 'suspenso';
      player.suspensionGamesRemaining = Math.max(player.suspensionGamesRemaining, 1);
    }

    if (stat.minutesPlayed <= 0) {
      continue;
    }

    let tracker = save.playerSeasonStats[player.id];
    if (!tracker) {
      tracker = {
        playerId: player.id,
        clubId: stat.teamId,
        naturalPosition: player.position,
        matchesInNaturalPos: 0,
        goals: 0,
        assists: 0,
        ratingSum: 0,
        ratingCount: 0,
      };
      save.playerSeasonStats[player.id] = tracker;
    }
    tracker.clubId = stat.teamId;
    tracker.matchesInNaturalPos++;
    tracker.goals += stat.goals;
    if (stat.goals > 0) {
      if (!tracker.competitionGoals) {
        tracker.competitionGoals = {};
      }
      tracker.competitionGoals[comp.id] = (tracker.competitionGoals[comp.id] ?? 0) + stat.goals;
    }
    tracker.assists += stat.assists;
    tracker.ratingSum += stat.rating;
    tracker.ratingCount++;
  }

  return true;
}

/**
 * Avanca exatamente 1 semana do calendario simulando todos os jogos agendados via Fast Sim.
 * Ao concluir a semana 52, fecha a temporada automaticamente e prepara o ano seguinte.
 */
export function advanceWeek(
  save: SaveGame,
  injectedRng?: SeededRng,
  options?: { autoCloseSeason?: boolean },
): SaveGame {
  const rng =
    injectedRng ?? createSeededRng(save.seed + save.season.year * 100 + save.season.currentWeek);

  const clubsById = new Map<string, Club>(save.database.clubs.map((c) => [c.id, c]));
  const playersById = new Map<string, Player>(save.database.players.map((p) => [p.id, p]));
  const playersByClubId = indexPlayersByClub(save.database.players);
  const competitionsById = new Map<string, CompetitionRule>(
    save.database.competitions.map((c) => [c.id, c]),
  );
  const managersByClubId = new Map<string, Manager>();
  for (const mgr of save.database.managers) {
    if (mgr.clubId) {
      managersByClubId.set(mgr.clubId, mgr);
    }
  }

  let matchSeedOffset = save.season.currentWeek * 1000;

  for (const fixture of save.season.fixtures) {
    if (fixture.played || fixture.week !== save.season.currentWeek) {
      continue;
    }

    const homeClub = clubsById.get(fixture.homeClubId);
    const awayClub = clubsById.get(fixture.awayClubId);
    const comp = competitionsById.get(fixture.competitionId);
    if (!homeClub || !awayClub || !comp) {
      continue;
    }

    const homeTeam = buildClubTeamSheet(homeClub, playersByClubId.get(homeClub.id) ?? []);
    const awayTeam = buildClubTeamSheet(awayClub, playersByClubId.get(awayClub.id) ?? []);
    const rivalryMult = getRivalryWeightMultiplier(
      homeClub.id,
      awayClub.id,
      save.database.rivalries,
    );

    const result = simulateMatch(
      {
        schemaVersion: SCHEMA_VERSION,
        homeTeam,
        awayTeam,
        config: {
          seed: save.seed + save.season.year * 10_000 + ++matchSeedOffset,
          neutralVenue: fixture.neutralVenue,
          isFinal: Boolean(fixture.isFinal),
          isKnockout: fixture.isKnockout,
          allowPenalties: resolveFixtureAllowPenalties(save, fixture),
          matchWeight: Math.min(5, comp.matchWeight * rivalryMult),
          stadiumCapacity: homeClub.stadiumCapacity,
          pitchCondition: homeClub.pitchCondition,
          mode: 'fast',
        },
      },
      rng,
    );

    applyMatchEffectsToSave(save, fixture, homeClub, awayClub, comp, result, managersByClubId);

    distributeFastSimPlayerStats(
      save.playerSeasonStats,
      homeTeam.starters.map((s) => s.id),
      playersById,
      homeClub.id,
      comp.id,
      result.homeGoals,
      result.awayGoals,
      rng,
    );
    distributeFastSimPlayerStats(
      save.playerSeasonStats,
      awayTeam.starters.map((s) => s.id),
      playersById,
      awayClub.id,
      comp.id,
      result.awayGoals,
      result.homeGoals,
      rng,
    );
  }

  for (const player of save.database.players) {
    const club = player.clubId ? clubsById.get(player.clubId) : undefined;
    const dmLevel = club?.infrastructure.dm ?? 2;
    if (player.suspensionGamesRemaining > 0) {
      player.suspensionGamesRemaining = Math.max(0, player.suspensionGamesRemaining - 1);
    }
    if (player.injuryDaysRemaining > 0) {
      player.injuryDaysRemaining = Math.max(
        0,
        player.injuryDaysRemaining - getDmWeeklyRecoveryDays(dmLevel),
      );
      if (player.injuryDaysRemaining === 0 && player.status === 'lesionado') {
        player.status = 'disponivel';
      }
    }
    if (player.suspensionGamesRemaining === 0 && player.status === 'suspenso') {
      player.status = 'disponivel';
    }
    player.energy = Math.min(100, player.energy + getDmEnergyRecoveryBonus(dmLevel));
  }

  processWeeklyScouting(save, rng);

  // Meso-loop mensal (12 meses exatos nas semanas 4, 8, ..., 48)
  if (save.season.currentWeek % 4 === 0 && save.season.currentWeek <= 48) {
    processMonthlyTraining(save, rng);
    processMonthlyContracts(save);
    const updatedPlayersByClub = indexPlayersByClub(save.database.players);
    const monthIndex = Math.floor(save.season.currentWeek / 4);
    for (const club of save.database.clubs) {
      const summary = processMonthlyClubFinances(
        club,
        updatedPlayersByClub.get(club.id) ?? [],
        save.season.year,
        monthIndex,
        0,
        0,
      );
      save.monthlyFinances.push(summary);
    }
    const maxFinanceEntries = save.database.clubs.length * 12;
    if (save.monthlyFinances.length > maxFinanceEntries) {
      save.monthlyFinances = save.monthlyFinances.slice(-maxFinanceEntries);
    }
  }

  progressLiveTournaments(save, rng);

  if (save.season.currentWeek < 52) {
    save.season.currentWeek++;
    return save;
  }

  if (options?.autoCloseSeason === false) {
    return save;
  }

  return closeSeason(save, rng);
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
  const runMatch = (
    homeClubId: string,
    awayClubId: string,
    options: {
      neutralVenue: boolean;
      allowPenalties: boolean;
      isKnockout: boolean;
      isFinal: boolean;
      stageName: string;
    },
  ) => {
    const homeClub = clubsById.get(homeClubId)!;
    const awayClub = clubsById.get(awayClubId)!;
    const homeTeam = buildClubTeamSheet(homeClub, playersByClubId.get(homeClub.id) ?? []);
    const awayTeam = buildClubTeamSheet(awayClub, playersByClubId.get(awayClub.id) ?? []);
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
          stadiumCapacity: homeClub.stadiumCapacity,
          pitchCondition: homeClub.pitchCondition,
          mode: 'fast',
        },
      },
      rng,
    );

    recordHeadToHead(save.headToHead, homeClub.id, awayClub.id, res.homeGoals, res.awayGoals);
    recordClubPointsMatch(save.clubPointsRanking, homeClub.id, awayClub.id, res.homeGoals, res.awayGoals);

    return {
      homeGoals: res.homeGoals,
      awayGoals: res.awayGoals,
      winnerClubId: res.penaltyShootout?.winnerTeamId,
    };
  };

  // 1) Computa classificacoes das ligas
  const leagues = save.database.competitions
    .filter((c) => c.type === 'league' && c.clubIds.length >= 2)
    .sort((a, b) => (a.divisionLevel ?? 99) - (b.divisionLevel ?? 99));

  const standingsByLeagueId = new Map<string, LeagueStandingRow[]>();
  for (const league of leagues) {
    const table = computeLeagueStandings(league, save.season.fixtures);
    standingsByLeagueId.set(league.id, table);
  }

  const primaryLeague =
    leagues.find((l) => l.countryId === 'country_bra' && (l.divisionLevel ?? 1) === 1) ??
    leagues[0];

  // 1b) Estaduais e Regionais (encerramento com campeao, vice e pontos historicos)
  const stateRegionalComps = filterEligibleStateAndRegionalCompetitions(
    save.database.competitions,
    save.database.clubs,
  ).filter((c) => (c.type === 'state' || c.type === 'regional') && c.clubIds.length >= 2);

  for (const comp of stateRegionalComps) {
    const table = computeLeagueStandings(comp, save.season.fixtures);
    if (table.length < 2) continue;
    const champ = table[0]!;
    const runnerUp = table[1]!;

    const cmgr = managersByClubId.get(champ.clubId);
    if (cmgr) {
      cmgr.titlesCount++;
      cmgr.rankingPoints += getManagerPlacementBonus('state', 1, 1);
    }
    const rmgr = managersByClubId.get(runnerUp.clubId);
    if (rmgr) {
      rmgr.rankingPoints += getManagerPlacementBonus('state', 1, 2);
    }
    addTitlePoints(save.clubTitlesRanking, champ.clubId, getClubTitlePoints('state', 1, 1));
    addTitlePoints(save.clubTitlesRanking, runnerUp.clubId, getClubTitlePoints('state', 1, 2));

    save.defendingChampions[comp.id] = champ.clubId;
    save.trophyRoom.push({
      year,
      competitionId: comp.id,
      competitionName: comp.name,
      clubId: champ.clubId,
      managerId: cmgr?.id,
    });
    save.archives.push({
      year,
      competitionId: comp.id,
      championClubId: champ.clubId,
      runnerUpClubId: runnerUp.clubId,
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

  // 2) Premiacoes individuais (Bola de Ouro / Bola de Prata / Artilharia)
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

  // 2b) Garante que quaisquer jogos pendentes de torneios vivos sejam concluidos antes da premiacao
  if (save.season.tournaments) {
    let safetyRounds = 0;
    while (
      safetyRounds < 12 &&
      Object.values(save.season.tournaments).some((t) => t.phase !== 'finished')
    ) {
      safetyRounds++;
      const activeCompIds = new Set(
        Object.values(save.season.tournaments)
          .filter((t) => t.phase !== 'finished')
          .map((t) => t.competitionId),
      );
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
      if (!simulatedAny) {
        break;
      }
    }
  }

  // 3) Resolve copas nacionais (prioriza resultado do calendario vivo; fallback para simulacao direta)
  const cupChampionsById = new Map<string, string>();
  const cupChampionByCountryId = new Map<string, string>();
  for (const comp of save.database.competitions) {
    if (comp.type !== 'cup') {
      continue;
    }
    const liveCup = save.season.tournaments?.[comp.id];
    let cupChampionClubId: string;
    let cupRunnerUpClubId: string;
    let cupSemifinalistLoserIds: string[];
    let cupFixtures: CalendarFixture[];

    if (liveCup?.phase === 'finished' && liveCup.championClubId) {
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
      champClub.finances.balance += calculateSeasonPrizeMoney('cup', 1, 1);
    }
    const runnerClub = clubsById.get(cupRunnerUpClubId);
    if (runnerClub) {
      runnerClub.finances.balance += calculateSeasonPrizeMoney('cup', 1, 2);
    }
    for (const semiId of cupSemifinalistLoserIds) {
      const semiClub = clubsById.get(semiId);
      if (semiClub) semiClub.finances.balance += calculateSeasonPrizeMoney('cup', 1, 3);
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
      goldenBallPlayerId: awards.goldenBallPlayerId,
      silverBallPlayerIds: {},
      standings: [],
      topScorers: [],
      detailedFixtures: cupFixtures,
      isPrimaryLeague: false,
      isCompressed: false,
      detailedFixtureCount: cupFixtures.length,
    });
  }

  // 4) Supercopa Nacional a partir da 2a temporada (se houver campeao da liga e da copa distintos)
  const firstCup = save.database.competitions.find((c) => c.type === 'cup');
  const prevLeagueChamp = primaryLeague ? save.defendingChampions[primaryLeague.id] : undefined;
  const prevCupChamp = firstCup ? save.defendingChampions[firstCup.id] : undefined;
  if (save.archives.length > 0 && prevLeagueChamp && prevCupChamp && prevLeagueChamp !== prevCupChamp) {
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

  // 5) Continentais separados por continente com vagas proporcionais e tamanho dinamico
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
      save.database.manifest.countries
        .filter((c) => c.continent === region)
        .map((c) => c.id),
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

      let contChampId: string;
      let contRunnerId: string;
      let contFixtures: CalendarFixture[];

      if (liveCont?.phase === 'finished' && liveCont.championClubId) {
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
        contChampClub.finances.balance += calculateSeasonPrizeMoney('continental', 1, 1);
      }
      const contRunnerClub = clubsById.get(contRunnerId);
      if (contRunnerClub) {
        contRunnerClub.finances.balance += calculateSeasonPrizeMoney('continental', 1, 2);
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
        goldenBallPlayerId: awards.goldenBallPlayerId,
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

  // 6) Arquiva ligas, atualiza rankings finais, Hall da Fama e careerHistory
  const majorChampions = new Set<string>(Array.from(cupChampionsById.values()));

  for (const league of leagues) {
    const table = standingsByLeagueId.get(league.id) ?? [];
    if (table.length < 2) {
      continue;
    }

    const champion = table[0]!;
    const runnerUp = table[1]!;
    const divLevel = league.divisionLevel ?? 1;
    save.defendingChampions[league.id] = champion.clubId;
    if (divLevel === 1) {
      majorChampions.add(champion.clubId);
    }

    for (const row of table) {
      const leagueClub = clubsById.get(row.clubId);
      if (leagueClub) {
        leagueClub.finances.balance += calculateSeasonPrizeMoney('league', divLevel, row.position);
        updateAnnualClubSponsorship(leagueClub, divLevel);
      }
      const mgr = managersByClubId.get(row.clubId);
      if (mgr) {
        if (row.position === 1) {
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

    const champMgr = managersByClubId.get(champion.clubId);
    save.trophyRoom.push({
      year,
      competitionId: league.id,
      competitionName: league.name,
      clubId: champion.clubId,
      managerId: champMgr?.id,
    });

    const leagueFixtures = save.season.fixtures.filter((f) => f.competitionId === league.id);
    save.archives.push({
      year,
      competitionId: league.id,
      championClubId: champion.clubId,
      runnerUpClubId: runnerUp.clubId,
      goldenBallPlayerId: divLevel === 1 ? awards.goldenBallPlayerId : undefined,
      silverBallPlayerIds: divLevel === 1 ? (awards.silverBallPlayerIds as Record<string, string>) : {},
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

  // 7) Acesso e Rebaixamento entre divisoes consecutivas do mesmo pais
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

  // 7b) Metas da diretoria, convites de tecnicos, encerramento de emprestimos e renovacao anual
  evaluateSeasonBoardAndJobOffers(save, standingsByLeagueId);
  processSeasonNationalTeams(save, rng);
  evaluateNationalTeamOffers(save);
  resolveEndOfSeasonLoans(save);
  processAnnualSquadRenewal(save, rng);

  // 8) Compressao automatica de saves longos (> 5 anos) e preparo da proxima temporada
  save.archives = compressOldArchives(save.archives, year, 5);
  save.playerSeasonStats = {};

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
  };

  return save;
}

/**
 * Simula todas as 52 semanas da temporada atual ate iniciar a proxima temporada.
 */
export function simulateFullSeason(save: SaveGame, injectedRng?: SeededRng): SaveGame {
  const targetYear = save.season.year + 1;
  let current = save;
  while (current.season.year < targetYear) {
    current = advanceWeek(current, injectedRng);
  }
  return current;
}
