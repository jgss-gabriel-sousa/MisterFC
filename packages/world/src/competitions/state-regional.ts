import type { Club, CompetitionRule } from '../schemas/index.js';

/**
 * Habilita campeonatos estaduais apenas quando o estado possui ao menos o minimo de times (padrao: 6),
 * mantendo campeonatos regionais sempre elegiveis conforme sua lista minima.
 */
export function filterEligibleStateAndRegionalCompetitions(
  competitions: ReadonlyArray<CompetitionRule>,
  clubs: ReadonlyArray<Club>,
): CompetitionRule[] {
  const countByState = new Map<string, number>();
  for (const club of clubs) {
    if (club.stateCode) {
      countByState.set(club.stateCode, (countByState.get(club.stateCode) ?? 0) + 1);
    }
  }

  return competitions.filter((comp) => {
    if (comp.type !== 'state') {
      return comp.clubIds.length >= comp.minClubsRequired;
    }
    const minRequired = Math.max(6, comp.minClubsRequired);
    const stateClubs = comp.stateCode ? (countByState.get(comp.stateCode) ?? 0) : comp.clubIds.length;
    return stateClubs >= minRequired && comp.clubIds.length >= minRequired;
  });
}
