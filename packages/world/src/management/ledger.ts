import type {
  AnnualFinanceSummary,
  FinanceCategory,
  FinanceExpenseCategory,
  FinanceRevenueCategory,
  FinanceTransaction,
  MonthlyFinanceSummary,
  SaveGame,
} from '../schemas/index.js';

export const REVENUE_CATEGORIES: ReadonlyArray<FinanceRevenueCategory> = [
  'bilheteria',
  'patrocinioCamisa',
  'namingRights',
  'patrocinioEstadio',
  'premiacoes',
  'vendaJogadores',
  'amistosos',
  'outrasReceitas',
];

export const EXPENSE_CATEGORIES: ReadonlyArray<FinanceExpenseCategory> = [
  'salarios',
  'compraJogadores',
  'multasRescisorias',
  'manutencaoInfraestrutura',
  'investimentoInfraestrutura',
  'obrasEstadio',
  'arrendamentoEstadio',
  'salarioGestor',
  'extraordinarias',
];

const REVENUE_SET = new Set<string>(REVENUE_CATEGORIES);
const EXPENSE_SET = new Set<string>(EXPENSE_CATEGORIES);

export const FINANCE_CATEGORY_LABELS: Readonly<Record<FinanceCategory, string>> = {
  bilheteria: 'Bilheteria',
  patrocinioCamisa: 'Patrocínio de Camisa',
  namingRights: 'Naming Rights',
  patrocinioEstadio: 'Patrocínio de Estádio',
  premiacoes: 'Premiações',
  vendaJogadores: 'Venda de Jogadores',
  amistosos: 'Amistosos',
  outrasReceitas: 'Outras Receitas',
  salarios: 'Salários',
  compraJogadores: 'Compra de Jogadores',
  multasRescisorias: 'Multas Rescisórias',
  manutencaoInfraestrutura: 'Manutenção de Infraestrutura',
  investimentoInfraestrutura: 'Investimento em Infraestrutura',
  obrasEstadio: 'Obras de Estádio',
  arrendamentoEstadio: 'Arrendamento de Estádio',
  salarioGestor: 'Salário do Gestor',
  extraordinarias: 'Despesas Extraordinárias',
};

export interface DreGroupDefinition {
  id:
    | 'receitasOperacionais'
    | 'receitasAtletas'
    | 'despesasOperacionais'
    | 'despesasExtraordinarias';
  label: string;
  categories: ReadonlyArray<FinanceCategory>;
}

export const DRE_GROUPS: ReadonlyArray<DreGroupDefinition> = [
  {
    id: 'receitasOperacionais',
    label: 'Receitas Operacionais',
    categories: [
      'bilheteria',
      'patrocinioCamisa',
      'namingRights',
      'patrocinioEstadio',
      'premiacoes',
      'amistosos',
      'outrasReceitas',
    ],
  },
  {
    id: 'receitasAtletas',
    label: 'Receitas com Atletas',
    categories: ['vendaJogadores'],
  },
  {
    id: 'despesasOperacionais',
    label: 'Despesas Operacionais',
    categories: [
      'salarios',
      'manutencaoInfraestrutura',
      'investimentoInfraestrutura',
      'arrendamentoEstadio',
      'salarioGestor',
    ],
  },
  {
    id: 'despesasExtraordinarias',
    label: 'Despesas Extraordinárias',
    categories: [
      'compraJogadores',
      'multasRescisorias',
      'obrasEstadio',
      'extraordinarias',
    ],
  },
];

export interface PostFinanceTransactionMeta {
  year?: number;
  week?: number;
  month?: number;
  refId?: string;
  description?: string;
}

export function isRevenueCategory(category: FinanceCategory): boolean {
  return REVENUE_SET.has(category);
}

export function isExpenseCategory(category: FinanceCategory): boolean {
  return EXPENSE_SET.has(category);
}

export function weekToFinanceMonth(week: number): number {
  return Math.min(13, Math.max(1, Math.floor((week - 1) / 4) + 1));
}

let txSequenceFallback = 0;

