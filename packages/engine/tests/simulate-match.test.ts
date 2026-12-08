import { describe, expect, it } from 'vitest';
import {
  MatchResultSchema,
  SCHEMA_VERSION,
  simulateMatch,
  type MatchInput,
  type PlayerMatchState,
} from '../src/index.js';

function buildTeam(clubId: string, name: string, rating: number, postura: 'equilibrado' | 'ofensivo' | 'defensivo' = 'equilibrado') {
  const clamped = Math.max(1, Math.min(100, rating));
  const gk: PlayerMatchState = {
    id: `${clubId}_gk`,
    name: `Goleiro ${name}`,
    position: 'GOL',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    role: 'goleiro',
    traits: ['decisivo'],
    energy: 100,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: true,
    attributes: {
      reflexos: clamped,
      jogoAereo: clamped,
      saidaComPes: clamped,
      agilidade: clamped,
      fisico: clamped,
      posicionamento: clamped,
      defesaPenaltis: clamped,
    },
  };

  const outfield: PlayerMatchState[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `${clubId}_p_${idx + 1}`,
    name: `Jogador ${idx + 1}`,
    position: idx < 4 ? 'ZAG' : idx < 8 ? 'MEI' : 'ATA',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    role: idx < 4 ? 'rebatedor' : idx < 8 ? 'boxToBox' : 'pivo',
    traits: ['racudo'],
    energy: 100,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: false,
    attributes: {
      finalizacao: clamped,
      passe: clamped,
      drible: clamped,
      defesa: clamped,
      velocidade: clamped,
      fisico: clamped,
      visaoJogo: clamped,
    },
  }));

  return {
    clubId,
    name,
    starters: [gk, ...outfield],
    bench: [],
    tactics: {
      formation: '4-4-2',
      postura,
      estiloPasse: 'misto' as const,
      linhaDefensiva: 'media' as const,
      intensidadeMarcacao: 'media' as const,
      roleBySlot: { slot_1: 'goleiro' as const },
    },
    reputation: 75,
    fanTrust: 70,
  };
}

function makeInput(overrides?: Partial<MatchInput['config']>, rating = 75): MatchInput {
  return {
    schemaVersion: SCHEMA_VERSION,
    homeTeam: buildTeam('club_home', 'Mandante FC', rating),
    awayTeam: buildTeam('club_away', 'Visitante SC', rating),
    config: {
      seed: 101,
      neutralVenue: false,
      isFinal: false,
      isKnockout: false,
      allowPenalties: false,
      matchWeight: 1,
      stadiumCapacity: 40000,
      pitchCondition: 'muitoBom',
      mode: 'full',
      ...overrides,
    },
  };
}

describe('simulateMatch (anti-regressao dos 8 bugs legados)', () => {
  it('e deterministica e nao muta o objeto de entrada', () => {
    const input = makeInput({ seed: 2026 });
    const snapshot = JSON.stringify(input);

    const resA = simulateMatch(input);
    const resB = simulateMatch(input);

    expect(resA).toEqual(resB);
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(() => MatchResultSchema.parse(resA)).not.toThrow();
  });

  it('trata defesaGoleiro contabilizando chute no gol, defesa, autor defensor e troca de posse', () => {
    const input = makeInput({ seed: 7 });
    const result = simulateMatch(input);

    const savesEvents = result.events.filter((e) => e.type === 'defesaGoleiro');
    expect(savesEvents.length).toBeGreaterThan(0);

    for (const ev of savesEvents) {
      expect(ev.authorPlayerId?.endsWith('_gk')).toBe(true);
      expect(ev.authorPlayerId?.startsWith(ev.teamId)).toBe(true);
      expect(ev.xg).toBeGreaterThan(0);
    }

    const totalHomeSaves = result.stats.homeSaves;
    const totalAwaySaves = result.stats.awaySaves;
    expect(totalHomeSaves + totalAwaySaves).toBe(savesEvents.length);
    expect(result.stats.homeShotsOnTarget).toBe(result.homeGoals + totalAwaySaves);
    expect(result.stats.awayShotsOnTarget).toBe(result.awayGoals + totalHomeSaves);
  });

  it('simula todos os minutos de 1 ate durationMinutes inclusive (>= 90)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const result = simulateMatch(makeInput({ seed, mode: 'fast' }));
      expect(result.durationMinutes).toBeGreaterThanOrEqual(90);
      expect(result.stats.homePossessionMinutes + result.stats.awayPossessionMinutes).toBe(
        result.durationMinutes,
      );
    }
  });

  it('suporta casos extremos sem NaN, Infinity ou divisao por zero', () => {
    const zeroStadiumMinAttrs = makeInput({ stadiumCapacity: 0, neutralVenue: false, seed: 3 }, 1);
    const maxAttrs = makeInput({ stadiumCapacity: 100000, neutralVenue: true, seed: 4 }, 100);

    for (const input of [zeroStadiumMinAttrs, maxAttrs]) {
      const result = simulateMatch(input);
      expect(() => MatchResultSchema.parse(result)).not.toThrow();
      expect(Number.isFinite(result.stats.homeXg)).toBe(true);
      expect(Number.isFinite(result.stats.awayXg)).toBe(true);
      expect(Number.isFinite(result.stats.homePossessionPct)).toBe(true);
    }
  });

  it('executa disputa de penaltis quando empate e allowPenalties=true', () => {
    let foundShootout = false;
    for (let seed = 1; seed <= 80; seed++) {
      const result = simulateMatch(makeInput({ seed, allowPenalties: true, isKnockout: true, mode: 'fast' }));
      if (result.homeGoals === result.awayGoals) {
        foundShootout = true;
        expect(result.penaltyShootout).toBeDefined();
        expect(result.penaltyShootout!.rounds).toBeGreaterThanOrEqual(5);
        expect(result.penaltyShootout!.homeScore).not.toBe(result.penaltyShootout!.awayScore);
        break;
      }
    }
    expect(foundShootout).toBe(true);
  });
});
