import type { SeededRng } from '@misterfc/engine';
import type {
  Club,
  Player,
  PlayerSeasonTracker,
  SaveGame,
  TransferModality,
  TransferOffer,
} from '../schemas/index.js';
import { recalculateClubMonthlyPayroll } from './finances.js';
import { postFinanceTransaction } from './ledger.js';
import { getClubAnnualSponsorshipTotal } from './sponsorships.js';

export interface SubmitOfferInput {
  id: string;
  playerId: string;
  buyerClubId: string;
  modality: TransferModality;
  amount: number;
  proposedWage: number;
  contractMonths: 6 | 12 | 24;
  sellOnPercentage?: number;
  buyOptionValue?: number;
}

export interface TransferActionResult {
  success: boolean;
  offer?: TransferOffer;
  reason?: string;
}

/**
 * Avalia o valor justo de um jogador considerando habilidade, potencial, idade, contrato, carencia e fase recente.
 */
export function evaluatePlayerFairValue(
  player: Player,
  sellerClubPlayers: ReadonlyArray<Player>,
  seasonTracker?: PlayerSeasonTracker,
): number {
  const baseValue = player.marketValue > 0 ? player.marketValue : player.currentAbility * player.currentAbility * 900;
  const potentialGap = Math.max(0, player.hiddenPotential - player.currentAbility);
  const potentialFactor = 1 + potentialGap * 0.025;

  const ageFactor =
    player.age <= 21 ? 1.25 : player.age <= 26 ? 1.1 : player.age <= 30 ? 0.9 : 0.55;

  const contractFactor =
    player.contract.monthsRemaining <= 6
      ? 0.6
      : player.contract.monthsRemaining <= 12
        ? 0.85
        : 1.05;

  const samePositionCount = sellerClubPlayers.filter(
    (p) => !p.isYouth && p.position === player.position,
  ).length;
  const scarcityFactor = samePositionCount <= 2 ? 1.25 : 1;

  let formFactor = 1;
  if (seasonTracker && seasonTracker.ratingCount >= 5) {
    const avgRating = seasonTracker.ratingSum / seasonTracker.ratingCount;
    const rawDelta = (avgRating - 6.6) * 0.1;
    formFactor = Math.max(0.92, Math.min(1.12, 1 + rawDelta));
  }

  return Math.max(
    50_000,
    Math.round(baseValue * potentialFactor * ageFactor * contractFactor * scarcityFactor * formFactor),
  );
}

/**
 * Protecao anti-exploit: clube vendedor nunca pode ficar abaixo do minimo legal (1 GOL + 11 linha).
 */
export function canSellerReleasePlayer(
  player: Player,
  sellerClubPlayers: ReadonlyArray<Player>,
): boolean {
  if (player.isYouth) {
    return true;
  }
  const remainingPro = sellerClubPlayers.filter((p) => !p.isYouth && p.id !== player.id);
  const gkCount = remainingPro.filter((p) => p.isGoalkeeper).length;
  const outfieldCount = remainingPro.filter((p) => !p.isGoalkeeper).length;
  return gkCount >= 1 && outfieldCount >= 11;
}

