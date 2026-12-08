export interface WeightedItem<T> {
  item: T;
  weight: number;
}

export interface SeededRng {
  next(): number;
  nextInt(min: number, max: number): number;
  pickWeighted<T>(items: ReadonlyArray<WeightedItem<T>>): T;
}

/**
 * Cria um gerador pseudo-aleatorio deterministico baseado no algoritmo Mulberry32.
 */
export function createSeededRng(seed: number): SeededRng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (min: number, max: number): number => {
    const low = Math.ceil(Math.min(min, max));
    const high = Math.floor(Math.max(min, max));
    return Math.floor(next() * (high - low + 1)) + low;
  };

  const pickWeighted = <T>(items: ReadonlyArray<WeightedItem<T>>): T => {
    if (items.length === 0) {
      throw new Error('pickWeighted requer ao menos um item.');
    }

    let total = 0;
    for (const entry of items) {
      if (entry.weight > 0) {
        total += entry.weight;
      }
    }

    if (total <= 0) {
      throw new Error('pickWeighted requer soma positiva de pesos.');
    }

    const roll = next() * total;
    let accumulated = 0;
    for (const entry of items) {
      if (entry.weight <= 0) {
        continue;
      }
      accumulated += entry.weight;
      if (roll <= accumulated) {
        return entry.item;
      }
    }

    return items[items.length - 1]!.item;
  };

  return { next, nextInt, pickWeighted };
}
