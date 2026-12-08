import type {
  DefensiveLine,
  MarkingIntensity,
  PassingStyle,
  PitchCondition,
  PlayerMatchState,
  Posture,
  TacticalSetup,
} from './schemas.js';

export interface TacticalModifiers {
  agressividadeMultiplier: number;
  controleMultiplier: number;
  pressaoAdversariaMultiplier: number;
  qualidadeFinalizacaoMultiplier: number;
  counterAttackChanceBonus: number;
  counterAttackQualityBonus: number;
  defenderFoulMultiplier: number;
  playChanceOffsetDelta: number;
  controlDisputeMultiplier: number;
}

function getPostureAttack(postura: Posture): number {
  switch (postura) {
    case 'retranca':
      return 0.78;
    case 'defensivo':
      return 0.9;
    case 'equilibrado':
      return 1;
    case 'ofensivo':
      return 1.15;
    case 'tudoOuNada':
      return 1.28;
  }
}

function getPostureDefense(postura: Posture): number {
  switch (postura) {
    case 'retranca':
      return 1.25;
    case 'defensivo':
      return 1.12;
    case 'equilibrado':
      return 1;
    case 'ofensivo':
      return 0.9;
    case 'tudoOuNada':
      return 0.78;
  }
}

function getPassingEffects(style: PassingStyle, pitch: PitchCondition) {
  const badPitch = pitch === 'ruim' || pitch === 'pessimo';
  const pitchFactor = pitch === 'pessimo' ? 0.85 : pitch === 'ruim' ? 0.93 : 1;

  switch (style) {
    case 'curto':
      return {
        control: (badPitch ? 0.94 : 1.14) * pitchFactor,
        aggressiveness: 0.95,
        counterBonus: 0,
        possessionDispute: badPitch ? 0.96 : 1.12,
      };
    case 'misto':
      return {
        control: 1 * pitchFactor,
        aggressiveness: 1,
        counterBonus: 0,
        possessionDispute: 1,
      };
    case 'direto':
      return {
        control: 0.88 * pitchFactor,
        aggressiveness: 1.12,
        counterBonus: 0.06,
        possessionDispute: 0.9,
      };
  }
}

function getDefensiveLineEffects(line: DefensiveLine) {
  switch (line) {
    case 'baixa':
      return { press: 0.94, attackerControl: 1.07, counterVulnerability: -0.05 };
    case 'media':
      return { press: 1, attackerControl: 1, counterVulnerability: 0 };
    case 'alta':
      return { press: 1.12, attackerControl: 0.93, counterVulnerability: 0.12 };
  }
}

function getMarkingEffects(intensity: MarkingIntensity) {
  switch (intensity) {
    case 'baixa':
      return { press: 0.9, foulMult: 0.65 };
    case 'media':
      return { press: 1, foulMult: 1 };
    case 'pressaoAlta':
      return { press: 1.2, foulMult: 1.6 };
  }
}

function getPitchFoulMultiplier(pitch: PitchCondition): number {
  switch (pitch) {
    case 'excelente':
      return 0.92;
    case 'muitoBom':
      return 1;
    case 'ruim':
      return 1.15;
    case 'pessimo':
      return 1.32;
  }
}

/**
 * Calcula modificadores taticos cruzados (4 Controles Coletivos + Funcoes + Gramado),
 * implementando o sistema Pedra-Papel-Tesoura suave da engine.
 */
export function computeTacticalModifiers(
  attackerTactics: TacticalSetup,
  defenderTactics: TacticalSetup,
  attackerPlayers: ReadonlyArray<PlayerMatchState>,
  defenderPlayers: ReadonlyArray<PlayerMatchState>,
  pitchCondition: PitchCondition,
): TacticalModifiers {
  const atkPass = getPassingEffects(attackerTactics.estiloPasse, pitchCondition);
  const defLine = getDefensiveLineEffects(defenderTactics.linhaDefensiva);
  const defMark = getMarkingEffects(defenderTactics.intensidadeMarcacao);

  let agressividadeMultiplier = getPostureAttack(attackerTactics.postura) * atkPass.aggressiveness;
  let controleMultiplier = atkPass.control * defLine.attackerControl;
  let pressaoAdversariaMultiplier =
    getPostureDefense(defenderTactics.postura) * defLine.press * defMark.press;
  let qualidadeFinalizacaoMultiplier = 1;
  let counterAttackChanceBonus = atkPass.counterBonus;
  let counterAttackQualityBonus = 0;
  let playChanceOffsetDelta = 0;

  let hasFastDepthAttacker = false;
  for (const p of attackerPlayers) {
    if (p.redCard || p.injured || p.isGoalkeeper) {
      continue;
    }
    switch (p.role) {
      case 'construtor':
        controleMultiplier *= 1.03;
        break;
      case 'alaOfensivo':
        agressividadeMultiplier *= 1.03;
        break;
      case 'boxToBox':
        agressividadeMultiplier *= 1.015;
        controleMultiplier *= 1.015;
        break;
      case 'armador':
        qualidadeFinalizacaoMultiplier *= 1.03;
        controleMultiplier *= 1.02;
        break;
      case 'pivo':
        qualidadeFinalizacaoMultiplier *= 1.035;
        break;
      case 'falso9':
        controleMultiplier *= 1.03;
        agressividadeMultiplier *= 1.02;
        break;
      case 'atacanteProfundidade':
        if (p.attributes.velocidade >= 75) {
          hasFastDepthAttacker = true;
        }
        break;
      default:
        break;
    }
  }

  for (const p of defenderPlayers) {
    if (p.redCard || p.injured || p.isGoalkeeper) {
      continue;
    }
    switch (p.role) {
      case 'rebatedor':
        qualidadeFinalizacaoMultiplier *= 0.985;
        break;
      case 'defensivo':
      case 'volanteMarcador':
        pressaoAdversariaMultiplier *= 1.03;
        break;
      case 'alaOfensivo':
        counterAttackChanceBonus += 0.025;
        break;
      default:
        break;
    }
  }

  // Pedra-Papel-Tesoura: Linha Alta vs Atacante de Profundidade veloz
  if (defenderTactics.linhaDefensiva === 'alta' && hasFastDepthAttacker) {
    counterAttackChanceBonus += 0.16;
    counterAttackQualityBonus += 0.09;
    agressividadeMultiplier *= 1.14;
    qualidadeFinalizacaoMultiplier *= 1.12;
    playChanceOffsetDelta += 14;
  } else if (defenderTactics.linhaDefensiva === 'baixa' && hasFastDepthAttacker) {
    counterAttackChanceBonus = Math.max(0, counterAttackChanceBonus + defLine.counterVulnerability);
    qualidadeFinalizacaoMultiplier *= 0.94;
  }

  return {
    agressividadeMultiplier,
    controleMultiplier,
    pressaoAdversariaMultiplier,
    qualidadeFinalizacaoMultiplier,
    counterAttackChanceBonus: Math.max(0, counterAttackChanceBonus),
    counterAttackQualityBonus,
    defenderFoulMultiplier: defMark.foulMult * getPitchFoulMultiplier(pitchCondition),
    playChanceOffsetDelta,
    controlDisputeMultiplier: atkPass.possessionDispute,
  };
}
