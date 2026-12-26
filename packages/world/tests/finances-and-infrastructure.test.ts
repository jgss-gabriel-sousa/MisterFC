import { DEFAULT_ERA_RULES } from '../src/index.js';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, createSeededRng } from '@misterfc/engine';
import {
  calculateMatchGateRevenue,
  computeInjuryDurationDays,
  createSaveGame,
  evaluateContractRenewalProposal,
  getClubStadium,
  getInfrastructureQuality,
  processMonthlyClubFinances,
  processMonthlyInfrastructureProgress,
  setInfrastructureInvestment,
  simulateFullSeason,
  updatePostMatchReputationAndTrust,
  upgradeInfrastructure,
  type Club,
  type DatabasePack,
  type Manager,
  type Player,
} from '../src/index.js';

function makeClub(id: string, balance = 10_000_000, rep = 75): Club {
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
    reputation: rep,
    fanTrust: 70,
    finances: {
      balance,
      monthlyPayroll: 200_000,
      ticketPrice: 50,
    },
    sponsorships: [
      {
        id: `spon_${id}`,
        slot: 'master',
        sponsorName: 'Master',
        annualValue: 2_400_000,
        bonuses: { leagueTitle: 0, continentalSpot: 0, cupTitle: 0 },
        startYear: 2026,
        endYear: 2028,
        terminationPenalty: 500_000,
      },
    ],
    delegation: { financas: false, estadio: false, patrocinios: false, directorId: null },
    infrastructure: { estadio: 2, base: 2, dm: 2, olheiros: 2 },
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

function makeSimpleWorld(): DatabasePack {
  const clubs: Club[] = [];
  const players: Player[] = [];
  const managers: Manager[] = [];

  for (let c = 1; c <= 8; c++) {
    const clubId = `club_${c}`;
    clubs.push(makeClub(clubId, 5_000_000, 72 + c));
    managers.push({
      id: `mgr_${c}`,
      name: `Tecnico ${c}`,
      nationality: 'country_bra',
      age: 40,
      isHuman: c === 1,
      clubId,
      nationalTeamId: null,
      rankingPoints: 0,
      titlesCount: 0,
      isFormerPlayer: false,
      careerHistory: [],
      matchesAtCurrentClub: 0,
      unemployedWeeks: 0,
      boardWarningActive: false,
    });

    for (let p = 1; p <= 13; p++) {
      const pos = p === 1 ? 'GOL' : p <= 5 ? 'ZAG' : p <= 9 ? 'MEI' : 'ATA';
      const common = {
        id: `ply_${c}_${p}`,
        name: `Atleta ${c}-${p}`,
        nationality: 'country_bra',
        age: 24,
        clubId,
        position: pos as 'GOL' | 'ZAG' | 'MEI' | 'ATA',
        secondaryPositions: [],
        preferredFoot: 'direito' as const,
        preferredSide: 'centro' as const,
        traits: ['lider' as const],
        currentAbility: 75,
        hiddenPotential: 80,
        marketValue: 500_000,
        moral: 75,
        energy: 100,
        status: 'disponivel' as const,
        injuryDaysRemaining: 0,
        suspensionGamesRemaining: 0,
        isYouth: false,
        starTier: 'nenhuma' as const,
        contract: {
          clubId,
          monthlyWage: 25_000,
          monthsRemaining: 24,
          durationMonths: 24 as const,
          releaseClause: 1_500_000,
          sellOnPercentage: 0,
          isOnLoan: false,
        },
        careerHistory: [],
      };
      if (pos === 'GOL') {
        players.push({
          ...common,
          isGoalkeeper: true,
          attributes: { reflexos: 75, jogoAereo: 75, saidaComPes: 75, agilidade: 75, fisico: 75, posicionamento: 75, defesaPenaltis: 75 },
        });
      } else {
        players.push({
          ...common,
          isGoalkeeper: false,
          attributes: { finalizacao: 75, passe: 75, drible: 75, defesa: 75, velocidade: 75, fisico: 75, visaoJogo: 75 },
        });
      }
    }
  }

  return {
    manifest: {
      schemaVersion: SCHEMA_VERSION,
      packId: 'econ_10y',
      packName: 'Economia 10y',
      author: 'MisterFC',
      startYear: 2026,
      isOfficialBase: false,
      badgeFormat: 'auto',
      eraRules: DEFAULT_ERA_RULES,
      countries: [{ id: 'country_bra', name: 'Brasil', code: 'BRA', continent: 'americaSul' }],
    },
    competitions: [
      {
        id: 'comp_liga',
        name: 'Liga Principal',
        shortName: 'LP',
        countryId: 'country_bra',
        type: 'league',
        divisionLevel: 1,
        minClubsRequired: 8,
        roundRobinTurns: 2,
        tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
        matchWeight: 1.5,
        clubIds: clubs.map((c) => c.id),
        qualificationZones: [],
        relegation: {
          directRelegationSlots: 1,
          playoffRelegationSlots: 0,
          playoffLegs: 2,
          promotionPlayoffTeams: 0,
          promotionPlayoffSpots: 0,
        },
        cupStages: [],
        stages: [],
        usePromedioRelegation: false,
      },
    ],
    clubs,
    stadiums: clubs.map((c) => ({
      id: c.stadiumId,
      name: `Arena ${c.id}`,
      countryId: 'country_bra',
      city: 'BR',
      capacity: 25000,
      pitchCondition: 'ruim' as const,
      structureQuality: 40,
      hasRoof: false,
      ownership: 'proprio' as const,
      ownerClubId: c.id,
    })),
    sponsors: [],
    players,
    managers,
    rivalries: [],
  };
}

describe('financas, infraestrutura (4 pilares) e equilibrio de 10 temporadas', () => {
  it('calcula bilheteria 100% mandante na liga e 50/50 em copa/neutro, mais balanco mensal', () => {
    const save = createSaveGame(makeSimpleWorld(), {
      saveId: 'save_gate_test',
      seed: 42,
      startYear: 2026,
      humanManagerIds: ['mgr_1'],
    });
    const club = save.database.clubs[0]!;
    const initialBalance = club.finances.balance;

    const leagueGate = calculateMatchGateRevenue(20_000, club, false);
    const cupGate = calculateMatchGateRevenue(20_000, club, true);

    expect(leagueGate.homeRevenue).toBe(leagueGate.totalRevenue);
    expect(leagueGate.awayRevenue).toBe(0);
    expect(cupGate.homeRevenue + cupGate.awayRevenue).toBe(cupGate.totalRevenue);
    expect(cupGate.homeRevenue).toBeGreaterThan(0);
    expect(cupGate.awayRevenue).toBeGreaterThan(0);

    const summary = processMonthlyClubFinances(save, club, [], 2026, 1);
    expect(summary.sponsorAndPrizeRevenue).toBe(200_000);
    expect(summary.maintenanceExpense).toBe(200_000); // 8 niveis * 25k
    expect(club.finances.balance).toBe(initialBalance);
    expect(summary.netBalance).toBe(0);
  });

  it('evolui estadio e reduz duracao media de lesoes com upgrade de DM', () => {
    const save = createSaveGame(makeSimpleWorld(), {
      saveId: 'save_infra_test',
      seed: 42,
      startYear: 2026,
      humanManagerIds: ['mgr_1'],
    });
    const club = save.database.clubs[0]!;
    const stadium = getClubStadium(save.database, club);
    const initialCap = stadium.capacity;

    expect(upgradeInfrastructure(save, club, 'estadio').success).toBe(true);
    expect(club.infrastructure.estadio).toBe(3);
    expect(stadium.capacity).toBeGreaterThan(initialCap);
    expect(stadium.pitchCondition).toBe('muitoBom');

    const rng1 = createSeededRng(42);
    const rng2 = createSeededRng(42);
    let sumDm1 = 0;
    let sumDm5 = 0;
    for (let i = 0; i < 200; i++) {
      sumDm1 += computeInjuryDurationDays(30, 1, rng1);
      sumDm5 += computeInjuryDurationDays(30, 5, rng2);
    }
    expect(sumDm5 / 200).toBeLessThan(sumDm1 / 200);
  });

  it('atualiza reputacao Elo simetricamente (snapshot) e trata goleadas do visitante sem inversao de sinal', () => {
    const homeA = makeClub('a', 1_000_000, 75);
    const awayB = makeClub('b', 1_000_000, 75);

    updatePostMatchReputationAndTrust(homeA, awayB, 0, 5, 2);
    expect(awayB.reputation).toBeGreaterThan(75);
    expect(homeA.reputation).toBeLessThan(75);
    expect(awayB.fanTrust).toBeGreaterThan(70);
    expect(homeA.fanTrust).toBeLessThan(70);
  });

  it('mantem economia estavel ao longo de 10 temporadas sem hiperinflacao nem falencia em massa', () => {
    let save = createSaveGame(makeSimpleWorld(), {
      saveId: 'save_econ',
      seed: 101,
      startYear: 2026,
      humanManagerIds: ['mgr_1'],
    });

    for (let s = 0; s < 10; s++) {
      save = simulateFullSeason(save);
    }

    const balances = save.database.clubs.map((c) => c.finances.balance);
    const solventClubs = balances.filter((b) => b > 0).length;
    const maxBalance = Math.max(...balances);

    expect(solventClubs).toBeGreaterThanOrEqual(6);
    expect(maxBalance).toBeLessThan(500_000_000);
    expect(save.boardGoals.some((g) => g.seasonYear === 2036)).toBe(true);
  }, 15000);

  it('evolui ou regride qualidade 0-100% da infraestrutura conforme investimento mensal e avalia contraproposta de renovacao', () => {
    const club = makeClub('c_prog', 20_000_000);
    setInfrastructureInvestment(club, 'estadio', 400_000);
    setInfrastructureInvestment(club, 'dm', 0);

    const before = { ...getInfrastructureQuality(club) };
    const progress = processMonthlyInfrastructureProgress(club);
    const after = getInfrastructureQuality(club);

    expect(progress.totalInvestmentCost).toBeGreaterThanOrEqual(400_000);
    expect(after.estadio).toBeGreaterThan(before.estadio);
    expect(after.dm).toBeLessThan(before.dm);

    const player: Player = {
      id: 'ply_ren',
      name: 'Renovador',
      nationality: 'country_bra',
      age: 26,
      clubId: club.id,
      position: 'MEI',
      secondaryPositions: [],
      preferredFoot: 'direito',
      preferredSide: 'centro',
      traits: ['lider'],
      currentAbility: 84,
      hiddenPotential: 86,
      marketValue: 8_000_000,
      moral: 75,
      energy: 100,
      status: 'disponivel',
      injuryDaysRemaining: 0,
      suspensionGamesRemaining: 0,
      isYouth: false,
      starTier: 'nenhuma',
      contract: {
        clubId: club.id,
        monthlyWage: 120_000,
        monthsRemaining: 5,
        durationMonths: 12,
        releaseClause: 15_000_000,
        sellOnPercentage: 0,
        isOnLoan: false,
      },
      careerHistory: [],
      isGoalkeeper: false,
      attributes: {
        finalizacao: 80,
        passe: 85,
        drible: 84,
        defesa: 70,
        velocidade: 82,
        fisico: 80,
        visaoJogo: 86,
      },
    };

    const countered = evaluateContractRenewalProposal(club, player, 12, 120_000);
    expect(countered.status).toBe('countered');
    expect(countered.counterWage).toBeGreaterThan(120_000);

    const accepted = evaluateContractRenewalProposal(club, player, 24, countered.counterWage!);
    expect(accepted.status).toBe('accepted');
    expect(player.contract.monthsRemaining).toBe(24);
  });
});
