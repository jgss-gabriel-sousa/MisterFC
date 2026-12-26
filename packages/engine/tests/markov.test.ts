import { describe, expect, it } from 'vitest';
import {
  MAX_MARKOV_STEPS,
  MIN_PENALTY_WEIGHT,
  MIN_TRANSITION_WEIGHT,
} from '../src/constants.js';
import {
  computePenaltyXg,
  computeShotXg,
  createFastPlayResult,
  mirrorZone,
  resolveTransitions,
  simulatePlay,
  simulatePlayFast,
  type ClosedLoopState,
  type NonTerminalMarkovState,
  type PlayContext,
} from '../src/markov.js';
import { createSeededRng } from '../src/rng.js';

const ALL_CLOSED_LOOP_STATES: ReadonlyArray<ClosedLoopState> = [
  'posseDefensiva',
  'posseIntermediaria',
  'posseOfensiva',
  'contraAtaque',
  'bolaParada',
  'escanteio',
  'penalti',
  'finalizacao',
  'gol',
  'defesaGoleiro',
  'finalizacaoFora',
];

const INITIAL_STATES: ReadonlyArray<NonTerminalMarkovState> = [
  'posseDefensiva',
  'posseIntermediaria',
  'posseOfensiva',
  'contraAtaque',
  'bolaParada',
  'escanteio',
  'penalti',
  'finalizacao',
];

