import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';

export const InfrastructureLevelSchema = z.number().int().min(1).max(5);

export const InfrastructureLevelsSchema = z
  .object({
    estadio: InfrastructureLevelSchema,
    base: InfrastructureLevelSchema,
    dm: InfrastructureLevelSchema,
    olheiros: InfrastructureLevelSchema,
  })
  .strict();

export const MonthlyTrainingFocusSchema = z.enum([
  'condicionamento',
  'bolaParada',
  'entrosamento',
  'finalizacao',
  'defesa',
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
export type MonthlyTrainingFocus = z.infer<typeof MonthlyTrainingFocusSchema>;
export type RivalryLevel = z.infer<typeof RivalryLevelSchema>;
export type Rivalry = z.infer<typeof RivalrySchema>;