function nextTransactionId(save: SaveGame, clubId: string, year: number, week: number): string {
  const idx = save.financeTransactions.length + 1;
  let candidate = `ftx_${year}_${week}_${clubId}_${idx}`;
  if (save.financeTransactions.length > 0) {
    const lastId = save.financeTransactions[save.financeTransactions.length - 1]?.id;
    if (lastId === candidate) {
      txSequenceFallback += 1;
      candidate = `ftx_${year}_${week}_${clubId}_${idx}_${txSequenceFallback}`;
    }
  }
  return candidate;
}

/**
 * UNICA funcao autorizada em todo o repositorio a alterar `club.finances.balance`.
 * Registra o lancamento imutavel no livro-razao (`save.financeTransactions`).
 */
export function postFinanceTransaction(
  save: SaveGame,
  clubId: string,
  category: FinanceCategory,
  rawAmount: number,
  meta?: PostFinanceTransactionMeta,
): FinanceTransaction | null {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return null;
  }

  const amount = Math.round(rawAmount);
  if (amount === 0) {
    return null;
  }

  if (isRevenueCategory(category) && amount < 0) {
    throw new Error(
      `Categoria de receita '${category}' não aceita valor negativo (${amount}).`,
    );
  }
  if (isExpenseCategory(category) && amount > 0) {
    throw new Error(
      `Categoria de despesa '${category}' não aceita valor positivo (${amount}).`,
    );
  }

  const year = meta?.year ?? save.season.year;
  const week = Math.max(1, Math.min(52, meta?.week ?? save.season.currentWeek));
  const month = Math.max(1, Math.min(13, meta?.month ?? weekToFinanceMonth(week)));

  const tx: FinanceTransaction = {
    id: nextTransactionId(save, club.id, year, week),
    clubId: club.id,
    year,
    week,
    month,
    category,
    amount,
    ...(meta?.refId ? { refId: meta.refId } : {}),
    ...(meta?.description ? { description: meta.description } : {}),
  };

  club.finances.balance = Math.round(club.finances.balance + amount);
  save.financeTransactions.push(tx);
  return tx;
}

function buildMonthlySummaryFromBucket(
  year: number,
  month: number,
  clubId: string,
  byCategory: Partial<Record<FinanceCategory, number>>,
): MonthlyFinanceSummary {
  const get = (c: FinanceCategory) => byCategory[c] ?? 0;
  let netBalance = 0;
  for (const val of Object.values(byCategory)) {
    if (typeof val === 'number') {
      netBalance += val;
    }
  }

  const gateRevenue = Math.max(0, get('bilheteria') + get('amistosos'));
  const transferRevenue = get('vendaJogadores') + get('compraJogadores');
  const sponsorAndPrizeRevenue = Math.max(
    0,
    get('patrocinioCamisa') +
      get('namingRights') +
      get('patrocinioEstadio') +
      get('premiacoes') +
      get('outrasReceitas'),
  );
  const payrollExpense = Math.max(0, Math.abs(get('salarios') + get('salarioGestor')));
  const maintenanceExpense = Math.max(
    0,
    Math.abs(
      get('manutencaoInfraestrutura') +
        get('investimentoInfraestrutura') +
        get('obrasEstadio') +
        get('arrendamentoEstadio') +
        get('multasRescisorias') +
        get('extraordinarias'),
    ),
  );

  return {
    year,
    month,
    clubId,
    gateRevenue,
    transferRevenue,
    sponsorAndPrizeRevenue,
    payrollExpense,
    maintenanceExpense,
    netBalance,
    byCategory,
  };
}

/**
 * Consolida em passada unica o resumo mensal de TODOS os clubes para `(year, month)`
 * a partir de `save.financeTransactions`.
 */
export function upsertAllClubsMonthlyFinanceSummaries(
  save: SaveGame,
  year: number,
  month: number,
): MonthlyFinanceSummary[] {
  const clampedMonth = Math.max(1, Math.min(13, month));
  const buckets = new Map<string, Partial<Record<FinanceCategory, number>>>();
  for (const club of save.database.clubs) {
    buckets.set(club.id, {});
  }

  for (const tx of save.financeTransactions) {
    if (tx.year !== year || tx.month !== clampedMonth) continue;
    let bucket = buckets.get(tx.clubId);
    if (!bucket) {
      bucket = {};
      buckets.set(tx.clubId, bucket);
    }
    bucket[tx.category] = (bucket[tx.category] ?? 0) + tx.amount;
  }

  // Remove entradas existentes para (year, clampedMonth) e regrava
  save.monthlyFinances = save.monthlyFinances.filter(
    (entry) => !(entry.year === year && entry.month === clampedMonth),
  );

  const created: MonthlyFinanceSummary[] = [];
  for (const [clubId, byCategory] of buckets.entries()) {
    const summary = buildMonthlySummaryFromBucket(year, clampedMonth, clubId, byCategory);
    save.monthlyFinances.push(summary);
    created.push(summary);
  }
  return created;
}

