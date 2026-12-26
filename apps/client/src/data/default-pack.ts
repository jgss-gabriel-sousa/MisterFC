import type { DatabasePack, SaveGame } from '@misterfc/world';
import {
  DEFAULT_PACK_ID,
  createSaveFromPack,
  findPackIdByClubId,
  getBuiltInPackIds,
  getDatabasePack,
  listBuiltInPacks,
  type BuiltInPackMeta,
} from './pack-registry.js';

export {
  DEFAULT_PACK_ID,
  createSaveFromPack,
  getBuiltInPackIds,
  getDatabasePack,
  listBuiltInPacks,
  type BuiltInPackMeta,
};

export const DEFAULT_DATABASE_PACK: DatabasePack = getDatabasePack(DEFAULT_PACK_ID);

/**
 * Cria um save inicial a partir do pacote informado (ou localiza automaticamente
 * o pacote dono do `clubId` para manter retrocompatibilidade com testes e chamadas legadas).
 */
export function createInitialSave(
  clubId?: string,
  seed = 20260101,
  packId?: string,
): SaveGame {
  const resolvedPackId =
    packId ??
    (clubId ? (findPackIdByClubId(clubId) ?? DEFAULT_PACK_ID) : DEFAULT_PACK_ID);
  return createSaveFromPack(resolvedPackId, clubId, seed);
}
