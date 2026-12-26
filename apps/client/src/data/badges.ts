/// <reference types="vite/client" />
import type { Club } from '@misterfc/world';
import { getPackFolderByPackId } from './pack-registry.js';

const badgeModules = import.meta.glob<string>('../../../../data/*/escudos/*.{svg,png}', {
  eager: true,
  import: 'default',
});

const badgesByFolder = new Map<string, Map<string, string>>();
for (const [fullPath, url] of Object.entries(badgeModules)) {
  if (typeof url !== 'string') continue;
  const normalized = fullPath.replace(/\\/g, '/');
  const match = normalized.match(/\/data\/([^/]+)\/escudos\/([^/]+)$/);
  if (!match) continue;
  const [, folderName, fileName] = match;
  if (!folderName || !fileName) continue;
  let folderMap = badgesByFolder.get(folderName);
  if (!folderMap) {
    folderMap = new Map<string, string>();
    badgesByFolder.set(folderName, folderMap);
  }
  folderMap.set(fileName, url);
}

function lookupBadgeInFolder(
  folderMap: ReadonlyMap<string, string>,
  club: Pick<Club, 'id' | 'badgeFile'>,
): string | null {
  if (club.badgeFile) {
    const exact = folderMap.get(club.badgeFile);
    if (exact) return exact;
  }
  return (
    folderMap.get(`${club.id}.svg`) ??
    folderMap.get(`${club.id}.png`) ??
    null
  );
}

export function getClubBadgeSrc(
  club: Pick<Club, 'id' | 'badgeFile'> | null | undefined,
  packId?: string,
): string | null {
  if (!club) return null;

  if (packId) {
    const folder = getPackFolderByPackId(packId);
    if (folder) {
      const folderMap = badgesByFolder.get(folder);
      return folderMap ? lookupBadgeInFolder(folderMap, club) : null;
    }
    return null;
  }

  for (const folderMap of badgesByFolder.values()) {
    const found = lookupBadgeInFolder(folderMap, club);
    if (found) return found;
  }
  return null;
}
