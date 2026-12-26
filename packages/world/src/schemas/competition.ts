import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';
import { ContinentSchema } from './common.js';
import { PointsSystemSchema } from './era.js';

export const CalendarWindowSchema = z
  .object({
    startWeek: z.number().int().min(1).max(52),
    endWeek: z.number().int().min(1).max(52),
  })
  .strict()
  .refine((w) => w.startWeek <= w.endWeek, {
    message: 'startWeek deve ser menor ou igual a endWeek.',
  });

export const CompetitionStageKindSchema = z.enum([
  'roundRobin',
  'groups',
  'knockout',
  'swissLeague',
]);

export const CompetitionFormatPresetSchema = z.enum([
  'pontosCorridos',
  'ligaComMataMata',
  'aperturaClausura',
  'gruposEMataMata',
  'sistemaSuico',
]);

export const StageQualificationSourceSchema = z
  .object({
    fromStageId: IdSchema,
    rule: z.enum([
      'topN',
      'range',
      'groupTopN',
      'bestThird',
      'stageWinners',
      'knockoutWinners',
    ]),
    count: z.number().int().min(1).optional(),
    fromRank: z.number().int().min(1).optional(),
    toRank: z.number().int().min(1).optional(),
  })
  .strict()
  .refine(
    (src) =>
      src.fromRank === undefined ||
      src.toRank === undefined ||
      src.fromRank <= src.toRank,
    { message: 'fromRank deve ser menor ou igual a toRank em qualifiersFrom.' },
  );

export const StageDropDownRuleSchema = z
  .object({
    targetCompetitionId: IdSchema,
    fromRank: z.number().int().min(1).optional(),
    toRank: z.number().int().min(1).optional(),
    onElimination: z.boolean().default(true),
  })
  .strict();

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

export const CompetitionStageSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    kind: CompetitionStageKindSchema,
    calendarWindow: CalendarWindowSchema.optional(),
    turns: z.union([z.literal(1), z.literal(2), z.literal(4)]).optional(),
    groupSize: z.number().int().min(2).max(16).optional(),
    advancePerGroup: z.number().int().min(1).max(8).optional(),
    bestThirdCount: z.number().int().min(0).max(16).optional(),
    swissRounds: z.number().int().min(1).max(12).optional(),
    knockoutRounds: z.array(CupStageRuleSchema).optional(),
    legs: z.union([z.literal(1), z.literal(2)]).optional(),
    tieResolution: z.enum(['awayAdvances', 'penalties', 'aggregateThenPenalties']).optional(),
    awayGoalsRule: z.boolean().optional(),
    neutralVenue: z.boolean().optional(),
    neutralFinal: z.boolean().optional(),
    qualifiersFrom: z.array(StageQualificationSourceSchema).default([]),
    dropDownTo: z.array(StageDropDownRuleSchema).default([]),
    countsForStandings: z.boolean().optional(),
    countsForTitle: z.boolean().optional(),
    isOptionalFinal: z.boolean().optional(),
  })
  .strict();

export const StageRuntimeStateSchema = z
  .object({
    stageId: IdSchema,
    phase: z.enum(['pending', 'active', 'finished']),
    participants: z.array(IdSchema).default([]),
    groups: z.array(z.array(IdSchema)).default([]),
    swissRoundsGenerated: z.number().int().min(0).default(0),
    alignedStages: z.array(CupStageRuleSchema).default([]),
    currentKnockoutIndex: z.number().int().min(0).default(0),
    stageWeeks: z.array(z.number().int().min(1).max(52)).default([]),
    roundOffset: z.number().int().min(0).default(0),
    winners: z.array(IdSchema).default([]),
    losers: z.array(IdSchema).default([]),
    roundLosersHistory: z.array(z.array(IdSchema)).default([]),
    championClubId: IdSchema.optional(),
    runnerUpClubId: IdSchema.optional(),
  })
  .strict();

