import { describe, expect, it } from 'vitest';
import { MAX_MARKOV_STEPS, MIN_TRANSITION_WEIGHT } from '../src/constants.js';
import { computeShotXg, resolveTransitions, simulatePlay, type PlayContext } from '../src/markov.js';
import { createSeededRng } from '../src/rng.js';

describe('Cadeia de Markov de lances', () => {
  it('garante peso positivo mesmo com agressividade e qualidade extremas', () => {
    const extremeCtx: PlayContext = {
      agressividade: 1.5,
      controle: 1,
      pressaoAdversaria: 1,
      qualidadeFinalizacao: 2,
      foulWeightMultiplier: 2,
      counterAttackQualityBonus: 0.1,
    };

    for (const state of [
      'posseIntermediaria',
      'posseOfensiva',
      'posseDefensiva',
      'contraAtaque',
      'bolaParada',
      'escanteio',
      'finalizacao',
    ] as const) {
      const transitions = resolveTransitions(state, extremeCtx);
      for (const transition of transitions) {
        expect(transition.weight).toBeGreaterThanOrEqual(MIN_TRANSITION_WEIGHT);
      }
    }
  });

  it('atribui defesaGoleiro, desarme e falta ao time defensor e gol/fora ao atacante', () => {
    const ctx: PlayContext = {
      agressividade: 0.3,
      controle: 0.3,
      pressaoAdversaria: 0.25,
      qualidadeFinalizacao: 0.28,
      foulWeightMultiplier: 1.5,
    };
    const rng = createSeededRng(42);
    const seen = new Set<string>();

    for (let i = 0; i < 800; i++) {
      const outcome = simulatePlay(ctx, 'club_atk', 'club_def', rng, true);
      seen.add(outcome.terminalState);
      expect(outcome.stateSequence.length).toBeLessThanOrEqual(MAX_MARKOV_STEPS + 1);

      if (
        outcome.terminalState === 'defesaGoleiro' ||
        outcome.terminalState === 'desarme' ||
        outcome.terminalState === 'falta'
      ) {
        expect(outcome.authorTeamId).toBe('club_def');
        expect(outcome.opponentTeamId).toBe('club_atk');
      } else {
        expect(outcome.authorTeamId).toBe('club_atk');
        expect(outcome.opponentTeamId).toBe('club_def');
      }
    }

    expect(seen.has('gol')).toBe(true);
    expect(seen.has('defesaGoleiro')).toBe(true);
    expect(seen.has('finalizacaoFora')).toBe(true);
    expect(seen.has('desarme')).toBe(true);
    expect(seen.has('falta')).toBe(true);
  });

  it('suporta estados iniciais contraAtaque, bolaParada e escanteio', () => {
    const ctx: PlayContext = {
      agressividade: 0.25,
      controle: 0.29,
      pressaoAdversaria: 0.19,
      qualidadeFinalizacao: 0.27,
    };
    const rng = createSeededRng(10);

    for (const initialState of ['contraAtaque', 'bolaParada', 'escanteio'] as const) {
      const outcome = simulatePlay(ctx, 'club_atk', 'club_def', rng, true, initialState);
      expect(outcome.stateSequence[0]).toBe(initialState);
    }
  });

  it('alinha computeShotXg exatamente com a probabilidade normalizada de gol', () => {
    const ctx: PlayContext = {
      agressividade: 0.25,
      controle: 0.29,
      pressaoAdversaria: 0.19,
      qualidadeFinalizacao: 0.27,
    };

    const transitions = resolveTransitions('finalizacao', ctx);
    const total = transitions.reduce((sum, t) => sum + t.weight, 0);
    const goalWeight = transitions.find((t) => t.to === 'gol')!.weight;

    expect(computeShotXg(ctx)).toBeCloseTo(goalWeight / total, 10);
  });
});
