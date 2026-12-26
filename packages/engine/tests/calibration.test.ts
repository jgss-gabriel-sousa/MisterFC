import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, simulateMatch, type MatchInput, type PlayerMatchState } from '../src/index.js';

function makeBalancedTeam(
  clubId: string,
  rating: number,
  strikerSpeed?: number,
  strikerRole?: 'pivo' | 'atacanteProfundidade',
  linhaDefensiva?: 'baixa' | 'media' | 'alta',
) {
  const gk: PlayerMatchState = {
    id: `${clubId}_gk`,
    name: `GK ${clubId}`,
    position: 'GOL',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    role: 'goleiro',
    traits: ['lider'],
    energy: 100,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: true,
    attributes: {
      reflexos: rating,
      jogoAereo: rating,
      saidaComPes: rating,
      agilidade: rating,
      fisico: rating,
      posicionamento: rating,
      defesaPenaltis: rating,
    },
  };

  const outfield: PlayerMatchState[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `${clubId}_p_${idx + 1}`,
    name: `Player ${idx + 1}`,
    position: idx < 4 ? 'ZAG' : idx < 8 ? 'MEI' : 'ATA',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    role: idx < 4 ? 'rebatedor' : idx < 8 ? 'boxToBox' : (strikerRole ?? 'pivo'),
    traits: ['racudo'],
    energy: 100,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: false,
    attributes: {
      finalizacao: rating,
      passe: rating,
      drible: rating,
      defesa: rating,
      velocidade: idx >= 8 && strikerSpeed !== undefined ? strikerSpeed : rating,
      fisico: rating,
      visaoJogo: rating,
    },
  }));

  return {
    clubId,
    name: clubId,
    starters: [gk, ...outfield],
    bench: [],
    tactics: {
      formation: '4-4-2',
      postura: 'equilibrado' as const,
      estiloPasse: 'misto' as const,
      linhaDefensiva: linhaDefensiva ?? ('media' as const),
      intensidadeMarcacao: 'media' as const,
      roleBySlot: { slot_1: 'goleiro' as const },
    },
    reputation: 75,
    fanTrust: 70,
  };
}

describe('calibracao estatistica (Markov v3), RPS tatico e benchmark Fast Sim', () => {
  it('mantem simetria em campo neutro (50x50, 70x70, 90x90) e volume realista', () => {
    for (const rating of [50, 70, 90] as const) {
      const baseInput: MatchInput = {
        schemaVersion: SCHEMA_VERSION,
        homeTeam: makeBalancedTeam('club_a', rating),
        awayTeam: makeBalancedTeam('club_b', rating),
        config: {
          seed: 1,
          neutralVenue: true,
          isFinal: false,
          isKnockout: false,
          allowPenalties: false,
          matchWeight: 1,
          stadiumCapacity: 40000,
          pitchCondition: 'muitoBom',
          mode: 'fast',
        },
      };

      let goals = 0;
      let shots = 0;
      let tackles = 0;
      let homeWins = 0;
      let awayWins = 0;
      const iterations = 3000;
      const seedOffset = rating * 10_000;

      for (let i = 1; i <= iterations; i++) {
        const result = simulateMatch({
          ...baseInput,
          config: { ...baseInput.config, seed: seedOffset + i },
        });
        goals += result.homeGoals + result.awayGoals;
        shots += result.stats.homeShots + result.stats.awayShots;
        tackles += result.stats.homeTackles + result.stats.awayTackles;
        if (result.homeGoals > result.awayGoals) homeWins++;
        else if (result.awayGoals > result.homeGoals) awayWins++;
      }

      const avgGoals = goals / iterations;
      const avgShots = shots / iterations;
      const avgTackles = tackles / iterations;
      const asymmetry = Math.abs(homeWins - awayWins) / iterations;

      expect(avgGoals).toBeGreaterThanOrEqual(2.15);
      expect(avgGoals).toBeLessThanOrEqual(2.9);
      expect(avgShots).toBeGreaterThanOrEqual(20);
      expect(avgShots).toBeLessThanOrEqual(26);
      expect(avgTackles).toBeGreaterThanOrEqual(25);
      expect(avgTackles).toBeLessThanOrEqual(35);
      expect(asymmetry).toBeLessThan(0.035);
    }
  });

  it('comprova trade-off Pedra-Papel-Tesoura entre linha alta e atacante de profundidade', () => {
    const away = makeBalancedTeam('club_depth', 75, 90, 'atacanteProfundidade');
    let highConceded = 0;
    let lowConceded = 0;

    for (let i = 1; i <= 400; i++) {
      highConceded += simulateMatch({
        schemaVersion: SCHEMA_VERSION,
        homeTeam: makeBalancedTeam('club_high', 75, undefined, undefined, 'alta'),
        awayTeam: away,
        config: {
          seed: i,
          neutralVenue: true,
          isFinal: false,
          isKnockout: false,
          allowPenalties: false,
          matchWeight: 1,
          stadiumCapacity: 40000,
          pitchCondition: 'muitoBom',
          mode: 'fast',
        },
      }).awayGoals;

      lowConceded += simulateMatch({
        schemaVersion: SCHEMA_VERSION,
        homeTeam: makeBalancedTeam('club_low', 75, undefined, undefined, 'baixa'),
        awayTeam: away,
        config: {
          seed: i,
          neutralVenue: true,
          isFinal: false,
          isKnockout: false,
          allowPenalties: false,
          matchWeight: 1,
          stadiumCapacity: 40000,
          pitchCondition: 'muitoBom',
          mode: 'fast',
        },
      }).awayGoals;
    }

    expect(highConceded).toBeGreaterThan(lowConceded);
  });

  it('simula 500 jogos em modo Fast Sim abaixo de 500ms', () => {
    const baseInput: MatchInput = {
      schemaVersion: SCHEMA_VERSION,
      homeTeam: makeBalancedTeam('club_a', 75),
      awayTeam: makeBalancedTeam('club_b', 75),
      config: {
        seed: 1,
        neutralVenue: false,
        isFinal: false,
        isKnockout: false,
        allowPenalties: false,
        matchWeight: 1,
        stadiumCapacity: 40000,
        pitchCondition: 'muitoBom',
        mode: 'fast',
      },
    };

    // Aquecimento JIT para evitar falso negativo por compilacao fria sob carga paralela
    for (let i = 1; i <= 10; i++) {
      simulateMatch({ ...baseInput, config: { ...baseInput.config, seed: 1000 + i } });
    }

    const start = performance.now();
    for (let i = 1; i <= 500; i++) {
      simulateMatch({ ...baseInput, config: { ...baseInput.config, seed: i } });
    }
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(500);
  });
});
