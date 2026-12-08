import { describe, expect, it } from 'vitest';
import {
  computeLeagueStandings,
  filterEligibleStateAndRegionalCompetitions,
  generateFriendlyTournamentFixtures,
  resolveContinentalQualifiers,
  resolveKnockoutTie,
  scheduleFriendlyFixture,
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
    stadiumName: 'Estadio',
    stadiumCapacity: 20000,
    pitchCondition: 'muitoBom',
    reputation: 70,
    fanTrust: 70,
    finances: { balance: 1000000, monthlyPayroll: 100000, annualSponsorship: 500000, ticketPrice: 40 },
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
      },
    ];

    const eligible = filterEligibleStateAndRegionalCompetitions(stateComps, clubs);
    expect(eligible.map((c) => c.id)).toEqual(['comp_paulista']);

    const friendly = scheduleFriendlyFixture('sp_0', 'rj_0', 2026, 2);
    const tourney = generateFriendlyTournamentFixtures('comp_verao', ['sp_0', 'sp_1', 'rj_0', 'rj_1'], 2026, 1);
    expect(friendly.competitionId).toBe('comp_friendly');
    expect(tourney).toHaveLength(6);
  });
});
