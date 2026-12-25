import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';

export const ManagerCareerReasonSchema = z.enum(['demitido', 'contratado', 'saida']);

export const ManagerCareerEntrySchema = z
  .object({
    clubId: IdSchema,
    fromYear: z.number().int().min(1900),
    fromWeek: z.number().int().min(1).max(52),
    toYear: z.number().int().min(1900).nullable().default(null),
    toWeek: z.number().int().min(1).max(52).nullable().default(null),
    reason: ManagerCareerReasonSchema,
    matches: z.number().int().min(0).default(0),
  })
  .strict();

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
    careerHistory: z.array(ManagerCareerEntrySchema).default([]),
    matchesAtCurrentClub: z.number().int().min(0).default(0),
    unemployedWeeks: z.number().int().min(0).default(0),
    boardWarningActive: z.boolean().default(false),
  })
  .strict();

export type ManagerCareerReason = z.infer<typeof ManagerCareerReasonSchema>;
export type ManagerCareerEntry = z.infer<typeof ManagerCareerEntrySchema>;
export type Manager = z.infer<typeof ManagerSchema>;
