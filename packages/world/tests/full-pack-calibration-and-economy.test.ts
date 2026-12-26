import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, simulateMatch } from '@misterfc/engine';
import {
  assembleDatabasePack,
  buildClubTeamSheet,
  calculatePlayerAbility,
  compressSaveBytes,
  createSaveGame,
  getClubStadium,
  getEffectiveStadiumCapacity,
  simulateFullSeason,
  validateDatabase,
  type Player,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/real-2026');

function readJson<T>(fileName: string): T {
  return JSON.parse(readFileSync(resolve(dataDir, fileName), 'utf-8')) as T;
}

function loadFullPackSave(seed = 20260707) {
  const assembled = assembleDatabasePack({
    manifest: readJson('manifest.json'),
    competitions: readJson('competitions.json'),
    clubs: readJson('clubs.json'),
    stadiums: readJson('stadiums.json'),
    sponsors: readJson('sponsors.json'),
    players: readJson('players.json'),
    managers: readJson('managers.json'),
    rivalries: readJson('rivalries.json'),
  });
  const humanMgr =
    assembled.managers.find((m) => m.clubId === 'club_flamengo') ?? assembled.managers[0]!;
  return createSaveGame(assembled, {
    saveId: 'save_full_pack_calib',
    seed,
    startYear: 2026,
    humanManagerIds: [humanMgr.id],
  });
}

describe('calibracao e economia do pacote completo (data/real-2026)', () => {
  it('mantem paridade entre clubes explicitos e hidratados e simetria em campo neutro', () => {
    const save = loadFullPackSave();
    const rawPlayers = readJson<Player[]>('players.json');
    const explicitClubIds = new Set(rawPlayers.map((p) => p.clubId).filter(Boolean));

    const diffs: number[] = [];
    for (const club of save.database.clubs) {
      if (!explicitClubIds.has(club.id)) continue;
      const peer = save.database.clubs
        .filter((c) => !explicitClubIds.has(c.id) && Math.abs(c.reputation - club.reputation) <= 2)
        .sort(
          (a, b) =>
            Math.abs(a.reputation - club.reputation) - Math.abs(b.reputation - club.reputation),
        )[0];
      if (!peer) continue;

      const avg = (clubId: string) => {
        const pros = save.database.players.filter(
          (p) => p.clubId === clubId && !p.isYouth && p.isStarter,
        );
        return pros.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / Math.max(1, pros.length);
      };
      diffs.push(avg(club.id) - avg(peer.id));
    }

    expect(diffs.length).toBeGreaterThan(0);
    const meanDiff = diffs.reduce((a, b) => a + b, 0) / diffs.length;
    expect(Math.abs(meanDiff)).toBeLessThan(6);

    const balancedClub =
      save.database.clubs.find(
        (c) =>
          c.defaultTactics.postura === 'equilibrado' &&
          c.defaultTactics.linhaDefensiva === 'media' &&
          c.reputation >= 72 &&
          c.reputation <= 78,
      ) ?? save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    const balancedSheet = buildClubTeamSheet(
      balancedClub,
      save.database.players.filter((p) => p.clubId === balancedClub.id),
    );
    let homeWins = 0;
    let awayWins = 0;
    let goals = 0;
    const iterations = 600;
    for (let i = 1; i <= iterations; i++) {
      const res = simulateMatch({
        schemaVersion: SCHEMA_VERSION,
        homeTeam: balancedSheet,
        awayTeam: balancedSheet,
        config: {
          seed: 700_000 + i,
          neutralVenue: true,
          isFinal: false,
          isKnockout: false,
          allowPenalties: false,
          matchWeight: 1.5,
          stadiumCapacity: getEffectiveStadiumCapacity(getClubStadium(save.database, balancedClub)),
          pitchCondition: getClubStadium(save.database, balancedClub).pitchCondition,
          mode: 'fast',
        },
      });
      goals += res.homeGoals + res.awayGoals;
      if (res.homeGoals > res.awayGoals) homeWins++;
      else if (res.awayGoals > res.homeGoals) awayWins++;
    }
    expect(Math.abs(homeWins - awayWins) / iterations).toBeLessThan(0.08);
    expect(goals / iterations).toBeGreaterThanOrEqual(2.1);
    expect(goals / iterations).toBeLessThanOrEqual(2.9);
  });

  it('mantem integridade de divisoes, validade do banco, solvencia e compressao gzip em 10 temporadas', async () => {
    let save = loadFullPackSave();
    const initialDivSizes = new Map(
      save.database.competitions
        .filter((c) => c.type === 'league')
        .map((c) => [c.id, c.clubIds.length]),
    );

    for (let s = 0; s < 10; s++) {
      save = simulateFullSeason(save);
    }

    expect(save.season.year).toBe(2036);
    expect(validateDatabase(save.database).valid).toBe(true);

    // Zero clubes perdidos ou duplicados entre divisoes do mesmo pais
    for (const [compId, expectedSize] of initialDivSizes.entries()) {
      const comp = save.database.competitions.find((c) => c.id === compId)!;
      expect(comp.clubIds).toHaveLength(expectedSize);
      expect(new Set(comp.clubIds).size).toBe(expectedSize);
    }

    const solventCount = save.database.clubs.filter((c) => c.finances.balance > 0).length;
    expect(solventCount).toBeGreaterThanOrEqual(Math.floor(save.database.clubs.length * 0.85));

    // Compressao gzip mantem save de 10 temporadas com 118 clubes compacto (< 1.5 MB)
    const packed = await compressSaveBytes(save);
    expect(packed.compressed).toBe(true);
    expect(packed.bytes.byteLength).toBeLessThan(1_500_000);
  }, 60000);
});
