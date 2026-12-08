import type {
  Club,
  HeadToHeadRecord,
  Player,
  PlayerSeasonTracker,
  SeasonArchive,
} from '../schemas/index.js';

export function makeHeadToHeadKey(club1Id: string, club2Id: string): string {
  return club1Id < club2Id ? `${club1Id}__${club2Id}` : `${club2Id}__${club1Id}`;
}

export function recordHeadToHead(
  records: Record<string, HeadToHeadRecord>,
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
): void {
  const [clubAId, clubBId] =
    homeClubId < awayClubId ? [homeClubId, awayClubId] : [awayClubId, homeClubId];
  const key = `${clubAId}__${clubBId}`;

  let rec = records[key];
  if (!rec) {
    rec = {
      clubAId,
      clubBId,
      matches: 0,
      clubAWins: 0,
      draws: 0,
      clubBWins: 0,
      clubAGoals: 0,
      clubBGoals: 0,
    };
    records[key] = rec;
  }

  const goalsA = homeClubId === clubAId ? homeGoals : awayGoals;
  const goalsB = homeClubId === clubAId ? awayGoals : homeGoals;

  rec.matches++;
  rec.clubAGoals += goalsA;
  rec.clubBGoals += goalsB;

  if (goalsA > goalsB) {
    rec.clubAWins++;
  } else if (goalsB > goalsA) {
    rec.clubBWins++;
  } else {
    rec.draws++;
  }
}

/**
 * Atualiza o Hall da Fama do clube acumulando jogos, gols e titulos dos atletas.
 */
export function updateClubHallOfFame(
  club: Club,
  clubTrackers: ReadonlyArray<PlayerSeasonTracker>,
  playersById: ReadonlyMap<string, Player>,
  wonMajorTitle: boolean,
): void {
  const byPlayer = new Map(club.hallOfFame.map((entry) => [entry.playerId, { ...entry }]));

  for (const tracker of clubTrackers) {
    const existing = byPlayer.get(tracker.playerId) ?? {
      playerId: tracker.playerId,
      playerName: playersById.get(tracker.playerId)?.name ?? tracker.playerId,
      matches: 0,
      goals: 0,
      titles: 0,
    };

    existing.matches += tracker.matchesInNaturalPos;
    existing.goals += tracker.goals;
    if (wonMajorTitle && tracker.matchesInNaturalPos >= 5) {
      existing.titles += 1;
    }

    byPlayer.set(tracker.playerId, existing);
  }

  club.hallOfFame = Array.from(byPlayer.values())
    .sort((a, b) => {
      const scoreA = a.matches + a.goals * 2 + a.titles * 15;
      const scoreB = b.matches + b.goals * 2 + b.titles * 15;
      return scoreB - scoreA;
    })
    .slice(0, 10);
}

/**
 * Comprime automaticamente arquivos de temporadas com idade > maxAgeYears (padrao: 5),
 * descartando detalhes de jogos de ligas secundarias e preservando campeoes, artilheiros,
 * Bola de Ouro/Prata e classificacoes resumidas.
 */
export function compressOldArchives(
  archives: ReadonlyArray<SeasonArchive>,
  currentYear: number,
  maxAgeYears = 5,
): SeasonArchive[] {
  return archives.map((archive) => {
    const age = currentYear - archive.year;
    if (age <= maxAgeYears || archive.isPrimaryLeague) {
      return archive;
    }
    if (archive.isCompressed && archive.detailedFixtures.length === 0) {
      return archive;
    }

    return {
      ...archive,
      detailedFixtureCount: Math.max(archive.detailedFixtureCount, archive.detailedFixtures.length),
      detailedFixtures: [],
      isCompressed: true,
    };
  });
}
