import { describe, expect, it } from 'vitest';
import {
  MatchResultSchema,
  SCHEMA_VERSION,
  createMatchSession,
  simulateMatch,
  type MatchInput,
  type PlayerMatchState,
  type PlayerRole,
} from '../src/index.js';

function makeSquad(clubId: string, rating = 75) {
  const gk: PlayerMatchState = {
    id: `${clubId}_gk`,
    name: 'Goleiro',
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

  const makeLine = (id: string, pos: 'ZAG' | 'MEI' | 'ATA', role: PlayerRole): PlayerMatchState => ({
    id,
    name: id,
    position: pos,
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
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
    makeLine(`${clubId}_d1`, 'ZAG', 'rebatedor'),
    makeLine(`${clubId}_d2`, 'ZAG', 'rebatedor'),
    makeLine(`${clubId}_d3`, 'ZAG', 'rebatedor'),
    makeLine(`${clubId}_d4`, 'ZAG', 'rebatedor'),
    makeLine(`${clubId}_m1`, 'MEI', 'boxToBox'),
    makeLine(`${clubId}_m2`, 'MEI', 'boxToBox'),
    makeLine(`${clubId}_m3`, 'MEI', 'boxToBox'),
    makeLine(`${clubId}_m4`, 'MEI', 'boxToBox'),
    makeLine(`${clubId}_a1`, 'ATA', 'pivo'),
    makeLine(`${clubId}_a2`, 'ATA', 'pivo'),
  ];

  const bench: PlayerMatchState[] = Array.from({ length: 6 }, (_, i) =>
    makeLine(`${clubId}_sub_${i + 1}`, 'ATA', 'atacanteProfundidade'),
  );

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
      roleBySlot: {},
    },
    reputation: 75,
    fanTrust: 70,
  };
}

function makeInput(seed = 55): MatchInput {
  return {
    schemaVersion: SCHEMA_VERSION,
    homeTeam: makeSquad('club_home'),
    awayTeam: makeSquad('club_away'),
    config: {
      seed,
      neutralVenue: false,
      isFinal: false,
      isKnockout: false,
      allowPenalties: false,
      matchWeight: 1,
      stadiumCapacity: 40000,
      pitchCondition: 'muitoBom',
      mode: 'full',
    },
  };
}