function executeDirectOrClauseTransfer(
  save: SaveGame,
  player: Player,
  buyerClub: Club,
  sellerClub: Club | null,
  amount: number,
  proposedWage: number,
  contractMonths: 6 | 12 | 24,
  sellOnPercentage: number,
  transferLedgerByClub?: Map<string, number>,
): void {
  const addLedger = (clubId: string, delta: number) => {
    if (!transferLedgerByClub) return;
    transferLedgerByClub.set(clubId, (transferLedgerByClub.get(clubId) ?? 0) + delta);
  };

  if (amount > 0) {
    postFinanceTransaction(save, buyerClub.id, 'compraJogadores', -amount, {
      refId: player.id,
      description: `Compra de ${player.name}`,
    });
  }
  addLedger(buyerClub.id, -amount);

  if (sellerClub && amount > 0) {
    let sellerNet = amount;
    const prevSellOnPct = player.contract.sellOnPercentage;
    const beneficiaryId = player.contract.sellOnBeneficiaryClubId;

    if (prevSellOnPct > 0 && beneficiaryId && beneficiaryId !== sellerClub.id) {
      const beneficiary = save.database.clubs.find((c) => c.id === beneficiaryId);
      if (beneficiary) {
        const fee = Math.round((amount * prevSellOnPct) / 100);
        if (fee > 0) {
          postFinanceTransaction(save, beneficiary.id, 'vendaJogadores', fee, {
            refId: player.id,
            description: `Repasse revenda (${prevSellOnPct}%) ${player.name}`,
          });
        }
        addLedger(beneficiary.id, fee);
        sellerNet -= fee;
      }
    }

    if (sellerNet > 0) {
      postFinanceTransaction(save, sellerClub.id, 'vendaJogadores', sellerNet, {
        refId: player.id,
        description: `Venda de ${player.name}`,
      });
    }
    addLedger(sellerClub.id, sellerNet);
  }

  player.clubId = buyerClub.id;
  player.isYouth = false;
  player.status = 'disponivel';
  player.contract = {
    clubId: buyerClub.id,
    monthlyWage: proposedWage,
    monthsRemaining: contractMonths,
    durationMonths: contractMonths,
    releaseClause: Math.max(amount * 2, proposedWage * 24),
    sellOnPercentage,
    sellOnBeneficiaryClubId: sellOnPercentage > 0 && sellerClub ? sellerClub.id : undefined,
    isOnLoan: false,
  };

  const allPlayers = save.database.players;
  recalculateClubMonthlyPayroll(
    buyerClub,
    allPlayers.filter((p) => p.clubId === buyerClub.id),
  );
  if (sellerClub) {
    recalculateClubMonthlyPayroll(
      sellerClub,
      allPlayers.filter((p) => p.clubId === sellerClub.id),
    );
  }
}

function executeLoanTransfer(
  save: SaveGame,
  player: Player,
  buyerClub: Club,
  sellerClub: Club,
  loanFee: number,
  proposedWage: number,
  contractMonths: 6 | 12 | 24,
  buyOptionValue?: number,
): void {
  if (loanFee > 0) {
    postFinanceTransaction(save, buyerClub.id, 'compraJogadores', -loanFee, {
      refId: player.id,
      description: `Empréstimo de ${player.name}`,
    });
    postFinanceTransaction(save, sellerClub.id, 'vendaJogadores', loanFee, {
      refId: player.id,
      description: `Cessão por empréstimo de ${player.name}`,
    });
  }

  player.clubId = buyerClub.id;
  player.isYouth = false;
  player.status = 'disponivel';
  player.contract = {
    ...player.contract,
    clubId: buyerClub.id,
    monthlyWage: proposedWage,
    monthsRemaining: contractMonths,
    isOnLoan: true,
    parentClubId: sellerClub.id,
    loanBuyOption: buyOptionValue,
  };

  const allPlayers = save.database.players;
  recalculateClubMonthlyPayroll(
    buyerClub,
    allPlayers.filter((p) => p.clubId === buyerClub.id),
  );
  recalculateClubMonthlyPayroll(
    sellerClub,
    allPlayers.filter((p) => p.clubId === sellerClub.id),
  );
}

/**
 * Submete proposta na Rodada 1. Respeita teto maximo de 2 rodadas de negociacao.
 */
