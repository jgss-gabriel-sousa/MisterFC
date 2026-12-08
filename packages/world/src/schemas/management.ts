import { z } from 'zod';
import { IdSchema, PrimaryPositionSchema } from '@misterfc/engine';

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

export const StarRatingSchema = z.number().int().min(1).max(5);

export const ScoutReportSchema = z
  .object({
    playerId: IdSchema,
    clubId: IdSchema,
    currentMinStars: StarRatingSchema,
    currentMaxStars: StarRatingSchema,
    potentialMinStars: StarRatingSchema,
    potentialMaxStars: StarRatingSchema,
    confidence: z.number().min(0).max(1),
    generatedWeek: z.number().int().min(1),
  })
  .strict()
  .refine(
    (r) => r.currentMinStars <= r.currentMaxStars && r.potentialMinStars <= r.potentialMaxStars,
    { message: 'Estrelas mínimas não podem exceder estrelas máximas.' },
  );

export type TransferModality = z.infer<typeof TransferModalitySchema>;
export type TransferOfferStatus = z.infer<typeof TransferOfferStatusSchema>;
export type TransferOffer = z.infer<typeof TransferOfferSchema>;
export type ScoutRegion = z.infer<typeof ScoutRegionSchema>;
export type ScoutAssignment = z.infer<typeof ScoutAssignmentSchema>;
export type ScoutReport = z.infer<typeof ScoutReportSchema>;
