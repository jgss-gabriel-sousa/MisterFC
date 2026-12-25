import type { LeagueStandingRow } from '../competitions/league.js';
import type {
  BoardGoal,
  Club,
  CompetitionType,
  JobOffer,
  MonthlyFinanceSummary,
  Player,
  SaveGame,
} from '../schemas/index.js';
import {
  getInfrastructureMonthlyMaintenance,
  processMonthlyInfrastructureProgress,
} from './infrastructure.js';
import { postFinanceTransaction, upsertMonthlyFinanceSummary } from './ledger.js';
import { getClubAnnualSponsorshipTotal } from './sponsorships.js';
import {
  advanceClubMonthlyStadiumWorks,
  canClubUseStadiumNamingRights,
  getClubStadium,
  isClubStadiumOwner,
} from './stadiums.js';

export interface GateRevenueSplit {
  homeGrossRevenue: number;
  homeLeaseDeduction: number;
  homeRevenue: number;
  awayRevenue: number;
  totalRevenue: number;
}

export const NET_GATE_MARGIN = 0.35;

/**
 * Calcula a bilheteria da partida: 100% do mandante em ligas, ou 50/50 em copas e campo neutro.
 * Aplica margem liquida operacional, ticketShare e deducao por jogo conforme arrendamento.
 */
export function calculateMatchGateRevenue(
  attendance: number,
  homeClub: Club,
  splitRevenue: boolean,
  isNeutralVenue = false,
): GateRevenueSplit {
  const validAttendance = Math.max(0, Math.round(attendance));
  const reputationBoost = 0.8 + (homeClub.reputation / 100) * 0.4;
  const trustBoost = 0.85 + (homeClub.fanTrust / 100) * 0.3;
  const totalRevenue = Math.round(
    validAttendance *
      homeClub.finances.ticketPrice *
      reputationBoost *
      trustBoost *
      NET_GATE_MARGIN,
  );

  const rawHome = splitRevenue ? Math.round(totalRevenue / 2) : totalRevenue;
  const awayRevenue = splitRevenue ? totalRevenue - rawHome : 0;

  let homeLeaseDeduction = 0;
  if (!isNeutralVenue && homeClub.stadiumUsage) {
    const share = Math.max(0, Math.min(1, homeClub.stadiumUsage.ticketShare));
    const shareDeduction = Math.round(rawHome * (1 - share));
    const perGameFee =
      homeClub.stadiumUsage.leaseModel === 'porJogo'
        ? Math.max(0, Math.round(homeClub.stadiumUsage.leaseValue))
        : 0;
    homeLeaseDeduction = shareDeduction + perGameFee;
  }

  return {
    homeGrossRevenue: rawHome,
    homeLeaseDeduction,
    homeRevenue: rawHome - homeLeaseDeduction,
    awayRevenue,
    totalRevenue,
  };
}

export function recalculateClubMonthlyPayroll(
  club: Club,
  clubPlayers: ReadonlyArray<Player>,
): number {
  let payroll = 0;
  for (const p of clubPlayers) {
    if (!p.isYouth && p.clubId === club.id) {
      payroll += p.contract.monthlyWage;
    }
  }
  club.finances.monthlyPayroll = Math.round(payroll);
  return club.finances.monthlyPayroll;
}

