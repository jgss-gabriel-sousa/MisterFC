import type { SeededRng } from '@misterfc/engine';
import type { LeagueStandingRow } from '../competitions/league.js';
import type {
  Club,
  SaveGame,
  SponsorCatalogEntry,
  SponsorshipContract,
  SponsorshipOffer,
  SponsorshipSlot,
} from '../schemas/index.js';
import { postFinanceTransaction } from './ledger.js';

export const SPONSORSHIP_SLOTS: ReadonlyArray<SponsorshipSlot> = [
  'master',
  'fornecedorMaterial',
  'costas',
  'manga',
  'ombro',
  'calcao',
];

export const SPONSORSHIP_SLOT_LABELS: Readonly<Record<SponsorshipSlot, string>> = {
  master: 'Master (Frente)',
  fornecedorMaterial: 'Fornecedor de Material',
  costas: 'Costas',
  manga: 'Manga',
  ombro: 'Ombro',
  calcao: 'Calção',
};

export const SPONSORSHIP_SLOT_WEIGHTS: Readonly<Record<SponsorshipSlot, number>> = {
  master: 0.42,
  fornecedorMaterial: 0.22,
  costas: 0.14,
  manga: 0.09,
  ombro: 0.07,
  calcao: 0.06,
};

const FALLBACK_SPONSORS: ReadonlyArray<SponsorCatalogEntry> = [
  {
    id: 'spon_fallback_bank',
    name: 'Banco Horizonte',
    sector: 'Financeiro',
    preferredSlots: ['master', 'costas', 'manga', 'ombro', 'calcao'],
    minReputation: 1,
    maxReputation: 100,
    tierMultiplier: 1,
  },
  {
    id: 'spon_fallback_kit',
    name: 'Forja Sport',
    sector: 'Material Esportivo',
    preferredSlots: ['fornecedorMaterial'],
    minReputation: 1,
    maxReputation: 100,
    tierMultiplier: 1,
  },
];

export function getClubAnnualSponsorshipTotal(club: Club, year?: number): number {
  let total = 0;
  for (const contract of club.sponsorships) {
    if (year !== undefined && (contract.startYear > year || contract.endYear < year)) {
      continue;
    }
    total += contract.annualValue;
  }
  return Math.round(total);
}

export function getClubPrimaryDivisionLevel(save: SaveGame, clubId: string): number {
  const league = save.database.competitions.find(
    (c) => c.type === 'league' && c.clubIds.includes(clubId),
  );
  return league?.divisionLevel ?? 2;
}

/**
 * Estima o valor anual justo do conjunto completo de patrocinios de camisa
 * na mesma faixa economica do sistema anterior (enderecando D8).
 */
export function estimateClubFairAnnualSponsorship(
  club: Club,
  divisionLevel: number,
  recentResultsFactor = 1,
): number {
  const perRep =
    divisionLevel === 1 ? 305_000 : divisionLevel === 2 ? 135_000 : 68_000;
  const trustFactor = 0.88 + (club.fanTrust / 100) * 0.24;
  return Math.max(
    180_000,
    Math.round(club.reputation * perRep * trustFactor * recentResultsFactor),
  );
}

function pickSponsorForSlot(
  catalog: ReadonlyArray<SponsorCatalogEntry>,
  slot: SponsorshipSlot,
  reputation: number,
  excludedIds: ReadonlySet<string>,
  rng: SeededRng,
): SponsorCatalogEntry {
  const poolSource = catalog.length > 0 ? catalog : FALLBACK_SPONSORS;
  const strict = poolSource.filter(
    (s) =>
      s.preferredSlots.includes(slot) &&
      reputation >= s.minReputation &&
      reputation <= s.maxReputation &&
      !excludedIds.has(s.id),
  );
  if (strict.length > 0) {
    return strict[rng.nextInt(0, strict.length - 1)]!;
  }
  const bySlot = poolSource.filter(
    (s) => s.preferredSlots.includes(slot) && !excludedIds.has(s.id),
  );
  if (bySlot.length > 0) {
    return bySlot[rng.nextInt(0, bySlot.length - 1)]!;
  }
  const anySlot = poolSource.filter((s) => s.preferredSlots.includes(slot));
  if (anySlot.length > 0) {
    return anySlot[rng.nextInt(0, anySlot.length - 1)]!;
  }
  return FALLBACK_SPONSORS[slot === 'fornecedorMaterial' ? 1 : 0]!;
}

