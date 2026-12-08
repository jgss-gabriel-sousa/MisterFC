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
    };

    for (const state of [
      'posseIntermediaria',
      'posseOfensiva',
      'posseDefensiva',
      'finalizacao',
    ] as const) {
      const transitions = resolveTransitions(state, extremeCtx);
      for (const transition of transitions) {
        expect(transition.weight).toBeGreaterThanOrEqual(MIN_TRANSITION_WEIGHT);
      }
    }
  });

  it('atribui defesaGoleiro e desarme ao time defensor e gol/fora ao atacante', () => {
    const ctx: PlayContext = {
      agressividade: 0.3,
      controle: 0.3,
      pressaoAdversaria: 0.25,
      qualidadeFinalizacao: 0.28,
    };
    const rng = createSeededRng(42);
    const seen = new Set<string>();

    for (let i = 0; i < 600; i++) {
      const outcome = simulatePlay(ctx, 'club_atk', 'club_def', rng, true);
      seen.add(outcome.terminalState);
      expect(outcome.stateSequence.length).toBeLessThanOrEqual(MAX_MARKOV_STEPS + 1);

      if (outcome.terminalState === 'defesaGoleiro' || outcome.terminalState === 'desarme') {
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
