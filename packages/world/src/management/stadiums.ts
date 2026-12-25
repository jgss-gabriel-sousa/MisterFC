import type {
  Club,
  DatabasePack,
  SaveGame,
  Stadium,
  StadiumActiveWork,
  StadiumLeaseModel,
  StadiumWorkKind,
} from '../schemas/index.js';
import { postFinanceTransaction } from './ledger.js';

export interface StadiumActionResult {
  success: boolean;
  reason?: string;
}

export function getClubStadium(
  database: Pick<DatabasePack, 'stadiums'>,
  club: Pick<Club, 'stadiumId'>,
): Stadium {
  const found = database.stadiums.find((s) => s.id === club.stadiumId);
  if (found) {
    return found;
  }
  return database.stadiums[0]!;
}

export function getEffectiveStadiumCapacity(stadium: Stadium): number {
  if (!stadium.activeWork) {
    return stadium.capacity;
  }
  const reduction = Math.max(0, Math.min(0.6, stadium.activeWork.capacityReductionPct));
  return Math.max(0, Math.round(stadium.capacity * (1 - reduction)));
}

export function isClubStadiumOwner(club: Club, stadium: Stadium): boolean {
  return stadium.ownership === 'proprio' && stadium.ownerClubId === club.id;
}

export function canClubUpgradeStadium(club: Club, stadium: Stadium): boolean {
  return isClubStadiumOwner(club, stadium);
}

export function canClubDoLimitedConcessionWorks(club: Club, stadium: Stadium): boolean {
  return stadium.ownership === 'publico' && club.stadiumUsage.isLongConcession;
}

export function canClubUseStadiumNamingRights(club: Club, stadium: Stadium): boolean {
  if (isClubStadiumOwner(club, stadium)) {
    return true;
  }
  return (
    stadium.ownership === 'publico' &&
    club.stadiumUsage.isLongConcession &&
    club.stadiumUsage.namingRightsShare > 0
  );
}

export function getClubStadiumAverageAttendance(
  save: SaveGame,
  clubId: string,
): { avgAttendance: number; occupancyPct: number; matchesCount: number } {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { avgAttendance: 0, occupancyPct: 0, matchesCount: 0 };
  }
  const stadium = getClubStadium(save.database, club);
  const effectiveCap = Math.max(1, getEffectiveStadiumCapacity(stadium));

  let total = 0;
  let count = 0;
  for (const fixture of save.season.fixtures) {
    if (
      !fixture.played ||
      fixture.neutralVenue ||
      fixture.homeClubId !== clubId ||
      fixture.attendance === undefined
    ) {
      continue;
    }
    total += fixture.attendance;
    count += 1;
  }

  if (count === 0) {
    return { avgAttendance: 0, occupancyPct: 0, matchesCount: 0 };
  }
  const avgAttendance = Math.round(total / count);
  return {
    avgAttendance,
    occupancyPct: Math.min(100, Math.round((avgAttendance / effectiveCap) * 100)),
    matchesCount: count,
  };
}

export function updateClubTicketPrice(
  save: SaveGame,
  clubId: string,
  newPrice: number,
): StadiumActionResult {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  const clamped = Math.max(10, Math.min(500, Math.round(newPrice)));
  club.finances.ticketPrice = clamped;
  return { success: true };
}

export interface StadiumWorkQuote {
  kind: Exclude<StadiumWorkKind, 'construcaoNovoEstadio'>;
  description: string;
  totalCost: number;
  downPayment: number;
  monthlyCost: number;
  monthsTotal: number;
  capacityDelta: number;
  structureQualityDelta: number;
  addsRoof: boolean;
  capacityReductionPct: number;
}