export const CompetitionPipelineStateSchema = z
  .object({
    competitionId: IdSchema,
    phase: z.enum(['active', 'finished']),
    stages: z.array(StageRuntimeStateSchema),
    droppedDownByTarget: z.record(z.string(), z.array(IdSchema)).default({}),
    championClubId: IdSchema.optional(),
    runnerUpClubId: IdSchema.optional(),
  })
  .strict();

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
    roundRobinTurns: z.union([z.literal(1), z.literal(2), z.literal(4)]).optional(),
    calendarWindow: CalendarWindowSchema.optional(),
    pointsSystem: PointsSystemSchema.optional(),
    usePromedioRelegation: z.boolean().default(false),
    formatPreset: CompetitionFormatPresetSchema.optional(),
    stages: z.array(CompetitionStageSchema).default([]),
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
    stageId: IdSchema.optional(),
    stageName: z.string().min(1).optional(),
    tieId: IdSchema.optional(),
    leg: z.union([z.literal(1), z.literal(2)]).optional(),
    groupIndex: z.number().int().min(1).optional(),
    penaltyWinnerClubId: IdSchema.optional(),
    isFinal: z.boolean().optional(),
    attendance: z.number().int().min(0).optional(),
  })
  .strict();

export const TournamentBracketStateSchema = z
  .object({
    competitionId: IdSchema,
    kind: z.enum(['cup', 'continental']),
    phase: z.enum(['groups', 'knockout', 'finished']),
    participants: z.array(IdSchema),
    groups: z.array(z.array(IdSchema)).default([]),
    alignedStages: z.array(CupStageRuleSchema).default([]),
    currentStageIndex: z.number().int().min(0).default(0),
    stageWeeks: z.array(z.number().int().min(1).max(52)).default([]),
    roundOffset: z.number().int().min(0).default(0),
    roundLosersHistory: z.array(z.array(IdSchema)).default([]),
    droppedDownByTarget: z.record(z.string(), z.array(IdSchema)).default({}),
    championClubId: IdSchema.optional(),
    runnerUpClubId: IdSchema.optional(),
  })
  .strict();

export const CalendarSeasonSchema = z
  .object({
    year: z.number().int().min(1900),
    currentWeek: z.number().int().min(1).max(52),
    fixtures: z.array(CalendarFixtureSchema),
    tournaments: z.record(z.string(), TournamentBracketStateSchema).default({}),
    stagePipelines: z.record(z.string(), CompetitionPipelineStateSchema).default({}),
  })
  .strict();

export type CalendarWindow = z.infer<typeof CalendarWindowSchema>;
export type CompetitionStageKind = z.infer<typeof CompetitionStageKindSchema>;
export type CompetitionFormatPreset = z.infer<typeof CompetitionFormatPresetSchema>;
export type StageQualificationSource = z.infer<typeof StageQualificationSourceSchema>;
export type StageDropDownRule = z.infer<typeof StageDropDownRuleSchema>;
export type CompetitionStage = z.infer<typeof CompetitionStageSchema>;
export type StageRuntimeState = z.infer<typeof StageRuntimeStateSchema>;
export type CompetitionPipelineState = z.infer<typeof CompetitionPipelineStateSchema>;
export type TiebreakerRule = z.infer<typeof TiebreakerRuleSchema>;
export type RelegationConfig = z.infer<typeof RelegationConfigSchema>;
export type QualificationZone = z.infer<typeof QualificationZoneSchema>;
export type CupStageRule = z.infer<typeof CupStageRuleSchema>;
export type CompetitionType = z.infer<typeof CompetitionTypeSchema>;
export type CompetitionRule = z.infer<typeof CompetitionRuleSchema>;
export type CalendarFixture = z.infer<typeof CalendarFixtureSchema>;
export type TournamentBracketState = z.infer<typeof TournamentBracketStateSchema>;
export type CalendarSeason = z.infer<typeof CalendarSeasonSchema>;
