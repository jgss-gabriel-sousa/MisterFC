import { z } from 'zod';
import { IdSchema } from '@misterfc/engine';

export const FinanceRevenueCategorySchema = z.enum([
  'bilheteria',
  'patrocinioCamisa',
  'namingRights',
  'patrocinioEstadio',
  'premiacoes',
  'vendaJogadores',
  'amistosos',
  'outrasReceitas',
]);

export const FinanceExpenseCategorySchema = z.enum([
  'salarios',
  'compraJogadores',
  'multasRescisorias',
  'manutencaoInfraestrutura',
  'investimentoInfraestrutura',
  'obrasEstadio',
  'arrendamentoEstadio',
  'salarioGestor',
  'extraordinarias',
]);

export const FinanceCategorySchema = z.enum([
  'bilheteria',
  'patrocinioCamisa',
  'namingRights',
  'patrocinioEstadio',
  'premiacoes',
  'vendaJogadores',
  'amistosos',
  'outrasReceitas',
  'salarios',
  'compraJogadores',
  'multasRescisorias',
  'manutencaoInfraestrutura',
  'investimentoInfraestrutura',
  'obrasEstadio',
  'arrendamentoEstadio',
  'salarioGestor',
  'extraordinarias',
]);

export const FinanceTransactionSchema = z
  .object({
    id: IdSchema,
    clubId: IdSchema,
    year: z.number().int().min(1900),
    week: z.number().int().min(1).max(52),
    month: z.number().int().min(1).max(13),
    category: FinanceCategorySchema,
    amount: z.number(),
    refId: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
  })
  .strict();

export const AnnualFinanceSummarySchema = z
  .object({
    year: z.number().int().min(1900),
    clubId: IdSchema,
    byCategory: z.record(FinanceCategorySchema, z.number()).default({}),
    netBalance: z.number(),
    transactionCount: z.number().int().min(0),
  })
  .strict();

export type FinanceRevenueCategory = z.infer<typeof FinanceRevenueCategorySchema>;
export type FinanceExpenseCategory = z.infer<typeof FinanceExpenseCategorySchema>;
export type FinanceCategory = z.infer<typeof FinanceCategorySchema>;
export type FinanceTransaction = z.infer<typeof FinanceTransactionSchema>;
export type AnnualFinanceSummary = z.infer<typeof AnnualFinanceSummarySchema>;
