import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createSeededRng, simulateMatch } from '@misterfc/engine';
import {
  applyPostMatchDressingRoomFeedback,
  assembleDatabasePack,
  buildFixtureMatchInput,
  closeSeason,
  createSaveGame,
  evaluatePlayerFairValue,
  generateScoutReport,
  recordCompletedMatchResult,
  suggestTrainingFocusFromMatch,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/real-2026');

function loadDefaultSave(seed = 20261101) {
  const readJson = (file: string) =>
    JSON.parse(readFileSync(resolve(dataDir, file), 'utf-8')) as never;
  const pack = assembleDatabasePack({
    manifest: readJson('manifest.json'),
    competitions: readJson('competitions.json'),
    clubs: readJson('clubs.json'),
    stadiums: readJson('stadiums.json'),
    sponsors: readJson('sponsors.json'),
    players: readJson('players.json'),
    managers: readJson('managers.json'),
    rivalries: readJson('rivalries.json'),
  });
  const humanMgr = pack.managers.find((m) => m.clubId === 'club_flamengo') ?? pack.managers[0]!;
  return createSaveGame(pack, {
    saveId: 'save_match_center_test',
    seed,
    startYear: 2026,
    humanManagerIds: [humanMgr.id],
  });
}

describe('Integracao de Telemetria na Gestao (Fase 11)', () => {
  it('agrega xG/notas, respeita teto FIFO em recentMatchReports e limpa no closeSeason', () => {
    const save = loadDefaultSave();
    const flaFixtures = save.season.fixtures.filter(
      (f) => f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo',
    );
    expect(flaFixtures.length).toBeGreaterThan(12);

    for (let i = 0; i < 12; i++) {
      const fix = flaFixtures[i]!;
      const input = buildFixtureMatchInput(save, fix)!;
      const result = simulateMatch({ ...input, config: { ...input.config, mode: 'full' } });
      expect(recordCompletedMatchResult(save, fix.id, result)).toBe(true);
    }

    expect(save.recentMatchReports.length).toBe(10);
    expect(save.recentMatchReports.some((r) => r.fixtureId === flaFixtures[0]!.id)).toBe(false);
    expect(save.recentMatchReports.some((r) => r.fixtureId === flaFixtures[11]!.id)).toBe(true);

    const trackers = Object.values(save.playerSeasonStats).filter((t) => t.clubId === 'club_flamengo');
    expect(trackers.some((t) => (t.xg ?? 0) > 0)).toBe(true);
    expect(trackers.some((t) => t.lastMatchRating !== undefined)).toBe(true);

    // Mensagens nunca devem conter "Fim de Jogo:"
    expect(save.messages.some((m) => m.title.includes('Fim de Jogo:'))).toBe(false);

    closeSeason(save);
    expect(save.recentMatchReports).toEqual([]);
  });

  it('gera sugestao de treino e feedback de vestiario ajustando moral', () => {
    const save = loadDefaultSave(20261102);
    const fix = save.season.fixtures.find(
      (f) => f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo',
    )!;
    const input = buildFixtureMatchInput(save, fix)!;
    const result = simulateMatch({ ...input, config: { ...input.config, mode: 'full' } });

    // Forca cenario de baixa conversao xG para testar sugestao de finalizacao
    if (result.homeTeamId === 'club_flamengo') {
      result.homeGoals = 0;
      result.stats.homeXg = 2.1;
    } else {
      result.awayGoals = 0;
      result.stats.awayXg = 2.1;
    }
    const topStat = result.playerStats.find((s) => s.teamId === 'club_flamengo')!;
    topStat.minutesPlayed = 90;
    topStat.rating = 8.6;
    const lowStat = result.playerStats.filter((s) => s.teamId === 'club_flamengo')[1]!;
    lowStat.minutesPlayed = 90;
    lowStat.rating = 4.9;

    const topPlayer = save.database.players.find((p) => p.id === topStat.playerId)!;
    const lowPlayer = save.database.players.find((p) => p.id === lowStat.playerId)!;
    topPlayer.moral = 70;
    lowPlayer.moral = 70;

    const suggestion = suggestTrainingFocusFromMatch(result, 'club_flamengo');
    expect(suggestion?.focus).toBe('finalizacao');

    const feedback = applyPostMatchDressingRoomFeedback(save, 'club_flamengo', result);
    expect(feedback.praisedCount).toBeGreaterThanOrEqual(1);
    expect(feedback.criticizedCount).toBeGreaterThanOrEqual(1);
    expect(topPlayer.moral).toBeGreaterThan(70);
    expect(lowPlayer.moral).toBeLessThan(70);
    expect(save.messages[0]?.title).toBe('Vestiário & Treino');
  });

  it('enriquece ScoutReport sem vazar hiddenPotential e modula valor justo no mercado', () => {
    const save = loadDefaultSave(20261103);
    const fla = save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    const rival = save.database.players.find((p) => p.clubId !== 'club_flamengo' && !p.isYouth)!;
    rival.hiddenPotential = 99;
    const sellerPlayers = save.database.players.filter((p) => p.clubId === rival.clubId);

    const highTracker = {
      playerId: rival.id,
      clubId: rival.clubId!,
      naturalPosition: rival.position,
      matchesInNaturalPos: 10,
      goals: 9,
      assists: 4,
      ratingSum: 78,
      ratingCount: 10,
      xg: 5.5,
      shots: 24,
      shotsOnTarget: 13,
      keyPasses: 11,
      tackles: 4,
      interceptions: 2,
      goalsPrevented: 0,
    };
    const lowTracker = {
      ...highTracker,
      goals: 1,
      assists: 0,
      ratingSum: 57,
      xg: 4.8,
    };

    const report = generateScoutReport(rival, fla, 5, createSeededRng(77), highTracker);
    expect(report.seasonAverageRating).toBe(7.8);
    expect(report.seasonXg).toBe(5.5);
    expect(report.seasonGoals).toBe(9);
    expect(report.performanceTag).toBe('acimaEsperado');
    expect(JSON.stringify(report)).not.toContain('hiddenPotential');
    expect(report.potentialMaxAbility).toBeLessThan(99);

    const baseVal = evaluatePlayerFairValue(rival, sellerPlayers);
    const highVal = evaluatePlayerFairValue(rival, sellerPlayers, highTracker);
    const lowVal = evaluatePlayerFairValue(rival, sellerPlayers, lowTracker);
    expect(highVal).toBeGreaterThan(baseVal);
    expect(lowVal).toBeLessThan(baseVal);
    expect(highVal / baseVal).toBeLessThanOrEqual(1.13);
    expect(lowVal / baseVal).toBeGreaterThanOrEqual(0.91);
  });
});