export function quoteStadiumWork(
  stadium: Stadium,
  kind: Exclude<StadiumWorkKind, 'construcaoNovoEstadio'>,
): StadiumWorkQuote {
  if (kind === 'expansaoCapacidade') {
    const capDelta = Math.max(2_500, Math.round(stadium.capacity * 0.15));
    const totalCost = Math.round(capDelta * 850);
    const monthsTotal = 8;
    const downPayment = Math.round(totalCost * 0.25);
    const monthlyCost = Math.round((totalCost - downPayment) / monthsTotal);
    return {
      kind,
      description: `Expansão de +${capDelta.toLocaleString('pt-BR')} lugares`,
      totalCost,
      downPayment,
      monthlyCost,
      monthsTotal,
      capacityDelta: capDelta,
      structureQualityDelta: 6,
      addsRoof: false,
      capacityReductionPct: 0.25,
    };
  }
  if (kind === 'cobertura') {
    const totalCost = Math.max(2_000_000, Math.round(stadium.capacity * 180));
    const monthsTotal = 6;
    const downPayment = Math.round(totalCost * 0.25);
    const monthlyCost = Math.round((totalCost - downPayment) / monthsTotal);
    return {
      kind,
      description: 'Instalação de cobertura completa',
      totalCost,
      downPayment,
      monthlyCost,
      monthsTotal,
      capacityDelta: 0,
      structureQualityDelta: 10,
      addsRoof: true,
      capacityReductionPct: 0.15,
    };
  }
  // modernizacao
  const totalCost = Math.max(1_500_000, Math.round(stadium.capacity * 110));
  const monthsTotal = 4;
  const downPayment = Math.round(totalCost * 0.2);
  const monthlyCost = Math.round((totalCost - downPayment) / monthsTotal);
  return {
    kind,
    description: 'Modernização de arquibancadas e gramado',
    totalCost,
    downPayment,
    monthlyCost,
    monthsTotal,
    capacityDelta: 0,
    structureQualityDelta: 14,
    addsRoof: false,
    capacityReductionPct: 0.1,
  };
}

export function startStadiumWork(
  save: SaveGame,
  clubId: string,
  kind: Exclude<StadiumWorkKind, 'construcaoNovoEstadio'>,
): StadiumActionResult {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  const stadium = getClubStadium(save.database, club);
  if (stadium.activeWork) {
    return { success: false, reason: 'Já existe uma obra em andamento neste estádio.' };
  }

  const isOwner = canClubUpgradeStadium(club, stadium);
  const hasConcession = canClubDoLimitedConcessionWorks(club, stadium);

  if (!isOwner && !(hasConcession && kind === 'modernizacao')) {
    return {
      success: false,
      reason:
        stadium.ownership === 'publico'
          ? 'Estádio público permite apenas modernização limitada com concessão longa.'
          : 'Apenas o clube proprietário pode realizar obras estruturais neste estádio.',
    };
  }

  if (kind === 'cobertura' && stadium.hasRoof) {
    return { success: false, reason: 'O estádio já possui cobertura completa.' };
  }
  if (kind === 'expansaoCapacidade' && stadium.capacity >= 120_000) {
    return { success: false, reason: 'Estádio já atingiu a capacidade máxima de projeto.' };
  }

  const quote = quoteStadiumWork(stadium, kind);
  if (club.finances.balance < quote.downPayment) {
    return {
      success: false,
      reason: `Saldo insuficiente para entrada da obra (${quote.downPayment}).`,
    };
  }

  postFinanceTransaction(save, club.id, 'obrasEstadio', -quote.downPayment, {
    refId: stadium.id,
    description: `Entrada: ${quote.description}`,
  });

  stadium.activeWork = {
    kind: quote.kind,
    description: quote.description,
    totalCost: quote.totalCost,
    monthlyCost: quote.monthlyCost,
    monthsTotal: quote.monthsTotal,
    monthsRemaining: quote.monthsTotal,
    capacityDelta: quote.capacityDelta,
    structureQualityDelta: quote.structureQualityDelta,
    addsRoof: quote.addsRoof,
    capacityReductionPct: quote.capacityReductionPct,
  };

  return { success: true };
}

