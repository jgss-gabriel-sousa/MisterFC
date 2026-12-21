import { createSeededRng, type PrimaryPosition } from '@misterfc/engine';
import type { Player } from '../schemas/index.js';

type GoalkeeperAttrKey = keyof Extract<Player, { isGoalkeeper: true }>['attributes'];
type OutfieldAttrKey = keyof Extract<Player, { isGoalkeeper: false }>['attributes'];

export const GOALKEEPER_ABILITY_WEIGHTS: Readonly<Record<GoalkeeperAttrKey, number>> = {
  reflexos: 0.26,
  posicionamento: 0.24,
  jogoAereo: 0.15,
  agilidade: 0.15,
  fisico: 0.08,
  saidaComPes: 0.06,
  defesaPenaltis: 0.06,
};

export const OUTFIELD_ABILITY_WEIGHTS: Readonly<
  Record<Exclude<PrimaryPosition, 'GOL'>, Readonly<Record<OutfieldAttrKey, number>>>
> = {
  ZAG: {
    defesa: 0.38,
    fisico: 0.26,
    passe: 0.14,
    velocidade: 0.12,
    visaoJogo: 0.08,
    drible: 0.02,
    finalizacao: 0.0,
  },
  LAT: {
    velocidade: 0.24,
    defesa: 0.24,
    passe: 0.18,
    fisico: 0.14,
    drible: 0.12,
    visaoJogo: 0.08,
    finalizacao: 0.0,
  },
  MEI: {
    passe: 0.26,
    visaoJogo: 0.24,
    drible: 0.18,
    fisico: 0.1,
    velocidade: 0.08,
    defesa: 0.08,
    finalizacao: 0.06,
  },
  ATA: {
    finalizacao: 0.34,
    velocidade: 0.22,
    drible: 0.18,
    fisico: 0.12,
    passe: 0.08,
    visaoJogo: 0.06,
    defesa: 0.0,
  },
};

export const POSITION_ABILITY_WEIGHTS = {
  GOL: GOALKEEPER_ABILITY_WEIGHTS,
  ...OUTFIELD_ABILITY_WEIGHTS,
} as const;

export const ABILITY_PRECISION_TABLE: Readonly<
  Record<number, { spread: number; jitterMax: number; confidence: number }>
> = {
  0: { spread: 7, jitterMax: 3, confidence: 0.25 },
  1: { spread: 6, jitterMax: 3, confidence: 0.48 },
  2: { spread: 5, jitterMax: 2, confidence: 0.61 },
  3: { spread: 3, jitterMax: 2, confidence: 0.74 },
  4: { spread: 2, jitterMax: 1, confidence: 0.87 },
  5: { spread: 1, jitterMax: 0, confidence: 0.98 },
};

function clampAbility(value: number): number {
  return Math.max(1, Math.min(100, Math.round(value)));
}

/**
 * Calcula a Habilidade geral (Overall 1-100) via media ponderada por posicao,
 * garantindo que atributos irrelevantes a funcao (ex.: defesa em atacantes) nao penalizem o atleta.
 */
export function calculatePlayerAbility(
  player: Pick<Player, 'position' | 'isGoalkeeper' | 'attributes'>,
): number {
  if (player.isGoalkeeper) {
    const a = player.attributes as Record<GoalkeeperAttrKey, number>;
    return clampAbility(
      a.reflexos * 0.26 +
        a.posicionamento * 0.24 +
        a.jogoAereo * 0.15 +
        a.agilidade * 0.15 +
        a.fisico * 0.08 +
        a.saidaComPes * 0.06 +
        a.defesaPenaltis * 0.06,
    );
  }

  const a = player.attributes as Record<OutfieldAttrKey, number>;
  switch (player.position) {
    case 'ZAG':
      return clampAbility(
        a.defesa * 0.38 +
          a.fisico * 0.26 +
          a.passe * 0.14 +
          a.velocidade * 0.12 +
          a.visaoJogo * 0.08 +
          a.drible * 0.02,
      );
    case 'LAT':
      return clampAbility(
        a.velocidade * 0.24 +
          a.defesa * 0.24 +
          a.passe * 0.18 +
          a.fisico * 0.14 +
          a.drible * 0.12 +
          a.visaoJogo * 0.08,
      );
    case 'ATA':
      return clampAbility(
        a.finalizacao * 0.34 +
          a.velocidade * 0.22 +
          a.drible * 0.18 +
          a.fisico * 0.12 +
          a.passe * 0.08 +
          a.visaoJogo * 0.06,
      );
    default:
      return clampAbility(
        a.passe * 0.26 +
          a.visaoJogo * 0.24 +
          a.drible * 0.18 +
          a.fisico * 0.1 +
          a.velocidade * 0.08 +
          a.defesa * 0.08 +
          a.finalizacao * 0.06,
      );
  }
}

function hashSeedKey(seedKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Estima uma faixa numerica deterministica de Habilidade (ex.: 68-76) com margem de erro
 * inversamente proporcional ao nivel de precisao (0 = sem olheiro, 1..5 = nivel de setor).
 */
export function estimatePlayerAbilityRange(
  trueValue: number,
  precisionLevel: number,
  seedKey: string,
  options?: { hideExactValue?: number },
): { min: number; max: number; confidence: number } {
  const clampedPrecision = Math.max(0, Math.min(5, Math.round(precisionLevel)));
  const config = ABILITY_PRECISION_TABLE[clampedPrecision]!;
  const rng = createSeededRng(hashSeedKey(seedKey));
  const jitter = config.jitterMax > 0 ? rng.nextInt(-config.jitterMax, config.jitterMax) : 0;

  const hideTarget = options?.hideExactValue;
  const maxCap = hideTarget === 99 && clampedPrecision < 5 ? 98 : 99;
  const center = Math.max(1, Math.min(maxCap, Math.round(trueValue) + jitter));

  let min = Math.max(1, center - config.spread);
  let max = Math.min(maxCap, center + config.spread);

  if (hideTarget !== undefined && clampedPrecision < 5) {
    if (max === hideTarget && max > min + 1) {
      max--;
    }
    if (min === hideTarget && min < max - 1) {
      min++;
    }
  }

  if (min >= max) {
    if (max < maxCap) {
      max = min + 1;
    } else {
      min = Math.max(1, max - 1);
    }
  }

  return { min, max, confidence: config.confidence };
}
