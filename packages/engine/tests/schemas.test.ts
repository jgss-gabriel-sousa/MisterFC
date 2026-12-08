import { describe, expect, it } from 'vitest';
import {
  MatchInputSchema,
  MatchResultSchema,
  PlayerMatchStateSchema,
  SCHEMA_VERSION,
  type PlayerMatchState,
} from '../src/index.js';

function makeOutfieldPlayer(index: number): PlayerMatchState {
  return {
    id: `ply_line_${index}`,
    name: `Jogador ${index}`,
    position: index <= 4 ? 'ZAG' : index <= 8 ? 'MEI' : 'ATA',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    role: index <= 4 ? 'rebatedor' : index <= 8 ? 'boxToBox' : 'pivo',
    traits: ['lider'],
    energy: 100,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: false,
    attributes: {
      finalizacao: 72,
      passe: 74,
      drible: 70,
      defesa: 68,
      velocidade: 75,
      fisico: 76,
      visaoJogo: 73,
    },
  };
}

function makeGoalkeeper(id: string): PlayerMatchState {
  return {
    id,
    name: 'Goleiro Titular',
    position: 'GOL',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    role: 'goleiro',
    traits: ['decisivo'],
    energy: 100,
    moral: 80,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: true,
    attributes: {
      reflexos: 78,
      jogoAereo: 74,
      saidaComPes: 68,
      agilidade: 75,
      fisico: 76,
      posicionamento: 79,
      defesaPenaltis: 81,
    },
  };
}

function makeTeam(clubId: string, name: string) {
  const starters: PlayerMatchState[] = [
    makeGoalkeeper(`${clubId}_gk`),
    ...Array.from({ length: 10 }, (_, idx) => ({
      ...makeOutfieldPlayer(idx + 1),
      id: `${clubId}_p_${idx + 1}`,
    })),
  ];

  return {
    clubId,
    name,
    starters,
    bench: [{ ...makeOutfieldPlayer(12), id: `${clubId}_sub_1` }],
    tactics: {
      formation: '4-4-2',
      postura: 'equilibrado' as const,
      estiloPasse: 'misto' as const,
      linhaDefensiva: 'media' as const,
      intensidadeMarcacao: 'media' as const,
      roleBySlot: { slot_1: 'goleiro' as const },
    },
    reputation: 75,
    fanTrust: 70,
  };
}

