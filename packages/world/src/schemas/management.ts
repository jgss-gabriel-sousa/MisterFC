import { z } from 'zod';
import {
  AttributeValueSchema,
  IdSchema,
  PercentageValueSchema,
  PrimaryPositionSchema,
} from '@misterfc/engine';
import { FinanceCategorySchema } from './finance.js';

export const TransferModalitySchema = z.enum([
  'direct',
  'preContract',
  'loanWithOption',
  'releaseClause',
]);

export const TransferOfferStatusSchema = z.enum([
  'pending',
  'countered',
  'accepted',
  'rejected',
  'expired',
]);

export const TransferOfferSchema = z
  .object({
    id: IdSchema,
    playerId: IdSchema,
    buyerClubId: IdSchema,
    sellerClubId: IdSchema.nullable(),
    modality: TransferModalitySchema,
    round: z.union([z.literal(1), z.literal(2)]),
    amount: z.number().min(0),
    proposedWage: z.number().min(0),
    contractMonths: z.union([z.literal(6), z.literal(12), z.literal(24)]),
    sellOnPercentage: z.number().min(0).max(50).default(0),
    buyOptionValue: z.number().min(0).optional(),
    status: TransferOfferStatusSchema,
  })
  .strict();

export const ScoutRegionSchema = z.enum([
  'brasil',
  'americaSul',
  'europa',
  'africa',
  'asia',
]);

export const ScoutAssignmentSchema = z
  .object({
    id: IdSchema,
    clubId: IdSchema,
    region: ScoutRegionSchema,
    targetPosition: PrimaryPositionSchema.optional(),
    maxAge: z.number().int().min(15).max(40).optional(),
    weeksRemaining: z.number().int().min(0),
  })
  .strict();

export const ScoutPerformanceTagSchema = z.enum([
  'acimaEsperado',
  'consistente',
  'abaixoEsperado',
  'semAmostra',
]);

export const ScoutReportSchema = z
  .object({
    playerId: IdSchema,
    clubId: IdSchema,
    currentMinAbility: AttributeValueSchema,
    currentMaxAbility: AttributeValueSchema,
    potentialMinAbility: AttributeValueSchema,
    potentialMaxAbility: AttributeValueSchema,
    confidence: z.number().min(0).max(1),
    generatedWeek: z.number().int().min(1),
    seasonAverageRating: z.number().min(0).max(10).optional(),
    seasonXg: z.number().min(0).optional(),
    seasonGoals: z.number().int().min(0).optional(),
    performanceTag: ScoutPerformanceTagSchema.optional(),
  })
  .strict()
  .refine(
    (r) =>
      r.currentMinAbility <= r.currentMaxAbility &&
      r.potentialMinAbility <= r.potentialMaxAbility,
    { message: 'Habilidade mínima não pode exceder habilidade máxima.' },
  );

export const BoardGoalSchema = z
  .object({
    clubId: IdSchema,
    seasonYear: z.number().int().min(1900),
    targetMaxPosition: z.number().int().min(1),
    achieved: z.boolean().optional(),
  })
  .strict();

export const MonthlyFinanceSummarySchema = z
  .object({
    year: z.number().int().min(1900),
    month: z.number().int().min(1).max(13),
    clubId: IdSchema,
    gateRevenue: z.number().min(0),
    transferRevenue: z.number(),
    sponsorAndPrizeRevenue: z.number().min(0),
    payrollExpense: z.number().min(0),
    maintenanceExpense: z.number().min(0),
    netBalance: z.number(),
    byCategory: z.record(FinanceCategorySchema, z.number()).default({}),
  })
  .strict();

export const JobOfferKindSchema = z.enum(['fimTemporada', 'desempregado']);

export const JobOfferSchema = z
  .object({
    id: IdSchema,
    clubId: IdSchema,
    managerId: IdSchema,
    offeredClubReputation: PercentageValueSchema,
    kind: JobOfferKindSchema.default('fimTemporada'),
    expiresWeek: z.number().int().min(1).max(52).default(52),
  })
  .strict();

export type ContractAlertLevel = 'ok' | 'sixMonths' | 'threeWeeks' | 'expired';

export function getContractAlertLevel(monthsRemaining: number): ContractAlertLevel {
  if (monthsRemaining <= 0) {
    return 'expired';
  }
  if (monthsRemaining <= 1) {
    return 'threeWeeks';
  }
  if (monthsRemaining <= 6) {
    return 'sixMonths';
  }
  return 'ok';
}

export type TransferModality = z.infer<typeof TransferModalitySchema>;
export type TransferOfferStatus = z.infer<typeof TransferOfferStatusSchema>;
export type TransferOffer = z.infer<typeof TransferOfferSchema>;
export type ScoutRegion = z.infer<typeof ScoutRegionSchema>;
export type ScoutAssignment = z.infer<typeof ScoutAssignmentSchema>;
export type ScoutPerformanceTag = z.infer<typeof ScoutPerformanceTagSchema>;
export type ScoutReport = z.infer<typeof ScoutReportSchema>;
export type BoardGoal = z.infer<typeof BoardGoalSchema>;
export type MonthlyFinanceSummary = z.infer<typeof MonthlyFinanceSummarySchema>;
export type JobOfferKind = z.infer<typeof JobOfferKindSchema>;
export type JobOffer = z.infer<typeof JobOfferSchema>;
