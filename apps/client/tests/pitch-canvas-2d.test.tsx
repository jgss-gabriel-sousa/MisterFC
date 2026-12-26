import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MatchResultSchema, simulateMatch } from '@misterfc/engine';
import { buildFixtureMatchInput, getClubFixtureForWeek } from '@misterfc/world';
import { PitchCanvas2D } from '../src/components/PitchCanvas2D.js';
import {
  buildPitchTimeline,
  interpolatePitchFrame,
} from '../src/components/pitch-interpolator.js';
import { createInitialSave } from '../src/data/default-pack.js';

afterEach(() => {
  cleanup();
});

function createRecordedFixtureResult() {
  const save = createInitialSave('club_flamengo', 20260707);
  const fixture = getClubFixtureForWeek(save, 'club_flamengo', 1)!;
  const input = buildFixtureMatchInput(save, fixture)!;
  const simulated = simulateMatch(input);
  const serialized = JSON.stringify(simulated);
  return MatchResultSchema.parse(JSON.parse(serialized));
}

describe('PitchCanvas2D desacoplado e replay deterministico', () => {
  it('reproduz a mesma sequencia visual para o mesmo MatchResult JSON', () => {
    const result = createRecordedFixtureResult();

    const tlA = buildPitchTimeline(result.events, result.homeTeamId, 'full');
    const tlB = buildPitchTimeline(result.events, result.homeTeamId, 'full');
    expect(tlA).toEqual(tlB);
    expect(tlA.length).toBeGreaterThan(0);

    const midCursor = tlA.length > 2 ? 1.5 : 0;
    const frameA = interpolatePitchFrame(tlA, midCursor);
    const frameB = interpolatePitchFrame(tlB, midCursor);
    expect(frameA).toEqual(frameB);
    expect(frameA.homeDots).toHaveLength(11);
    expect(frameA.awayDots).toHaveLength(11);

    const view1 = render(
      <PitchCanvas2D
        events={result.events}
        homeTeamId={result.homeTeamId}
        homeName="Mandante"
        awayName="Visitante"
        homeColor="#cc0000"
        homeSecondaryColor="#111111"
        awayColor="#0044cc"
        awaySecondaryColor="#ffffff"
        playbackSpeed={3}
        mode="highlights"
        isPaused
      />,
    );
    const canvasEl1 = screen.getByTestId('pitch-canvas-2d');
    const snapshot1 = {
      mode: canvasEl1.getAttribute('data-mode'),
      frames: canvasEl1.getAttribute('data-frame-count'),
      ballX: canvasEl1.getAttribute('data-ball-x'),
      ballY: canvasEl1.getAttribute('data-ball-y'),
    };
    view1.unmount();

    render(
      <PitchCanvas2D
        events={result.events}
        homeTeamId={result.homeTeamId}
        homeName="Mandante"
        awayName="Visitante"
        homeColor="#cc0000"
        homeSecondaryColor="#111111"
        awayColor="#0044cc"
        awaySecondaryColor="#ffffff"
        playbackSpeed={3}
        mode="highlights"
        isPaused
      />,
    );
    const canvasEl2 = screen.getByTestId('pitch-canvas-2d');
    expect({
      mode: canvasEl2.getAttribute('data-mode'),
      frames: canvasEl2.getAttribute('data-frame-count'),
      ballX: canvasEl2.getAttribute('data-ball-x'),
      ballY: canvasEl2.getAttribute('data-ball-y'),
    }).toEqual(snapshot1);
  });

  it('alterna instantaneamente para modo scoreboard mantendo placar e narracao', () => {
    const result = createRecordedFixtureResult();
    render(
      <PitchCanvas2D
        events={result.events}
        homeTeamId={result.homeTeamId}
        homeName="Fla"
        awayName="Pal"
        homeColor="#cc0000"
        homeSecondaryColor="#111111"
        awayColor="#007700"
        awaySecondaryColor="#ffffff"
        playbackSpeed={1}
        mode="scoreboard"
        isPaused={false}
        homeScore={result.homeGoals}
        awayScore={result.awayGoals}
      />,
    );

    const el = screen.getByTestId('pitch-canvas-2d');
    expect(el).toHaveAttribute('data-mode', 'scoreboard');
    expect(el.textContent).toContain(`${result.homeGoals} × ${result.awayGoals}`);
  });

  it('nao contem nenhuma logica de probabilidade nem importa engine de simulacao', () => {
    const canvasSrc = readFileSync(
      resolve(process.cwd(), 'src/components/PitchCanvas2D.tsx'),
      'utf8',
    );
    const interpSrc = readFileSync(
      resolve(process.cwd(), 'src/components/pitch-interpolator.ts'),
      'utf8',
    );

    for (const src of [canvasSrc, interpSrc]) {
      expect(src).not.toContain('Math.random');
      expect(src).not.toContain('simulateMatch');
      expect(src).not.toContain('createMatchSession');
      expect(src).not.toContain('createSeededRng');
    }
  });

  it('mapeia de forma deterministica os novos sub-eventos da Markov v3', () => {
    const baseEvent = {
      minute: 46,
      teamId: 'club_home',
      opponentTeamId: 'club_away',
      homeScore: 1,
      awayScore: 0,
    };
    const events = [
      { ...baseEvent, type: 'inicioSegundoTempo' as const, stateSequence: [] },
      { ...baseEvent, minute: 52, type: 'sobra' as const, stateSequence: [] },
      { ...baseEvent, minute: 60, type: 'penalti' as const, stateSequence: [] },
      { ...baseEvent, minute: 61, type: 'rebote' as const, stateSequence: [] },
      {
        ...baseEvent,
        minute: 62,
        type: 'encaixe' as const,
        teamId: 'club_away',
        opponentTeamId: 'club_home',
        stateSequence: [],
      },
    ];

    const fullTl = buildPitchTimeline(events, 'club_home', 'full');
    expect(fullTl.map((k) => k.state)).toEqual([
      'posseIntermediaria',
      'posseOfensiva',
      'penalti',
      'finalizacao',
      'posseDefensiva',
    ]);

    const highlightsTl = buildPitchTimeline(events, 'club_home', 'highlights');
    expect(highlightsTl.map((k) => k.event.type)).toEqual([
      'inicioSegundoTempo',
      'penalti',
      'rebote',
    ]);
  });
});
