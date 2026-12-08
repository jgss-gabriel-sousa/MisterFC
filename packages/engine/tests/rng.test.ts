import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../src/rng.js';

describe('createSeededRng', () => {
  it('produz sequencias exatamente iguais para a mesma seed', () => {
    const rngA = createSeededRng(123456);
    const rngB = createSeededRng(123456);
    const rngC = createSeededRng(654321);

    const seqA = Array.from({ length: 20 }, () => rngA.next());
    const seqB = Array.from({ length: 20 }, () => rngB.next());
    const seqC = Array.from({ length: 20 }, () => rngC.next());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it('mantem next em [0, 1) e nextInt inclusivo no intervalo', () => {
    const rng = createSeededRng(99);
    for (let i = 0; i < 500; i++) {
      const value = rng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);

      const rolled = rng.nextInt(1, 6);
      expect(Number.isInteger(rolled)).toBe(true);
      expect(rolled).toBeGreaterThanOrEqual(1);
      expect(rolled).toBeLessThanOrEqual(6);
    }
  });

  it('seleciona itens ponderados e rejeita pesos invalidos', () => {
    const rng = createSeededRng(7);
    const counts = { a: 0, b: 0 };

    for (let i = 0; i < 1000; i++) {
      const picked = rng.pickWeighted([
        { item: 'a' as const, weight: 0.8 },
        { item: 'b' as const, weight: 0.2 },
      ]);
      counts[picked]++;
    }

    expect(counts.a).toBeGreaterThan(700);
    expect(counts.b).toBeGreaterThan(100);

    expect(() => rng.pickWeighted([])).toThrow();
    expect(() => rng.pickWeighted([{ item: 'x', weight: 0 }])).toThrow();
  });
});
