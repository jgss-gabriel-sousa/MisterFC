import { SCHEMA_VERSION, createSeededRng, simulateMatch, type SeededRng } from '@misterfc/engine';
import {
  evaluateNationalTeamOffers,
  initializeNationalTeamRanking,
  initializeNationsLeagueDivisions,
  progressDeclarativeCompetitions,
  progressLiveTournaments,
  resolveFixtureAllowPenalties,
} from '../competitions/index.js';
import {
  evaluateManagerDismissals,
  generateInitialDirectors,
  generateSponsorshipOffersForClub,
  generateUnemployedJobOffers,
  getClubStadium,
  getDmEnergyRecoveryBonus,
  getDmWeeklyRecoveryDays,
  getEffectiveStadiumCapacity,
  initializeManagerCareerHistories,
  processMonthlyClubFinances,
  processMonthlyContracts,
  processMonthlyTraining,
  processWeeklyScouting,
  runAutoFinanceManagement,
  upsertAllClubsMonthlyFinanceSummaries,
} from '../management/index.js';
import {
  DatabasePackSchema,
  SAVE_SCHEMA_VERSION,
  SaveGameSchema,
  type Club,
  type CompetitionRule,
  type DatabasePack,
  type Manager,
  type Player,
  type SaveGame,
} from '../schemas/index.js';
import {
  applyMatchEffectsToSave,
  buildFixtureMatchInput,
  distributeFastSimPlayerStats,
  indexPlayersByClub,
  recordCompletedMatchResult,
} from './match-effects.js';
import { hydrateDatabasePlayers } from './roster-hydrator.js';
import {
  buildInitialBoardGoals,
  buildSeasonCalendar,
  getClubFixtureForWeek,
  getNextClubFixture,
} from './season-calendar.js';
import { closeSeason } from './season-closer.js';
import { buildClubTeamSheet, getRivalryWeightMultiplier } from './team-sheet-builder.js';

export {
  buildFixtureMatchInput,
  closeSeason,
  getClubFixtureForWeek,
  getNextClubFixture,
  recordCompletedMatchResult,
};

export interface CreateSaveOptions {
  saveId: string;
  seed: number;
  startYear?: number;
  humanManagerIds: string[];
  createdAtIso?: string;
}

/**
 * Cria um novo SaveGame inicializando calendario da temporada e validando o contrato.
 */