export function submitTransferOffer(
  save: SaveGame,
  input: SubmitOfferInput,
  _rng?: SeededRng,
): TransferActionResult {
  const player = save.database.players.find((p) => p.id === input.playerId);
  const buyerClub = save.database.clubs.find((c) => c.id === input.buyerClubId);

  if (!player || !buyerClub) {
    return { success: false, reason: 'Jogador ou clube comprador nao encontrado.' };
  }
  if (player.clubId === buyerClub.id) {
    return { success: false, reason: 'Jogador ja pertence ao clube comprador.' };
  }

  const sellerClub = player.clubId
    ? save.database.clubs.find((c) => c.id === player.clubId) ?? null
    : null;

  if (input.modality === 'preContract') {
    if (!sellerClub || player.contract.monthsRemaining > 6) {
      return {
        success: false,
        reason: 'Pre-contrato disponivel apenas nos ultimos 6 meses de contrato.',
      };
    }

    player.contract.preContractTargetClubId = buyerClub.id;
    player.contract.preContractWage = input.proposedWage;
    player.contract.preContractMonths = input.contractMonths;

    const acceptedOffer: TransferOffer = {
      id: input.id,
      playerId: player.id,
      buyerClubId: buyerClub.id,
      sellerClubId: sellerClub.id,
      modality: 'preContract',
      round: 1,
      amount: 0,
      proposedWage: input.proposedWage,
      contractMonths: input.contractMonths,
      sellOnPercentage: 0,
      status: 'accepted',
    };
    save.activeOffers.push(acceptedOffer);
    return { success: true, offer: acceptedOffer };
  }

  if (buyerClub.finances.balance < input.amount) {
    return { success: false, reason: 'Saldo insuficiente para a proposta.' };
  }

  // Sem clube (agente livre): contrata direto
  if (!sellerClub) {
    executeDirectOrClauseTransfer(
      save,
      player,
      buyerClub,
      null,
      input.amount,
      input.proposedWage,
      input.contractMonths,
      0,
    );
    const offer: TransferOffer = {
      id: input.id,
      playerId: player.id,
      buyerClubId: buyerClub.id,
      sellerClubId: null,
      modality: input.modality,
      round: 1,
      amount: input.amount,
      proposedWage: input.proposedWage,
      contractMonths: input.contractMonths,
      sellOnPercentage: 0,
      status: 'accepted',
    };
    save.activeOffers.push(offer);
    return { success: true, offer };
  }

  const sellerPlayers = save.database.players.filter((p) => p.clubId === sellerClub.id);

  if (input.modality === 'releaseClause') {
    if (input.amount < player.contract.releaseClause) {
      return {
        success: false,
        reason: 'Valor abaixo da multa rescisoria do contrato.',
      };
    }
    if (!canSellerReleasePlayer(player, sellerPlayers)) {
      return {
        success: false,
        reason: 'Clube vendedor atingiu o limite minimo de elenco profissional.',
      };
    }
    executeDirectOrClauseTransfer(
      save,
      player,
      buyerClub,
      sellerClub,
      input.amount,
      input.proposedWage,
      input.contractMonths,
      0,
    );
    const offer: TransferOffer = {
      id: input.id,
      playerId: player.id,
      buyerClubId: buyerClub.id,
      sellerClubId: sellerClub.id,
      modality: 'releaseClause',
      round: 1,
      amount: input.amount,
      proposedWage: input.proposedWage,
      contractMonths: input.contractMonths,
      sellOnPercentage: 0,
      status: 'accepted',
    };
    save.activeOffers.push(offer);
    return { success: true, offer };
  }

  if (!canSellerReleasePlayer(player, sellerPlayers)) {
    const rejected: TransferOffer = {
      id: input.id,
      playerId: player.id,
      buyerClubId: buyerClub.id,
      sellerClubId: sellerClub.id,
      modality: input.modality,
      round: 1,
      amount: input.amount,
      proposedWage: input.proposedWage,
      contractMonths: input.contractMonths,
      sellOnPercentage: input.sellOnPercentage ?? 0,
      buyOptionValue: input.buyOptionValue,
      status: 'rejected',
    };
    save.activeOffers.push(rejected);
    return { success: true, offer: rejected, reason: 'Elenco vendedor no limite minimo.' };
  }

  const fairValue = evaluatePlayerFairValue(
    player,
    sellerPlayers,
    save.playerSeasonStats[player.id],
  );
  const sellOnPct = input.sellOnPercentage ?? 0;

  if (input.modality === 'loanWithOption') {
    const optionValue = input.buyOptionValue ?? fairValue;
    const acceptableLoan = input.amount >= fairValue * 0.08 && optionValue >= fairValue * 0.9;
    if (acceptableLoan) {
      executeLoanTransfer(
        save,
        player,
        buyerClub,
        sellerClub,
        input.amount,
        input.proposedWage,
        input.contractMonths,
        optionValue,
      );
      const accepted: TransferOffer = {
        id: input.id,
        playerId: player.id,
        buyerClubId: buyerClub.id,
        sellerClubId: sellerClub.id,
        modality: 'loanWithOption',
        round: 1,
        amount: input.amount,
        proposedWage: input.proposedWage,
        contractMonths: input.contractMonths,
        sellOnPercentage: 0,
        buyOptionValue: optionValue,
        status: 'accepted',
      };
      save.activeOffers.push(accepted);
      return { success: true, offer: accepted };
    }

    const countered: TransferOffer = {
      id: input.id,
      playerId: player.id,
      buyerClubId: buyerClub.id,
      sellerClubId: sellerClub.id,
      modality: 'loanWithOption',
      round: 2,
      amount: Math.round(fairValue * 0.12),
      proposedWage: input.proposedWage,
      contractMonths: input.contractMonths,
      sellOnPercentage: 0,
      buyOptionValue: Math.round(fairValue * 1.05),
      status: 'countered',
    };
    save.activeOffers.push(countered);
    return { success: true, offer: countered };
  }

  // Modalidade direct
  const effectiveValuation = input.amount * (1 + sellOnPct * 0.008);
  if (effectiveValuation >= fairValue * 1.02) {
    executeDirectOrClauseTransfer(
      save,
      player,
      buyerClub,
      sellerClub,
      input.amount,
      input.proposedWage,
      input.contractMonths,
      sellOnPct,
    );
    const accepted: TransferOffer = {
      id: input.id,
      playerId: player.id,
      buyerClubId: buyerClub.id,
      sellerClubId: sellerClub.id,
      modality: 'direct',
      round: 1,
      amount: input.amount,
      proposedWage: input.proposedWage,
      contractMonths: input.contractMonths,
      sellOnPercentage: sellOnPct,
      status: 'accepted',
    };
    save.activeOffers.push(accepted);
    return { success: true, offer: accepted };
  }

  if (effectiveValuation < fairValue * 0.65) {
    const rejected: TransferOffer = {
      id: input.id,
      playerId: player.id,
      buyerClubId: buyerClub.id,
      sellerClubId: sellerClub.id,
      modality: 'direct',
      round: 1,
      amount: input.amount,
      proposedWage: input.proposedWage,
      contractMonths: input.contractMonths,
      sellOnPercentage: sellOnPct,
      status: 'rejected',
    };
    save.activeOffers.push(rejected);
    return { success: true, offer: rejected };
  }

  // Contraproposta final na Rodada 2
  const counterAmount = Math.round(fairValue * 1.06);
  const countered: TransferOffer = {
    id: input.id,
    playerId: player.id,
    buyerClubId: buyerClub.id,
    sellerClubId: sellerClub.id,
    modality: 'direct',
    round: 2,
    amount: counterAmount,
    proposedWage: input.proposedWage,
    contractMonths: input.contractMonths,
    sellOnPercentage: sellOnPct,
    status: 'countered',
  };
  save.activeOffers.push(countered);
  return { success: true, offer: countered };
}

