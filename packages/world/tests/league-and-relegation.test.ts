import { describe, expect, it } from 'vitest';
import {
  computeLeagueStandings,
  generateRoundRobinFixtures,
  resolveLeaguePromotionRelegation,
  type CompetitionRule,
} from '../src/index.js';

function makeLeague(
  id: string,
  clubIds: string[],
  overrides?: Partial<CompetitionRule>,
): CompetitionRule {
  return {
    id,
    name: `Liga ${id}`,
    shortName: id,
    countryId: 'country_bra',
    type: 'league',
    divisionLevel: 1,
    minClubsRequired: 4,
    roundRobinTurns: 2,
    tiebreakers: ['points', 'headToHead', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1,
    clubIds,
    qualificationZones: [],
    cupStages: [],
    stages: [],
    usePromedioRelegation: false,
    ...overrides,
  };
}

describe('ligas, desempates e acesso/rebaixamento', () => {
  it('gera calendario Berger de 2 turnos balanceado sem confrontos repetidos no mesmo turno', () => {
    const clubs = ['club_1', 'club_2', 'club_3', 'club_4', 'club_5', 'club_6'];
    const comp = makeLeague('comp_a', clubs);
    const fixtures = generateRoundRobinFixtures(comp, 2026, 1);

    // 6 times * 5 rodadas * 2 turnos = 30 jogos
    expect(fixtures).toHaveLength(30);

    const pairs = new Set(fixtures.map((f) => `${f.homeClubId}->${f.awayClubId}`));
    expect(pairs.size).toBe(30);
    for (const f of fixtures) {
      expect(f.homeClubId).not.toBe(f.awayClubId);
      expect(f.week).toBeGreaterThanOrEqual(1);
      expect(f.week).toBeLessThanOrEqual(52);
    }
  });

  it('aplica criterio headToHead no desempate e sinaliza zonas na tabela', () => {
    const clubs = ['club_a', 'club_b', 'club_c', 'club_d'];
    const comp = makeLeague('comp_a', clubs, {
      roundRobinTurns: 1,
      qualificationZones: [
        {
          fromRank: 1,
          toRank: 1,
          targetCompetitionId: 'comp_lib',
          stage: 'group',
          colorCode: 'blue',
        },
      ],
      relegation: {
        directRelegationSlots: 1,
        playoffRelegationSlots: 1,
        playoffLegs: 2,
        promotionPlayoffTeams: 0,
        promotionPlayoffSpots: 0,
      },
    });

    const fixtures = [
      { id: 'f1', competitionId: 'comp_a', round: 1, week: 1, homeClubId: 'club_b', awayClubId: 'club_a', neutralVenue: false, isKnockout: false, played: true, homeGoals: 2, awayGoals: 0 },
      { id: 'f2', competitionId: 'comp_a', round: 1, week: 1, homeClubId: 'club_c', awayClubId: 'club_d', neutralVenue: false, isKnockout: false, played: true, homeGoals: 1, awayGoals: 0 },
      { id: 'f3', competitionId: 'comp_a', round: 2, week: 2, homeClubId: 'club_a', awayClubId: 'club_c', neutralVenue: false, isKnockout: false, played: true, homeGoals: 3, awayGoals: 0 },
      { id: 'f4', competitionId: 'comp_a', round: 2, week: 2, homeClubId: 'club_b', awayClubId: 'club_d', neutralVenue: false, isKnockout: false, played: true, homeGoals: 1, awayGoals: 0 },
    ];

    const table = computeLeagueStandings(comp, fixtures);
    // club_b e club_c? club_b tem 6 pts (2V), club_a tem 3 pts, club_c tem 3 pts.
    // Agora igualar club_a e club_b em pontos: adicionamos vitoria de club_a sobre club_d
    fixtures.push({ id: 'f5', competitionId: 'comp_a', round: 3, week: 3, homeClubId: 'club_a', awayClubId: 'club_d', neutralVenue: false, isKnockout: false, played: true, homeGoals: 2, awayGoals: 0 });
    const tableTied = computeLeagueStandings(comp, fixtures);

    // club_a e club_b ambos com 6 pontos e 2 vitorias, club_a tem saldo +3 vs +3; confronto direto foi 2x0 pro club_b
    expect(table[0]!.clubId).toBe('club_b');
    expect(tableTied[0]!.clubId).toBe('club_b');
    expect(tableTied[0]!.zoneColor).toBe('blue');
    expect(tableTied[2]!.isRelegationPlayoff).toBe(true);
    expect(tableTied[3]!.isRelegationDirect).toBe(true);
  });

  it('resolve rebaixamento direto, mata-mata de acesso (4 times -> 1 vaga) e playoff interligas sem duplicar clubes', () => {
    const upper = makeLeague('comp_a', ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'], {
      relegation: {
        directRelegationSlots: 2,
        playoffRelegationSlots: 1,
        playoffLegs: 2,
        promotionPlayoffTeams: 0,
        promotionPlayoffSpots: 0,
      },
    });
    const lower = makeLeague('comp_b', ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'], {
      divisionLevel: 2,
      relegation: {
        directRelegationSlots: 1,
        playoffRelegationSlots: 0,
        playoffLegs: 2,
        promotionPlayoffTeams: 4,
        promotionPlayoffSpots: 1,
      },
    });

    const upperTable = computeLeagueStandings(upper, []);
    const lowerTable = computeLeagueStandings(lower, []);

    const res = resolveLeaguePromotionRelegation(
      upper,
      upperTable,
      lower,
      lowerTable,
      (_home, away) => ({ winnerClubId: away, loserClubId: _home }), // visitante vence sempre
    );

    expect(res.nextUpperClubIds).toHaveLength(6);
    expect(res.nextLowerClubIds).toHaveLength(6);

    const combined = new Set([...res.nextUpperClubIds, ...res.nextLowerClubIds]);
    expect(combined.size).toBe(12);
    expect(res.relegatedClubIds).toEqual(expect.arrayContaining(['u4', 'u5', 'u6']));
    expect(res.promotedClubIds).toHaveLength(3);
  });
});
