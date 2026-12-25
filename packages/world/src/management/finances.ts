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

export interface GateRevenueSplit {
  homeRevenue: number;
  awayRevenue: number;
  totalRevenue: number;
}

/**
 * Calcula a bilheteria da partida: 100% do mandante em ligas, ou 50/50 em copas e campo neutro.
 */
export function calculateMatchGateRevenue(
  attendance: number,
  homeClub: Club,
  splitRevenue: boolean,
): GateRevenueSplit {
  const validAttendance = Math.max(0, Math.round(attendance));
  const reputationBoost = 0.8 + (homeClub.reputation / 100) * 0.4;
  const trustBoost = 0.85 + (homeClub.fanTrust / 100) * 0.3;
  const totalRevenue = Math.round(
    validAttendance * homeClub.finances.ticketPrice * reputationBoost * trustBoost,
  );

  if (splitRevenue) {
    const half = Math.round(totalRevenue / 2);
    return {
      homeRevenue: half,
      awayRevenue: totalRevenue - half,
      totalRevenue,
    };
  }

  return {
    homeRevenue: totalRevenue,
    awayRevenue: 0,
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
  club: Club,
  clubPlayers: ReadonlyArray<Player>,
  year: number,
  month: number,
  gateRevenue: number,
  transferRevenue: number,
): MonthlyFinanceSummary {
  const payrollExpense = recalculateClubMonthlyPayroll(club, clubPlayers);
  const maintenanceExpense = club.infrastructureInvestment
    ? processMonthlyInfrastructureProgress(club).totalInvestmentCost
    : getInfrastructureMonthlyMaintenance(club.infrastructure);
  const monthlySponsor = Math.round(club.finances.annualSponsorship / 12);

  const totalRevenue = gateRevenue + transferRevenue + monthlySponsor;
  const totalExpense = payrollExpense + maintenanceExpense;
  const netBalance = totalRevenue - totalExpense;

  club.finances.balance += netBalance;

  return {
    year,
    month: Math.max(1, Math.min(13, month)),
    clubId: club.id,
    gateRevenue,
    transferRevenue,
    sponsorAndPrizeRevenue: monthlySponsor,
    payrollExpense,
    maintenanceExpense,
    netBalance,
  };
}

export function calculateSeasonPrizeMoney(
  competitionType: CompetitionType,
  divisionLevel: number,
  placement: number,
): number {
  if (competitionType === 'league') {
    const base = divisionLevel === 1 ? 10_000_000 : divisionLevel === 2 ? 3_500_000 : 1_200_000;
    const factor = Math.max(0.25, 1.35 - (placement - 1) * 0.06);
    return Math.round(base * factor);
  }
  if (competitionType === 'cup') {
    if (placement === 1) return 12_000_000;
    if (placement === 2) return 6_000_000;
    if (placement <= 4) return 2_500_000;
    return 0;
  }
  if (competitionType === 'continental') {
    if (placement === 1) return 18_000_000;
    if (placement === 2) return 9_000_000;
    return 0;
  }
  if (competitionType === 'supercup') {
    return placement === 1 ? 2_500_000 : 800_000;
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
    divisionLevel === 1 ? 320_000 : divisionLevel === 2 ? 140_000 : 70_000;
  const marketValue = club.reputation * perRep;
  club.finances.annualSponsorship = Math.round(
    club.finances.annualSponsorship * 0.65 + marketValue * 0.35,
  );
  return club.finances.annualSponsorship;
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