/**
 * Responde a contraproposta na Rodada 2. Encerra obrigatoriamente (accepted ou rejected) sem 3a rodada.
 */
export function respondToCounterOffer(
  save: SaveGame,
  offerId: string,
  decision: { accept: boolean; revisedAmount?: number; revisedWage?: number },
): TransferActionResult {
  const offer = save.activeOffers.find((o) => o.id === offerId);
  if (!offer) {
    return { success: false, reason: 'Proposta nao encontrada.' };
  }
  if (offer.status !== 'countered' || offer.round !== 2) {
    return { success: false, reason: 'Negociacao ja encerrada ou nao esta em contraproposta.' };
  }

  if (!decision.accept) {
    offer.status = 'rejected';
    return { success: true, offer };
  }

  const finalAmount = decision.revisedAmount ?? offer.amount;
  const finalWage = decision.revisedWage ?? offer.proposedWage;

  if (finalAmount < offer.amount * 0.95) {
    offer.status = 'rejected';
    return { success: true, offer, reason: 'Valor revisado abaixo do minimo aceito na rodada 2.' };
  }

  const player = save.database.players.find((p) => p.id === offer.playerId);
  const buyerClub = save.database.clubs.find((c) => c.id === offer.buyerClubId);
  const sellerClub = offer.sellerClubId
    ? save.database.clubs.find((c) => c.id === offer.sellerClubId) ?? null
    : null;

  if (!player || !buyerClub || !sellerClub) {
    offer.status = 'rejected';
    return { success: false, offer, reason: 'Entidades da transferencia indisponiveis.' };
  }

  if (buyerClub.finances.balance < finalAmount) {
    offer.status = 'rejected';
    return { success: false, offer, reason: 'Saldo insuficiente para concluir contraproposta.' };
  }

  const sellerPlayers = save.database.players.filter((p) => p.clubId === sellerClub.id);
  if (!canSellerReleasePlayer(player, sellerPlayers)) {
    offer.status = 'rejected';
    return { success: false, offer, reason: 'Elenco vendedor no limite minimo.' };
  }

  offer.amount = finalAmount;
  offer.proposedWage = finalWage;
  offer.status = 'accepted';

  if (offer.modality === 'loanWithOption') {
    executeLoanTransfer(
      save,
      player,
      buyerClub,
      sellerClub,
      finalAmount,
      finalWage,
      offer.contractMonths,
      offer.buyOptionValue,
    );
  } else {
    executeDirectOrClauseTransfer(
      save,
      player,
      buyerClub,
      sellerClub,
      finalAmount,
      finalWage,
      offer.contractMonths,
      offer.sellOnPercentage,
    );
  }

  return { success: true, offer };
}

