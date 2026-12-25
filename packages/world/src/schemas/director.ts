import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';

export const DirectorProfileSchema = z.enum([
  'conservador',
  'equilibrado',
  'agressivo',
]);

export const DirectorSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    nationality: IdSchema,
    age: z.number().int().min(28).max(75),
    profile: DirectorProfileSchema,
    competence: z.number().int().min(1).max(100),
    monthlySalary: z.number().min(0),
    clubId: IdSchema.nullable().default(null),
  })
  .strict();

export const ClubDelegationSchema = z
  .object({
    financas: z.boolean().default(false),
    estadio: z.boolean().default(false),
    patrocinios: z.boolean().default(false),
    directorId: IdSchema.nullable().default(null),
  })
  .strict();

export type DirectorProfile = z.infer<typeof DirectorProfileSchema>;
export type Director = z.infer<typeof DirectorSchema>;
export type ClubDelegation = z.infer<typeof ClubDelegationSchema>;