/**
 * Atualiza o resumo mensal de um unico clube a partir de `save.financeTransactions`.
 */
export function upsertMonthlyFinanceSummary(
  save: SaveGame,
  clubId: string,
  year: number,
  month: number,
): MonthlyFinanceSummary {
  const clampedMonth = Math.max(1, Math.min(13, month));
  const byCategory: Partial<Record<FinanceCategory, number>> = {};

  for (const tx of save.financeTransactions) {
    if (tx.clubId !== clubId || tx.year !== year || tx.month !== clampedMonth) continue;
    byCategory[tx.category] = (byCategory[tx.category] ?? 0) + tx.amount;
  }

  const summary = buildMonthlySummaryFromBucket(year, clampedMonth, clubId, byCategory);
  const existingIdx = save.monthlyFinances.findIndex(
    (entry) => entry.clubId === clubId && entry.year === year && entry.month === clampedMonth,
  );
  if (existingIdx >= 0) {
    save.monthlyFinances[existingIdx] = summary;
  } else {
    save.monthlyFinances.push(summary);
  }
  return summary;
}

/**
 * Compacta lancamentos brutos anteriores a `closingYear` em `save.annualFinances`.
 * Mantem lancamentos brutos da temporada que esta encerrando (sera a "temporada anterior" no proximo ano)
 * e poda `monthlyFinances` antigos para estabilizar o tamanho do save em 30+ temporadas.
 */
export function compactOldFinanceTransactions(save: SaveGame, closingYear: number): void {
  const keepTransactions: FinanceTransaction[] = [];
  const compactMap = new Map<string, AnnualFinanceSummary>();

  for (const existing of save.annualFinances) {
    compactMap.set(`${existing.year}__${existing.clubId}`, {
      ...existing,
      byCategory: { ...existing.byCategory },
    });
  }

  for (const tx of save.financeTransactions) {
    if (tx.year >= closingYear) {
      keepTransactions.push(tx);
      continue;
    }

    const key = `${tx.year}__${tx.clubId}`;
    let agg = compactMap.get(key);
    if (!agg) {
      agg = {
        year: tx.year,
        clubId: tx.clubId,
        byCategory: {},
        netBalance: 0,
        transactionCount: 0,
      };
      compactMap.set(key, agg);
    }
    agg.byCategory[tx.category] = (agg.byCategory[tx.category] ?? 0) + tx.amount;
    agg.netBalance += tx.amount;
    agg.transactionCount += 1;
  }

  save.financeTransactions = keepTransactions;
  save.annualFinances = Array.from(compactMap.values());
  save.monthlyFinances = save.monthlyFinances.filter((entry) => entry.year >= closingYear);
}

export interface DreCategoryRow {
  category: FinanceCategory;
  label: string;
  currentMonth: number;
  previousMonth: number;
  seasonTotal: number;
}

export interface DreGroupReport {
  id: DreGroupDefinition['id'];
  label: string;
  rows: DreCategoryRow[];
  currentMonthTotal: number;
  previousMonthTotal: number;
  seasonTotal: number;
}

export interface ClubDreReport {
  year: number;
  currentMonth: number;
  previousYear: number;
  previousMonth: number;
  groups: DreGroupReport[];
  totalRevenue: { currentMonth: number; previousMonth: number; seasonTotal: number };
  totalExpense: { currentMonth: number; previousMonth: number; seasonTotal: number };
  netResult: { currentMonth: number; previousMonth: number; seasonTotal: number };
}

/**
 * Gera a DRE real de 3 colunas (Mes Atual, Mes Anterior, Acumulado da Temporada)
 * diretamente a partir de `save.financeTransactions`.
 */
