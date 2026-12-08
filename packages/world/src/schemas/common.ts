import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';

export const InfrastructureLevelSchema = z.number().int().min(1).max(5);
export const InfrastructureQualityValueSchema = z.number().min(0).max(100);
export const InfrastructureInvestmentValueSchema = z.number().min(0);

export const InfrastructureLevelsSchema = z
  .object({
    estadio: InfrastructureLevelSchema,
    base: InfrastructureLevelSchema,
    dm: InfrastructureLevelSchema,
    olheiros: InfrastructureLevelSchema,
  })
  .strict();

export const InfrastructureQualitySchema = z
  .object({
    estadio: InfrastructureQualityValueSchema,
    base: InfrastructureQualityValueSchema,
    dm: InfrastructureQualityValueSchema,
    olheiros: InfrastructureQualityValueSchema,
  })
  .strict();

export const InfrastructureInvestmentSchema = z
  .object({
    estadio: InfrastructureInvestmentValueSchema,
    base: InfrastructureInvestmentValueSchema,
    dm: InfrastructureInvestmentValueSchema,
    olheiros: InfrastructureInvestmentValueSchema,
  })
  .strict();

export const MonthlyTrainingFocusSchema = z.enum([
  'condicionamento',
  'bolaParada',
  'entrosamento',
  'finalizacao',
  'defesa',
]);

export const ContinentSchema = z.enum([
  'americaSul',
  'europa',
  'americaNorte',
  'africa',
  'asia',
  'oceania',
]);

export const RivalryLevelSchema = z.enum(['regional', 'historica']);

export const RivalrySchema = z
  .object({
    id: IdSchema,
    clubIds: z.tuple([IdSchema, IdSchema]),
    level: RivalryLevelSchema,
    name: z.string().min(1).optional(),
  })
  .strict()
  .refine((rivalry) => rivalry.clubIds[0] !== rivalry.clubIds[1], {
    message: 'Uma rivalidade deve envolver dois clubes distintos.',
  });

export type InfrastructureLevel = z.infer<typeof InfrastructureLevelSchema>;
export type InfrastructureLevels = z.infer<typeof InfrastructureLevelsSchema>;
export type InfrastructureQuality = z.infer<typeof InfrastructureQualitySchema>;
export type InfrastructureInvestment = z.infer<typeof InfrastructureInvestmentSchema>;
export type MonthlyTrainingFocus = z.infer<typeof MonthlyTrainingFocusSchema>;
export type Continent = z.infer<typeof ContinentSchema>;
export type RivalryLevel = z.infer<typeof RivalryLevelSchema>;
export type Rivalry = z.infer<typeof RivalrySchema>;