export function startNewOwnStadiumConstruction(
  save: SaveGame,
  clubId: string,
  stadiumName: string,
  targetCapacity: number,
): StadiumActionResult {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  const currentStadium = getClubStadium(save.database, club);
  if (isClubStadiumOwner(club, currentStadium)) {
    return { success: false, reason: 'O clube já possui estádio próprio.' };
  }
  if (club.stadiumProject) {
    return { success: false, reason: 'Já existe um projeto de novo estádio em andamento.' };
  }

  const cleanName = stadiumName.trim();
  if (cleanName.length < 3) {
    return { success: false, reason: 'Informe um nome válido para o novo estádio.' };
  }
  const cap = Math.max(10_000, Math.min(90_000, Math.round(targetCapacity)));
  const totalCost = cap * 1_400;
  const monthsTotal = 24;
  const downPayment = Math.round(totalCost * 0.2);
  const monthlyCost = Math.round((totalCost - downPayment) / monthsTotal);

  if (club.finances.balance < downPayment) {
    return {
      success: false,
      reason: `Saldo insuficiente para iniciar construção (entrada: ${downPayment}).`,
    };
  }

  postFinanceTransaction(save, club.id, 'obrasEstadio', -downPayment, {
    refId: `new_stad_${club.id}`,
    description: `Início construção: ${cleanName}`,
  });

  const project: StadiumActiveWork = {
    kind: 'construcaoNovoEstadio',
    description: `Construção de ${cleanName} (${cap.toLocaleString('pt-BR')} lugares)`,
    totalCost,
    monthlyCost,
    monthsTotal,
    monthsRemaining: monthsTotal,
    capacityDelta: cap,
    structureQualityDelta: 80,
    addsRoof: cap >= 30_000,
    capacityReductionPct: 0,
    targetStadiumName: cleanName,
  };
  club.stadiumProject = project;
  return { success: true };
}

export function estimateStadiumBuyoutPrice(stadium: Stadium): number {
  return Math.round(stadium.capacity * 1_100 + stadium.structureQuality * 90_000);
}

export function buyRentedStadium(save: SaveGame, clubId: string): StadiumActionResult {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  const stadium = getClubStadium(save.database, club);
  if (stadium.ownership !== 'alugado') {
    return { success: false, reason: 'Apenas estádios privados alugados podem ser comprados.' };
  }
  const price = estimateStadiumBuyoutPrice(stadium);
  if (club.finances.balance < price) {
    return { success: false, reason: `Saldo insuficiente para compra (${price}).` };
  }

  postFinanceTransaction(save, club.id, 'obrasEstadio', -price, {
    refId: stadium.id,
    description: `Compra do estádio ${stadium.name}`,
  });

  stadium.ownership = 'proprio';
  stadium.ownerClubId = club.id;
  stadium.ownerEntity = undefined;
  club.stadiumUsage = {
    leaseModel: 'fixoMensal',
    leaseValue: 0,
    ticketShare: 1,
    startYear: save.season.year,
    endYear: save.season.year + 99,
    isLongConcession: false,
    namingRightsShare: 1,
  };
  return { success: true };
}

