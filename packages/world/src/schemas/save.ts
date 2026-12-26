import { z } from 'zod';
import {
  IdSchema,
  MatchResultSchema,
  PlayerRoleSchema,
  PrimaryPositionSchema,
  SCHEMA_VERSION,
} from '@misterfc/engine';

export const SAVE_SCHEMA_VERSION = '1.5.0' as const;
import { ContinentSchema, RivalrySchema } from './common.js';
import { ClubSchema } from './club.js';
import {
  CalendarFixtureSchema,
  CalendarSeasonSchema,
  CompetitionRuleSchema,
} from './competition.js';
import { DirectorSchema } from './director.js';
import {
  DEFAULT_ERA_RULES,
  DatabaseBadgeFormatSchema,
  DatabaseEraRulesSchema,
} from './era.js';
import {
  AnnualFinanceSummarySchema,
  FinanceTransactionSchema,
} from './finance.js';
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
import {
  SponsorCatalogEntrySchema,
  SponsorshipOfferSchema,
} from './sponsorship.js';
import { StadiumSchema } from './stadium.js';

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
    xg: z.number().min(0).optional(),
    shots: z.number().int().min(0).optional(),
    shotsOnTarget: z.number().int().min(0).optional(),
    keyPasses: z.number().int().min(0).optional(),
    tackles: z.number().int().min(0).optional(),
    interceptions: z.number().int().min(0).optional(),
    goalsPrevented: z.number().optional(),
    lastMatchRating: z.number().min(0).max(10).optional(),
  })
  .strict();

export const RecentMatchReportSchema = z
  .object({
    fixtureId: IdSchema,
    year: z.number().int().min(1900),
    week: z.number().int().min(1).max(52),
    competitionId: IdSchema,
    result: MatchResultSchema,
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

export const ClubPromedioEntrySchema = z
  .object({
    year: z.number().int().min(1900),
    points: z.number().int().min(0),
    played: z.number().int().min(0),
  })
  .strict();

export const DatabaseManifestSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    packId: IdSchema,
    packName: z.string().min(1),
    author: z.string().min(1),
    description: z.string().min(1).optional(),
    isOfficialBase: z.boolean().default(false),
    startYear: z.number().int().min(1900).max(2100).default(2026),
    badgeFormat: DatabaseBadgeFormatSchema.default('auto'),
    eraRules: DatabaseEraRulesSchema.default(DEFAULT_ERA_RULES),
    countries: z.array(CountrySchema).min(1),
  })
  .strict();

export const DatabasePackSchema = z
  .object({
    manifest: DatabaseManifestSchema,
    competitions: z.array(CompetitionRuleSchema).min(1),
    clubs: z.array(ClubSchema).min(2),
    stadiums: z.array(StadiumSchema).min(1),
    sponsors: z.array(SponsorCatalogEntrySchema).default([]),
    players: z.array(PlayerSchema).default([]),
    managers: z.array(ManagerSchema),
    rivalries: z.array(RivalrySchema).default([]),
  })
  .strict();

export const SavedMessageCategorySchema = z.enum(['mercado', 'clube', 'diretoria', 'olheiros']);

export const SavedMessageScreenSchema = z.enum([
  'hub',
  'messages',
  'squad',
  'market',
  'finances',
  'youth',
  'club',
  'standings',
  'world',
]);

export const SavedGameMessageSchema = z
  .object({
    id: z.string().min(1),
    year: z.number().int().min(1900),
    week: z.number().int().min(1).max(52),
    title: z.string().min(1),
    body: z.string(),
    category: SavedMessageCategorySchema,
    read: z.boolean(),
    actionScreen: SavedMessageScreenSchema.optional(),
    actionLabel: z.string().optional(),
  })
  .strict();

export const SavedCustomLineupSchema = z
  .object({
    starterIds: z.array(IdSchema),
    benchIds: z.array(IdSchema),
    roleBySlot: z.record(z.string().min(1), PlayerRoleSchema),
  })
  .strict();

export const SaveGameSchema = z
  .object({
    schemaVersion: z.literal(SAVE_SCHEMA_VERSION),
    saveId: IdSchema,
    seed: z.number().int(),
    createdAtIso: z.string().min(1),
    updatedAtIso: z.string().min(1).optional(),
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
    financeTransactions: z.array(FinanceTransactionSchema).default([]),
    annualFinances: z.array(AnnualFinanceSummarySchema).default([]),
    sponsorshipOffers: z.array(SponsorshipOfferSchema).default([]),
    directors: z.array(DirectorSchema).default([]),
    jobOffers: z.array(JobOfferSchema).default([]),
    clubVacancyWeeks: z.record(IdSchema, z.number().int().min(0)).default({}),
    retiredPlayerIds: z.array(IdSchema).default([]),
    nationalTeamRanking: z.record(z.string(), NationalTeamRankingEntrySchema).default({}),
    nationalTeamCallUps: z.record(z.string(), NationalTeamCallUpSchema).default({}),
    nationalTeamOffers: z.array(NationalTeamOfferSchema).default([]),
    nationalTeamHistory: z.array(NationalTeamTournamentSummarySchema).default([]),
    nationsLeagueDivisions: NationsLeagueStateSchema.default({}),
    worldCupQualifiersPool: z.array(IdSchema).default([]),
    messages: z.array(SavedGameMessageSchema).default([]),
    customLineups: z.record(IdSchema, SavedCustomLineupSchema).default({}),
    recentMatchReports: z.array(RecentMatchReportSchema).default([]),
    clubPromedioHistory: z.record(z.string(), z.array(ClubPromedioEntrySchema)).default({}),
  })
  .strict();

export type Country = z.infer<typeof CountrySchema>;
export type ClubPromedioEntry = z.infer<typeof ClubPromedioEntrySchema>;
export type StandingSummary = z.infer<typeof StandingSummarySchema>;
export type TopScorerSummary = z.infer<typeof TopScorerSummarySchema>;
export type HeadToHeadRecord = z.infer<typeof HeadToHeadRecordSchema>;
export type ClubPointsRankingEntry = z.infer<typeof ClubPointsRankingEntrySchema>;
export type TrophyEntry = z.infer<typeof TrophyEntrySchema>;
export type PlayerSeasonTracker = z.infer<typeof PlayerSeasonTrackerSchema>;
export type RecentMatchReport = z.infer<typeof RecentMatchReportSchema>;
export type SeasonArchive = z.infer<typeof SeasonArchiveSchema>;
export type DatabaseManifest = z.infer<typeof DatabaseManifestSchema>;
export type DatabasePack = z.infer<typeof DatabasePackSchema>;
export type SavedMessageCategory = z.infer<typeof SavedMessageCategorySchema>;
export type SavedMessageScreen = z.infer<typeof SavedMessageScreenSchema>;
export type SavedGameMessage = z.infer<typeof SavedGameMessageSchema>;
export type SavedCustomLineup = z.infer<typeof SavedCustomLineupSchema>;
export type SaveGame = z.infer<typeof SaveGameSchema>;
