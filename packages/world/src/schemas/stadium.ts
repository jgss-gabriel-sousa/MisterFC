import { z } from 'zod';
import { IdSchema, PitchConditionSchema } from '@misterfc/engine';

export const StadiumOwnershipSchema = z.enum(['proprio', 'publico', 'alugado']);

export const StadiumLeaseModelSchema = z.enum([
  'fixoMensal',
  'percentualBilheteria',
  'porJogo',
]);

export const StadiumNamingRightsSchema = z
  .object({
    sponsorName: z.string().min(1),
    annualValue: z.number().min(0),
    startYear: z.number().int().min(1900),
    endYear: z.number().int().min(1900),
  })
  .strict();

export const StadiumAdContractSchema = z
  .object({
    sponsorName: z.string().min(1),
    annualValue: z.number().min(0),
    startYear: z.number().int().min(1900),
    endYear: z.number().int().min(1900),
  })
  .strict();

export const StadiumWorkKindSchema = z.enum([
  'expansaoCapacidade',
  'cobertura',
  'modernizacao',
  'construcaoNovoEstadio',
]);

export const StadiumActiveWorkSchema = z
  .object({
    kind: StadiumWorkKindSchema,
    description: z.string().min(1),
    totalCost: z.number().min(0),
    monthlyCost: z.number().min(0),
    monthsTotal: z.number().int().min(1),
    monthsRemaining: z.number().int().min(1),
    capacityDelta: z.number().int().min(0).default(0),
    structureQualityDelta: z.number().min(0).default(0),
    addsRoof: z.boolean().default(false),
    capacityReductionPct: z.number().min(0).max(0.6).default(0.25),
    targetStadiumName: z.string().min(1).optional(),
  })
  .strict();

export const StadiumSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    countryId: IdSchema,
    city: z.string().min(1),
    capacity: z.number().int().min(0),
    pitchCondition: PitchConditionSchema,
    structureQuality: z.number().min(0).max(100),
    hasRoof: z.boolean().default(false),
    ownership: StadiumOwnershipSchema,
    ownerClubId: IdSchema.nullable().optional(),
    ownerEntity: z.string().min(1).optional(),
    namingRights: StadiumNamingRightsSchema.nullable().optional(),
    stadiumSponsor: StadiumAdContractSchema.nullable().optional(),
    illustrationFile: z.string().min(1).optional(),
    activeWork: StadiumActiveWorkSchema.nullable().optional(),
  })
  .strict();

export const StadiumUsageSchema = z
  .object({
    leaseModel: StadiumLeaseModelSchema,
    leaseValue: z.number().min(0),
    ticketShare: z.number().min(0).max(1),
    startYear: z.number().int().min(1900),
    endYear: z.number().int().min(1900),
    isLongConcession: z.boolean().default(false),
    namingRightsShare: z.number().min(0).max(1).default(0),
  })
  .strict();

export type StadiumOwnership = z.infer<typeof StadiumOwnershipSchema>;
export type StadiumLeaseModel = z.infer<typeof StadiumLeaseModelSchema>;
export type StadiumNamingRights = z.infer<typeof StadiumNamingRightsSchema>;
export type StadiumAdContract = z.infer<typeof StadiumAdContractSchema>;
export type StadiumWorkKind = z.infer<typeof StadiumWorkKindSchema>;
export type StadiumActiveWork = z.infer<typeof StadiumActiveWorkSchema>;
export type Stadium = z.infer<typeof StadiumSchema>;
export type StadiumUsage = z.infer<typeof StadiumUsageSchema>;