describe('MatchSession interativa', () => {
  it('produz resultado identico entre stepMinute() e simulateMatch() para a mesma seed', () => {
    const input = makeInput(123);
    const direct = simulateMatch(input);

    const session = createMatchSession(input);
    const initial = session.getState();
    expect(initial.liveStats.homePossessionPct).toBe(50);
    expect(initial.events).toHaveLength(1);
    expect(initial.events[0]?.type).toBe('inicioPartida');

    while (!session.getState().isFinished) {
      session.stepMinute();
    }
    const midOrEndState = session.getState();
    expect(midOrEndState.events.length).toBeGreaterThanOrEqual(1);
    expect(
      midOrEndState.liveStats.homePossessionPct + midOrEndState.liveStats.awayPossessionPct,
    ).toBeCloseTo(100, 1);

    const stepped = session.finish();

    expect(stepped).toEqual(direct);
  });

  it('permite ate 5 substituicoes, atualiza minutos jogados imediatamente e bloqueia a 6a troca', () => {
    const input = makeInput(77);
    const session = createMatchSession(input);

    for (let m = 0; m < 60; m++) {
      session.stepMinute();
    }

    const ok1 = session.applySubstitution('home', 'club_home_a1', 'club_home_sub_1', 'atacanteProfundidade');
    const ok2 = session.applySubstitution('home', 'club_home_a2', 'club_home_sub_2');
    const ok3 = session.applySubstitution('home', 'club_home_m1', 'club_home_sub_3');
    const ok4 = session.applySubstitution('home', 'club_home_m2', 'club_home_sub_4');
    const ok5 = session.applySubstitution('home', 'club_home_m3', 'club_home_sub_5');
    const rejected6 = session.applySubstitution('home', 'club_home_m4', 'club_home_sub_6');

    expect(ok1 && ok2 && ok3 && ok4 && ok5).toBe(true);
    expect(rejected6).toBe(false);

    session.updateTactics('home', { postura: 'tudoOuNada', linhaDefensiva: 'alta' });
    expect(session.getState().homeTactics.postura).toBe('tudoOuNada');

    const result = session.finish();
    expect(() => MatchResultSchema.parse(result)).not.toThrow();

    const subEvents = result.events.filter((e) => e.type === 'substituicao');
    expect(subEvents).toHaveLength(5);

    const outPlayerStat = result.playerStats.find((s) => s.playerId === 'club_home_a1');
    const inPlayerStat = result.playerStats.find((s) => s.playerId === 'club_home_sub_1');

    expect(outPlayerStat?.minutesPlayed).toBe(60);
    expect(inPlayerStat?.minutesPlayed).toBe(result.durationMinutes - 60);
    expect(inPlayerStat!.endEnergy).toBeGreaterThan(outPlayerStat!.endEnergy);
  });

  it('respeita maxSubstitutions configuravel (ex: 3 substituicoes em eras classicas)', () => {
    const input = makeInput(88);
    input.config.maxSubstitutions = 3;
    const session = createMatchSession(input);

    expect(session.getState().maxSubstitutions).toBe(3);

    for (let m = 0; m < 55; m++) {
      session.stepMinute();
    }

    expect(session.applySubstitution('home', 'club_home_a1', 'club_home_sub_1')).toBe(true);
    expect(session.applySubstitution('home', 'club_home_a2', 'club_home_sub_2')).toBe(true);
    expect(session.applySubstitution('home', 'club_home_m1', 'club_home_sub_3')).toBe(true);
    expect(session.applySubstitution('home', 'club_home_m2', 'club_home_sub_4')).toBe(false);

    const result = session.finish();
    expect(result.events.filter((e) => e.type === 'substituicao')).toHaveLength(3);
  });

  it('persiste memoria de zona, reseta oficialmente no minuto 46 e emite sub-eventos estruturados', () => {
    let kickoffSide: 'home' | 'away' | undefined;
    const seenSubEvents = new Set<string>();
    const validZones = new Set([
      'posseDefensiva',
      'posseIntermediaria',
      'posseOfensiva',
      'bolaParada',
    ]);

    for (let seed = 1; seed <= 40; seed++) {
      const session = createMatchSession(makeInput(seed));
      kickoffSide = session.getState().possessionSide;
      expect(kickoffSide === 'home' || kickoffSide === 'away').toBe(true);
      expect(session.getState().currentZone).toBe('posseIntermediaria');

      for (let m = 1; m <= 45; m++) {
        const st = session.stepMinute();
        expect(validZones.has(st.currentZone ?? '')).toBe(true);
      }

      const minute46 = session.stepMinute();
      const htEvents = minute46.events.filter(
        (e) => e.minute === 46 && e.type === 'inicioSegundoTempo',
      );
      expect(htEvents).toHaveLength(1);
      const expectedRestartSide = kickoffSide === 'home' ? 'away' : 'home';
      const expectedRestartTeamId = expectedRestartSide === 'home' ? 'club_home' : 'club_away';
      expect(htEvents[0]!.teamId).toBe(expectedRestartTeamId);
      expect(htEvents[0]!.stateSequence).toEqual(['posseIntermediaria']);

      const result = session.finish();
      expect(() => MatchResultSchema.parse(result)).not.toThrow();
      for (const ev of result.events) {
        seenSubEvents.add(ev.type);
      }
    }

    expect(seenSubEvents.has('inicioSegundoTempo')).toBe(true);
    expect(seenSubEvents.has('encaixe')).toBe(true);
    expect(seenSubEvents.has('rebote')).toBe(true);
    expect(seenSubEvents.has('sobra')).toBe(true);
    expect(seenSubEvents.has('penalti')).toBe(true);
  });
});