export interface ContractRenewalDecision {
  status: 'accepted' | 'countered' | 'rejected';
  desiredWage: number;
  counterWage?: number;
  counterDuration?: 6 | 12 | 24;
  reason: string;
}

export function evaluateContractRenewalProposal(
  club: Club,
  player: Player,
  durationMonths: 6 | 12 | 24,
  proposedWage: number,
): ContractRenewalDecision {
  if (player.clubId !== club.id) {
    return {
      status: 'rejected',
      desiredWage: player.contract.monthlyWage,
      reason: 'Jogador não pertence ao clube.',
    };
  }

  const abilityTarget = 8_000 + player.currentAbility * 1_800;
  const moralFactor = player.moral < 50 ? 1.18 : 1.06;
  const desiredWage = Math.max(
    12_000,
    Math.round((0.55 * player.contract.monthlyWage + 0.45 * abilityTarget) * moralFactor),
  );

  if (proposedWage >= desiredWage * 0.96) {
    renewPlayerContract(club, player, durationMonths, proposedWage);
    return {
      status: 'accepted',
      desiredWage,
      reason: `${player.name} aceitou os termos e renovou por ${durationMonths} meses.`,
    };
  }

  if (proposedWage >= desiredWage * 0.7) {
    return {
      status: 'countered',
      desiredWage,
      counterWage: desiredWage,
      counterDuration: durationMonths === 6 ? 12 : durationMonths,
      reason: `${player.name} recusou o valor inicial e enviou uma contraproposta.`,
    };
  }

  return {
    status: 'rejected',
    desiredWage,
    reason: `Proposta muito abaixo do esperado por ${player.name}.`,
  };
}

