import { z } from 'zod';
import { IdSchema, SCHEMA_VERSION } from '@misterfc/engine';
import { RivalrySchema } from './common.js';
import { ClubSchema } from './club.js';
import { CalendarSeasonSchema, CompetitionRuleSchema } from './competition.js';
import { ManagerSchema } from './manager.js';
import { ScoutAssignmentSchema, ScoutReportSchema, TransferOfferSchema } from './management.js';
import { PlayerSchema } from './player.js';

export const CountrySchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    code: z.string().min(2).max(3),
    continent: z.enum([
      'americaSul',
      'europa',
      'americaNorte',
      'africa',
      'asia',
      'oceania',
    ]),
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

export const SeasonArchiveSchema = z
  .object({
    year: z.number().int().min(1900),
    competitionId: IdSchema,
    championClubId: IdSchema,
    runnerUpClubId: IdSchema,
    goldenBallPlayerId: IdSchema.optional(),
    standings: z.array(StandingSummarySchema),
    topScorers: z.array(TopScorerSummarySchema),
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
    players: z.array(PlayerSchema).min(24),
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
  })
  .strict();

export type Country = z.infer<typeof CountrySchema>;
export type StandingSummary = z.infer<typeof StandingSummarySchema>;
export type TopScorerSummary = z.infer<typeof TopScorerSummarySchema>;
export type SeasonArchive = z.infer<typeof SeasonArchiveSchema>;
export type DatabaseManifest = z.infer<typeof DatabaseManifestSchema>;
export type DatabasePack = z.infer<typeof DatabasePackSchema>;
export type SaveGame = z.infer<typeof SaveGameSchema>;