describe('Cadeia de Markov v3 em ciclo fechado', () => {
  it('soma exatamente 1.0 com pesos estritamente positivos em todos os extremos e NaN', () => {
    const extremeContexts: PlayContext[] = [
      { deltaAtk: 0, deltaCtrl: 0, deltaFin: 0, qualidadeMedia: 0 },
      {
        deltaAtk: 1,
        deltaCtrl: 1,
        deltaFin: 1,
        qualidadeMedia: 1,
        offensiveBonus: 0.15,
        counterAttackBonus: 0.35,
        counterAttackQualityBonus: 0.25,
        afterDefensiveTackle: true,
        foulWeightMultiplier: 2.5,
        penaltyChanceMultiplier: 3,
        penaltyDelta: 1,
      },
      {
        deltaAtk: -1,
        deltaCtrl: -1,
        deltaFin: -1,
        qualidadeMedia: -1,
        offensiveBonus: -0.15,
        counterAttackBonus: 0,
        counterAttackQualityBonus: 0,
        afterDefensiveTackle: false,
        foulWeightMultiplier: 0.4,
        penaltyChanceMultiplier: 0.2,
        penaltyDelta: -1,
      },
      {
        deltaAtk: 1,
        deltaCtrl: -1,
        deltaFin: 1,
        qualidadeMedia: 1,
        offensiveBonus: 0.15,
        foulWeightMultiplier: 2.5,
        penaltyChanceMultiplier: 3,
        penaltyDelta: -1,
      },
      {
        deltaAtk: Number.NaN,
        deltaCtrl: Number.POSITIVE_INFINITY,
        deltaFin: Number.NEGATIVE_INFINITY,
        qualidadeMedia: Number.NaN,
        offensiveBonus: Number.NaN,
        foulWeightMultiplier: Number.NaN,
        penaltyChanceMultiplier: Number.NaN,
        penaltyDelta: Number.NaN,
      },
    ];

    for (const ctx of extremeContexts) {
      for (const state of ALL_CLOSED_LOOP_STATES) {
        const transitions = resolveTransitions(state, ctx);
        let sum = 0;
        for (const t of transitions) {
          expect(Number.isFinite(t.weight)).toBe(true);
          const minFloor = t.event === 'penalti' ? MIN_PENALTY_WEIGHT : MIN_TRANSITION_WEIGHT;
          expect(t.weight).toBeGreaterThanOrEqual(minFloor);
          sum += t.weight;
        }
        expect(sum).toBeCloseTo(1.0, 9);
      }
    }
  });

  it('espelha corretamente as zonas de campo em mirrorZone', () => {
    expect(mirrorZone('posseDefensiva')).toBe('posseOfensiva');
    expect(mirrorZone('posseOfensiva')).toBe('posseDefensiva');
    expect(mirrorZone('bolaParada')).toBe('posseDefensiva');
    expect(mirrorZone('escanteio')).toBe('posseDefensiva');
    expect(mirrorZone('penalti')).toBe('posseDefensiva');
    expect(mirrorZone('contraAtaque')).toBe('posseDefensiva');
    expect(mirrorZone('posseIntermediaria')).toBe('posseIntermediaria');
    expect(mirrorZone('desarme')).toBe('posseIntermediaria');
  });

  it('aplica desarme progressivo por zona e ativa afterDefensiveTackle em posseOfensiva', () => {
    const neutralCtx: PlayContext = {
      deltaAtk: 0,
      deltaCtrl: 0,
      deltaFin: 0,
      qualidadeMedia: 0,
    };

    const desarmeDef = resolveTransitions('posseDefensiva', neutralCtx).find(
      (t) => t.event === 'desarme',
    )!;
    const desarmeMid = resolveTransitions('posseIntermediaria', neutralCtx).find(
      (t) => t.event === 'desarme',
    )!;
    const desarmeOff = resolveTransitions('posseOfensiva', neutralCtx).find(
      (t) => t.event === 'desarme',
    )!;

    expect(desarmeDef.weight).toBeCloseTo(0.06, 4);
    expect(desarmeDef.to).toBe('posseOfensiva');
    expect(desarmeDef.flipPossession).toBe(true);

    expect(desarmeMid.weight).toBeCloseTo(0.14, 4);
    expect(desarmeMid.to).toBe('posseIntermediaria');

    expect(desarmeOff.weight).toBeCloseTo(0.24, 4);
    expect(desarmeOff.to).toBe('posseDefensiva');

    expect(desarmeDef.weight).toBeLessThan(desarmeMid.weight);
    expect(desarmeMid.weight).toBeLessThan(desarmeOff.weight);

    const rng = createSeededRng(1001);
    let sawAfterDefTackle = false;
    for (let i = 0; i < 400; i++) {
      const outcome = simulatePlay(neutralCtx, 'club_atk', 'club_def', rng, true, 'posseOfensiva');
      if (outcome.terminalState === 'desarme' && outcome.nextZone === 'posseDefensiva') {
        expect(outcome.afterDefensiveTackle).toBe(true);
        sawAfterDefTackle = true;
      }
    }
    expect(sawAfterDefTackle).toBe(true);
  });

  it('bifurca pos-defesaGoleiro em encaixe (60%), escanteio (25%) e rebote (15%)', () => {
    const neutralCtx: PlayContext = {
      deltaAtk: 0,
      deltaCtrl: 0,
      deltaFin: 0,
      qualidadeMedia: 0,
    };

    const postSave = resolveTransitions('defesaGoleiro', neutralCtx);
    const encaixe = postSave.find((t) => t.event === 'encaixe')!;
    const escanteio = postSave.find((t) => t.event === 'escanteio')!;
    const rebote = postSave.find((t) => t.event === 'rebote')!;

    expect(encaixe.weight).toBeCloseTo(0.6, 9);
    expect(encaixe.to).toBe('posseDefensiva');
    expect(encaixe.flipPossession).toBe(true);

    expect(escanteio.weight).toBeCloseTo(0.25, 9);
    expect(escanteio.to).toBe('bolaParada');
    expect(escanteio.flipPossession).toBe(false);

    expect(rebote.weight).toBeCloseTo(0.15, 9);
    expect(rebote.to).toBe('finalizacao');
    expect(rebote.flipPossession).toBe(false);

    const rng = createSeededRng(777);
    let sawEncaixe = false;
    let sawEscanteio = false;
    let sawRebote = false;
    for (let i = 0; i < 800; i++) {
      const out = simulatePlay(neutralCtx, 'club_atk', 'club_def', rng, true, 'finalizacao');
      if (out.subEvents.some((e) => e.type === 'encaixe')) sawEncaixe = true;
      if (out.subEvents.some((e) => e.type === 'escanteio')) sawEscanteio = true;
      if (out.subEvents.some((e) => e.type === 'rebote')) {
        sawRebote = true;
        expect(out.rebounds).toBeGreaterThanOrEqual(1);
        expect(out.shots).toBeGreaterThanOrEqual(2);
      }
    }
    expect(sawEncaixe && sawEscanteio && sawRebote).toBe(true);
  });

  it('expoe 3a saida sobra (~20%) em bolaParada e escanteio e resolve penalti realista', () => {
    const neutralCtx: PlayContext = {
      deltaAtk: 0,
      deltaCtrl: 0,
      deltaFin: 0,
      qualidadeMedia: 0,
      penaltyDelta: 0,
    };

    for (const st of ['bolaParada', 'escanteio'] as const) {
      const sobra = resolveTransitions(st, neutralCtx).find((t) => t.event === 'sobra')!;
      expect(sobra.weight).toBeCloseTo(0.2, 9);
      expect(sobra.to).toBe('posseOfensiva');
      expect(sobra.flipPossession).toBe(false);
    }

    const penTrans = resolveTransitions('penalti', neutralCtx);
    expect(penTrans.find((t) => t.event === 'gol')!.weight).toBeCloseTo(0.76, 9);
    expect(penTrans.find((t) => t.event === 'defesa_goleiro')!.weight).toBeCloseTo(0.16, 9);
    expect(penTrans.find((t) => t.event === 'chute_fora')!.weight).toBeCloseTo(0.08, 9);

    const betterTaker = resolveTransitions('penalti', { ...neutralCtx, penaltyDelta: 0.5 });
    const betterGk = resolveTransitions('penalti', { ...neutralCtx, penaltyDelta: -0.5 });
    expect(betterTaker.find((t) => t.event === 'gol')!.weight).toBeGreaterThan(
      betterGk.find((t) => t.event === 'gol')!.weight,
    );

    // Simula 4000 penaltis no tempo normal
    const rng = createSeededRng(2026);
    let penGoals = 0;
    for (let i = 0; i < 4000; i++) {
      const out = simulatePlay(neutralCtx, 'club_atk', 'club_def', rng, false, 'penalti');
      penGoals += out.goals;
    }
    const rate = penGoals / 4000;
    expect(rate).toBeGreaterThanOrEqual(0.72);
    expect(rate).toBeLessThanOrEqual(0.82);
  });

  it('alinha computeShotXg e computePenaltyXg exatamente ao peso de gol', () => {
    const ctx: PlayContext = {
      deltaAtk: 0.25,
      deltaCtrl: 0.1,
      deltaFin: 0.18,
      qualidadeMedia: 0.05,
      penaltyDelta: 0.2,
    };

    const shotGoal = resolveTransitions('finalizacao', ctx).find((t) => t.to === 'gol')!.weight;
    const penGoal = resolveTransitions('penalti', ctx).find((t) => t.to === 'gol')!.weight;

    expect(computeShotXg(ctx)).toBeCloseTo(shotGoal, 10);
    expect(computePenaltyXg(ctx)).toBeCloseTo(penGoal, 10);
  });

  it('mantem equivalencia exata entre simulatePlayFast e simulatePlay', () => {
    const ctx: PlayContext = {
      deltaAtk: 0.15,
      deltaCtrl: -0.08,
      deltaFin: 0.12,
      qualidadeMedia: 0.04,
      offensiveBonus: 0.03,
      counterAttackBonus: 0.08,
      counterAttackQualityBonus: 0.05,
      afterDefensiveTackle: true,
      foulWeightMultiplier: 1.2,
      penaltyChanceMultiplier: 1.4,
      penaltyDelta: 0.1,
    };
    const fastOut = createFastPlayResult();

    for (const initial of INITIAL_STATES) {
      for (let seed = 1; seed <= 60; seed++) {
        const fullRes = simulatePlay(
          ctx,
          'club_atk',
          'club_def',
          createSeededRng(seed * 31),
          true,
          initial,
        );
        simulatePlayFast(ctx, createSeededRng(seed * 31), initial, fastOut);

        expect(fullRes.stateSequence.length).toBeLessThanOrEqual(MAX_MARKOV_STEPS * 2 + 2);
        expect(fastOut.nextZone).toBe(fullRes.nextZone);
        expect(fastOut.flipPossession).toBe(fullRes.flipPossession);
        expect(fastOut.afterDefensiveTackle).toBe(fullRes.afterDefensiveTackle);
        expect(fastOut.goals).toBe(fullRes.goals);
        expect(fastOut.shots).toBe(fullRes.shots);
        expect(fastOut.shotsOnTarget).toBe(fullRes.shotsOnTarget);
        expect(fastOut.saves).toBe(fullRes.saves);
        expect(fastOut.tackles).toBe(fullRes.tackles);
        expect(fastOut.fouls).toBe(fullRes.fouls);
        expect(fastOut.penalties).toBe(fullRes.penalties);
        expect(fastOut.rebounds).toBe(fullRes.rebounds);
        expect(fastOut.totalXg).toBeCloseTo(fullRes.totalXg, 10);
      }
    }
  });
});
