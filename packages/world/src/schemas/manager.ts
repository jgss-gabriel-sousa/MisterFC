import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';

export const ManagerSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    nationality: IdSchema,
    age: z.number().int().min(25).max(85),
    isHuman: z.boolean(),
    clubId: IdSchema.nullable(),
    nationalTeamId: IdSchema.nullable().default(null),
    rankingPoints: z.number().min(0).default(0),
    titlesCount: z.number().int().min(0).default(0),
    isFormerPlayer: z.boolean().default(false),
    formerPlayerId: IdSchema.optional(),
  })
  .strict();

export type Manager = z.infer<typeof ManagerSchema>;