/**
 * Gera ofertas de patrocinio para espacos livres da camisa.
 */
export function generateSponsorshipOffersForClub(
  save: SaveGame,
  clubId: string,
  rng: SeededRng,
  options?: { recentResultsFactor?: number; maxOffers?: number },
): SponsorshipOffer[] {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) return [];

  const year = save.season.year;
  const week = save.season.currentWeek;

  // Expira ofertas vencidas do clube
  save.sponsorshipOffers = save.sponsorshipOffers.filter(
    (o) => !(o.clubId === clubId && (o.status === 'expired' || o.expiresWeek < week)),
  );

  const occupiedSlots = new Set(
    club.sponsorships
      .filter((c) => c.endYear >= year)
      .map((c) => c.slot),
  );
  const openOfferSlots = new Set(
    save.sponsorshipOffers
      .filter(
        (o) =>
          o.clubId === clubId && (o.status === 'pending' || o.status === 'countered'),
      )
      .map((o) => o.slot),
  );
  const activeSponsorIds = new Set(
    club.sponsorships
      .map((c) => c.sponsorId)
      .filter((id): id is string => Boolean(id)),
  );

  const divisionLevel = getClubPrimaryDivisionLevel(save, club.id);
  const fairTotal = estimateClubFairAnnualSponsorship(
    club,
    divisionLevel,
    options?.recentResultsFactor ?? 1,
  );
  const maxOffers = options?.maxOffers ?? 6;
  const created: SponsorshipOffer[] = [];
  let seq = 1;

  for (const slot of SPONSORSHIP_SLOTS) {
    if (created.length >= maxOffers) break;
    if (occupiedSlots.has(slot) || openOfferSlots.has(slot)) continue;

    const sponsor = pickSponsorForSlot(
      save.database.sponsors,
      slot,
      club.reputation,
      activeSponsorIds,
      rng,
    );
    activeSponsorIds.add(sponsor.id);

    const variance = 0.9 + rng.next() * 0.2;
    const annualValue = Math.max(
      25_000,
      Math.round(fairTotal * SPONSORSHIP_SLOT_WEIGHTS[slot] * sponsor.tierMultiplier * variance),
    );
    const durationYears = rng.nextInt(1, 3);
    const offer: SponsorshipOffer = {
      id: `spoff_${year}_${week}_${club.id}_${slot.toLowerCase()}_${seq++}`,
      clubId: club.id,
      slot,
      sponsorId: sponsor.id,
      sponsorName: sponsor.name,
      annualValue,
      bonuses: {
        leagueTitle: Math.round(annualValue * (slot === 'master' ? 0.15 : 0.08)),
        continentalSpot: Math.round(annualValue * (slot === 'master' ? 0.08 : 0.04)),
        cupTitle: Math.round(annualValue * (slot === 'master' ? 0.1 : 0.05)),
      },
      durationYears,
      terminationPenalty: Math.round(annualValue * 0.25),
      round: 1,
      status: 'pending',
      expiresWeek: Math.min(52, week + 6),
    };

    save.sponsorshipOffers.push(offer);
    created.push(offer);
  }

  return created;
}

export interface NegotiateSponsorshipResult {
  success: boolean;
  offer?: SponsorshipOffer;
  contract?: SponsorshipContract;
  reason?: string;
}

/**
 * Maquina de estados estrita de no maximo 2 rodadas para negociacao de patrocinio de camisa.
 */
