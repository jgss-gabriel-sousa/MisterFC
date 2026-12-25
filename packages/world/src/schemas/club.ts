import { z } from 'zod';
import {
  IdSchema,
  PercentageValueSchema,
  PrimaryPositionSchema,
  TacticalSetupSchema,
} from '@misterfc/engine';
import {
  InfrastructureInvestmentSchema,
  InfrastructureLevelsSchema,
  InfrastructureQualitySchema,
  MonthlyTrainingFocusSchema,
} from './common.js';
import { ClubDelegationSchema } from './director.js';
import { SponsorshipContractSchema } from './sponsorship.js';
import { StadiumActiveWorkSchema, StadiumUsageSchema } from './stadium.js';

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato hexadecimal #RRGGBB.');

export const ClubFinancesSchema = z
  .object({
    balance: z.number(),
    monthlyPayroll: z.number().min(0),
    ticketPrice: z.number().min(1),
  })
  .strict();

export const ClubHallOfFameEntrySchema = z
  .object({
    playerId: IdSchema,
    playerName: z.string().min(1),
    matches: z.number().int().min(0),
    goals: z.number().int().min(0),
    titles: z.number().int().min(0),
  })
  .strict();

export const ClubRosterEntrySchema = z
  .object({
    name: z.string().min(1),
    position: PrimaryPositionSchema,
    isStarter: z.boolean().default(false),
    playerId: IdSchema.optional(),
    nationality: IdSchema.optional(),
    age: z.number().int().min(16).max(42).optional(),
  })
  .strict();

export const ClubSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1),
    shortName: z.string().min(2).max(5),
    countryId: IdSchema,
    stateCode: z.string().min(2).max(3).optional(),
    primaryColor: HexColorSchema,
    secondaryColor: HexColorSchema,
    badgeFile: z.string().min(1).optional(),
    stadiumId: IdSchema,
    stadiumUsage: StadiumUsageSchema,
    stadiumProject: StadiumActiveWorkSchema.nullable().optional(),
    reputation: PercentageValueSchema,
    fanTrust: PercentageValueSchema,
    finances: ClubFinancesSchema,
    sponsorships: z.array(SponsorshipContractSchema).default([]),
    delegation: ClubDelegationSchema.default({
      financas: false,
      estadio: false,
      patrocinios: false,
      directorId: null,
    }),
    infrastructure: InfrastructureLevelsSchema,
    infrastructureQuality: InfrastructureQualitySchema.optional(),
    infrastructureInvestment: InfrastructureInvestmentSchema.optional(),
    monthlyTrainingFocus: MonthlyTrainingFocusSchema.default('entrosamento'),
    individualYouthFocusIds: z.array(IdSchema).max(3).default([]),
    defaultTactics: TacticalSetupSchema,
    roster: z.array(ClubRosterEntrySchema).optional(),
    autoGenerateRoster: z.boolean().optional(),
    youthAcademyPlayerIds: z.array(IdSchema).max(18).default([]),
    hallOfFame: z.array(ClubHallOfFameEntrySchema).default([]),
  })
  .strict();

export type ClubFinances = z.infer<typeof ClubFinancesSchema>;
export type ClubHallOfFameEntry = z.infer<typeof ClubHallOfFameEntrySchema>;
export type ClubRosterEntry = z.infer<typeof ClubRosterEntrySchema>;
export type Club = z.infer<typeof ClubSchema>;
