import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  TransferOfferSchema,
  assembleDatabasePack,
  validateDatabase,
  type DatabasePack,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/default');

function loadDefaultPack(): DatabasePack {
  const read = <T>(name: string): T =>
    JSON.parse(readFileSync(resolve(dataDir, name), 'utf-8')) as T;

  return assembleDatabasePack({
    manifest: read('manifest.json'),
    competitions: read('competitions.json'),
    clubs: read('clubs.json'),
    players: read('players.json'),
    managers: read('managers.json'),
    rivalries: read('rivalries.json'),
  });
}

describe('validador de banco aberto e schemas do mundo', () => {
  it('aprova integralmente o pacote data/default/', () => {
    const pack = loadDefaultPack();
    const result = validateDatabase(pack);

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.invalidClubIds).toEqual([]);
    expect(result.data?.clubs).toHaveLength(20);
    expect(result.data?.players).toHaveLength(320);
  });

  it('rejeita clube com 0 goleiros profissionais', () => {
    const pack = loadDefaultPack();
    const targetClubId = pack.clubs[0]!.id;
    const withoutGk = {
      ...pack,
      players: pack.players.filter((p) => !(p.clubId === targetClubId && p.isGoalkeeper)),
    };

    const result = validateDatabase(withoutGk);
    expect(result.valid).toBe(false);
    expect(result.invalidClubIds).toContain(targetClubId);
    expect(
      result.errors.some(
        (e) => e.code === 'CLUB_INSUFFICIENT_GOALKEEPERS' && e.entityId === targetClubId,
      ),
    ).toBe(true);
  });

  it('rejeita clube com menos de 11 jogadores de linha profissionais', () => {
    const pack = loadDefaultPack();
    const targetClubId = pack.clubs[1]!.id;
    let keptOutfield = 0;

    const filteredPlayers = pack.players.filter((p) => {
      if (p.clubId !== targetClubId || p.isGoalkeeper) {
        return true;
      }
      if (keptOutfield < 10) {
        keptOutfield++;
        return true;
      }
      return false;
    });

    const result = validateDatabase({ ...pack, players: filteredPlayers });
    expect(result.valid).toBe(false);
    expect(result.invalidClubIds).toContain(targetClubId);
    expect(
      result.errors.some(
        (e) => e.code === 'CLUB_INSUFFICIENT_OUTFIELD' && e.entityId === targetClubId,
      ),
    ).toBe(true);
  });

  it('rejeita clubId inexistente, ID duplicado e schemaVersion ausente', () => {
    const pack = loadDefaultPack();

    const missingRefPack = {
      ...pack,
      managers: [
        {
          ...pack.managers[0]!,
          clubId: 'club_inexistente',
        },
        ...pack.managers.slice(1),
      ],
    };
    const missingRefResult = validateDatabase(missingRefPack);
    expect(missingRefResult.valid).toBe(false);
    expect(missingRefResult.errors.some((e) => e.code === 'MISSING_REFERENCE')).toBe(true);

    const duplicateIdPack = {
      ...pack,
      clubs: [pack.clubs[0]!, { ...pack.clubs[1]!, id: pack.clubs[0]!.id }, ...pack.clubs.slice(2)],
    };
    const duplicateResult = validateDatabase(duplicateIdPack);
    expect(duplicateResult.valid).toBe(false);
    expect(duplicateResult.errors.some((e) => e.code === 'DUPLICATE_ID')).toBe(true);

    const { schemaVersion: _omitted, ...badManifest } = pack.manifest;
    const schemaInvalidResult = validateDatabase({
      ...pack,
      manifest: badManifest,
    });
    expect(schemaInvalidResult.valid).toBe(false);
    expect(schemaInvalidResult.errors.some((e) => e.code === 'SCHEMA_INVALID')).toBe(true);
  });

  it('rejeita negociação acima de 2 rodadas (Regra de mercado enxuto)', () => {
    const invalidOffer = TransferOfferSchema.safeParse({
      id: 'offer_01',
      playerId: 'ply_flamengo_01',
      buyerClubId: 'club_palmeiras',
      sellerClubId: 'club_flamengo',
      modality: 'direct',
      round: 3,
      amount: 5000000,
      proposedWage: 120000,
      contractMonths: 24,
      sellOnPercentage: 10,
      status: 'pending',
    });

    expect(invalidOffer.success).toBe(false);
  });
});
