import { z } from 'zod';

export const PointsSystemSchema = z
  .object({
    win: z.union([z.literal(2), z.literal(3)]).default(3),
    draw: z.number().int().min(0).max(2).default(1),
    loss: z.number().int().min(0).max(1).default(0),
  })
  .strict();

export const WorldCupTeamsSizeSchema = z.union([
  z.literal(16),
  z.literal(24),
  z.literal(32),
  z.literal(48),
]);

export const ContinentQuotasSchema = z
  .object({
    europa: z.number().int().min(0).optional(),
    africa: z.number().int().min(0).optional(),
    asia: z.number().int().min(0).optional(),
    americaSul: z.number().int().min(0).optional(),
    americaNorte: z.number().int().min(0).optional(),
    oceania: z.number().int().min(0).optional(),
  })
  .strict();

export const NationalTeamCycleConfigSchema = z
  .object({
    worldCupTeams: WorldCupTeamsSizeSchema.default(48),
    worldCupIntervalYears: z.number().int().min(2).max(8).default(4),
    worldCupBaseYear: z.number().int().min(1900).default(2026),
    continentalCupIntervalYears: z.number().int().min(1).max(8).default(2),
    continentalCupBaseYear: z.number().int().min(1900).default(2027),
    qualifiersOffsetYears: z.number().int().min(1).max(2).default(1),
    nationsLeagueEnabled: z.boolean().default(true),
    continentQuotas: ContinentQuotasSchema.optional(),
  })
  .strict();

export const DatabaseBadgeFormatSchema = z.enum(['svg', 'png', 'auto']);

export const DEFAULT_POINTS_SYSTEM = {
  win: 3 as const,
  draw: 1,
  loss: 0,
};

export const DEFAULT_NATIONAL_TEAM_CYCLE_CONFIG = {
  worldCupTeams: 48 as const,
  worldCupIntervalYears: 4,
  worldCupBaseYear: 2026,
  continentalCupIntervalYears: 2,
  continentalCupBaseYear: 2027,
  qualifiersOffsetYears: 1,
  nationsLeagueEnabled: true,
};

export const DatabaseEraRulesSchema = z
  .object({
    pointsSystem: PointsSystemSchema.default(DEFAULT_POINTS_SYSTEM),
    maxSubstitutions: z.union([z.literal(3), z.literal(5)]).default(5),
    awayGoalsRule: z.boolean().default(false),
    extraTimeInKnockout: z.boolean().default(false),
    foreignPlayerLimit: z.number().int().min(0).max(25).optional(),
    nationalTeams: NationalTeamCycleConfigSchema.default(DEFAULT_NATIONAL_TEAM_CYCLE_CONFIG),
  })
  .strict();

export const DEFAULT_ERA_RULES = {
  pointsSystem: { ...DEFAULT_POINTS_SYSTEM },
  maxSubstitutions: 5 as const,
  awayGoalsRule: false,
  extraTimeInKnockout: false,
  nationalTeams: { ...DEFAULT_NATIONAL_TEAM_CYCLE_CONFIG },
};

export type PointsSystem = z.infer<typeof PointsSystemSchema>;
export type WorldCupTeamsSize = z.infer<typeof WorldCupTeamsSizeSchema>;
export type ContinentQuotas = z.infer<typeof ContinentQuotasSchema>;
export type NationalTeamCycleConfig = z.infer<typeof NationalTeamCycleConfigSchema>;
export type DatabaseBadgeFormat = z.infer<typeof DatabaseBadgeFormatSchema>;
export type DatabaseEraRules = z.infer<typeof DatabaseEraRulesSchema>;