export function negotiateStadiumNamingRights(
  save: SaveGame,
  clubId: string,
  proposal: { sponsorName: string; annualValue: number; durationYears: number },
): StadiumActionResult {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  const stadium = getClubStadium(save.database, club);
  if (!canClubUseStadiumNamingRights(club, stadium)) {
    return {
      success: false,
      reason: 'Este modelo de posse não permite negociar naming rights.',
    };
  }
  const cleanName = proposal.sponsorName.trim();
  if (!cleanName || proposal.annualValue <= 0) {
    return { success: false, reason: 'Informe patrocinador e valor anual válido.' };
  }

  if (stadium.namingRights && stadium.namingRights.endYear >= save.season.year) {
    const penalty = Math.round(stadium.namingRights.annualValue * 0.25);
    if (club.finances.balance < penalty) {
      return {
        success: false,
        reason: `Saldo insuficiente para multa de rescisão (${penalty}).`,
      };
    }
    postFinanceTransaction(save, club.id, 'multasRescisorias', -penalty, {
      refId: stadium.id,
      description: `Rescisão naming rights (${stadium.namingRights.sponsorName})`,
    });
  }

  const duration = Math.max(1, Math.min(15, Math.round(proposal.durationYears)));
  stadium.namingRights = {
    sponsorName: cleanName,
    annualValue: Math.round(proposal.annualValue),
    startYear: save.season.year,
    endYear: save.season.year + duration - 1,
  };
  return { success: true };
}

export function negotiateStadiumAdSponsor(
  save: SaveGame,
  clubId: string,
  proposal: { sponsorName: string; annualValue: number; durationYears: number },
): StadiumActionResult {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  const stadium = getClubStadium(save.database, club);
  if (!isClubStadiumOwner(club, stadium) && !canClubDoLimitedConcessionWorks(club, stadium)) {
    return {
      success: false,
      reason: 'Apenas proprietário ou concessionário de longo prazo pode vender placas do estádio.',
    };
  }
  const cleanName = proposal.sponsorName.trim();
  if (!cleanName || proposal.annualValue <= 0) {
    return { success: false, reason: 'Informe patrocinador e valor anual válido.' };
  }

  if (stadium.stadiumSponsor && stadium.stadiumSponsor.endYear >= save.season.year) {
    const penalty = Math.round(stadium.stadiumSponsor.annualValue * 0.2);
    if (club.finances.balance < penalty) {
      return {
        success: false,
        reason: `Saldo insuficiente para multa de rescisão (${penalty}).`,
      };
    }
    postFinanceTransaction(save, club.id, 'multasRescisorias', -penalty, {
      refId: stadium.id,
      description: `Rescisão placas estádio (${stadium.stadiumSponsor.sponsorName})`,
    });
  }

  const duration = Math.max(1, Math.min(5, Math.round(proposal.durationYears)));
  stadium.stadiumSponsor = {
    sponsorName: cleanName,
    annualValue: Math.round(proposal.annualValue),
    startYear: save.season.year,
    endYear: save.season.year + duration - 1,
  };
  return { success: true };
}

export function negotiateStadiumLease(
  save: SaveGame,
  clubId: string,
  proposal: {
    leaseModel: StadiumLeaseModel;
    durationYears: number;
    requestLongConcession?: boolean;
  },
): StadiumActionResult {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  const stadium = getClubStadium(save.database, club);
  if (isClubStadiumOwner(club, stadium)) {
    return { success: false, reason: 'Estádio próprio não possui arrendamento.' };
  }

  const isLongConcession =
    stadium.ownership === 'publico' && Boolean(proposal.requestLongConcession);
  const duration = isLongConcession
    ? Math.max(10, Math.min(35, Math.round(proposal.durationYears)))
    : Math.max(1, Math.min(10, Math.round(proposal.durationYears)));

  const baseScale = Math.max(0.5, stadium.capacity / 35_000);
  let leaseValue = 0;
  let ticketShare = stadium.ownership === 'publico' ? 0.82 : 0.72;

  if (proposal.leaseModel === 'fixoMensal') {
    leaseValue = Math.round((stadium.ownership === 'publico' ? 110_000 : 185_000) * baseScale);
    ticketShare = stadium.ownership === 'publico' ? 0.9 : 0.8;
  } else if (proposal.leaseModel === 'porJogo') {
    leaseValue = Math.round((stadium.ownership === 'publico' ? 40_000 : 70_000) * baseScale);
    ticketShare = stadium.ownership === 'publico' ? 0.86 : 0.76;
  } else {
    leaseValue = 0;
    ticketShare = stadium.ownership === 'publico' ? 0.8 : 0.7;
  }

  if (isLongConcession) {
    const concessionFee = Math.round(stadium.capacity * 160);
    if (club.finances.balance < concessionFee) {
      return {
        success: false,
        reason: `Saldo insuficiente para taxa de outorga da concessão longa (${concessionFee}).`,
      };
    }
    postFinanceTransaction(save, club.id, 'arrendamentoEstadio', -concessionFee, {
      refId: stadium.id,
      description: `Outorga concessão longa (${duration} anos) ${stadium.name}`,
    });
    ticketShare = Math.min(0.92, ticketShare + 0.05);
  }

  club.stadiumUsage = {
    leaseModel: proposal.leaseModel,
    leaseValue,
    ticketShare,
    startYear: save.season.year,
    endYear: save.season.year + duration - 1,
    isLongConcession,
    namingRightsShare: isLongConcession ? 0.4 : 0,
  };

  return { success: true };
}

