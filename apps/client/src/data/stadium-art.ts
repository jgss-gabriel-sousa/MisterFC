/// <reference types="vite/client" />
import type { Stadium } from '@misterfc/world';
import { getPackFolderByPackId } from './pack-registry.js';

const stadiumArtModules = import.meta.glob<string>('../../../../data/*/estadios/*.{svg,png}', {
  eager: true,
  import: 'default',
});

const stadiumArtByFolder = new Map<string, Map<string, string>>();
for (const [fullPath, url] of Object.entries(stadiumArtModules)) {
  if (typeof url !== 'string') continue;
  const normalized = fullPath.replace(/\\/g, '/');
  const match = normalized.match(/\/data\/([^/]+)\/estadios\/([^/]+)$/);
  if (!match) continue;
  const [, folderName, fileName] = match;
  if (!folderName || !fileName) continue;
  let folderMap = stadiumArtByFolder.get(folderName);
  if (!folderMap) {
    folderMap = new Map<string, string>();
    stadiumArtByFolder.set(folderName, folderMap);
  }
  folderMap.set(fileName, url);
}

function lookupArtInFolder(
  folderMap: ReadonlyMap<string, string>,
  stadium: Pick<Stadium, 'id' | 'illustrationFile'>,
): string | null {
  if (stadium.illustrationFile) {
    const exact = folderMap.get(stadium.illustrationFile);
    if (exact) return exact;
  }
  return (
    folderMap.get(`${stadium.id}.svg`) ??
    folderMap.get(`${stadium.id}.png`) ??
    null
  );
}

export function getStadiumArtSrc(
  stadium: Pick<Stadium, 'id' | 'illustrationFile'> | null | undefined,
  packId?: string,
): string | null {
  if (!stadium) return null;

  if (packId) {
    const folder = getPackFolderByPackId(packId);
    if (folder) {
      const folderMap = stadiumArtByFolder.get(folder);
      return folderMap ? lookupArtInFolder(folderMap, stadium) : null;
    }
    return null;
  }

  for (const folderMap of stadiumArtByFolder.values()) {
    const found = lookupArtInFolder(folderMap, stadium);
    if (found) return found;
  }
  return null;
}
