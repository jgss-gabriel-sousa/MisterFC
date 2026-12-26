/// <reference types="vite/client" />
import {
  assembleDatabasePack,
  createSaveGame,
  validateDatabase,
  type Club,
  type CompetitionRule,
  type DatabaseManifest,
  type DatabasePack,
  type Manager,
  type Player,
  type Rivalry,
  type SaveGame,
  type SponsorCatalogEntry,
  type Stadium,
} from '@misterfc/world';

export const DEFAULT_PACK_ID = 'base' as const;

export interface BuiltInPackMeta {
  packId: string;
  folderName: string;
  packName: string;
  description?: string;
  isOfficialBase: boolean;
  startYear: number;
  badgeFormat: 'svg' | 'png' | 'auto';
  clubCount: number;
  competitionCount: number;
  hasRealPlayers: boolean;
  pointsPerWin: 2 | 3;
  maxSubstitutions: 3 | 5;
  awayGoalsRule: boolean;
  worldCupTeams: 16 | 24 | 32 | 48;
}

const rawJsonModules = import.meta.glob<unknown>('../../../../data/*/*.json', {
  eager: true,
  import: 'default',
});

const packFilesByFolder = new Map<string, Map<string, unknown>>();
for (const [fullPath, content] of Object.entries(rawJsonModules)) {
  const normalized = fullPath.replace(/\\/g, '/');
  const match = normalized.match(/\/data\/([^/]+)\/([^/]+\.json)$/);
  if (!match) continue;
  const [, folderName, fileName] = match;
  if (!folderName || !fileName) continue;
  let files = packFilesByFolder.get(folderName);
  if (!files) {
    files = new Map<string, unknown>();
    packFilesByFolder.set(folderName, files);
  }
  files.set(fileName, content);
}

const packsById = new Map<string, DatabasePack>();
const folderByPackId = new Map<string, string>();
const packMetaById = new Map<string, BuiltInPackMeta>();

for (const [folderName, files] of Array.from(packFilesByFolder.entries()).sort(([a], [b]) =>
  a.localeCompare(b),
)) {
  const manifest = files.get('manifest.json') as DatabaseManifest | undefined;
  const competitions = files.get('competitions.json') as CompetitionRule[] | undefined;
  const clubs = files.get('clubs.json') as Club[] | undefined;
  const stadiums = files.get('stadiums.json') as Stadium[] | undefined;
  const managers = files.get('managers.json') as Manager[] | undefined;
  if (!manifest || !competitions || !clubs || !stadiums || !managers) {
    continue;
  }

  const assembled = assembleDatabasePack({
    manifest,
    competitions,
    clubs,
    stadiums,
    sponsors: (files.get('sponsors.json') as SponsorCatalogEntry[] | undefined) ?? [],
    players: (files.get('players.json') as Player[] | undefined) ?? [],
    managers,
    rivalries: (files.get('rivalries.json') as Rivalry[] | undefined) ?? [],
  });

  const validation = validateDatabase(assembled);
  if (!validation.valid || !validation.data) {
    const firstMsg = validation.errors[0]?.message ?? `Pacote inválido em data/${folderName}.`;
    throw new Error(`Falha ao validar pacote 'data/${folderName}': ${firstMsg}`);
  }

  const pack = validation.data;
  const packId = pack.manifest.packId;
  packsById.set(packId, pack);
  folderByPackId.set(packId, folderName);
  packMetaById.set(packId, {
    packId,
    folderName,
    packName: pack.manifest.packName,
    description: pack.manifest.description,
    isOfficialBase: pack.manifest.isOfficialBase,
    startYear: pack.manifest.startYear,
    badgeFormat: pack.manifest.badgeFormat,
    clubCount: pack.clubs.length,
    competitionCount: pack.competitions.length,
    hasRealPlayers: pack.players.length > 0,
    pointsPerWin: pack.manifest.eraRules.pointsSystem.win,
    maxSubstitutions: pack.manifest.eraRules.maxSubstitutions,
    awayGoalsRule: pack.manifest.eraRules.awayGoalsRule,
    worldCupTeams: pack.manifest.eraRules.nationalTeams.worldCupTeams,
  });
}

function sortPackMetas(metas: BuiltInPackMeta[]): BuiltInPackMeta[] {
  return [...metas].sort((a, b) => {
    if (a.isOfficialBase !== b.isOfficialBase) return a.isOfficialBase ? -1 : 1;
    if (a.packId === 'real_2026') return -1;
    if (b.packId === 'real_2026') return 1;
    return a.packName.localeCompare(b.packName);
  });
}

export function listBuiltInPacks(): BuiltInPackMeta[] {
  return sortPackMetas(Array.from(packMetaById.values()));
}

export function getBuiltInPackIds(): string[] {
  return listBuiltInPacks().map((m) => m.packId);
}

export function getPackFolderByPackId(packId: string | undefined): string | null {
  if (!packId) return null;
  return folderByPackId.get(packId) ?? null;
}

export function getDatabasePack(packId: string = DEFAULT_PACK_ID): DatabasePack {
  const found =
    packsById.get(packId) ??
    packsById.get(DEFAULT_PACK_ID) ??
    packsById.values().next().value;
  if (!found) {
    throw new Error(`Nenhum pacote de dados válido encontrado (solicitado: '${packId}').`);
  }
  return found;
}

export function findPackIdByClubId(clubId: string): string | null {
  for (const [packId, pack] of packsById.entries()) {
    if (pack.clubs.some((c) => c.id === clubId)) {
      return packId;
    }
  }
  return null;
}

export function createSaveFromPack(
  packId: string,
  clubId?: string,
  seed = 20260101,
): SaveGame {
  const pack = structuredClone(getDatabasePack(packId));
  const targetClub =
    (clubId ? pack.clubs.find((c) => c.id === clubId) : undefined) ?? pack.clubs[0]!;

  let humanMgr = pack.managers.find((m) => m.clubId === targetClub.id);
  for (const mgr of pack.managers) {
    mgr.isHuman = false;
  }

  if (!humanMgr) {
    humanMgr = {
      id: `mgr_human_${targetClub.id}`,
      name: 'Você (Treinador)',
      nationality: targetClub.countryId,
      age: 36,
      isHuman: true,
      clubId: targetClub.id,
      nationalTeamId: null,
      rankingPoints: 50,
      titlesCount: 0,
      isFormerPlayer: false,
      careerHistory: [],
      matchesAtCurrentClub: 0,
      unemployedWeeks: 0,
      boardWarningActive: false,
    };
    pack.managers.push(humanMgr);
  } else {
    humanMgr.isHuman = true;
  }

  return createSaveGame(pack, {
    saveId: `save_${targetClub.id}`,
    seed,
    startYear: pack.manifest.startYear,
    humanManagerIds: [humanMgr.id],
  });
}