export function negotiateSponsorshipOffer(
  save: SaveGame,
  offerId: string,
  decision: { action: 'accept' | 'counter' | 'reject'; requestedAnnualValue?: number },
): NegotiateSponsorshipResult {
  const offer = save.sponsorshipOffers.find((o) => o.id === offerId);
  if (!offer) {
    return { success: false, reason: 'Oferta de patrocínio não encontrada.' };
  }
  if (offer.status !== 'pending' && offer.status !== 'countered') {
    return { success: false, reason: 'Negociação de patrocínio já encerrada.' };
  }

  const club = save.database.clubs.find((c) => c.id === offer.clubId);
  if (!club) {
    return { success: false, reason: 'Clube da oferta não encontrado.' };
  }

  if (decision.action === 'reject') {
    offer.status = 'rejected';
    return { success: true, offer };
  }

  const signContract = (): SponsorshipContract => {
    // Substitui eventual contrato ja vencido no mesmo slot
    club.sponsorships = club.sponsorships.filter(
      (c) => !(c.slot === offer.slot && c.endYear < save.season.year),
    );
    const contract: SponsorshipContract = {
      id: `spon_${save.season.year}_${club.id}_${offer.slot.toLowerCase()}`,
      slot: offer.slot,
      sponsorId: offer.sponsorId,
      sponsorName: offer.sponsorName,
      annualValue: offer.annualValue,
      bonuses: { ...offer.bonuses },
      startYear: save.season.year,
      endYear: save.season.year + offer.durationYears - 1,
      terminationPenalty: offer.terminationPenalty,
    };
    club.sponsorships.push(contract);
    offer.status = 'accepted';
    return contract;
  };

  if (decision.action === 'accept') {
    const occupied = club.sponsorships.some(
      (c) => c.slot === offer.slot && c.endYear >= save.season.year,
    );
    if (occupied) {
      offer.status = 'rejected';
      return {
        success: false,
        offer,
        reason: `O espaço '${SPONSORSHIP_SLOT_LABELS[offer.slot]}' já possui contrato ativo.`,
      };
    }
    const contract = signContract();
    return { success: true, offer, contract };
  }

  // Contraproposta permitida somente na rodada 1 -> avanca para rodada 2
  if (offer.round === 2) {
    offer.status = 'rejected';
    return {
      success: false,
      offer,
      reason: 'Limite de 2 rodadas atingido. O patrocinador encerrou a negociação.',
    };
  }

  const requested = Math.round(decision.requestedAnnualValue ?? offer.annualValue * 1.1);
  if (requested <= offer.annualValue * 1.08) {
    offer.annualValue = Math.max(offer.annualValue, requested);
    offer.terminationPenalty = Math.round(offer.annualValue * 0.25);
    const contract = signContract();
    return { success: true, offer, contract };
  }

  if (requested <= offer.annualValue * 1.25) {
    offer.round = 2;
    offer.status = 'countered';
    offer.annualValue = Math.round((offer.annualValue + requested) / 2);
    offer.terminationPenalty = Math.round(offer.annualValue * 0.25);
    return { success: true, offer };
  }

  // Pedido acima de 25% do ofertado -> recusa ou devolve teto maximo (+10%) na rodada 2
  offer.round = 2;
  offer.status = 'rejected';
  return {
    success: true,
    offer,
    reason: 'Contraproposta muito acima do orçamento do patrocinador.',
  };
}

export function terminateSponsorshipContract(
  save: SaveGame,
  clubId: string,
  contractId: string,
): { success: boolean; reason?: string; penaltyPaid?: number } {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  const idx = club.sponsorships.findIndex((c) => c.id === contractId);
  if (idx < 0) {
    return { success: false, reason: 'Contrato não encontrado.' };
  }
  const contract = club.sponsorships[idx]!;
  const penalty = contract.endYear >= save.season.year ? contract.terminationPenalty : 0;

  if (penalty > 0 && club.finances.balance < penalty) {
    return {
      success: false,
      reason: `Saldo insuficiente para pagar multa de rescisão (${penalty}).`,
    };
  }

  if (penalty > 0) {
    postFinanceTransaction(save, club.id, 'multasRescisorias', -penalty, {
      refId: contract.id,
      description: `Multa rescisão patrocínio ${contract.sponsorName}`,
    });
  }

  club.sponsorships.splice(idx, 1);
  return { success: true, penaltyPaid: penalty };
}

/**
 * Preenche automaticamente espacos livres de patrocinio (usado pela IA e pelo Gestor Delegado).
 */
