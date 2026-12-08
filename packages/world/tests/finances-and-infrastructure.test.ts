import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, createSeededRng } from '@misterfc/engine';
import {
  calculateMatchGateRevenue,
  computeInjuryDurationDays,
  createSaveGame,
  processMonthlyClubFinances,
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
    stadiumName: 'Arena',
    stadiumCapacity: 25000,
    pitchCondition: 'ruim',
    reputation: rep,
    fanTrust: 70,
    finances: {
      balance,
      monthlyPayroll: 200_000,
      annualSponsorship: 2_400_000,
      ticketPrice: 50,
    },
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
      },
    ],
    clubs,
    players,
    managers,
    rivalries: [],
  };
}

describe('financas, infraestrutura (4 pilares) e equilibrio de 10 temporadas', () => {
  it('calcula bilheteria 100% mandante na liga e 50/50 em copa/neutro, mais balanco mensal', () => {
    const club = makeClub('c1', 5_000_000);
    const leagueGate = calculateMatchGateRevenue(20_000, club, false);
    const cupGate = calculateMatchGateRevenue(20_000, club, true);

    expect(leagueGate.homeRevenue).toBe(leagueGate.totalRevenue);
    expect(leagueGate.awayRevenue).toBe(0);
    expect(cupGate.homeRevenue + cupGate.awayRevenue).toBe(cupGate.totalRevenue);
    expect(cupGate.homeRevenue).toBeGreaterThan(0);
    expect(cupGate.awayRevenue).toBeGreaterThan(0);

    const summary = processMonthlyClubFinances(club, [], 2026, 1, 500_000, 0);
    expect(summary.sponsorAndPrizeRevenue).toBe(200_000);
    expect(summary.maintenanceExpense).toBe(200_000); // 8 niveis * 25k
    expect(club.finances.balance).toBe(5_500_000);
  });

  it('evolui estadio e reduz duracao media de lesoes com upgrade de DM', () => {
    const club = makeClub('c1', 50_000_000);
    const initialCap = club.stadiumCapacity;

    expect(upgradeInfrastructure(club, 'estadio').success).toBe(true);
    expect(club.infrastructure.estadio).toBe(3);
    expect(club.stadiumCapacity).toBeGreaterThan(initialCap);
    expect(club.pitchCondition).toBe('muitoBom');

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
});
