import type {
  ClubPointsRankingEntry,
  CompetitionType,
  Manager,
} from '../schemas/index.js';

const MANAGER_LEAGUE_DIV1_BONUS = [25, 10, 8, 7, 6, 5, 4, 3, 2, 1] as const;
const MANAGER_LEAGUE_DIV2_BONUS = [5, 3, 2, 1] as const;
const MANAGER_LEAGUE_OTHER_BONUS = [2, 1] as const;

const CLUB_LEAGUE_DIV1_POINTS = [12, 10, 8, 7, 6, 5, 4, 3, 2, 1] as const;
const CLUB_LEAGUE_DIV2_POINTS = [5, 3, 2, 1] as const;
const CLUB_LEAGUE_OTHER_POINTS = [2, 1] as const;

/**
 * Pontos distribuidos ao tecnico apos cada partida (1 a 5 pts conforme resultado, divisao, competicao e mando).
 */
export function calculateMatchManagerPoints(
  result: 'win' | 'draw' | 'loss',
  divisionLevel: number,
  competitionType: CompetitionType,
  isAway: boolean,
): number {
  if (result === 'loss') {
    return 0;
  }
  if (result === 'draw') {
    return isAway || competitionType === 'continental' ? 1 : 0;
  }

  let base = 2;
  if (competitionType === 'continental' || competitionType === 'clubWorldCup') {
    base = 4;
  } else if (competitionType === 'cup') {
    base = 3;
  } else if (competitionType === 'league') {
    base = divisionLevel === 1 ? 3 : divisionLevel === 2 ? 2 : 1;
  }

  const awayBonus = isAway ? 1 : 0;
  return Math.max(1, Math.min(5, base + awayBonus));
}

export function getManagerPlacementBonus(
  competitionType: CompetitionType,
  divisionLevel: number,
  placement: number | 'semi',
  isSecondaryContinental = false,
): number {
  if (competitionType === 'league') {
    if (typeof placement !== 'number' || placement < 1) {
      return 0;
    }
    if (divisionLevel === 1) {
      return MANAGER_LEAGUE_DIV1_BONUS[placement - 1] ?? 0;
    }
    if (divisionLevel === 2) {
      return MANAGER_LEAGUE_DIV2_BONUS[placement - 1] ?? 0;
    }
    return MANAGER_LEAGUE_OTHER_BONUS[placement - 1] ?? 0;
  }

  if (competitionType === 'cup') {
    if (placement === 1) return 20;
    if (placement === 2) return 7;
    if (placement === 'semi' || placement === 3 || placement === 4) return 3;
    return 0;
  }

  if (competitionType === 'state') {
    if (placement === 1) return 15;
    if (placement === 2) return 3;
    return 0;
  }

  if (competitionType === 'supercup') {
    return placement === 1 ? 5 : 0;
  }

  if (competitionType === 'clubWorldCup') {
    if (placement === 1) return 25;
    if (placement === 2) return 5;
    return 0;
  }

  if (competitionType === 'continental') {
    if (isSecondaryContinental) {
      if (placement === 1) return 20;
      if (placement === 2) return 10;
      if (placement === 'semi' || placement === 3 || placement === 4) return 5;
      return 0;
    }
    if (placement === 1) return 30;
    if (placement === 2) return 15;
    if (placement === 'semi' || placement === 3 || placement === 4) return 7;
    return 0;
  }

  if (competitionType === 'nationalTeam') {
    if (placement === 1) return 35;
    if (placement === 2) return 20;
    if (placement === 3) return 10;
    if (placement === 4) return 5;
    return 0;
  }

  return 0;
}

export function getClubTitlePoints(
  competitionType: CompetitionType,
  divisionLevel: number,
  placement: number | 'semi' | 'quarter',
  isSecondaryContinental = false,
): number {
  if (competitionType === 'league') {
    if (typeof placement !== 'number' || placement < 1) {
      return 0;
    }
    if (divisionLevel === 1) {
      return CLUB_LEAGUE_DIV1_POINTS[placement - 1] ?? 0;
    }
    if (divisionLevel === 2) {
      return CLUB_LEAGUE_DIV2_POINTS[placement - 1] ?? 0;
    }
    return CLUB_LEAGUE_OTHER_POINTS[placement - 1] ?? 0;
  }

  if (competitionType === 'cup') {
    if (placement === 1) return 10;
    if (placement === 2) return 7;
    if (placement === 'semi' || placement === 3 || placement === 4) return 3;
    return 0;
  }

  if (competitionType === 'state') {
    if (placement === 1) return 5;
    if (placement === 2) return 3;
    return 0;
  }

  if (competitionType === 'recopa') {
    return placement === 1 ? 3 : 0;
  }

  if (competitionType === 'clubWorldCup') {
    if (placement === 1) return 10;
    if (placement === 2) return 5;
    return 0;
  }

  if (competitionType === 'continental') {
    if (isSecondaryContinental) {
      if (placement === 1) return 12;
      if (placement === 2) return 10;
      if (placement === 'semi' || placement === 3 || placement === 4) return 5;
      return 0;
    }
    if (placement === 1) return 20;
    if (placement === 2) return 15;
    if (placement === 'semi' || placement === 3 || placement === 4) return 7;
    if (placement === 'quarter') return 3;
    return 0;
  }

  return 0;
}

export function sortManagerRanking(managers: ReadonlyArray<Manager>): Manager[] {
  return [...managers].sort((a, b) => {
    if (b.rankingPoints !== a.rankingPoints) {
      return b.rankingPoints - a.rankingPoints;
    }
    if (b.titlesCount !== a.titlesCount) {
      return b.titlesCount - a.titlesCount;
    }
    return a.name.localeCompare(b.name);
  });
}

export function recordClubPointsMatch(
  ranking: Record<string, ClubPointsRankingEntry>,
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
): void {
  const ensure = (clubId: string): ClubPointsRankingEntry => {
    let entry = ranking[clubId];
    if (!entry) {
      entry = {
        clubId,
        points: 0,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
      };
      ranking[clubId] = entry;
    }
    return entry;
  };

  const home = ensure(homeClubId);
  const away = ensure(awayClubId);

  home.played++;
  away.played++;
  home.goalsFor += homeGoals;
  home.goalsAgainst += awayGoals;
  away.goalsFor += awayGoals;
  away.goalsAgainst += homeGoals;

  if (homeGoals > awayGoals) {
    home.wins++;
    home.points += 3;
    away.losses++;
  } else if (awayGoals > homeGoals) {
    away.wins++;
    away.points += 3;
    home.losses++;
  } else {
    home.draws++;
    away.draws++;
    home.points += 1;
    away.points += 1;
  }
}

export function sortClubPointsRanking(
  entries: ReadonlyArray<ClubPointsRankingEntry>,
): ClubPointsRankingEntry[] {
  return [...entries].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.clubId.localeCompare(b.clubId);
  });
}
