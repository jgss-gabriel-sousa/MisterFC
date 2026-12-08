import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';
import { ContinentSchema } from './common.js';

export const TiebreakerRuleSchema = z.enum([
  'points',
  'wins',
  'goalDiff',
  'goalsFor',
  'headToHead',
]);

export const RelegationConfigSchema = z
  .object({
    directRelegationSlots: z.number().int().min(1),
    playoffRelegationSlots: z.number().int().min(0).default(0),
    playoffLegs: z.union([z.literal(1), z.literal(2)]).default(2),
    promotionPlayoffTeams: z.union([z.literal(0), z.literal(4)]).default(0),
    promotionPlayoffSpots: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(0),
    relegationTargetCompetitionId: IdSchema.optional(),
    promotionTargetCompetitionId: IdSchema.optional(),
  })
  .strict();

export const QualificationZoneSchema = z
  .object({
    fromRank: z.number().int().min(1),
    toRank: z.number().int().min(1),
    targetCompetitionId: IdSchema,
    stage: z.enum(['group', 'preliminary', 'knockout']),
    colorCode: z.enum(['blue', 'lightBlue', 'yellow', 'pink', 'red', 'orange']),
  })
  .strict()
  .refine((zone) => zone.fromRank <= zone.toRank, {
    message: 'fromRank deve ser menor ou igual a toRank.',
  });

export const CupStageRuleSchema = z
  .object({
    stageNumber: z.number().int().min(1),
    name: z.string().min(1),
    legs: z.union([z.literal(1), z.literal(2)]),
    tieResolution: z.enum(['awayAdvances', 'penalties', 'aggregateThenPenalties']),
    splitGateRevenue: z.boolean().default(true),
    neutralVenue: z.boolean().default(false),
    dropDownToCompetitionId: IdSchema.optional(),
  })
  .strict();

export const CompetitionTypeSchema = z.enum([
  'league',
  'cup',
  'supercup',
  'state',
  'regional',
  'continental',
  'recopa',
  'clubWorldCup',
  'friendly',
  'nationalTeam',
]);

export const CompetitionRuleSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    shortName: z.string().min(2),
    countryId: IdSchema.nullable(),
    continent: ContinentSchema.optional(),
    stateCode: z.string().min(2).max(3).optional(),
    type: CompetitionTypeSchema,
    divisionLevel: z.number().int().min(1).optional(),
    minClubsRequired: z.number().int().min(2).default(2),
    roundRobinTurns: z.union([z.literal(1), z.literal(2)]).optional(),
    tiebreakers: z
      .array(TiebreakerRuleSchema)
      .min(1)
      .default(['points', 'wins', 'goalDiff', 'goalsFor']),
    matchWeight: z.number().min(0.5).max(5).default(1),
    clubIds: z.array(IdSchema),
    qualificationZones: z.array(QualificationZoneSchema).default([]),
    relegation: RelegationConfigSchema.optional(),
    cupStages: z.array(CupStageRuleSchema).default([]),
  })
  .strict();

export const CalendarFixtureSchema = z
  .object({
    id: IdSchema,
    competitionId: IdSchema,
    round: z.number().int().min(1),
    week: z.number().int().min(1).max(52),
    homeClubId: IdSchema,
    awayClubId: IdSchema,
    neutralVenue: z.boolean().default(false),
    isKnockout: z.boolean().default(false),
    played: z.boolean().default(false),
    homeGoals: z.number().int().min(0).optional(),
    awayGoals: z.number().int().min(0).optional(),
  })
  .strict();

export const CalendarSeasonSchema = z
  .object({
    year: z.number().int().min(1900),
    currentWeek: z.number().int().min(1).max(52),
    fixtures: z.array(CalendarFixtureSchema),
  })
  .strict();

export type TiebreakerRule = z.infer<typeof TiebreakerRuleSchema>;
export type RelegationConfig = z.infer<typeof RelegationConfigSchema>;
export type QualificationZone = z.infer<typeof QualificationZoneSchema>;
export type CupStageRule = z.infer<typeof CupStageRuleSchema>;
export type CompetitionType = z.infer<typeof CompetitionTypeSchema>;
export type CompetitionRule = z.infer<typeof CompetitionRuleSchema>;
export type CalendarFixture = z.infer<typeof CalendarFixtureSchema>;
export type CalendarSeason = z.infer<typeof CalendarSeasonSchema>;