/**
 * Avanca em 1 mes eventuais obras no estadio proprio/concessao e projeto de novo estadio.
 */
export function advanceClubMonthlyStadiumWorks(
  save: SaveGame,
  club: Club,
  year: number,
  month: number,
): void {
  const stadium = getClubStadium(save.database, club);

  // Obra estrutural no estadio atual (apenas owner ou concessionario paga)
  const canPayCurrentWork =
    isClubStadiumOwner(club, stadium) || canClubDoLimitedConcessionWorks(club, stadium);
  if (stadium.activeWork && canPayCurrentWork) {
    const work = stadium.activeWork;
    if (work.monthlyCost > 0) {
      postFinanceTransaction(save, club.id, 'obrasEstadio', -work.monthlyCost, {
        year,
        month,
        refId: stadium.id,
        description: work.description,
      });
    }
    work.monthsRemaining -= 1;
    if (work.monthsRemaining <= 0) {
      stadium.capacity = Math.min(120_000, stadium.capacity + work.capacityDelta);
      stadium.structureQuality = Math.min(100, stadium.structureQuality + work.structureQualityDelta);
      if (work.addsRoof) {
        stadium.hasRoof = true;
      }
      if (stadium.structureQuality >= 82) {
        stadium.pitchCondition = 'excelente';
      } else if (stadium.structureQuality >= 55) {
        stadium.pitchCondition = 'muitoBom';
      }
      stadium.activeWork = null;
    }
  }

  // Projeto de construcao de novo estadio proprio
  if (club.stadiumProject) {
    const proj = club.stadiumProject;
    if (proj.monthlyCost > 0) {
      postFinanceTransaction(save, club.id, 'obrasEstadio', -proj.monthlyCost, {
        year,
        month,
        refId: `new_stad_${club.id}`,
        description: proj.description,
      });
    }
    proj.monthsRemaining -= 1;
    if (proj.monthsRemaining <= 0) {
      const newStadiumId = `stad_own_${club.id}_${year}`;
      const newStadium: Stadium = {
        id: newStadiumId,
        name: proj.targetStadiumName ?? `Arena ${club.name}`,
        countryId: club.countryId,
        city: club.stateCode ?? club.countryId,
        capacity: proj.capacityDelta,
        pitchCondition: 'excelente',
        structureQuality: Math.max(75, Math.min(100, proj.structureQualityDelta)),
        hasRoof: proj.addsRoof,
        ownership: 'proprio',
        ownerClubId: club.id,
        namingRights: null,
        stadiumSponsor: null,
        activeWork: null,
      };
      save.database.stadiums.push(newStadium);
      club.stadiumId = newStadiumId;
      club.stadiumUsage = {
        leaseModel: 'fixoMensal',
        leaseValue: 0,
        ticketShare: 1,
        startYear: year,
        endYear: year + 99,
        isLongConcession: false,
        namingRightsShare: 1,
      };
      club.stadiumProject = null;
    }
  }
}
