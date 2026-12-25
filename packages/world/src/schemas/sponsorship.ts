import { z } from 'zod';
import { IdSchema, PercentageValueSchema } from '@misterfc/engine';

export const SponsorshipSlotSchema = z.enum([
  'master',
  'costas',
  'manga',
  'ombro',
  'calcao',
  'fornecedorMaterial',
]);

export const SponsorshipBonusSchema = z
  .object({
    leagueTitle: z.number().min(0).default(0),
    continentalSpot: z.number().min(0).default(0),
    cupTitle: z.number().min(0).default(0),
  })
  .strict();

export const SponsorshipContractSchema = z
  .object({
    id: IdSchema,
    slot: SponsorshipSlotSchema,
    sponsorId: IdSchema.optional(),
    sponsorName: z.string().min(1),
    annualValue: z.number().min(0),
    bonuses: SponsorshipBonusSchema.default({
      leagueTitle: 0,
      continentalSpot: 0,
      cupTitle: 0,
    }),
    startYear: z.number().int().min(1900),
    endYear: z.number().int().min(1900),
    terminationPenalty: z.number().min(0).default(0),
  })
  .strict();

export const SponsorCatalogEntrySchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    sector: z.string().min(1),
    preferredSlots: z.array(SponsorshipSlotSchema).min(1),
    minReputation: PercentageValueSchema,
    maxReputation: PercentageValueSchema,
    tierMultiplier: z.number().min(0.5).max(2.0).default(1),
    primaryColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato hexadecimal #RRGGBB.')
      .optional(),
  })
  .strict();

export const SponsorshipOfferStatusSchema = z.enum([
  'pending',
  'countered',
  'accepted',
  'rejected',
  'expired',
]);

export const SponsorshipOfferSchema = z
  .object({
    id: IdSchema,
    clubId: IdSchema,
    slot: SponsorshipSlotSchema,
    sponsorId: IdSchema,
    sponsorName: z.string().min(1),
    annualValue: z.number().min(0),
    bonuses: SponsorshipBonusSchema.default({
      leagueTitle: 0,
      continentalSpot: 0,
      cupTitle: 0,
    }),
    durationYears: z.number().int().min(1).max(5),
    terminationPenalty: z.number().min(0).default(0),
    round: z.union([z.literal(1), z.literal(2)]),
    status: SponsorshipOfferStatusSchema,
    expiresWeek: z.number().int().min(1).max(52),
  })
  .strict();

export type SponsorshipSlot = z.infer<typeof SponsorshipSlotSchema>;
export type SponsorshipBonus = z.infer<typeof SponsorshipBonusSchema>;
export type SponsorshipContract = z.infer<typeof SponsorshipContractSchema>;
export type SponsorCatalogEntry = z.infer<typeof SponsorCatalogEntrySchema>;
export type SponsorshipOfferStatus = z.infer<typeof SponsorshipOfferStatusSchema>;
export type SponsorshipOffer = z.infer<typeof SponsorshipOfferSchema>;