export function getClubDreReport(
  save: SaveGame,
  clubId: string,
  year = save.season.year,
  currentMonth = weekToFinanceMonth(save.season.currentWeek),
): ClubDreReport {
  const prevMonth = currentMonth > 1 ? currentMonth - 1 : 13;
  const prevYear = currentMonth > 1 ? year : year - 1;

  const currentMap: Partial<Record<FinanceCategory, number>> = {};
  const prevMap: Partial<Record<FinanceCategory, number>> = {};
  const seasonMap: Partial<Record<FinanceCategory, number>> = {};

  for (const tx of save.financeTransactions) {
    if (tx.clubId !== clubId) continue;
    if (tx.year === year) {
      seasonMap[tx.category] = (seasonMap[tx.category] ?? 0) + tx.amount;
      if (tx.month === currentMonth) {
        currentMap[tx.category] = (currentMap[tx.category] ?? 0) + tx.amount;
      }
    }
    if (tx.year === prevYear && tx.month === prevMonth) {
      prevMap[tx.category] = (prevMap[tx.category] ?? 0) + tx.amount;
    }
  }

  // Fallback para resumos mensais migrados se nao houver transacoes brutas para o mes anterior
  if (Object.keys(prevMap).length === 0) {
    const legacyPrev = save.monthlyFinances.find(
      (m) => m.clubId === clubId && m.year === prevYear && m.month === prevMonth,
    );
    if (legacyPrev?.byCategory) {
      for (const [k, v] of Object.entries(legacyPrev.byCategory)) {
        if (typeof v === 'number') {
          prevMap[k as FinanceCategory] = v;
        }
      }
    }
  }

  const totalRevenue = { currentMonth: 0, previousMonth: 0, seasonTotal: 0 };
  const totalExpense = { currentMonth: 0, previousMonth: 0, seasonTotal: 0 };

  const groups: DreGroupReport[] = DRE_GROUPS.map((group) => {
    let gCur = 0;
    let gPrev = 0;
    let gSeason = 0;

    const rows: DreCategoryRow[] = group.categories.map((category) => {
      const cVal = currentMap[category] ?? 0;
      const pVal = prevMap[category] ?? 0;
      const sVal = seasonMap[category] ?? 0;
      gCur += cVal;
      gPrev += pVal;
      gSeason += sVal;

      if (isRevenueCategory(category)) {
        totalRevenue.currentMonth += cVal;
        totalRevenue.previousMonth += pVal;
        totalRevenue.seasonTotal += sVal;
      } else {
        totalExpense.currentMonth += cVal;
        totalExpense.previousMonth += pVal;
        totalExpense.seasonTotal += sVal;
      }

      return {
        category,
        label: FINANCE_CATEGORY_LABELS[category],
        currentMonth: cVal,
        previousMonth: pVal,
        seasonTotal: sVal,
      };
    });

    return {
      id: group.id,
      label: group.label,
      rows,
      currentMonthTotal: gCur,
      previousMonthTotal: gPrev,
      seasonTotal: gSeason,
    };
  });

  return {
    year,
    currentMonth,
    previousYear: prevYear,
    previousMonth: prevMonth,
    groups,
    totalRevenue,
    totalExpense,
    netResult: {
      currentMonth: totalRevenue.currentMonth + totalExpense.currentMonth,
      previousMonth: totalRevenue.previousMonth + totalExpense.previousMonth,
      seasonTotal: totalRevenue.seasonTotal + totalExpense.seasonTotal,
    },
  };
}

export type DreDrillDownScope = 'currentMonth' | 'previousMonth' | 'seasonTotal';

export function getClubCategoryTransactions(
  save: SaveGame,
  clubId: string,
  category: FinanceCategory,
  scope: DreDrillDownScope = 'seasonTotal',
  year = save.season.year,
  currentMonth = weekToFinanceMonth(save.season.currentWeek),
): FinanceTransaction[] {
  const prevMonth = currentMonth > 1 ? currentMonth - 1 : 13;
  const prevYear = currentMonth > 1 ? year : year - 1;

  return save.financeTransactions
    .filter((tx) => {
      if (tx.clubId !== clubId || tx.category !== category) return false;
      if (scope === 'currentMonth') {
        return tx.year === year && tx.month === currentMonth;
      }
      if (scope === 'previousMonth') {
        return tx.year === prevYear && tx.month === prevMonth;
      }
      return tx.year === year;
    })
    .sort((a, b) => b.year - a.year || b.week - a.week);
}
