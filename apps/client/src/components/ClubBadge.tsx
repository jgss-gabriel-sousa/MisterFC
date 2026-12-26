import type { Club } from '@misterfc/world';
import { getClubBadgeSrc } from '../data/badges.js';
import { useCurrentPackId } from '../state/game-store.js';

export interface ClubBadgeProps {
  club: Pick<Club, 'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'badgeFile'> | null | undefined;
  packId?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Readonly<Record<NonNullable<ClubBadgeProps['size']>, string>> = {
  xs: 'h-5 w-5 text-[9px]',
  sm: 'h-7 w-7 text-[10px]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-14 w-14 text-sm',
};

export function ClubBadge({ club, packId, size = 'md', className = '' }: ClubBadgeProps) {
  const currentPackId = useCurrentPackId();
  const effectivePackId = packId ?? currentPackId;
  const src = getClubBadgeSrc(club, effectivePackId);
  const sizeClass = SIZE_CLASSES[size];

  if (!club) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 font-bold text-slate-300 ${sizeClass} ${className}`}
      >
        —
      </div>
    );
  }

  if (src) {
    return (
      <img
        src={src}
        alt={`Escudo ${club.name}`}
        className={`shrink-0 object-contain drop-shadow ${sizeClass} ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`Escudo ${club.name}`}
      className={`flex shrink-0 items-center justify-center rounded-lg border-2 font-extrabold shadow ${sizeClass} ${className}`}
      style={{
        backgroundColor: club.primaryColor,
        borderColor: club.secondaryColor,
        color: '#ffffff',
      }}
    >
      {club.shortName}
    </div>
  );
}
