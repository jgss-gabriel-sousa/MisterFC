import type { PrimaryPosition } from '@misterfc/engine';
import type {
  Player,
  PlayerSeasonTracker,
  TopScorerSummary,
} from '../schemas/index.js';

export interface SeasonAwardsResult {
  goldenBallPlayerId?: string;
  silverBallPlayerIds: Partial<Record<PrimaryPosition, string>>;
  topScorers: TopScorerSummary[];
  minimumMatchesRequired: number;
}

const POSITIONS: ReadonlyArray<PrimaryPosition> = ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];

/**
 * Calcula Bola de Ouro (melhor geral), Bola de Prata (melhor por posicao natural) e artilharia.
 */
export function computeSeasonAwards(
  trackers: ReadonlyArray<PlayerSeasonTracker>,
  playersById: ReadonlyMap<string, Player>,
  leagueClubCount: number,
): SeasonAwardsResult {
  const minimumMatchesRequired = leagueClubCount >= 16 ? 16 : 9;

  const eligible = trackers.filter(
    (t) => t.matchesInNaturalPos >= minimumMatchesRequired && t.ratingCount > 0,
  );

  const averageOf = (t: PlayerSeasonTracker): number =>
    t.ratingCount > 0 ? t.ratingSum / t.ratingCount : 0;

  let goldenBallPlayerId: string | undefined;
  let bestOverallAvg = -1;

  for (const t of eligible) {
    const avg = averageOf(t);
    if (avg > bestOverallAvg) {
      bestOverallAvg = avg;
      goldenBallPlayerId = t.playerId;
    }
  }

  const silverBallPlayerIds: Partial<Record<PrimaryPosition, string>> = {};
  for (const pos of POSITIONS) {
    let bestId: string | undefined;
    let bestAvg = -1;
    for (const t of eligible) {
      if (t.naturalPosition !== pos) {
        continue;
      }
      const avg = averageOf(t);
      if (avg > bestAvg) {
        bestAvg = avg;
        bestId = t.playerId;
      }
    }
    if (bestId) {
      silverBallPlayerIds[pos] = bestId;
    }
  }

  const topScorers: TopScorerSummary[] = [...trackers]
    .filter((t) => t.goals > 0)
    .sort((a, b) => {
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      return a.playerId.localeCompare(b.playerId);
    })
    .slice(0, 20)
    .map((t) => ({
      playerId: t.playerId,
      playerName: playersById.get(t.playerId)?.name ?? t.playerId,
      clubId: t.clubId,
      goals: t.goals,
    }));

  return {
    goldenBallPlayerId,
    silverBallPlayerIds,
    topScorers,
    minimumMatchesRequired,
  };
}

/**
 * Promove vencedores da Bola de Ouro e artilheiros para status de estrela / topMundial.
 */
export function promoteAwardWinnersStarTier(
  players: Player[],
  goldenBallPlayerId?: string,
  topScorerPlayerId?: string,
): void {
  const honored = new Set<string>();
  if (goldenBallPlayerId) honored.add(goldenBallPlayerId);
  if (topScorerPlayerId) honored.add(topScorerPlayerId);

  for (const player of players) {
    if (!honored.has(player.id)) {
      continue;
    }
    if (player.starTier === 'nenhuma') {
      player.starTier = 'estrela';
    } else if (player.starTier === 'estrela' && player.id === goldenBallPlayerId) {
      player.starTier = 'topMundial';
    }
  }
}
