import { describe, expect, it } from 'vitest';
import {
  buildProportionalContinentalPool,
  computeDynamicContinentalTargetSize,
  computeLeagueStandings,
  filterEligibleStateAndRegionalCompetitions,
  generateFriendlyTournamentFixtures,
  largestPowerOfTwoAtMost,
  resolveContinentalQualifiers,
  resolveDynamicNationalCupParticipants,
  resolveKnockoutTie,
  scheduleFriendlyFixture,
  selectDynamicCupParticipants,
  simulateDynamicContinentalTournament,
  simulateGroupStage,
  simulateKnockoutTournament,
  type Club,
  type CompetitionRule,
} from '../src/index.js';

function makeDummyClub(id: string, stateCode?: string): Club {
  return {
    id,
    name: id,
    shortName: id.slice(0, 3).toUpperCase(),
    countryId: 'country_bra',
    stateCode,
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
    reputation: 70,
    fanTrust: 70,
    finances: { balance: 1000000, monthlyPayroll: 100000, ticketPrice: 40 },
    sponsorships: [
      {
        id: `spon_${id}`,
        slot: 'master',
        sponsorName: 'Master',
        annualValue: 500000,
        bonuses: { leagueTitle: 0, continentalSpot: 0, cupTitle: 0 },
        startYear: 2026,
        endYear: 2028,
        terminationPenalty: 100000,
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
  };
}

describe('copas, continentais, estaduais e amistosos', () => {
  it('resolve Copa 1a fase com empate classificando visitante e 2a fase nos penaltis', () => {
    const tie1 = resolveKnockoutTie(
      {
        stageNumber: 1,
        name: 'Fase 1',
        legs: 1,
        tieResolution: 'awayAdvances',
        splitGateRevenue: true,
        neutralVenue: false,
      },
      'club_home',
      'club_away',
      'comp_copa',
      2026,
      5,
      1,
      1,
      false,
      () => ({ homeGoals: 1, awayGoals: 1 }),
    );
    expect(tie1.winnerClubId).toBe('club_away');

    const tie2 = resolveKnockoutTie(
      {
        stageNumber: 2,
        name: 'Fase 2',
        legs: 1,
        tieResolution: 'penalties',
        splitGateRevenue: true,
        neutralVenue: false,
      },
      'club_home',
      'club_away',
      'comp_copa',
      2026,
      8,
      2,
      1,
      false,
      () => ({ homeGoals: 0, awayGoals: 0, winnerClubId: 'club_home' }),
    );
    expect(tie2.winnerClubId).toBe('club_home');
  });

  it('transfere eliminados das preliminares da Libertadores para a Sul-Americana e abre G-7', () => {
    const clubs = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];
    const league: CompetitionRule = {
      id: 'comp_a',
      name: 'Liga A',
      shortName: 'LA',
      countryId: 'country_bra',
      type: 'league',
      divisionLevel: 1,
      minClubsRequired: 4,
      roundRobinTurns: 1,
      tiebreakers: ['points'],
      matchWeight: 1,
      clubIds: clubs,
      qualificationZones: [
        { fromRank: 1, toRank: 3, targetCompetitionId: 'comp_libertadores', stage: 'group', colorCode: 'blue' },
        { fromRank: 4, toRank: 4, targetCompetitionId: 'comp_libertadores', stage: 'preliminary', colorCode: 'lightBlue' },
        { fromRank: 5, toRank: 6, targetCompetitionId: 'comp_sul_americana', stage: 'group', colorCode: 'yellow' },
      ],
      cupStages: [],
      stages: [],
      usePromedioRelegation: false,
    };
    const standings = computeLeagueStandings(league, []);
    // c1 (campeao da copa) ja esta no G-3 -> deve abrir vaga extra para c7 na Sul-Americana
    const qualifiers = resolveContinentalQualifiers(standings, league, 'c1', undefined);

    expect(qualifiers.byCompetition['comp_libertadores']).toEqual(['c1', 'c2', 'c3']);
    expect(qualifiers.preliminaryByCompetition['comp_libertadores']).toEqual(['c4']);
    expect(qualifiers.byCompetition['comp_sul_americana']).toEqual(['c5', 'c6', 'c7']);

    const libRule: CompetitionRule = {
      id: 'comp_libertadores',
      name: 'Libertadores',
      shortName: 'LIB',
      countryId: null,
      type: 'continental',
      minClubsRequired: 4,
      tiebreakers: ['points'],
      matchWeight: 2.5,
      clubIds: ['c1', 'c2', 'c3', 'c4'],
      qualificationZones: [],
      stages: [],
      usePromedioRelegation: false,
      cupStages: [
        {
          stageNumber: 1,
          name: 'Semifinal',
          legs: 2,
          tieResolution: 'aggregateThenPenalties',
          splitGateRevenue: false,
          neutralVenue: false,
          dropDownToCompetitionId: 'comp_sul_americana',
        },
        {
          stageNumber: 2,
          name: 'Final',
          legs: 1,
          tieResolution: 'penalties',
          splitGateRevenue: true,
          neutralVenue: true,
        },
      ],
    };

    const libRes = simulateKnockoutTournament(
      libRule,
      ['c1', 'c2', 'c3', 'c4'],
      2026,
      20,
      () => ({ homeGoals: 1, awayGoals: 0, winnerClubId: 'c1' }),
    );
    expect(libRes.droppedDownByTarget['comp_sul_americana']).toHaveLength(2);
  });

  it('simula fase de grupos 2x4 e aplica regra de >= 6 clubes nos estaduais + amistosos', () => {
    const groupRes = simulateGroupStage(
      ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'],
      4,
      2,
      2026,
      10,
      'comp_lib',
      (home) => (home === 'c1' || home === 'c5' ? { homeGoals: 2, awayGoals: 0 } : { homeGoals: 1, awayGoals: 1 }),
    );
    expect(groupRes.groupTables).toHaveLength(2);
    expect(groupRes.qualifiedClubIds).toHaveLength(4);
    expect(groupRes.thirdPlacedClubIds).toHaveLength(2);

    const clubs = [
      ...Array.from({ length: 6 }, (_, i) => makeDummyClub(`sp_${i}`, 'SP')),
      ...Array.from({ length: 5 }, (_, i) => makeDummyClub(`rj_${i}`, 'RJ')),
    ];

    const stateComps: CompetitionRule[] = [
      {
        id: 'comp_paulista',
        name: 'Paulista',
        shortName: 'PAU',
        countryId: 'country_bra',
        stateCode: 'SP',
        type: 'state',
        minClubsRequired: 6,
        tiebreakers: ['points'],
        matchWeight: 1,
        clubIds: clubs.filter((c) => c.stateCode === 'SP').map((c) => c.id),
        qualificationZones: [],
        cupStages: [],
        stages: [],
        usePromedioRelegation: false,
      },
      {
        id: 'comp_carioca',
        name: 'Carioca',
        shortName: 'CAR',
        countryId: 'country_bra',
        stateCode: 'RJ',
        type: 'state',
        minClubsRequired: 6,
        tiebreakers: ['points'],
        matchWeight: 1,
        clubIds: clubs.filter((c) => c.stateCode === 'RJ').map((c) => c.id),
        qualificationZones: [],
        cupStages: [],
        stages: [],
        usePromedioRelegation: false,
      },
    ];

    const eligible = filterEligibleStateAndRegionalCompetitions(stateComps, clubs);
    expect(eligible.map((c) => c.id)).toEqual(['comp_paulista']);

    const friendly = scheduleFriendlyFixture('sp_0', 'rj_0', 2026, 2);
    const tourney = generateFriendlyTournamentFixtures('comp_verao', ['sp_0', 'sp_1', 'rj_0', 'rj_1'], 2026, 1);
    expect(friendly.competitionId).toBe('comp_friendly');
    expect(tourney).toHaveLength(6);
  });

  it('escala copas nacionais dinamicamente para a maior potencia de 2 sem duplicatas ou BYEs quebrados', () => {
    expect(largestPowerOfTwoAtMost(1)).toBe(0);
    expect(largestPowerOfTwoAtMost(2)).toBe(2);
    expect(largestPowerOfTwoAtMost(3)).toBe(2);
    expect(largestPowerOfTwoAtMost(6)).toBe(4);
    expect(largestPowerOfTwoAtMost(12)).toBe(8);
    expect(largestPowerOfTwoAtMost(20)).toBe(16);
    expect(largestPowerOfTwoAtMost(40)).toBe(32);

    const dupInputs = ['c1', 'c2', 'c1', 'c3', 'c4', 'c5', 'c2', 'c6'];
    const selected = selectDynamicCupParticipants(dupInputs);
    expect(selected).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(new Set(selected).size).toBe(4);

    // Copa do Brasil configurada com 5 fases (32) mas banco brasileiro com apenas 20 clubes -> escala para 16
    const clubs20 = Array.from({ length: 20 }, (_, i) => makeDummyClub(`bra_${i + 1}`));
    const copaRule: CompetitionRule = {
      id: 'comp_copa_brasil',
      name: 'Copa do Brasil',
      shortName: 'CBR',
      countryId: 'country_bra',
      type: 'cup',
      minClubsRequired: 16,
      tiebreakers: ['points'],
      matchWeight: 2,
      clubIds: clubs20.slice(0, 12).map((c) => c.id),
      qualificationZones: [],
      stages: [],
      usePromedioRelegation: false,
      cupStages: [
        { stageNumber: 1, name: 'Primeira Fase', legs: 1, tieResolution: 'awayAdvances', splitGateRevenue: true, neutralVenue: false },
        { stageNumber: 2, name: 'Oitavas de Final', legs: 1, tieResolution: 'penalties', splitGateRevenue: true, neutralVenue: false },
        { stageNumber: 3, name: 'Quartas de Final', legs: 2, tieResolution: 'aggregateThenPenalties', splitGateRevenue: true, neutralVenue: false },
        { stageNumber: 4, name: 'Semifinal', legs: 2, tieResolution: 'aggregateThenPenalties', splitGateRevenue: true, neutralVenue: false },
        { stageNumber: 5, name: 'Final', legs: 2, tieResolution: 'aggregateThenPenalties', splitGateRevenue: true, neutralVenue: false },
      ],
    };

    const participants16 = resolveDynamicNationalCupParticipants(copaRule, clubs20, [], new Map());
    expect(participants16).toHaveLength(16);
    expect(new Set(participants16).size).toBe(16);

    const res16 = simulateKnockoutTournament(
      copaRule,
      participants16,
      2026,
      10,
      () => ({ homeGoals: 2, awayGoals: 1 }),
    );
    expect(res16.participantsUsed).toHaveLength(16);
    expect(res16.stageNamesUsed).toEqual([
      'Oitavas de Final',
      'Quartas de Final',
      'Semifinal',
      'Final',
    ]);
    expect(res16.fixtures.every((f) => f.homeClubId !== f.awayClubId && f.homeClubId && f.awayClubId)).toBe(true);
    expect(res16.championClubId).toBeTruthy();

    // Base reduzida para 6 clubes -> escala para 4 participantes com Semifinal e Final
    const participants4 = resolveDynamicNationalCupParticipants(copaRule, clubs20.slice(0, 6), [], new Map());
    expect(participants4).toHaveLength(4);
    const res4 = simulateKnockoutTournament(
      copaRule,
      participants4,
      2026,
      10,
      () => ({ homeGoals: 1, awayGoals: 0 }),
    );
    expect(res4.stageNamesUsed).toEqual(['Semifinal', 'Final']);
    expect(res4.fixtures).toHaveLength(6);
  });

  it('adapta vagas continentais proporcionalmente na Europa (40 clubes) e em escala menor (12 clubes)', () => {
    const euCountries = ['country_eng', 'country_esp', 'country_ita', 'country_ger', 'country_fra'];
    const leagues: CompetitionRule[] = euCountries.map((countryId, idx) => ({
      id: `comp_lg_${idx}`,
      name: `Liga ${idx}`,
      shortName: `L${idx}`,
      countryId,
      type: 'league',
      divisionLevel: 1,
      minClubsRequired: 8,
      roundRobinTurns: 2,
      tiebreakers: ['points'],
      matchWeight: 1.5,
      clubIds: Array.from({ length: 8 }, (_, c) => `${countryId}_c${c + 1}`),
      qualificationZones: [
        { fromRank: 1, toRank: 3, targetCompetitionId: 'comp_champions_league', stage: 'group', colorCode: 'blue' },
        { fromRank: 4, toRank: 4, targetCompetitionId: 'comp_champions_league', stage: 'preliminary', colorCode: 'lightBlue' },
        { fromRank: 5, toRank: 6, targetCompetitionId: 'comp_europa_league', stage: 'group', colorCode: 'yellow' },
      ],
      cupStages: [],
      stages: [],
      usePromedioRelegation: false,
    }));

    const entries = leagues.map((league) => ({
      league,
      standings: computeLeagueStandings(league, []),
    }));
    const qualMap = new Map(
      entries.map((e) => [
        e.league.id,
        resolveContinentalQualifiers(
          e.standings,
          e.league,
          undefined,
          undefined,
          'comp_champions_league',
          'comp_europa_league',
        ),
      ]),
    );

    const championsSlots = computeDynamicContinentalTargetSize(40, 16, true, false);
    expect(championsSlots).toBe(16);

    const championsPool = buildProportionalContinentalPool({
      competitionId: 'comp_champions_league',
      targetSlots: championsSlots,
      leagueEntries: entries,
      qualifiersByLeagueId: qualMap,
    });
    expect(championsPool).toHaveLength(16);
    expect(new Set(championsPool).size).toBe(16);
    // Todos os 5 paises europeus devem ter ao menos 3 vagas proporcionais
    for (const c of euCountries) {
      expect(championsPool.filter((id) => id.startsWith(c)).length).toBeGreaterThanOrEqual(3);
    }

    const championsRule: CompetitionRule = {
      id: 'comp_champions_league',
      name: 'Champions League',
      shortName: 'UCL',
      countryId: null,
      continent: 'europa',
      type: 'continental',
      minClubsRequired: 16,
      tiebreakers: ['points'],
      matchWeight: 2.8,
      clubIds: championsPool,
      qualificationZones: [],
      stages: [],
      usePromedioRelegation: false,
      cupStages: [
        { stageNumber: 1, name: 'Oitavas', legs: 2, tieResolution: 'aggregateThenPenalties', splitGateRevenue: false, neutralVenue: false, dropDownToCompetitionId: 'comp_europa_league' },
        { stageNumber: 2, name: 'Quartas', legs: 2, tieResolution: 'aggregateThenPenalties', splitGateRevenue: false, neutralVenue: false },
        { stageNumber: 3, name: 'Semifinal', legs: 2, tieResolution: 'aggregateThenPenalties', splitGateRevenue: false, neutralVenue: false },
        { stageNumber: 4, name: 'Final', legs: 1, tieResolution: 'penalties', splitGateRevenue: true, neutralVenue: true },
      ],
    };

    const champRes = simulateDynamicContinentalTournament(
      championsRule,
      championsPool,
      2026,
      15,
      () => ({ homeGoals: 2, awayGoals: 0, winnerClubId: championsPool[0] }),
    );
    expect(champRes.groupTables).toHaveLength(4);
    expect(champRes.thirdPlacedClubIds).toHaveLength(4);
    expect(champRes.stageNamesUsed).toEqual(['Quartas', 'Semifinal', 'Final']);
    expect(champRes.participantsUsed).toHaveLength(16);

    // Escala menor: 12 clubes no total -> Champions 4 clubes, Europa League 4 clubes sem erro
    const smallPrimary = computeDynamicContinentalTargetSize(12, 16, true, false);
    const smallSecondary = computeDynamicContinentalTargetSize(8, 16, true, true, smallPrimary);
    expect(smallPrimary).toBe(4);
    expect(smallSecondary).toBe(4);
  });
});
