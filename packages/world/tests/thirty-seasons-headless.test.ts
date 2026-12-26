import { performance } from 'node:perf_hooks';
import { DEFAULT_ERA_RULES } from '../src/index.js';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '@misterfc/engine';
import {
  createSaveGame,
  simulateFullSeason,
  validateDatabase,
  type Club,
  type DatabasePack,
  type Manager,
  type Player,
} from '../src/index.js';

function createTwoDivisionWorld(): DatabasePack {
  const clubs: Club[] = [];
  const players: Player[] = [];
  const managers: Manager[] = [];

  for (let c = 1; c <= 16; c++) {
    const clubId = `club_${String(c).padStart(2, '0')}`;
    const rep = 86 - c * 2;
    clubs.push({
      id: clubId,
      name: `Clube ${c}`,
      shortName: `C${String(c).padStart(2, '0')}`,
      countryId: 'country_bra',
      primaryColor: '#111111',
      secondaryColor: '#ffffff',
      stadiumId: `stad_${clubId}`,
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
      fanTrust: 75,
      finances: { balance: 2000000, monthlyPayroll: 150000, ticketPrice: 40 },
      sponsorships: [
        {
          id: `spon_${clubId}`,
          slot: 'master',
          sponsorName: 'Master',
          annualValue: 1000000,
          bonuses: { leagueTitle: 0, continentalSpot: 0, cupTitle: 0 },
          startYear: 2026,
          endYear: 2028,
          terminationPenalty: 250000,
        },
      ],
      delegation: { financas: false, estadio: false, patrocinios: false, directorId: null },
      infrastructure: { estadio: 3, base: 3, dm: 3, olheiros: 3 },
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
    });

    managers.push({
      id: `mgr_${String(c).padStart(2, '0')}`,
      name: `Tecnico ${c}`,
      nationality: 'country_bra',
      age: 42,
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

    const ability = 82 - c;
    for (let p = 1; p <= 13; p++) {
      const pos = p === 1 ? 'GOL' : p <= 5 ? 'ZAG' : p <= 9 ? 'MEI' : 'ATA';
      const playerId = `ply_${String(c).padStart(2, '0')}_${String(p).padStart(2, '0')}`;
      const base = {
        id: playerId,
        name: `Atleta ${c}-${p}`,
        nationality: 'country_bra',
        age: 24,
        clubId,
        position: pos as 'GOL' | 'ZAG' | 'MEI' | 'ATA',
        secondaryPositions: [],
        preferredFoot: 'direito' as const,
        preferredSide: 'centro' as const,
        traits: ['racudo' as const],
        currentAbility: ability,
        hiddenPotential: Math.min(99, ability + 5),
        marketValue: 500000,
        moral: 75,
        energy: 100,
        status: 'disponivel' as const,
        injuryDaysRemaining: 0,
        suspensionGamesRemaining: 0,
        isYouth: false,
        starTier: 'nenhuma' as const,
        contract: {
          clubId,
          monthlyWage: 15000,
          monthsRemaining: 24,
          durationMonths: 24 as const,
          releaseClause: 1000000,
          sellOnPercentage: 0,
          isOnLoan: false,
        },
        careerHistory: [],
      };

      if (pos === 'GOL') {
        players.push({
          ...base,
          isGoalkeeper: true,
          attributes: {
            reflexos: ability,
            jogoAereo: ability,
            saidaComPes: ability,
            agilidade: ability,
            fisico: ability,
            posicionamento: ability,
            defesaPenaltis: ability,
          },
        });
      } else {
        players.push({
          ...base,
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
        });
      }
    }
  }

  return {
    manifest: {
      schemaVersion: SCHEMA_VERSION,
      packId: 'pack_30_seasons',
      packName: 'Pack 30 Temporadas',
      author: 'MisterFC',
      startYear: 2026,
      isOfficialBase: false,
      badgeFormat: 'auto',
      eraRules: DEFAULT_ERA_RULES,
      countries: [{ id: 'country_bra', name: 'Brasil', code: 'BRA', continent: 'americaSul' }],
    },
    competitions: [
      {
        id: 'comp_div_1',
        name: 'Serie A',
        shortName: 'SA',
        countryId: 'country_bra',
        type: 'league',
        divisionLevel: 1,
        minClubsRequired: 8,
        roundRobinTurns: 2,
        tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
        matchWeight: 1.5,
        clubIds: clubs.slice(0, 8).map((c) => c.id),
        qualificationZones: [
          { fromRank: 1, toRank: 2, targetCompetitionId: 'comp_continental', stage: 'group', colorCode: 'blue' },
        ],
        relegation: {
          directRelegationSlots: 2,
          playoffRelegationSlots: 1,
          playoffLegs: 2,
          promotionPlayoffTeams: 0,
          promotionPlayoffSpots: 0,
        },
        cupStages: [],
        stages: [],
        usePromedioRelegation: false,
      },
      {
        id: 'comp_div_2',
        name: 'Serie B',
        shortName: 'SB',
        countryId: 'country_bra',
        type: 'league',
        divisionLevel: 2,
        minClubsRequired: 8,
        roundRobinTurns: 2,
        tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
        matchWeight: 1,
        clubIds: clubs.slice(8, 16).map((c) => c.id),
        qualificationZones: [],
        cupStages: [],
        stages: [],
        usePromedioRelegation: false,
      },
      {
        id: 'comp_copa',
        name: 'Copa Nacional',
        shortName: 'COP',
        countryId: 'country_bra',
        type: 'cup',
        minClubsRequired: 8,
        tiebreakers: ['points'],
        matchWeight: 2,
        clubIds: clubs.slice(0, 8).map((c) => c.id),
        qualificationZones: [],
        stages: [],
        usePromedioRelegation: false,
        cupStages: [
          { stageNumber: 1, name: 'Quartas', legs: 1, tieResolution: 'awayAdvances', splitGateRevenue: true, neutralVenue: false },
          { stageNumber: 2, name: 'Semi', legs: 1, tieResolution: 'penalties', splitGateRevenue: true, neutralVenue: false },
          { stageNumber: 3, name: 'Final', legs: 2, tieResolution: 'aggregateThenPenalties', splitGateRevenue: true, neutralVenue: false },
        ],
      },
      {
        id: 'comp_continental',
        name: 'Continental',
        shortName: 'CONT',
        countryId: null,
        type: 'continental',
        minClubsRequired: 4,
        tiebreakers: ['points'],
        matchWeight: 2.5,
        clubIds: clubs.slice(0, 4).map((c) => c.id),
        qualificationZones: [],
        stages: [],
        usePromedioRelegation: false,
        cupStages: [
          { stageNumber: 1, name: 'Semi', legs: 2, tieResolution: 'aggregateThenPenalties', splitGateRevenue: false, neutralVenue: false },
          { stageNumber: 2, name: 'Final', legs: 1, tieResolution: 'penalties', splitGateRevenue: true, neutralVenue: true },
        ],
      },
    ],
    clubs,
    stadiums: clubs.map((c) => ({
      id: c.stadiumId,
      name: `Estadio ${c.id}`,
      countryId: 'country_bra',
      city: 'BR',
      capacity: 30000,
      pitchCondition: 'muitoBom' as const,
      structureQuality: 60,
      hasRoof: false,
      ownership: 'proprio' as const,
      ownerClubId: c.id,
    })),
    sponsors: [],
    players,
    managers,
    rivalries: [{ id: 'riv_1_2', clubIds: ['club_01', 'club_02'], level: 'historica' }],
  };
}

describe('simulacao headless de 30 temporadas consecutivas', () => {
  it('executa 30 temporadas completas mantendo integridade de divisoes, historico e compressao pos-5 anos', () => {
    const db = createTwoDivisionWorld();
    let save = createSaveGame(db, {
      saveId: 'save_30y',
      seed: 2026,
      startYear: 2026,
      humanManagerIds: ['mgr_01'],
    });

    const start = performance.now();
    for (let s = 0; s < 30; s++) {
      save = simulateFullSeason(save);
      const employedClubIds = new Set(
        save.database.managers.filter((m) => m.clubId !== null).map((m) => m.clubId!),
      );
      expect(employedClubIds.size).toBe(save.database.clubs.length);
    }
    const elapsedMs = performance.now() - start;

    expect(save.season.year).toBe(2056);
    expect(elapsedMs).toBeLessThan(15000);

    // Integridade de divisoes: exatamente 8 em Serie A e 8 em Serie B, zero duplicatas ou perdas
    const div1 = save.database.competitions.find((c) => c.id === 'comp_div_1')!;
    const div2 = save.database.competitions.find((c) => c.id === 'comp_div_2')!;
    expect(div1.clubIds).toHaveLength(8);
    expect(div2.clubIds).toHaveLength(8);
    expect(new Set([...div1.clubIds, ...div2.clubIds]).size).toBe(16);

    // Compressao automatica ativada para temporadas secundarias com idade > 5 anos
    const oldSecondary = save.archives.filter(
      (a) => !a.isPrimaryLeague && 2055 - a.year > 5,
    );
    expect(oldSecondary.length).toBeGreaterThan(0);
    for (const arch of oldSecondary) {
      expect(arch.isCompressed).toBe(true);
      expect(arch.detailedFixtures).toEqual([]);
      expect(arch.championClubId.startsWith('club_')).toBe(true);
    }

    // Hall da Fama, historico de carreira e integridade do banco apos 30 temporadas
    const totalHallEntries = save.database.clubs.reduce((acc, c) => acc + c.hallOfFame.length, 0);
    expect(totalHallEntries).toBeGreaterThan(0);
    expect(save.trophyRoom.length).toBeGreaterThanOrEqual(90);
    expect(save.retiredPlayerIds.length).toBeGreaterThan(0);
    expect(validateDatabase(save.database).valid).toBe(true);
  }, 20000);
});
