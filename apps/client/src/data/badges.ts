/// <reference types="vite/client" />
import type { Club } from '@misterfc/world';

const badgeModules = import.meta.glob<string>('../../../../data/default/escudos/*.png', {
  eager: true,
  import: 'default',
});

const badgeByFileName = new Map<string, string>();
for (const [fullPath, url] of Object.entries(badgeModules)) {
  const fileName = fullPath.split('/').pop();
  if (fileName && typeof url === 'string') {
    badgeByFileName.set(fileName, url);
  }
}

export function getClubBadgeSrc(
  club: Pick<Club, 'id' | 'badgeFile'> | null | undefined,
): string | null {
  if (!club) return null;
  const candidate = club.badgeFile ?? `${club.id}.png`;
  return badgeByFileName.get(candidate) ?? badgeByFileName.get(`${club.id}.png`) ?? null;
}
