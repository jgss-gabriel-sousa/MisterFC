import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';
import { ContinentSchema } from './common.js';

export const NationalTeamTournamentKindSchema = z.enum([
  'worldCup',
  'continentalCup',
  'qualifiers',
  'nationsLeague',
]);

export const NationalTeamRankingEntrySchema = z
  .object({
    countryId: IdSchema,
    continent: ContinentSchema,
    points: z.number().min(0),
    played: z.number().int().min(0).default(0),
    wins: z.number().int().min(0).default(0),
    draws: z.number().int().min(0).default(0),
    losses: z.number().int().min(0).default(0),
    goalsFor: z.number().int().min(0).default(0),
    goalsAgainst: z.number().int().min(0).default(0),
    titles: z.number().int().min(0).default(0),
  })
  .strict();

export const NationalTeamCallUpSchema = z
  .object({
    countryId: IdSchema,
    playerIds: z.array(IdSchema).max(26),
    isCustom: z.boolean().default(true),
  })
  .strict();

export const NationalTeamOfferSchema = z
  .object({
    id: IdSchema,
    countryId: IdSchema,
    managerId: IdSchema,
    countryRankingPoints: z.number().min(0),
  })
  .strict();

export const NationalTeamStandingRowSchema = z
  .object({
    countryId: IdSchema,
    position: z.number().int().min(1),
    points: z.number().int().min(0),
    played: z.number().int().min(0),
    wins: z.number().int().min(0),
    draws: z.number().int().min(0),
    losses: z.number().int().min(0),
    goalsFor: z.number().int().min(0),
    goalsAgainst: z.number().int().min(0),
    division: z.enum(['A', 'B', 'C']).optional(),
  })
  .strict();

export const NationalTeamTournamentSummarySchema = z
  .object({
    id: IdSchema,
    year: z.number().int().min(1900),
    kind: NationalTeamTournamentKindSchema,
    name: z.string().min(1),
    continent: ContinentSchema.nullable(),
    championCountryId: IdSchema.optional(),
    runnerUpCountryId: IdSchema.optional(),
    thirdPlaceCountryId: IdSchema.optional(),
    fourthPlaceCountryId: IdSchema.optional(),
    qualifiedCountryIds: z.array(IdSchema).default([]),
    standings: z.array(NationalTeamStandingRowSchema).default([]),
    topScorerPlayerId: IdSchema.optional(),
    topScorerName: z.string().min(1).optional(),
    topScorerGoals: z.number().int().min(0).default(0),
  })
  .strict();

export const NationsLeagueContinentDivisionsSchema = z
  .object({
    divisionA: z.array(IdSchema).default([]),
    divisionB: z.array(IdSchema).default([]),
    divisionC: z.array(IdSchema).default([]),
  })
  .strict();

export const NationsLeagueStateSchema = z.record(
  z.string(),
  NationsLeagueContinentDivisionsSchema,
);

export type NationalTeamTournamentKind = z.infer<typeof NationalTeamTournamentKindSchema>;
export type NationalTeamRankingEntry = z.infer<typeof NationalTeamRankingEntrySchema>;
export type NationalTeamCallUp = z.infer<typeof NationalTeamCallUpSchema>;
export type NationalTeamOffer = z.infer<typeof NationalTeamOfferSchema>;
export type NationalTeamStandingRow = z.infer<typeof NationalTeamStandingRowSchema>;
export type NationalTeamTournamentSummary = z.infer<typeof NationalTeamTournamentSummarySchema>;
export type NationsLeagueContinentDivisions = z.infer<typeof NationsLeagueContinentDivisionsSchema>;
export type NationsLeagueState = z.infer<typeof NationsLeagueStateSchema>;
