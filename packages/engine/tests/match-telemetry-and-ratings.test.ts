import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import {
  MatchResultSchema,
  MatchTelemetrySchema,
  SCHEMA_VERSION,
  createMatchSession,
  simulateMatch,
  type MatchInput,
  type PlayerMatchState,
  type PlayerRole,
  type PrimaryPosition,
} from '../src/index.js';

function makeSquad(clubId: string, rating = 75) {
  const gk: PlayerMatchState = {
    id: `${clubId}_gk`,
    name: `Goleiro ${clubId}`,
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

  const makeLine = (
    id: string,
    pos: Exclude<PrimaryPosition, 'GOL'>,
    role: PlayerRole,
    side: 'direito' | 'esquerdo' | 'centro' = 'centro',
  ): PlayerMatchState => ({
    id,
    name: id,
    position: pos,
    secondaryPositions: [],
    preferredFoot: side === 'esquerdo' ? 'esquerdo' : 'direito',
    preferredSide: side,
    assignedPosition: pos,
    assignedSide: side,
    role,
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
      velocidade: rating,
      fisico: rating,
      visaoJogo: rating,
    },
  });

  const starters: PlayerMatchState[] = [
    gk,
    makeLine(`${clubId}_ld`, 'LAT', 'alaOfensivo', 'direito'),
    makeLine(`${clubId}_zd`, 'ZAG', 'rebatedor', 'centro'),
    makeLine(`${clubId}_ze`, 'ZAG', 'construtor', 'centro'),
    makeLine(`${clubId}_le`, 'LAT', 'defensivo', 'esquerdo'),
    makeLine(`${clubId}_md`, 'MEI', 'boxToBox', 'direito'),
    makeLine(`${clubId}_mc1`, 'MEI', 'volanteMarcador', 'centro'),
    makeLine(`${clubId}_mc2`, 'MEI', 'armador', 'centro'),
    makeLine(`${clubId}_me`, 'MEI', 'boxToBox', 'esquerdo'),
    makeLine(`${clubId}_a1`, 'ATA', 'pivo', 'centro'),
    makeLine(`${clubId}_a2`, 'ATA', 'atacanteProfundidade', 'centro'),
  ];

  const bench: PlayerMatchState[] = [
    makeLine(`${clubId}_sub1`, 'ATA', 'atacanteProfundidade', 'centro'),
    makeLine(`${clubId}_sub2`, 'MEI', 'armador', 'centro'),
  ];

  return {
    clubId,
    name: clubId,
    starters,
    bench,
    tactics: {
      formation: '4-4-2',
      postura: 'equilibrado' as const,
      estiloPasse: 'misto' as const,
      linhaDefensiva: 'media' as const,
      intensidadeMarcacao: 'media' as const,
      roleBySlot: { slot_1: 'goleiro' as const },
    },
    reputation: 75,
    fanTrust: 70,
  };
}

function makeInput(seed: number, mode: 'full' | 'fast' = 'full'): MatchInput {
  return {
    schemaVersion: SCHEMA_VERSION,
    homeTeam: makeSquad('club_home'),
    awayTeam: makeSquad('club_away'),
    config: {
      seed,
      neutralVenue: true,
      isFinal: false,
      isKnockout: false,
      allowPenalties: false,
      matchWeight: 1,
      stadiumCapacity: 40000,
      pitchCondition: 'muitoBom',
      mode,
    },
  };
}

