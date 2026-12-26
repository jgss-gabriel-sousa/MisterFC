import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  SAVE_SCHEMA_VERSION,
  assembleDatabasePack,
  compressSaveBytes,
  createSaveGame,
  decompressSaveBytes,
  deserializeSaveJson,
  migrateAndValidateSaveGame,
  runSaveMigrationPipeline,
  serializeSaveCompact,
  type SaveMigrationStep,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/real-2026');

function loadDefaultSave() {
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
    saveId: 'save_migration_test',
    seed: 20260701,
    startYear: 2026,
    humanManagerIds: [humanMgr.id],
  });
}

describe('migracoes de SaveGame e serializacao compacta', () => {
  it('migra save legado v1.0.0 para v1.1.0 preservando dados sem mutar entrada', () => {
    const currentSave = loadDefaultSave();
    const legacyRaw: Record<string, unknown> = structuredClone(currentSave);
    legacyRaw.schemaVersion = '1.0.0';
    delete legacyRaw.messages;
    delete legacyRaw.customLineups;
    delete legacyRaw.updatedAtIso;

    const result = migrateAndValidateSaveGame(legacyRaw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(legacyRaw.schemaVersion).toBe('1.0.0');
    expect(result.migratedFrom).toBe('1.0.0');
    expect(result.data.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(result.data.messages).toEqual([]);
    expect(result.data.customLineups).toEqual({});
    expect(result.data.updatedAtIso).toBe(currentSave.createdAtIso);
    expect(result.data.database.clubs.length).toBe(currentSave.database.clubs.length);
    expect(result.data.season.fixtures.length).toBe(currentSave.season.fixtures.length);
    expect(result.data.clubVacancyWeeks).toEqual({});
    expect(result.data.database.managers[0]?.careerHistory).toBeDefined();
    expect(result.data.database.managers[0]?.matchesAtCurrentClub).toBe(0);
    expect(result.data.database.managers[0]?.unemployedWeeks).toBe(0);
  });

  it('migra save v1.1.0 para v1.2.0 preenchendo carreira de tecnicos, vagas e ofertas', () => {
    const currentSave = loadDefaultSave();
    const v110Raw: Record<string, unknown> = structuredClone(currentSave);
    v110Raw.schemaVersion = '1.1.0';
    delete v110Raw.clubVacancyWeeks;
    v110Raw.jobOffers = [
      {
        id: 'job_legacy_1',
        clubId: currentSave.database.clubs[0]!.id,
        managerId: currentSave.humanManagerIds[0]!,
        offeredClubReputation: 80,
      },
    ];
    const dbRaw = v110Raw.database as { managers: Array<Record<string, unknown>> };
    for (const mgr of dbRaw.managers) {
      delete mgr.careerHistory;
      delete mgr.matchesAtCurrentClub;
      delete mgr.unemployedWeeks;
      delete mgr.boardWarningActive;
    }

    const result = migrateAndValidateSaveGame(v110Raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.migratedFrom).toBe('1.1.0');
    expect(result.data.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(result.data.clubVacancyWeeks).toEqual({});
    expect(result.data.jobOffers[0]?.kind).toBe('fimTemporada');
    expect(result.data.jobOffers[0]?.expiresWeek).toBe(52);
    expect(result.data.database.managers[0]?.careerHistory).toEqual([]);
    expect(result.data.database.managers[0]?.matchesAtCurrentClub).toBe(0);
    expect(result.data.database.managers[0]?.unemployedWeeks).toBe(0);
    expect(result.data.database.managers[0]?.boardWarningActive).toBe(false);
  });

  it('migra save v1.3.0 para v1.4.0 adicionando recentMatchReports e telemetria agregada', () => {
    const currentSave = loadDefaultSave();
    const v130Raw: Record<string, unknown> = structuredClone(currentSave);
    v130Raw.schemaVersion = '1.3.0';
    delete v130Raw.recentMatchReports;
    v130Raw.playerSeasonStats = {
      ply_legacy_1: {
        playerId: 'ply_legacy_1',
        clubId: currentSave.database.clubs[0]!.id,
        naturalPosition: 'ATA',
        matchesInNaturalPos: 4,
        goals: 3,
        assists: 1,
        ratingSum: 29.2,
        ratingCount: 4,
      },
    };

    const result = migrateAndValidateSaveGame(v130Raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.migratedFrom).toBe('1.3.0');
    expect(result.data.schemaVersion).toBe('1.5.0');
    expect(result.data.recentMatchReports).toEqual([]);
    expect(result.data.playerSeasonStats.ply_legacy_1?.xg).toBe(0);
    expect(result.data.playerSeasonStats.ply_legacy_1?.shots).toBe(0);
    expect(result.data.playerSeasonStats.ply_legacy_1?.goalsPrevented).toBe(0);
    expect(result.data.season.stagePipelines).toEqual({});
    expect(result.data.clubPromedioHistory).toEqual({});
  });

  it('migra save v1.4.0 para v1.5.0 preenchendo stagePipelines, promedio e defaults de eraRules', () => {
    const currentSave = loadDefaultSave();
    const v140Raw = structuredClone(currentSave) as unknown as Record<string, unknown>;
    v140Raw.schemaVersion = '1.4.0';
    delete v140Raw.clubPromedioHistory;
    if (typeof v140Raw.season === 'object' && v140Raw.season !== null) {
      delete (v140Raw.season as Record<string, unknown>).stagePipelines;
    }
    if (typeof v140Raw.database === 'object' && v140Raw.database !== null) {
      const manifest = (v140Raw.database as Record<string, unknown>).manifest as Record<
        string,
        unknown
      >;
      delete manifest.eraRules;
      delete manifest.startYear;
      delete manifest.isOfficialBase;
      delete manifest.badgeFormat;
    }

    const result = migrateAndValidateSaveGame(v140Raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.migratedFrom).toBe('1.4.0');
    expect(result.data.schemaVersion).toBe('1.5.0');
    expect(result.data.season.stagePipelines).toEqual({});
    expect(result.data.clubPromedioHistory).toEqual({});
    expect(result.data.database.manifest.startYear).toBe(2026);
    expect(result.data.database.manifest.eraRules.pointsSystem.win).toBe(3);
    expect(result.data.database.manifest.eraRules.nationalTeams.worldCupTeams).toBe(48);
  });

  it('suporta pipeline multi-etapa e rejeita versao desconhecida, ciclo ou payload corrompido', () => {
    const steps: SaveMigrationStep[] = [
      {
        fromVersion: '0.9.0',
        toVersion: '1.0.0',
        migrate: (raw) => ({ ...raw, schemaVersion: '1.0.0', migratedStepA: true }),
      },
      {
        fromVersion: '1.0.0',
        toVersion: '1.1.0',
        migrate: (raw) => ({ ...raw, schemaVersion: '1.1.0', migratedStepB: true }),
      },
    ];

    const multi = runSaveMigrationPipeline({ schemaVersion: '0.9.0' }, steps, '1.1.0');
    expect(multi.ok).toBe(true);
    if (multi.ok) {
      expect(multi.migratedFrom).toBe('0.9.0');
      expect(multi.data.migratedStepA).toBe(true);
      expect(multi.data.migratedStepB).toBe(true);
    }

    const future = runSaveMigrationPipeline({ schemaVersion: '9.9.0' }, steps, '1.1.0');
    expect(future.ok).toBe(false);

    const cyclicSteps: SaveMigrationStep[] = [
      { fromVersion: '0.1.0', toVersion: '0.2.0', migrate: (r) => ({ ...r, schemaVersion: '0.2.0' }) },
      { fromVersion: '0.2.0', toVersion: '0.1.0', migrate: (r) => ({ ...r, schemaVersion: '0.1.0' }) },
    ];
    expect(runSaveMigrationPipeline({ schemaVersion: '0.1.0' }, cyclicSteps, '1.1.0').ok).toBe(false);

    expect(deserializeSaveJson('{not valid json').ok).toBe(false);
    expect(migrateAndValidateSaveGame({ schemaVersion: '1.1.0', saveId: 'broken' }).ok).toBe(false);
  });

  it('comprime e descomprime SaveGame via gzip reduzindo significativamente o tamanho', async () => {
    const save = loadDefaultSave();
    save.messages.push({
      id: 'msg_1',
      year: 2026,
      week: 1,
      title: 'Boas-vindas',
      body: 'Teste de persistencia de mensagens.',
      category: 'diretoria',
      read: true,
      actionScreen: 'hub',
      actionLabel: 'Painel',
    });

    const rawJson = serializeSaveCompact(save);
    const rawBytesLength = new TextEncoder().encode(rawJson).byteLength;

    const packed = await compressSaveBytes(save);
    expect(packed.compressed).toBe(true);
    expect(packed.bytes.byteLength).toBeLessThan(rawBytesLength * 0.4);

    const unpacked = await decompressSaveBytes(packed.bytes);
    expect(unpacked.ok).toBe(true);
    if (!unpacked.ok) return;

    expect(unpacked.data.saveId).toBe(save.saveId);
    expect(unpacked.data.messages).toEqual(save.messages);
    expect(unpacked.data.database.clubs.length).toBe(save.database.clubs.length);
  });
});
