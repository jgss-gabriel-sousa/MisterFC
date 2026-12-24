import { z } from 'zod';
import { IdSchema, PrimaryPositionSchema, SCHEMA_VERSION } from '@misterfc/engine';
import { ContinentSchema, RivalrySchema } from './common.js';
import { ClubSchema } from './club.js';
import {
  CalendarFixtureSchema,
  CalendarSeasonSchema,
  CompetitionRuleSchema,
} from './competition.js';
import { ManagerSchema } from './manager.js';
import {
  BoardGoalSchema,
  JobOfferSchema,
  MonthlyFinanceSummarySchema,
  ScoutAssignmentSchema,
  ScoutReportSchema,
  TransferOfferSchema,
} from './management.js';
import {
  NationalTeamCallUpSchema,
  NationalTeamOfferSchema,
  NationalTeamRankingEntrySchema,
  NationalTeamTournamentSummarySchema,
  NationsLeagueStateSchema,
} from './national-team.js';
import { PlayerSchema } from './player.js';

export const CountrySchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    code: z.string().min(2).max(3),
    continent: ContinentSchema,
  })
  .strict();

export const StandingSummarySchema = z
  .object({
    clubId: IdSchema,
    position: z.number().int().min(1),
    points: z.number().int().min(0),
    played: z.number().int().min(0),
    wins: z.number().int().min(0),
    draws: z.number().int().min(0),
    losses: z.number().int().min(0),
    goalsFor: z.number().int().min(0),
    goalsAgainst: z.number().int().min(0),
  })
  .strict();

export const TopScorerSummarySchema = z
  .object({
    playerId: IdSchema,
    playerName: z.string().min(1),
    clubId: IdSchema,
    goals: z.number().int().min(0),
  })
  .strict();

export const HeadToHeadRecordSchema = z
  .object({
    clubAId: IdSchema,
    clubBId: IdSchema,
    matches: z.number().int().min(0),
    clubAWins: z.number().int().min(0),
    draws: z.number().int().min(0),
    clubBWins: z.number().int().min(0),
    clubAGoals: z.number().int().min(0),
    clubBGoals: z.number().int().min(0),
  })
  .strict();

export const ClubPointsRankingEntrySchema = z
  .object({
    clubId: IdSchema,
    points: z.number().int().min(0),
    played: z.number().int().min(0),
    wins: z.number().int().min(0),
    draws: z.number().int().min(0),
    losses: z.number().int().min(0),
    goalsFor: z.number().int().min(0),
    goalsAgainst: z.number().int().min(0),
  })
  .strict();

export const TrophyEntrySchema = z
  .object({
    year: z.number().int().min(1900),
    competitionId: IdSchema,
    competitionName: z.string().min(1),
    clubId: IdSchema,
    managerId: IdSchema.optional(),
  })
  .strict();

export const PlayerSeasonTrackerSchema = z
  .object({
    playerId: IdSchema,
    clubId: IdSchema,
    naturalPosition: PrimaryPositionSchema,
    matchesInNaturalPos: z.number().int().min(0),
    goals: z.number().int().min(0),
    assists: z.number().int().min(0),
    ratingSum: z.number().min(0),
    ratingCount: z.number().int().min(0),
    competitionGoals: z.record(z.string(), z.number().int().min(0)).optional(),
  })
  .strict();

export const SeasonArchiveSchema = z
  .object({
    year: z.number().int().min(1900),
    competitionId: IdSchema,
    championClubId: IdSchema,
    runnerUpClubId: IdSchema,
    goldenBallPlayerId: IdSchema.optional(),
    silverBallPlayerIds: z.record(z.string(), IdSchema).default({}),
    standings: z.array(StandingSummarySchema),
    topScorers: z.array(TopScorerSummarySchema),
    detailedFixtures: z.array(CalendarFixtureSchema).default([]),
    isPrimaryLeague: z.boolean().default(true),
    isCompressed: z.boolean().default(false),
    detailedFixtureCount: z.number().int().min(0).default(0),
  })
  .strict();

export const DatabaseManifestSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    packId: IdSchema,
    packName: z.string().min(1),
    author: z.string().min(1),
    countries: z.array(CountrySchema).min(1),
  })
  .strict();

export const DatabasePackSchema = z
  .object({
    manifest: DatabaseManifestSchema,
    competitions: z.array(CompetitionRuleSchema).min(1),
    clubs: z.array(ClubSchema).min(2),
    players: z.array(PlayerSchema).default([]),
    managers: z.array(ManagerSchema),
    rivalries: z.array(RivalrySchema).default([]),
  })
  .strict();

export const SaveGameSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    saveId: IdSchema,
    seed: z.number().int(),
    createdAtIso: z.string().min(1),
    humanManagerIds: z.array(IdSchema).min(1).max(4),
    season: CalendarSeasonSchema,
    database: DatabasePackSchema,
    activeOffers: z.array(TransferOfferSchema).default([]),
    scoutAssignments: z.array(ScoutAssignmentSchema).default([]),
    scoutReports: z.array(ScoutReportSchema).default([]),
    archives: z.array(SeasonArchiveSchema).default([]),
    headToHead: z.record(z.string(), HeadToHeadRecordSchema).default({}),
    clubPointsRanking: z.record(z.string(), ClubPointsRankingEntrySchema).default({}),
    clubTitlesRanking: z.record(z.string(), z.number().min(0)).default({}),
    trophyRoom: z.array(TrophyEntrySchema).default([]),
    playerSeasonStats: z.record(z.string(), PlayerSeasonTrackerSchema).default({}),
    defendingChampions: z.record(z.string(), IdSchema).default({}),
    boardGoals: z.array(BoardGoalSchema).default([]),
    monthlyFinances: z.array(MonthlyFinanceSummarySchema).default([]),
    jobOffers: z.array(JobOfferSchema).default([]),
    retiredPlayerIds: z.array(IdSchema).default([]),
    nationalTeamRanking: z.record(z.string(), NationalTeamRankingEntrySchema).default({}),
    nationalTeamCallUps: z.record(z.string(), NationalTeamCallUpSchema).default({}),
    nationalTeamOffers: z.array(NationalTeamOfferSchema).default([]),
    nationalTeamHistory: z.array(NationalTeamTournamentSummarySchema).default([]),
    nationsLeagueDivisions: NationsLeagueStateSchema.default({}),
    worldCupQualifiersPool: z.array(IdSchema).default([]),
  })
  .strict();

export type Country = z.infer<typeof CountrySchema>;
export type StandingSummary = z.infer<typeof StandingSummarySchema>;
export type TopScorerSummary = z.infer<typeof TopScorerSummarySchema>;
export type HeadToHeadRecord = z.infer<typeof HeadToHeadRecordSchema>;
export type ClubPointsRankingEntry = z.infer<typeof ClubPointsRankingEntrySchema>;
export type TrophyEntry = z.infer<typeof TrophyEntrySchema>;
export type PlayerSeasonTracker = z.infer<typeof PlayerSeasonTrackerSchema>;
export type SeasonArchive = z.infer<typeof SeasonArchiveSchema>;
export type DatabaseManifest = z.infer<typeof DatabaseManifestSchema>;
export type DatabasePack = z.infer<typeof DatabasePackSchema>;
export type SaveGame = z.infer<typeof SaveGameSchema>;