describe('Telemetria avancada, mapas e notas por posicao (Fase 11)', () => {
  it('gera telemetria deterministica byte a byte e valida schema estrito', () => {
    const input = makeInput(11001, 'full');
    const a = simulateMatch(input);
    const b = simulateMatch(input);

    expect(a.telemetry).toBeDefined();
    expect(() => MatchResultSchema.parse(a)).not.toThrow();
    expect(() => MatchTelemetrySchema.parse(a.telemetry)).not.toThrow();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));

    const tel = a.telemetry!;
    expect(tel.momentum.length).toBe(a.durationMinutes);
    expect(tel.shots.length).toBe(a.stats.homeShots + a.stats.awayShots);
    expect(tel.passNodes.length).toBeGreaterThanOrEqual(18);
    expect(tel.teamHeatmaps.home.length).toBeGreaterThan(0);
    expect(tel.teamHeatmaps.away.length).toBeGreaterThan(0);
  });

  it('garante invariante de fatiamento temporal: 1T+2T = Total e 6 janelas 15min = Total', () => {
    const result = simulateMatch(makeInput(11002, 'full'));
    const bp = result.telemetry!.byPeriod;

    const windows = ['0_15', '16_30', '31_45', '46_60', '61_75', '76_90'] as const;
    const additiveKeys = [
      'shots',
      'shotsOnTarget',
      'bigChances',
      'shotsInsideBox',
      'possessionMinutes',
      'passesAttempted',
      'passesCompleted',
      'finalThirdPasses',
      'crosses',
      'tackles',
      'interceptions',
      'clearances',
      'groundDuelsWon',
      'groundDuelsTotal',
      'aerialDuelsWon',
      'aerialDuelsTotal',
      'quickRecoveries',
      'difficultSaves',
      'keeperSweeps',
    ] as const;

    for (const side of ['home', 'away'] as const) {
      for (const key of additiveKeys) {
        expect(bp.firstHalf[side][key] + bp.secondHalf[side][key]).toBe(bp.total[side][key]);
        const sumWindows = windows.reduce((acc, wk) => acc + bp[wk][side][key], 0);
        expect(sumWindows).toBe(bp.total[side][key]);
      }

      const sumXg = windows.reduce((acc, wk) => acc + bp[wk][side].xg, 0);
      expect(Math.abs(sumXg - bp.total[side].xg)).toBeLessThan(0.02);
      expect(
        Math.abs(bp.firstHalf[side].xg + bp.secondHalf[side].xg - bp.total[side].xg),
      ).toBeLessThan(0.02);

      // Zonas de acao somam 100 por eixo
      const z = result.telemetry!.zones[side];
      expect(z.defensiveThird + z.middleThird + z.attackingThird).toBe(100);
      expect(z.leftFlank + z.centerLane + z.rightFlank).toBe(100);
    }
  });

  it('atualiza telemetria e notas ao vivo incrementalmente na MatchSession', () => {
    const input = makeInput(11003, 'full');
    input.homeTeam.tactics.intensidadeMarcacao = 'pressaoAlta';
    const session = createMatchSession(input);

    for (let i = 0; i < 45; i++) {
      session.stepMinute();
    }
    const halfState = session.getState();
    expect(halfState.telemetry).toBeDefined();
    expect(halfState.telemetry!.momentum.length).toBe(45);
    expect(halfState.livePlayerRatings).toBeDefined();
    expect(Object.keys(halfState.livePlayerRatings!).length).toBe(22);

    session.applySubstitution('home', 'club_home_a2', 'club_home_sub1');
    for (let i = 0; i < 55; i++) {
      if (session.getState().isFinished) break;
      session.stepMinute();
    }

    const done = session.finish();
    expect(done.telemetry).toBeDefined();
    expect(done.telemetry!.momentum.length).toBe(done.durationMinutes);
    expect(done.telemetry!.triggers.length).toBeGreaterThanOrEqual(1);
    const hasFatigueOrCardTrigger = done.telemetry!.triggers.some(
      (t) =>
        t.kind === 'fadigaCritica' ||
        t.kind === 'riscoExpulsao' ||
        t.kind === 'quedaXg' ||
        t.kind === 'pressaoAdversaria' ||
        t.kind === 'substituicaoImpacto',
    );
    expect(hasFatigueOrCardTrigger).toBe(true);
  });

  it('omite telemetry em mode fast e mantem benchmark de 500 jogos abaixo de 500ms', () => {
    const baseFast = makeInput(11004, 'fast');
    const sampleFast = simulateMatch(baseFast);
    expect(sampleFast.telemetry).toBeUndefined();
    expect(sampleFast.playerStats).toEqual([]);

    for (let i = 1; i <= 10; i++) {
      simulateMatch({ ...baseFast, config: { ...baseFast.config, seed: 5000 + i } });
    }

    const start = performance.now();
    for (let i = 1; i <= 500; i++) {
      simulateMatch({ ...baseFast, config: { ...baseFast.config, seed: 6000 + i } });
    }
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(500);
  });

  it('calibra notas por posicao em 300 jogos equilibrados sem vies sistemico', () => {
    const sums: Record<PrimaryPosition, number> = { GOL: 0, ZAG: 0, LAT: 0, MEI: 0, ATA: 0 };
    const counts: Record<PrimaryPosition, number> = { GOL: 0, ZAG: 0, LAT: 0, MEI: 0, ATA: 0 };

    const baseHome = makeSquad('club_home', 75);
    const baseAway = makeSquad('club_away', 75);
    const posById = new Map<string, PrimaryPosition>();
    for (const p of [...baseHome.starters, ...baseAway.starters]) {
      posById.set(p.id, p.position);
    }

    for (let seed = 1; seed <= 300; seed++) {
      const res = simulateMatch({
        schemaVersion: SCHEMA_VERSION,
        homeTeam: baseHome,
        awayTeam: baseAway,
        config: {
          seed: 70_000 + seed,
          neutralVenue: true,
          isFinal: false,
          isKnockout: false,
          allowPenalties: false,
          matchWeight: 1,
          stadiumCapacity: 40000,
          pitchCondition: 'muitoBom',
          mode: 'full',
        },
      });
      for (const ps of res.playerStats) {
        const pos = posById.get(ps.playerId);
        if (!pos) continue;
        sums[pos] += ps.rating;
        counts[pos]++;
      }
    }

    const avgs = (['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'] as const).map((pos) => ({
      pos,
      avg: sums[pos] / counts[pos],
    }));

    for (const entry of avgs) {
      expect(entry.avg, `Média de ${entry.pos} fora da faixa: ${entry.avg.toFixed(2)}`).toBeGreaterThanOrEqual(6.2);
      expect(entry.avg, `Média de ${entry.pos} fora da faixa: ${entry.avg.toFixed(2)}`).toBeLessThanOrEqual(7.0);
    }

    const maxAvg = Math.max(...avgs.map((a) => a.avg));
    const minAvg = Math.min(...avgs.map((a) => a.avg));
    expect(
      maxAvg - minAvg,
      `Spread excessivo entre posições: ${JSON.stringify(avgs.map((a) => `${a.pos}=${a.avg.toFixed(2)}`))}`,
    ).toBeLessThanOrEqual(0.45);
  });
});