export function processMonthlyClubFinances(
  save: SaveGame,
  club: Club,
  clubPlayers: ReadonlyArray<Player>,
  year: number,
  month: number,
  options?: { skipSummaryUpsert?: boolean },
): MonthlyFinanceSummary {
  const clampedMonth = Math.max(1, Math.min(13, month));
  const stadium = getClubStadium(save.database, club);
  const isOwner = isClubStadiumOwner(club, stadium);

  // 1) Folha salarial
  const payrollExpense = recalculateClubMonthlyPayroll(club, clubPlayers);
  if (payrollExpense > 0) {
    postFinanceTransaction(save, club.id, 'salarios', -payrollExpense, {
      year,
      month: clampedMonth,
      description: 'Folha salarial mensal',
    });
  }

  // 2) Infraestrutura (separando manutencao neutra e investimento extra)
  if (club.infrastructureInvestment) {
    const progress = processMonthlyInfrastructureProgress(club, stadium);
    if (progress.maintenanceCost > 0) {
      postFinanceTransaction(
        save,
        club.id,
        'manutencaoInfraestrutura',
        -progress.maintenanceCost,
        {
          year,
          month: clampedMonth,
          description: 'Manutenção mensal da infraestrutura',
        },
      );
    }
    if (progress.extraInvestmentCost > 0) {
      postFinanceTransaction(
        save,
        club.id,
        'investimentoInfraestrutura',
        -progress.extraInvestmentCost,
        {
          year,
          month: clampedMonth,
          description: 'Investimento extra em infraestrutura',
        },
      );
    }
  } else {
    const maint = getInfrastructureMonthlyMaintenance(club.infrastructure);
    if (maint > 0) {
      postFinanceTransaction(save, club.id, 'manutencaoInfraestrutura', -maint, {
        year,
        month: clampedMonth,
        description: 'Manutenção mensal da infraestrutura',
      });
    }
  }

  // 3) Patrocinio de camisa (1/12 dos contratos vigentes)
  const annualShirtSponsor = getClubAnnualSponsorshipTotal(club, year);
  const monthlyShirtSponsor = Math.round(annualShirtSponsor / 12);
  if (monthlyShirtSponsor > 0) {
    postFinanceTransaction(save, club.id, 'patrocinioCamisa', monthlyShirtSponsor, {
      year,
      month: clampedMonth,
      description: 'Parcela mensal de patrocínio de camisa',
    });
  }

  // 4) Naming rights e placas do estadio (quando permitido pela posse)
  if (
    stadium.namingRights &&
    stadium.namingRights.endYear >= year &&
    canClubUseStadiumNamingRights(club, stadium)
  ) {
    const nrShare = isOwner ? 1 : Math.max(0, Math.min(1, club.stadiumUsage.namingRightsShare));
    const monthlyNr = Math.round((stadium.namingRights.annualValue / 12) * nrShare);
    if (monthlyNr > 0) {
      postFinanceTransaction(save, club.id, 'namingRights', monthlyNr, {
        year,
        month: clampedMonth,
        refId: stadium.id,
        description: `Naming rights (${stadium.namingRights.sponsorName})`,
      });
    }
  }

  if (
    stadium.stadiumSponsor &&
    stadium.stadiumSponsor.endYear >= year &&
    (isOwner || (stadium.ownership === 'publico' && club.stadiumUsage.isLongConcession))
  ) {
    const monthlyAd = Math.round(stadium.stadiumSponsor.annualValue / 12);
    if (monthlyAd > 0) {
      postFinanceTransaction(save, club.id, 'patrocinioEstadio', monthlyAd, {
        year,
        month: clampedMonth,
        refId: stadium.id,
        description: `Placas estádio (${stadium.stadiumSponsor.sponsorName})`,
      });
    }
  }

  // 5) Arrendamento fixo mensal de estadio nao proprio
  if (!isOwner && club.stadiumUsage.leaseModel === 'fixoMensal' && club.stadiumUsage.leaseValue > 0) {
    postFinanceTransaction(
      save,
      club.id,
      'arrendamentoEstadio',
      -Math.round(club.stadiumUsage.leaseValue),
      {
        year,
        month: clampedMonth,
        refId: stadium.id,
        description: `Aluguel mensal ${stadium.name}`,
      },
    );
  }

  // 6) Avanca obras do estadio / projeto de novo estadio
  advanceClubMonthlyStadiumWorks(save, club, year, clampedMonth);

  // 7) Salario do Gestor Delegado (se contratado)
  if (club.delegation.directorId) {
    const director = save.directors.find((d) => d.id === club.delegation.directorId);
    if (director && director.monthlySalary > 0) {
      postFinanceTransaction(save, club.id, 'salarioGestor', -director.monthlySalary, {
        year,
        month: clampedMonth,
        refId: director.id,
        description: `Salário diretor ${director.name}`,
      });
    }
  }

  // 8) Tributos e custos operacionais progressivos sobre excedente de caixa (> 60M)
  if (club.finances.balance > 60_000_000) {
    const excess1 = Math.min(club.finances.balance - 60_000_000, 90_000_000);
    const excess2 = Math.max(0, club.finances.balance - 150_000_000);
    const opTax = Math.round(excess1 * 0.005 + excess2 * 0.013);
    if (opTax > 0) {
      postFinanceTransaction(save, club.id, 'extraordinarias', -opTax, {
        year,
        month: clampedMonth,
        description: 'Tributos e custos operacionais',
      });
    }
  }

  if (options?.skipSummaryUpsert) {
    return {
      year,
      month: clampedMonth,
      clubId: club.id,
      gateRevenue: 0,
      transferRevenue: 0,
      sponsorAndPrizeRevenue: monthlyShirtSponsor,
      payrollExpense,
      maintenanceExpense: 0,
      netBalance: 0,
      byCategory: {},
    };
  }

  return upsertMonthlyFinanceSummary(save, club.id, year, clampedMonth);
}

export function calculateSeasonPrizeMoney(
  competitionType: CompetitionType,
  divisionLevel: number,
  placement: number,
): number {
  if (competitionType === 'league') {
    const base = divisionLevel === 1 ? 7_000_000 : divisionLevel === 2 ? 2_800_000 : 1_100_000;
    const factor = Math.max(0.25, 1.35 - (placement - 1) * 0.06);
    return Math.round(base * factor);
  }
  if (competitionType === 'cup') {
    if (placement === 1) return 8_000_000;
    if (placement === 2) return 4_000_000;
    if (placement <= 4) return 1_800_000;
    return 0;
  }
  if (competitionType === 'continental') {
    if (placement === 1) return 12_000_000;
    if (placement === 2) return 6_000_000;
    return 0;
  }
  if (competitionType === 'supercup') {
    return placement === 1 ? 2_000_000 : 600_000;
  }
  return 0;
}

/**
 * Atualiza reputacao (Elo com snapshot imutavel) e confianca da torcida pos-jogo.
 */