export function createSaveGame(database: DatabasePack, options: CreateSaveOptions): SaveGame {
  const normalizedDatabase = DatabasePackSchema.parse(structuredClone(database));
  const year = options.startYear ?? normalizedDatabase.manifest.startYear;
  const hydratedDatabase = hydrateDatabasePlayers(
    normalizedDatabase,
    createSeededRng(options.seed + 7919),
  );
  const calendar = buildSeasonCalendar(hydratedDatabase, year);
  const nationalTeamRanking = initializeNationalTeamRanking(
    hydratedDatabase.manifest.countries,
    hydratedDatabase.players,
  );
  const nationsLeagueDivisions = hydratedDatabase.manifest.eraRules.nationalTeams
    .nationsLeagueEnabled
    ? initializeNationsLeagueDivisions(
        hydratedDatabase.manifest.countries,
        nationalTeamRanking,
      )
    : {};
  const createdAtIso = options.createdAtIso ?? `${year}-01-01T00:00:00.000Z`;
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
      stagePipelines: calendar.stagePipelines,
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
    financeTransactions: [],
    annualFinances: [],
    sponsorshipOffers: [],
    directors: generateInitialDirectors(hydratedDatabase, createSeededRng(options.seed + 4241)),
    jobOffers: [],
    clubVacancyWeeks: {},
    retiredPlayerIds: [],
    nationalTeamRanking,
    nationalTeamCallUps: {},
    nationalTeamOffers: [],
    nationalTeamHistory: [],
    nationsLeagueDivisions,
    worldCupQualifiersPool: [],
    messages: [],
    customLineups: {},
    recentMatchReports: [],
    clubPromedioHistory: {},
  };

  evaluateNationalTeamOffers(save);
  const parsed = SaveGameSchema.parse(save);
  initializeManagerCareerHistories(parsed);
  const initSponsorRng = createSeededRng(options.seed + 911);
  for (const mgr of parsed.database.managers) {
    if (mgr.isHuman && mgr.clubId) {
      generateSponsorshipOffersForClub(parsed, mgr.clubId, initSponsorRng);
    }
  }
  return parsed;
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
  const previouslyUnemployedHumanIds = new Set<string>();
  const previouslyUnemployedAiIds = new Set<string>();
  for (const mgr of save.database.managers) {
    if (mgr.clubId) {
      managersByClubId.set(mgr.clubId, mgr);
    } else if (mgr.isHuman || save.humanManagerIds.includes(mgr.id)) {
      previouslyUnemployedHumanIds.add(mgr.id);
    } else {
      previouslyUnemployedAiIds.add(mgr.id);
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

    const homeStadium = getClubStadium(save.database, homeClub);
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
          stadiumCapacity: getEffectiveStadiumCapacity(homeStadium),
          pitchCondition: homeStadium.pitchCondition,
          maxSubstitutions: save.database.manifest.eraRules.maxSubstitutions,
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

  // Janela de ofertas de patrocinio no inicio da temporada e meio do ano
  if (save.season.currentWeek === 1 || save.season.currentWeek === 26) {
    for (const mgr of save.database.managers) {
      if (mgr.isHuman && mgr.clubId) {
        generateSponsorshipOffersForClub(save, mgr.clubId, rng);
      }
    }
  }

  // Meso-loop mensal (12 meses exatos nas semanas 4, 8, ..., 48)
  if (save.season.currentWeek % 4 === 0 && save.season.currentWeek <= 48) {
    processMonthlyTraining(save, rng);
    processMonthlyContracts(save);
    const updatedPlayersByClub = indexPlayersByClub(save.database.players);
    const monthIndex = Math.floor(save.season.currentWeek / 4);
    const humanClubIds = new Set(
      save.database.managers
        .filter((m) => (m.isHuman || save.humanManagerIds.includes(m.id)) && m.clubId)
        .map((m) => m.clubId!),
    );
    const directorsById = new Map(save.directors.map((d) => [d.id, d]));

    for (const club of save.database.clubs) {
      const isHumanClub = humanClubIds.has(club.id);
      if (!isHumanClub) {
        runAutoFinanceManagement(save, club.id, 'equilibrado', rng, {
          year: save.season.year,
          month: monthIndex,
          emitReport: false,
        });
      } else if (
        club.delegation.directorId &&
        (club.delegation.financas || club.delegation.estadio || club.delegation.patrocinios)
      ) {
        const director = directorsById.get(club.delegation.directorId);
        if (director) {
          runAutoFinanceManagement(save, club.id, director.profile, rng, {
            year: save.season.year,
            month: monthIndex,
            areas: {
              financas: club.delegation.financas,
              estadio: club.delegation.estadio,
              patrocinios: club.delegation.patrocinios,
            },
            emitReport: true,
          });
        }
      }

      processMonthlyClubFinances(
        save,
        club,
        updatedPlayersByClub.get(club.id) ?? [],
        save.season.year,
        monthIndex,
        { skipSummaryUpsert: true },
      );
    }

    upsertAllClubsMonthlyFinanceSummaries(save, save.season.year, monthIndex);
  }

  progressLiveTournaments(save, rng);
  progressDeclarativeCompetitions(save, rng);
  evaluateManagerDismissals(save, rng);

  for (const mgr of save.database.managers) {
    if (mgr.clubId === null && previouslyUnemployedAiIds.has(mgr.id)) {
      mgr.unemployedWeeks += 1;
    }
  }

  if (save.season.currentWeek < 52) {
    save.season.currentWeek++;
    for (const mgr of save.database.managers) {
      if (mgr.clubId === null && previouslyUnemployedHumanIds.has(mgr.id)) {
        generateUnemployedJobOffers(save, mgr.id, rng);
        mgr.unemployedWeeks += 1;
      }
    }
    return save;
  }

  if (options?.autoCloseSeason === false) {
    for (const mgr of save.database.managers) {
      if (mgr.clubId === null && previouslyUnemployedHumanIds.has(mgr.id)) {
        generateUnemployedJobOffers(save, mgr.id, rng);
        mgr.unemployedWeeks += 1;
      }
    }
    return save;
  }

  return closeSeason(save, rng);
}

/**
 * Simula todas as 52 semanas da temporada atual ate iniciar a proxima temporada.
 */
export function simulateFullSeason(save: SaveGame, injectedRng?: SeededRng): SaveGame {
  const targetYear = save.season.year + 1;
  let current = save;
  let guard = 0;
  while (current.season.year < targetYear && guard < 60) {
    current = advanceWeek(current, injectedRng);
    guard++;
  }
  return current;
}
