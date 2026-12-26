import { DEFAULT_ERA_RULES } from '../src/index.js';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, createSeededRng } from '@misterfc/engine';
import {
  createSaveGame,
  createScoutAssignment,
  generateScoutReport,
  processMonthlyContracts,
  respondToCounterOffer,
  submitTransferOffer,
  type Club,
  type DatabasePack,
  type Player,
  type SaveGame,
} from '../src/index.js';

function makeClub(id: string, balance: number, scoutingLevel = 2): Club {
  return {
    id,
    name: `Clube ${id}`,
    shortName: id.slice(0, 3).toUpperCase(),
    countryId: 'country_bra',
    primaryColor: '#111111',
    secondaryColor: '#ffffff',
    stadiumId: `stad_${id}`,
    stadiumUsage: {
      leaseModel: 'fixoMensal',
      leaseValue: 0,
      ticketShare: 1,
      startYear: 2026,
      endYear: 2125,
      isLongConcession: false,
      namingRightsShare: 1,
    },
    reputation: 75,
    fanTrust: 75,
    finances: {
      balance,
      monthlyPayroll: 300_000,
      ticketPrice: 40,
    },
    sponsorships: [
      {
        id: `spon_${id}`,
        slot: 'master',
        sponsorName: 'Master',
        annualValue: 2_000_000,
        bonuses: { leagueTitle: 0, continentalSpot: 0, cupTitle: 0 },
        startYear: 2026,
        endYear: 2028,
        terminationPenalty: 500_000,
      },
    ],
    delegation: { financas: false, estadio: false, patrocinios: false, directorId: null },
    infrastructure: { estadio: 3, base: 3, dm: 3, olheiros: scoutingLevel },
    monthlyTrainingFocus: 'entrosamento',
    individualYouthFocusIds: [],
    defaultTactics: {
      formation: '4-4-2',
      postura: 'equilibrado',
      estiloPasse: 'misto',
      linhaDefensiva: 'media',
      intensidadeMarcacao: 'media',
      roleBySlot: {},
    },
    youthAcademyPlayerIds: [],
    hallOfFame: [],
  };
}

function makePlayer(
  id: string,
  clubId: string,
  pos: 'GOL' | 'ZAG' | 'MEI' | 'ATA',
  ability = 75,
  monthsRemaining = 18,
  potential = 84,
): Player {
  const common = {
    id,
    name: `Jogador ${id}`,
    nationality: 'country_bra',
    age: 23,
    clubId,
    position: pos,
    secondaryPositions: [],
    preferredFoot: 'direito' as const,
    preferredSide: 'centro' as const,
    traits: ['decisivo' as const],
    currentAbility: ability,
    hiddenPotential: potential,
    marketValue: ability * ability * 900,
    moral: 75,
    energy: 100,
    status: 'disponivel' as const,
    injuryDaysRemaining: 0,
    suspensionGamesRemaining: 0,
    isYouth: false,
    starTier: 'nenhuma' as const,
    contract: {
      clubId,
      monthlyWage: 40_000,
      monthsRemaining,
      durationMonths: 24 as const,
      releaseClause: 12_000_000,
      sellOnPercentage: 0,
      isOnLoan: false,
    },
    careerHistory: [],
  };

  if (pos === 'GOL') {
    return {
      ...common,
      isGoalkeeper: true,
      attributes: { reflexos: ability, jogoAereo: ability, saidaComPes: ability, agilidade: ability, fisico: ability, posicionamento: ability, defesaPenaltis: ability },
    };
  }
  return {
    ...common,
    isGoalkeeper: false,
    attributes: { finalizacao: ability, passe: ability, drible: ability, defesa: ability, velocidade: ability, fisico: ability, visaoJogo: ability },
  };
}