export function updatePostMatchReputationAndTrust(
  homeClub: Club,
  awayClub: Club,
  homeGoals: number,
  awayGoals: number,
  matchWeight: number,
): void {
  const repHomeBefore = homeClub.reputation;
  const repAwayBefore = awayClub.reputation;
  const goalDiff = Math.abs(homeGoals - awayGoals);

  let blowoutFactor = 1;
  if (goalDiff === 2) blowoutFactor = 1.25;
  else if (goalDiff === 3) blowoutFactor = 1.5;
  else if (goalDiff > 3) blowoutFactor = goalDiff / 2;

  const updateOne = (
    club: Club,
    ownRep: number,
    oppRep: number,
    goalsFor: number,
    goalsAgainst: number,
  ) => {
    const expected = 1 / (1 + Math.pow(10, (oppRep - ownRep) / 25));
    const actual = goalsFor > goalsAgainst ? 1 : goalsFor === goalsAgainst ? 0.5 : 0;
    const k = Math.min(4, Math.max(1, matchWeight)) * 1.5;
    const nextRep = Math.round(Math.max(1, Math.min(100, ownRep + k * (actual - expected))));
    club.reputation = nextRep;

    const trustImpact = ((matchWeight / 2) * blowoutFactor * 2.2);
    if (goalsFor > goalsAgainst) {
      club.fanTrust = Math.round(Math.min(100, club.fanTrust + 2 + trustImpact));
    } else if (goalsFor < goalsAgainst) {
      club.fanTrust = Math.round(Math.max(0, club.fanTrust - (3 + trustImpact)));
    }
  };

  updateOne(homeClub, repHomeBefore, repAwayBefore, homeGoals, awayGoals);
  updateOne(awayClub, repAwayBefore, repHomeBefore, awayGoals, homeGoals);
}

export function updateAnnualClubSponsorship(
  club: Club,
  divisionLevel: number,
): number {
  const perRep =
    divisionLevel === 1 ? 305_000 : divisionLevel === 2 ? 135_000 : 68_000;
  const marketValue = club.reputation * perRep;
  const current = getClubAnnualSponsorshipTotal(club);
  return Math.round(current * 0.65 + marketValue * 0.35);
}

export function generateBoardGoal(club: Club, totalClubs: number, seasonYear: number): BoardGoal {
  // Reputacao alta exige topo da tabela; baixa exige permanencia
  const normalized = Math.max(0, Math.min(1, (90 - club.reputation) / 30));
  const targetMaxPosition = Math.max(1, Math.min(totalClubs, Math.round(1 + normalized * (totalClubs - 3))));
  return {
    clubId: club.id,
    seasonYear,
    targetMaxPosition,
  };
}

/**
 * Avalia metas da diretoria e gera convites de clubes maiores para tecnicos em destaque.
 */
export function evaluateSeasonBoardAndJobOffers(
  save: SaveGame,
  standingsByCompId: ReadonlyMap<string, LeagueStandingRow[]>,
): JobOffer[] {
  const positionByClub = new Map<string, number>();
  for (const table of standingsByCompId.values()) {
    for (const row of table) {
      positionByClub.set(row.clubId, row.position);
    }
  }

  const clubsById = new Map(save.database.clubs.map((c) => [c.id, c]));
  const year = save.season.year;

  for (const goal of save.boardGoals) {
    if (goal.seasonYear !== year) continue;
    const actualPos = positionByClub.get(goal.clubId);
    if (actualPos === undefined) continue;

    goal.achieved = actualPos <= goal.targetMaxPosition;
    const club = clubsById.get(goal.clubId);
    if (club) {
      if (goal.achieved) {
        club.fanTrust = Math.min(100, club.fanTrust + 8);
      } else {
        club.fanTrust = Math.max(0, club.fanTrust - 12);
      }
    }
  }

  const generatedOffers: JobOffer[] = [];
  let seq = 1;

  for (const mgr of save.database.managers) {
    if (!mgr.clubId) continue;
    const currentClub = clubsById.get(mgr.clubId);
    if (!currentClub) continue;

    const actualPos = positionByClub.get(currentClub.id);
    const goal = save.boardGoals.find(
      (g) => g.clubId === currentClub.id && g.seasonYear === year,
    );

    const overperformed =
      actualPos !== undefined &&
      goal !== undefined &&
      actualPos <= Math.max(1, goal.targetMaxPosition - 2);

    if (!overperformed && mgr.rankingPoints < 120) {
      continue;
    }

    const biggerClubs = save.database.clubs
      .filter((c) => c.id !== currentClub.id && c.reputation >= currentClub.reputation + 5)
      .sort((a, b) => a.reputation - b.reputation);

    const targetClub = biggerClubs[0];
    if (targetClub) {
      generatedOffers.push({
        id: `job_${year}_${seq++}`,
        clubId: targetClub.id,
        managerId: mgr.id,
        offeredClubReputation: targetClub.reputation,
        kind: 'fimTemporada',
        expiresWeek: 52,
      });
    }
  }

  save.jobOffers = generatedOffers;
  return generatedOffers;
}
