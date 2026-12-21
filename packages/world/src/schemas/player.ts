import { z } from 'zod';
import {
  AttributeValueSchema,
  GoalkeeperAttributesSchema,
  IdSchema,
  OutfieldAttributesSchema,
  PercentageValueSchema,
  PersonalityTraitSchema,
  PreferredFootSchema,
  PreferredSideSchema,
  PrimaryPositionSchema,
} from '@misterfc/engine';

export const PlayerStatusSchema = z.enum([
  'disponivel',
  'suspenso',
  'lesionado',
  'semContrato',
]);

export const ContractDurationMonthsSchema = z.union([
  z.literal(6),
  z.literal(12),
  z.literal(24),
]);

export const PlayerContractSchema = z
  .object({
    clubId: IdSchema.nullable(),
    monthlyWage: z.number().min(0),
    monthsRemaining: z.number().int().min(0),
    durationMonths: ContractDurationMonthsSchema,
    releaseClause: z.number().min(0),
    sellOnPercentage: z.number().min(0).max(50).default(0),
    sellOnBeneficiaryClubId: IdSchema.optional(),
    preContractTargetClubId: IdSchema.optional(),
    preContractWage: z.number().min(0).optional(),
    preContractMonths: ContractDurationMonthsSchema.optional(),
    isOnLoan: z.boolean().default(false),
    parentClubId: IdSchema.optional(),
    loanBuyOption: z.number().min(0).optional(),
  })
  .strict();

export const PlayerCareerSeasonSummarySchema = z
  .object({
    seasonYear: z.number().int().min(1900),
    clubId: IdSchema,
    matches: z.number().int().min(0),
    goals: z.number().int().min(0),
    assists: z.number().int().min(0),
    averageRating: z.number().min(0).max(10),
  })
  .strict();

const BasePlayerSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  nationality: IdSchema,
  age: z.number().int().min(15).max(48),
  clubId: IdSchema.nullable(),
  position: PrimaryPositionSchema,
  secondaryPositions: z.array(PrimaryPositionSchema).default([]),
  preferredFoot: PreferredFootSchema,
  preferredSide: PreferredSideSchema,
  traits: z.array(PersonalityTraitSchema).min(1).max(2),
  currentAbility: AttributeValueSchema,
  hiddenPotential: AttributeValueSchema,
  marketValue: z.number().min(0),
  moral: PercentageValueSchema,
  energy: PercentageValueSchema,
  status: PlayerStatusSchema,
  injuryDaysRemaining: z.number().int().min(0).default(0),
  suspensionGamesRemaining: z.number().int().min(0).default(0),
  isYouth: z.boolean().default(false),
  isStarter: z.boolean().optional(),
  starTier: z.enum(['nenhuma', 'estrela', 'topMundial']).default('nenhuma'),
  contract: PlayerContractSchema,
  careerHistory: z.array(PlayerCareerSeasonSummarySchema).default([]),
});

export const GoalkeeperPlayerSchema = BasePlayerSchema.extend({
  isGoalkeeper: z.literal(true),
  attributes: GoalkeeperAttributesSchema,
}).strict();

export const OutfieldPlayerSchema = BasePlayerSchema.extend({
  isGoalkeeper: z.literal(false),
  attributes: OutfieldAttributesSchema,
}).strict();

export const PlayerSchema = z.discriminatedUnion('isGoalkeeper', [
  GoalkeeperPlayerSchema,
  OutfieldPlayerSchema,
]);

export type PlayerStatus = z.infer<typeof PlayerStatusSchema>;
export type PlayerContract = z.infer<typeof PlayerContractSchema>;
export type PlayerCareerSeasonSummary = z.infer<typeof PlayerCareerSeasonSummarySchema>;
export type Player = z.infer<typeof PlayerSchema>;
