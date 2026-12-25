/// <reference types="vite/client" />
import type { Stadium } from '@misterfc/world';

const stadiumArtModules = import.meta.glob<string>('../../../../data/default/estadios/*.png', {
  eager: true,
  import: 'default',
});

const stadiumArtByFileName = new Map<string, string>();
for (const [fullPath, url] of Object.entries(stadiumArtModules)) {
  const fileName = fullPath.split('/').pop();
  if (fileName && typeof url === 'string') {
    stadiumArtByFileName.set(fileName, url);
  }
}

export function getStadiumArtSrc(
  stadium: Pick<Stadium, 'id' | 'illustrationFile'> | null | undefined,
): string | null {
  if (!stadium) return null;
  const candidate = stadium.illustrationFile ?? `${stadium.id}.png`;
  return (
    stadiumArtByFileName.get(candidate) ??
    stadiumArtByFileName.get(`${stadium.id}.png`) ??
    null
  );
}
