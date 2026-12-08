import { describe, expect, it } from 'vitest';
import {
  computeEffectiveTeamRatings,
  computeImprovisationFactor,
  computePlayerEffectiveness,
  computeTacticalModifiers,
  drainTeamEnergyInPlace,
  type MatchConfig,
  type PlayerMatchState,
  type TacticalSetup,
} from '../src/index.js';

function makeOutfield(overrides?: Partial<Extract<PlayerMatchState, { isGoalkeeper: false }>>): Extract<PlayerMatchState, { isGoalkeeper: false }> {
  return {
    id: 'ply_1',
    name: 'Atleta Teste',
    position: 'MEI',
    secondaryPositions: ['ATA'],
    preferredFoot: 'direito',
    preferredSide: 'direito',
    role: 'armador',
    traits: ['racudo'],
    energy: 100,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: false,
    attributes: {
      finalizacao: 75,
      passe: 75,
      drible: 75,
      defesa: 75,
      velocidade: 75,
      fisico: 75,
      visaoJogo: 75,
    },
    ...overrides,
  };
}

const BASE_CONFIG: MatchConfig = {
  seed: 1,
  neutralVenue: true,
  isFinal: false,
  isKnockout: false,
  allowPenalties: false,
  matchWeight: 1,
  stadiumCapacity: 40000,
  pitchCondition: 'muitoBom',
  mode: 'full',
};

const BASE_TACTICS: TacticalSetup = {
  formation: '4-3-3',
  postura: 'equilibrado',
  estiloPasse: 'misto',
  linhaDefensiva: 'media',
  intensidadeMarcacao: 'media',
  roleBySlot: {},
};