function makeMarketSave(): SaveGame {
  const clubs = [makeClub('club_a', 60_000_000, 1), makeClub('club_b', 20_000_000, 5), makeClub('club_c', 40_000_000, 3)];
  const players: Player[] = [];
  for (const club of clubs) {
    players.push(makePlayer(`${club.id}_gk1`, club.id, 'GOL', 76, 18, 80));
    if (club.id !== 'club_b') {
      players.push(makePlayer(`${club.id}_gk2`, club.id, 'GOL', 70, 18, 76));
    }
    for (let i = 1; i <= 12; i++) {
      const pos = i <= 4 ? 'ZAG' : i <= 8 ? 'MEI' : 'ATA';
      const months = club.id === 'club_b' && i === 12 ? 4 : 18;
      players.push(makePlayer(`${club.id}_p_${i}`, club.id, pos, 74, months, 88));
    }
  }

  const db: DatabasePack = {
    manifest: {
      schemaVersion: SCHEMA_VERSION,
      packId: 'market_test',
      packName: 'Market Test',
      author: 'MisterFC',
      startYear: 2026,
      isOfficialBase: false,
      badgeFormat: 'auto',
      eraRules: DEFAULT_ERA_RULES,
      countries: [{ id: 'country_bra', name: 'Brasil', code: 'BRA', continent: 'americaSul' }],
    },
    competitions: [
      {
        id: 'comp_a',
        name: 'Liga',
        shortName: 'LG',
        countryId: 'country_bra',
        type: 'league',
        divisionLevel: 1,
        minClubsRequired: 2,
        roundRobinTurns: 1,
        tiebreakers: ['points'],
        matchWeight: 1,
        clubIds: ['club_a', 'club_b', 'club_c'],
        qualificationZones: [],
        cupStages: [],
        stages: [],
        usePromedioRelegation: false,
      },
    ],
    clubs,
    stadiums: clubs.map((c) => ({
      id: c.stadiumId,
      name: `Estadio ${c.id}`,
      countryId: 'country_bra',
      city: 'BR',
      capacity: 25000,
      pitchCondition: 'muitoBom' as const,
      structureQuality: 60,
      hasRoof: false,
      ownership: 'proprio' as const,
      ownerClubId: c.id,
    })),
    sponsors: [],
    players,
    managers: [
      { id: 'mgr_a', name: 'H', nationality: 'country_bra', age: 40, isHuman: true, clubId: 'club_a', nationalTeamId: null, rankingPoints: 0, titlesCount: 0, isFormerPlayer: false, careerHistory: [], matchesAtCurrentClub: 0, unemployedWeeks: 0, boardWarningActive: false },
    ],
    rivalries: [],
  };

  return createSaveGame(db, { saveId: 'save_mkt', seed: 12, humanManagerIds: ['mgr_a'] });
}

