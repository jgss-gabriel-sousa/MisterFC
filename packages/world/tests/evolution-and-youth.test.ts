import { DEFAULT_ERA_RULES } from '../src/index.js';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, createSeededRng } from '@misterfc/engine';
import {
  MAX_YOUTH_ACADEMY_SIZE,
  createSaveGame,
  generateAnnualNewgens,
  processAnnualSquadRenewal,
  processMonthlyTraining,
  promoteYouthPlayer,
  type Club,
  type DatabasePack,
  type Player,
} from '../src/index.js';

function makeClub(id: string, baseLevel: number): Club {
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
      balance: 10_000_000,
      monthlyPayroll: 200_000,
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
    infrastructure: { estadio: 3, base: baseLevel, dm: 3, olheiros: 3 },
    monthlyTrainingFocus: 'finalizacao',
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

function makeOutfield(id: string, clubId: string, age: number, ability: number, potential: number): Player {
  return {
    id,
    name: `Jogador ${id}`,
    nationality: 'country_bra',
    age,
    clubId,
    position: 'ATA',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    traits: ['racudo'],
    currentAbility: ability,
    hiddenPotential: potential,
    marketValue: 500_000,
    moral: 75,
    energy: 100,
    status: 'disponivel',
    injuryDaysRemaining: 0,
    suspensionGamesRemaining: 0,
    isYouth: false,
    starTier: 'nenhuma',
    contract: {
      clubId,
      monthlyWage: 25_000,
      monthsRemaining: 24,
      durationMonths: 24,
      releaseClause: 1_000_000,
      sellOnPercentage: 0,
      isOnLoan: false,
    },
    careerHistory: [],
    isGoalkeeper: false,
    attributes: {
      finalizacao: ability,
      passe: ability,
      drible: ability,
      defesa: ability,
      velocidade: ability,
      fisico: ability,
      visaoJogo: ability,
    },
  };
}

function makePack(clubs: Club[], extraPlayers: Player[]): DatabasePack {
  const players: Player[] = [...extraPlayers];
  for (const c of clubs) {
    players.push({
      id: `${c.id}_gk1`,
      name: 'GK',
      nationality: 'country_bra',
      age: 26,
      clubId: c.id,
      position: 'GOL',
      secondaryPositions: [],
      preferredFoot: 'direito',
      preferredSide: 'centro',
      traits: ['lider'],
      currentAbility: 72,
      hiddenPotential: 78,
      marketValue: 500_000,
      moral: 75,
      energy: 100,
      status: 'disponivel',
      injuryDaysRemaining: 0,
      suspensionGamesRemaining: 0,
      isYouth: false,
      starTier: 'nenhuma',
      contract: { clubId: c.id, monthlyWage: 20_000, monthsRemaining: 24, durationMonths: 24, releaseClause: 1_000_000, sellOnPercentage: 0, isOnLoan: false },
      careerHistory: [],
      isGoalkeeper: true,
      attributes: { reflexos: 72, jogoAereo: 72, saidaComPes: 72, agilidade: 72, fisico: 72, posicionamento: 72, defesaPenaltis: 72 },
    });
    for (let i = 1; i <= 11; i++) {
      players.push(makeOutfield(`${c.id}_fill_${i}`, c.id, 25, 70, 75));
    }
  }

  return {
    manifest: {
      schemaVersion: SCHEMA_VERSION,
      packId: 'evo_test',
      packName: 'Evo Test',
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
        clubIds: clubs.map((c) => c.id),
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
      { id: 'mgr_1', name: 'Tec', nationality: 'country_bra', age: 40, isHuman: false, clubId: clubs[0]!.id, nationalTeamId: null, rankingPoints: 0, titlesCount: 0, isFormerPlayer: false, careerHistory: [], matchesAtCurrentClub: 0, unemployedWeeks: 0, boardWarningActive: false },
    ],
    rivalries: [],
  };
}

describe('treino mensal, curva etaria (32+), newgens e aposentadoria', () => {
  it('evolui sub-21 em foco individual e reduz atributos de veteranos 32+', () => {
    const club = makeClub('club_1', 5);
    const other = makeClub('club_2', 1);
    const young = makeOutfield('ply_young', 'club_1', 18, 60, 88);
    const veteran = makeOutfield('ply_vet', 'club_1', 35, 80, 82);
    club.individualYouthFocusIds = [young.id];

    const save = createSaveGame(makePack([club, other], [young, veteran]), {
      saveId: 'save_evo',
      seed: 1,
      humanManagerIds: ['mgr_1'],
    });

    const rng = createSeededRng(42);
    for (let m = 0; m < 12; m++) {
      processMonthlyTraining(save, rng);
    }

    const updatedYoung = save.database.players.find((p) => p.id === 'ply_young')!;
    const updatedVet = save.database.players.find((p) => p.id === 'ply_vet')!;

    expect(updatedYoung.currentAbility).toBeGreaterThan(60);
    expect(updatedVet.currentAbility).toBeLessThan(80);
  });

  it('respeita teto de 18 juniores, escala qualidade com nivel da Base e promove corretamente', () => {
    const clubLv1 = makeClub('club_1', 1);
    const clubLv5 = makeClub('club_5', 5);
    const rng1 = createSeededRng(77);
    const rng5 = createSeededRng(77);

    const batch1 = generateAnnualNewgens(clubLv1, 2026, rng1, 1, 25);
    const batch5 = generateAnnualNewgens(clubLv5, 2026, rng5, 100, 10);

    expect(batch1).toHaveLength(MAX_YOUTH_ACADEMY_SIZE);
    expect(clubLv1.youthAcademyPlayerIds).toHaveLength(MAX_YOUTH_ACADEMY_SIZE);

    const avgPot1 = batch1.reduce((s, p) => s + p.hiddenPotential, 0) / batch1.length;
    const avgPot5 = batch5.reduce((s, p) => s + p.hiddenPotential, 0) / batch5.length;
    expect(avgPot5).toBeGreaterThan(avgPot1);

    const promoted = batch5[0]!;
    expect(promoteYouthPlayer(clubLv5, promoted)).toBe(true);
    expect(promoted.isYouth).toBe(false);
    expect(clubLv5.youthAcademyPlayerIds).not.toContain(promoted.id);
  });

  it('aposenta veteranos de 38+ anos na IA e gera ex-jogadores como tecnicos', () => {
    const club1 = makeClub('club_1', 3);
    const club2 = makeClub('club_2', 3);
    const oldStars = Array.from({ length: 6 }, (_, i) =>
      makeOutfield(`ply_old_${i}`, 'club_1', 38, 78, 80),
    );

    const save = createSaveGame(makePack([club1, club2], oldStars), {
      saveId: 'save_retire',
      seed: 99,
      humanManagerIds: ['mgr_1'],
    });

    processAnnualSquadRenewal(save, createSeededRng(99));

    expect(save.retiredPlayerIds.length).toBeGreaterThanOrEqual(6);
    expect(save.database.managers.some((m) => m.isFormerPlayer)).toBe(true);
  });
});