describe('efetividade individual, improvisacao, fadiga e tatica', () => {
  it('penaliza improvisacao de posicao muito mais que improvisacao de lado e ignora lado em posicoes centrais', () => {
    const natural = makeOutfield({ assignedPosition: 'MEI', assignedSide: 'direito' });
    const wrongSide = makeOutfield({ assignedPosition: 'MEI', assignedSide: 'esquerdo' });
    const secondaryPos = makeOutfield({ assignedPosition: 'ATA', assignedSide: 'direito' });
    const fullImprovised = makeOutfield({ assignedPosition: 'ZAG', assignedSide: 'direito' });
    const centralNoSidePenalty = makeOutfield({
      preferredSide: 'centro',
      assignedPosition: 'MEI',
      assignedSide: 'esquerdo',
    });

    expect(computeImprovisationFactor(natural)).toBe(1);
    expect(computeImprovisationFactor(centralNoSidePenalty)).toBe(1);
    expect(computeImprovisationFactor(wrongSide)).toBeGreaterThan(
      computeImprovisationFactor(fullImprovised),
    );
    expect(computeImprovisationFactor(secondaryPos)).toBeGreaterThan(
      computeImprovisationFactor(fullImprovised),
    );
  });

  it('aplica bonus decisivo em mata-mata e estabilizacao de moral com lider', () => {
    const decisivePlayer = makeOutfield({ traits: ['decisivo'], moral: 40 });
    const normalEff = computePlayerEffectiveness(decisivePlayer, BASE_CONFIG, false, 1);
    const knockoutEff = computePlayerEffectiveness(
      decisivePlayer,
      { ...BASE_CONFIG, isKnockout: true },
      true,
      1,
    );

    expect(knockoutEff).toBeGreaterThan(normalEff);
  });

  it('drena mais energia em pressaoAlta apos minuto 65 e protege traco racudo', () => {
    const normalLowPhys = [makeOutfield({ id: 'p_low', traits: ['lider'], attributes: { finalizacao: 75, passe: 75, drible: 75, defesa: 75, velocidade: 75, fisico: 55, visaoJogo: 75 } })];
    const normalHighPhys = [makeOutfield({ id: 'p_high', traits: ['lider'], attributes: { finalizacao: 75, passe: 75, drible: 75, defesa: 75, velocidade: 75, fisico: 85, visaoJogo: 75 } })];
    const racudoLowPhys = [makeOutfield({ id: 'p_rac', traits: ['racudo'], attributes: { finalizacao: 75, passe: 75, drible: 75, defesa: 75, velocidade: 75, fisico: 55, visaoJogo: 75 } })];

    for (let m = 1; m <= 90; m++) {
      drainTeamEnergyInPlace(normalLowPhys, 'pressaoAlta', m);
      drainTeamEnergyInPlace(normalHighPhys, 'pressaoAlta', m);
      drainTeamEnergyInPlace(racudoLowPhys, 'pressaoAlta', m);
    }

    expect(normalHighPhys[0]!.energy).toBeGreaterThan(normalLowPhys[0]!.energy);
    expect(racudoLowPhys[0]!.energy).toBeGreaterThan(normalLowPhys[0]!.energy);
  });

  it('reflete Pedra-Papel-Tesoura entre Linha Alta e Atacante de Profundidade e efeito do gramado pessimo', () => {
    const fastStriker = makeOutfield({
      id: 'atk_fast',
      position: 'ATA',
      role: 'atacanteProfundidade',
      attributes: {
        finalizacao: 80,
        passe: 72,
        drible: 78,
        defesa: 40,
        velocidade: 90,
        fisico: 75,
        visaoJogo: 74,
      },
    });
    const defender = makeOutfield({ id: 'def_1', position: 'ZAG', role: 'rebatedor' });

    const vsHighLine = computeTacticalModifiers(
      BASE_TACTICS,
      { ...BASE_TACTICS, linhaDefensiva: 'alta', intensidadeMarcacao: 'pressaoAlta' },
      [fastStriker],
      [defender],
      'excelente',
    );
    const vsLowLine = computeTacticalModifiers(
      BASE_TACTICS,
      { ...BASE_TACTICS, linhaDefensiva: 'baixa', intensidadeMarcacao: 'baixa' },
      [fastStriker],
      [defender],
      'excelente',
    );

    expect(vsHighLine.counterAttackChanceBonus).toBeGreaterThan(vsLowLine.counterAttackChanceBonus);
    expect(vsHighLine.qualidadeFinalizacaoMultiplier).toBeGreaterThan(
      vsLowLine.qualidadeFinalizacaoMultiplier,
    );
    expect(vsHighLine.defenderFoulMultiplier).toBeGreaterThan(vsLowLine.defenderFoulMultiplier);

    const shortPassGoodPitch = computeTacticalModifiers(
      { ...BASE_TACTICS, estiloPasse: 'curto' },
      BASE_TACTICS,
      [fastStriker],
      [defender],
      'excelente',
    );
    const shortPassBadPitch = computeTacticalModifiers(
      { ...BASE_TACTICS, estiloPasse: 'curto' },
      BASE_TACTICS,
      [fastStriker],
      [defender],
      'pessimo',
    );

    expect(shortPassBadPitch.controleMultiplier).toBeLessThan(
      shortPassGoodPitch.controleMultiplier,
    );
    expect(shortPassBadPitch.defenderFoulMultiplier).toBeGreaterThan(
      shortPassGoodPitch.defenderFoulMultiplier,
    );
  });

  it('aplica penalidade numerica real quando ha jogador expulso', () => {
    const fullSquad = Array.from({ length: 11 }, (_, idx) =>
      makeOutfield({ id: `p_${idx}`, position: idx < 4 ? 'ZAG' : idx < 8 ? 'MEI' : 'ATA' }),
    );
    const tenMenSquad = fullSquad.map((p, idx) => (idx === 5 ? { ...p, redCard: true } : p));

    const ratings11 = computeEffectiveTeamRatings(fullSquad, BASE_CONFIG);
    const ratings10 = computeEffectiveTeamRatings(tenMenSquad, BASE_CONFIG);

    expect(ratings10.attack).toBeLessThan(ratings11.attack);
    expect(ratings10.midfield).toBeLessThan(ratings11.midfield);
    expect(ratings10.defense).toBeLessThan(ratings11.defense);
  });
});