export function renewPlayerContract(
  club: Club,
  player: Player,
  durationMonths: 6 | 12 | 24,
  newWage: number,
): boolean {
  if (player.clubId !== club.id) {
    return false;
  }
  player.contract.monthlyWage = Math.max(1_000, Math.round(newWage));
  player.contract.durationMonths = durationMonths;
  player.contract.monthsRemaining = durationMonths;
  player.contract.preContractTargetClubId = undefined;
  player.contract.preContractWage = undefined;
  player.contract.preContractMonths = undefined;
  if (player.status === 'semContrato') {
    player.status = 'disponivel';
  }
  player.moral = Math.min(100, player.moral + 6);
  return true;
}

/**
 * Atualiza contratos mensalmente: efetiva pre-contratos, renova IA e marca expirados sem contrato.
 */
export function processMonthlyContracts(save: SaveGame): void {
  const humanClubIds = new Set<string>();
  for (const mgr of save.database.managers) {
    if (mgr.isHuman && mgr.clubId) {
      humanClubIds.add(mgr.clubId);
    }
  }
  const clubsById = new Map(save.database.clubs.map((c) => [c.id, c]));

  for (const player of save.database.players) {
    if (!player.clubId || player.isYouth) {
      continue;
    }

    if (player.contract.monthsRemaining > 0) {
      player.contract.monthsRemaining--;
    }

    if (player.contract.monthsRemaining === 0) {
      if (player.contract.preContractTargetClubId) {
        const targetClub = clubsById.get(player.contract.preContractTargetClubId);
        if (targetClub) {
          const oldClub = clubsById.get(player.clubId) ?? null;
          executeDirectOrClauseTransfer(
            save,
            player,
            targetClub,
            oldClub,
            0,
            player.contract.preContractWage ?? player.contract.monthlyWage,
            player.contract.preContractMonths ?? 12,
            0,
          );
          continue;
        }
      }

      const club = clubsById.get(player.clubId);
      if (club && !humanClubIds.has(club.id)) {
        // Clubes da IA renovam ancorados na capacidade de patrocinio e habilidade
        const sustainablePerPlayer = Math.max(
          8_000,
          (getClubAnnualSponsorshipTotal(club, save.season.year) * 0.85) / (12 * 16),
        );
        const abilityWage = 8_000 + player.currentAbility * 1_400;
        const targetWage = Math.round(
          0.4 * player.contract.monthlyWage + 0.6 * Math.min(sustainablePerPlayer * 1.15, abilityWage),
        );
        renewPlayerContract(club, player, 12, targetWage);
      } else {
        player.status = 'semContrato';
        player.moral = Math.max(0, player.moral - 15);
      }
    }
  }
}

export function resolveEndOfSeasonLoans(save: SaveGame): void {
  const clubsById = new Map(save.database.clubs.map((c) => [c.id, c]));

  for (const player of save.database.players) {
    if (!player.contract.isOnLoan || !player.contract.parentClubId || !player.clubId) {
      continue;
    }
    const parentClub = clubsById.get(player.contract.parentClubId);
    const currentClub = clubsById.get(player.clubId);
    if (!parentClub) {
      continue;
    }

    // Devolve ao clube de origem ao fim da temporada
    player.clubId = parentClub.id;
    player.contract.clubId = parentClub.id;
    player.contract.isOnLoan = false;
    player.contract.parentClubId = undefined;
    player.contract.loanBuyOption = undefined;
    player.contract.monthsRemaining = Math.max(6, player.contract.monthsRemaining);

    if (currentClub) {
      recalculateClubMonthlyPayroll(
        currentClub,
        save.database.players.filter((p) => p.clubId === currentClub.id),
      );
    }
    recalculateClubMonthlyPayroll(
      parentClub,
      save.database.players.filter((p) => p.clubId === parentClub.id),
    );
  }
}