describe('schemas da Match Engine', () => {
  it('valida um MatchInput e um MatchResult completos', () => {
    const input = MatchInputSchema.parse({
      schemaVersion: SCHEMA_VERSION,
      homeTeam: makeTeam('club_alpha', 'Alpha FC'),
      awayTeam: makeTeam('club_beta', 'Beta SC'),
      config: {
        seed: 42,
        neutralVenue: false,
        isFinal: false,
        isKnockout: false,
        allowPenalties: false,
        matchWeight: 1,
        stadiumCapacity: 35000,
        pitchCondition: 'muitoBom',
        mode: 'full',
      },
    });

    expect(input.homeTeam.starters).toHaveLength(11);

    const result = MatchResultSchema.parse({
      schemaVersion: SCHEMA_VERSION,
      seed: 42,
      durationMinutes: 93,
      homeTeamId: 'club_alpha',
      awayTeamId: 'club_beta',
      homeGoals: 2,
      awayGoals: 1,
      stats: {
        homePossessionMinutes: 51,
        awayPossessionMinutes: 42,
        homePossessionPct: 54.8,
        awayPossessionPct: 45.2,
        homeShots: 12,
        awayShots: 8,
        homeShotsOnTarget: 5,
        awayShotsOnTarget: 3,
        homeXg: 1.75,
        awayXg: 0.92,
        homeTackles: 14,
        awayTackles: 16,
        homeSaves: 2,
        awaySaves: 3,
        attendance: 28400,
      },
      events: [
        {
          minute: 23,
          type: 'defesaGoleiro',
          teamId: 'club_beta',
          opponentTeamId: 'club_alpha',
          authorPlayerId: 'club_beta_gk',
          stateSequence: ['posseIntermediaria', 'posseOfensiva', 'finalizacao', 'defesaGoleiro'],
          xg: 0.28,
          homeScore: 0,
          awayScore: 0,
        },
      ],
      playerStats: [
        {
          playerId: 'club_alpha_gk',
          teamId: 'club_alpha',
          minutesPlayed: 93,
          goals: 0,
          assists: 0,
          shots: 0,
          shotsOnTarget: 0,
          saves: 2,
          tackles: 0,
          xg: 0,
          rating: 7.4,
          endEnergy: 95,
          yellowCards: 0,
          redCard: false,
          injured: false,
        },
      ],
    });

    expect(result.durationMinutes).toBe(93);
  });

  it('rejeita atributos fora de 1..100, traços inválidos e união discriminada incorreta', () => {
    const gkWithOutfieldAttrs = {
      ...makeGoalkeeper('gk_bad'),
      attributes: {
        finalizacao: 50,
        passe: 50,
        drible: 50,
        defesa: 50,
        velocidade: 50,
        fisico: 50,
        visaoJogo: 50,
      },
    };
    expect(PlayerMatchStateSchema.safeParse(gkWithOutfieldAttrs).success).toBe(false);

    const outOfRange = makeOutfieldPlayer(1);
    if (!outOfRange.isGoalkeeper) {
      outOfRange.attributes.finalizacao = 101;
    }
    expect(PlayerMatchStateSchema.safeParse(outOfRange).success).toBe(false);

    const zeroTraits = { ...makeOutfieldPlayer(2), traits: [] };
    expect(PlayerMatchStateSchema.safeParse(zeroTraits).success).toBe(false);
  });

  it('rejeita escalação diferente de 11 titulares e nota fora de 0..10', () => {
    const team = makeTeam('club_alpha', 'Alpha FC');
    const parsedInvalidInput = MatchInputSchema.safeParse({
      schemaVersion: SCHEMA_VERSION,
      homeTeam: { ...team, starters: team.starters.slice(0, 10) },
      awayTeam: makeTeam('club_beta', 'Beta SC'),
      config: {
        seed: 1,
        neutralVenue: true,
        isFinal: false,
        isKnockout: false,
        allowPenalties: false,
        matchWeight: 1,
        stadiumCapacity: 0,
        pitchCondition: 'excelente',
        mode: 'fast',
      },
    });
    expect(parsedInvalidInput.success).toBe(false);

    const parsedInvalidRating = MatchResultSchema.safeParse({
      schemaVersion: SCHEMA_VERSION,
      seed: 1,
      durationMinutes: 90,
      homeTeamId: 'club_alpha',
      awayTeamId: 'club_beta',
      homeGoals: 0,
      awayGoals: 0,
      stats: {
        homePossessionMinutes: 45,
        awayPossessionMinutes: 45,
        homePossessionPct: 50,
        awayPossessionPct: 50,
        homeShots: 4,
        awayShots: 4,
        homeShotsOnTarget: 1,
        awayShotsOnTarget: 1,
        homeXg: 0.4,
        awayXg: 0.4,
        homeTackles: 10,
        awayTackles: 10,
        homeSaves: 1,
        awaySaves: 1,
        attendance: 0,
      },
      events: [],
      playerStats: [
        {
          playerId: 'club_alpha_gk',
          teamId: 'club_alpha',
          minutesPlayed: 90,
          goals: 0,
          assists: 0,
          shots: 0,
          shotsOnTarget: 0,
          saves: 1,
          tackles: 0,
          xg: 0,
          rating: 10.5,
          endEnergy: 95,
          yellowCards: 0,
          redCard: false,
          injured: false,
        },
      ],
    });
    expect(parsedInvalidRating.success).toBe(false);
  });
});