describe('mercado enxuto (max. 2 rodadas), contratos e olheiros', () => {
  it('encerra negociacao em no maximo 2 rodadas e repassa % de venda futura automaticamente', () => {
    const save = makeMarketSave();
    const targetId = 'club_b_p_1';

    // Rodada 1: oferta intermediaria (~80% do valor justo) -> contraproposta na rodada 2
    const res1 = submitTransferOffer(save, {
      id: 'off_1',
      playerId: targetId,
      buyerClubId: 'club_a',
      modality: 'direct',
      amount: 5_500_000,
      proposedWage: 50_000,
      contractMonths: 24,
      sellOnPercentage: 20,
    });
    expect(res1.success).toBe(true);
    expect(res1.offer?.status).toBe('countered');
    expect(res1.offer?.round).toBe(2);

    // Rodada 2: aceita contraproposta -> fecha e bloqueia qualquer 3a tentativa
    const res2 = respondToCounterOffer(save, 'off_1', { accept: true });
    expect(res2.offer?.status).toBe('accepted');
    expect(save.database.players.find((p) => p.id === targetId)?.clubId).toBe('club_a');

    const thirdAttempt = respondToCounterOffer(save, 'off_1', { accept: true });
    expect(thirdAttempt.success).toBe(false);

    // Revenda para club_c deve repassar 20% para club_b automaticamente
    const clubBBalanceBeforeResale = save.database.clubs.find((c) => c.id === 'club_b')!.finances.balance;
    const resale = submitTransferOffer(save, {
      id: 'off_resale',
      playerId: targetId,
      buyerClubId: 'club_c',
      modality: 'releaseClause',
      amount: 20_000_000,
      proposedWage: 90_000,
      contractMonths: 24,
    });
    expect(resale.offer?.status).toBe('accepted');
    const clubBBalanceAfterResale = save.database.clubs.find((c) => c.id === 'club_b')!.finances.balance;
    expect(clubBBalanceAfterResale - clubBBalanceBeforeResale).toBe(4_000_000);
  });

  it('bloqueia pre-contrato > 6 meses, efetiva pre-contrato <= 6 meses e impede venda do unico goleiro', () => {
    const save = makeMarketSave();

    // Pre-contrato com 18 meses restantes deve falhar
    const badPre = submitTransferOffer(save, {
      id: 'off_bad_pre',
      playerId: 'club_b_p_2',
      buyerClubId: 'club_a',
      modality: 'preContract',
      amount: 0,
      proposedWage: 60_000,
      contractMonths: 24,
    });
    expect(badPre.success).toBe(false);

    // Anti-exploit: club_b tem apenas 1 goleiro, logo recusa venda mesmo com oferta alta
    const gkOffer = submitTransferOffer(save, {
      id: 'off_gk',
      playerId: 'club_b_gk1',
      buyerClubId: 'club_a',
      modality: 'direct',
      amount: 30_000_000,
      proposedWage: 80_000,
      contractMonths: 24,
    });
    expect(gkOffer.offer?.status).toBe('rejected');

    // Pre-contrato com 4 meses restantes funciona e transfere ao fim do contrato
    const goodPre = submitTransferOffer(save, {
      id: 'off_good_pre',
      playerId: 'club_b_p_12',
      buyerClubId: 'club_a',
      modality: 'preContract',
      amount: 0,
      proposedWage: 65_000,
      contractMonths: 24,
    });
    expect(goodPre.success).toBe(true);

    for (let m = 0; m < 4; m++) {
      processMonthlyContracts(save);
    }
    expect(save.database.players.find((p) => p.id === 'club_b_p_12')?.clubId).toBe('club_a');
  });

  it('reduz erro de avaliacao de olheiros de Lv1 para Lv5 e nunca expoe hiddenPotential bruto', () => {
    const save = makeMarketSave();
    const clubLv1 = save.database.clubs.find((c) => c.id === 'club_a')!;
    const clubLv5 = save.database.clubs.find((c) => c.id === 'club_b')!;
    const targetPlayer = save.database.players.find((p) => p.id === 'club_c_p_1')!;
    const truePot = targetPlayer.hiddenPotential;

    const rng1 = createSeededRng(10);
    const rng5 = createSeededRng(10);
    let errLv1 = 0;
    let errLv5 = 0;

    for (let i = 0; i < 100; i++) {
      const r1 = generateScoutReport(targetPlayer, clubLv1, 1, rng1);
      const r5 = generateScoutReport(targetPlayer, clubLv5, 1, rng5);
      expect('hiddenPotential' in r1).toBe(false);
      expect(r1.currentMinAbility).toBeLessThan(r1.currentMaxAbility);
      expect(r5.currentMinAbility).toBeLessThan(r5.currentMaxAbility);
      errLv1 +=
        (r1.potentialMaxAbility - r1.potentialMinAbility) +
        Math.abs((r1.potentialMinAbility + r1.potentialMaxAbility) / 2 - truePot);
      errLv5 +=
        (r5.potentialMaxAbility - r5.potentialMinAbility) +
        Math.abs((r5.potentialMinAbility + r5.potentialMaxAbility) / 2 - truePot);
    }

    expect(errLv5).toBeLessThan(errLv1);

    // Lv1 so libera regiao brasil; Lv5 libera asia
    expect(createScoutAssignment(save, { id: 'sc_1', clubId: 'club_a', region: 'asia' }).success).toBe(false);
    expect(createScoutAssignment(save, { id: 'sc_2', clubId: 'club_b', region: 'asia' }).success).toBe(true);
  });
});