export function autoFillClubSponsorships(
  save: SaveGame,
  club: Club,
  divisionLevel: number,
  rng: SeededRng,
  recentResultsFactor = 1,
): number {
  const year = save.season.year;
  const occupiedSlots = new Set(
    club.sponsorships.filter((c) => c.endYear >= year).map((c) => c.slot),
  );
  const activeSponsorIds = new Set(
    club.sponsorships.map((c) => c.sponsorId).filter((id): id is string => Boolean(id)),
  );
  const fairTotal = estimateClubFairAnnualSponsorship(
    club,
    divisionLevel,
    recentResultsFactor,
  );
  let filled = 0;

  for (const slot of SPONSORSHIP_SLOTS) {
    if (occupiedSlots.has(slot)) continue;
    const sponsor = pickSponsorForSlot(
      save.database.sponsors,
      slot,
      club.reputation,
      activeSponsorIds,
      rng,
    );
    activeSponsorIds.add(sponsor.id);

    const annualValue = Math.max(
      25_000,
      Math.round(
        fairTotal *
          SPONSORSHIP_SLOT_WEIGHTS[slot] *
          sponsor.tierMultiplier *
          (0.95 + rng.next() * 0.1),
      ),
    );
    club.sponsorships.push({
      id: `spon_${year}_${club.id}_${slot.toLowerCase()}`,
      slot,
      sponsorId: sponsor.id,
      sponsorName: sponsor.name,
      annualValue,
      bonuses: {
        leagueTitle: Math.round(annualValue * (slot === 'master' ? 0.15 : 0.08)),
        continentalSpot: Math.round(annualValue * (slot === 'master' ? 0.08 : 0.04)),
        cupTitle: Math.round(annualValue * (slot === 'master' ? 0.1 : 0.05)),
      },
      startYear: year,
      endYear: year + rng.nextInt(1, 2),
      terminationPenalty: Math.round(annualValue * 0.25),
    });
    filled += 1;
  }
  return filled;
}

/**
 * Fechamento anual de patrocinios: paga bonus por metas, remove vencidos e renova contratos da IA.
 */
export function processAnnualSponsorshipRollover(
  save: SaveGame,
  standingsByLeagueId: ReadonlyMap<string, LeagueStandingRow[]>,
  cupChampionByCountryId: ReadonlyMap<string, string>,
  rng: SeededRng,
): void {
  const year = save.season.year;
  const cupChampions = new Set<string>(cupChampionByCountryId.values());
  const positionByClub = new Map<string, { position: number; divLevel: number; continental: boolean }>();

  for (const comp of save.database.competitions) {
    if (comp.type !== 'league') continue;
    const table = standingsByLeagueId.get(comp.id) ?? [];
    for (const row of table) {
      const continental = comp.qualificationZones.some(
        (z) => row.position >= z.fromRank && row.position <= z.toRank,
      );
      positionByClub.set(row.clubId, {
        position: row.position,
        divLevel: comp.divisionLevel ?? 1,
        continental,
      });
    }
  }

  const humanManagedClubs = new Set<string>();
  for (const mgr of save.database.managers) {
    if (mgr.isHuman && mgr.clubId) {
      humanManagedClubs.add(mgr.clubId);
    }
  }

  for (const club of save.database.clubs) {
    const posInfo = positionByClub.get(club.id);
    const wonLeague = posInfo?.position === 1 && posInfo.divLevel === 1;
    const gotContinental = Boolean(posInfo?.continental);
    const wonCup = cupChampions.has(club.id);

    // Paga bonus por metas cumpridas no ano
    for (const contract of club.sponsorships) {
      let bonus = 0;
      if (wonLeague && contract.bonuses.leagueTitle > 0) bonus += contract.bonuses.leagueTitle;
      if (gotContinental && contract.bonuses.continentalSpot > 0) {
        bonus += contract.bonuses.continentalSpot;
      }
      if (wonCup && contract.bonuses.cupTitle > 0) bonus += contract.bonuses.cupTitle;
      if (bonus > 0) {
        postFinanceTransaction(save, club.id, 'patrocinioCamisa', bonus, {
          year,
          month: 13,
          refId: contract.id,
          description: `Bônus metas (${contract.sponsorName})`,
        });
      }
    }

    // Remove contratos expirados ao final da temporada
    club.sponsorships = club.sponsorships.filter((c) => c.endYear > year);

    // Limpa naming rights e placas vencidos no estadio proprio
    const stadium = save.database.stadiums.find((s) => s.id === club.stadiumId);
    if (stadium && stadium.ownerClubId === club.id) {
      if (stadium.namingRights && stadium.namingRights.endYear <= year) {
        stadium.namingRights = null;
      }
      if (stadium.stadiumSponsor && stadium.stadiumSponsor.endYear <= year) {
        stadium.stadiumSponsor = null;
      }
    }

    const isDelegated = club.delegation.patrocinios;
    if (!humanManagedClubs.has(club.id) || isDelegated) {
      const divLevel = posInfo?.divLevel ?? getClubPrimaryDivisionLevel(save, club.id);
      const perfFactor = wonLeague || wonCup ? 1.12 : gotContinental ? 1.06 : 1;
      // IA e delegacao preenchem espacos abertos no proximo ano
      autoFillClubSponsorships(save, club, divLevel, rng, perfFactor);
    }
  }
}
