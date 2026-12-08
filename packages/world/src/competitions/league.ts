import type {
  CalendarFixture,
  CompetitionRule,
  TiebreakerRule,
} from '../schemas/index.js';

export interface LeagueStandingRow {
  clubId: string;
  position: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  zoneColor?: 'blue' | 'lightBlue' | 'yellow' | 'pink' | 'red' | 'orange';
  qualificationTargetId?: string;
  qualificationStage?: 'group' | 'preliminary' | 'knockout';
  isRelegationDirect: boolean;
  isRelegationPlayoff: boolean;
  isPromotionDirect: boolean;
  isPromotionPlayoff: boolean;
}

export type TieMatchSimulator = (
  homeClubId: string,
  awayClubId: string,
  legs: 1 | 2,
  neutralVenue: boolean,
) => { winnerClubId: string; loserClubId: string };

export interface PromotionRelegationResult {
  nextUpperClubIds: string[];
  nextLowerClubIds: string[];
  relegatedClubIds: string[];
  promotedClubIds: string[];
}

/**
 * Gera jogos de pontos corridos usando algoritmo de Berger (1 ou 2 turnos) com determinismo.
 */
export function generateRoundRobinFixtures(
  competition: CompetitionRule,
  year: number,
  startWeek = 1,
  endWeek = 52,
): CalendarFixture[] {
  const clubIds = [...competition.clubIds];
  if (clubIds.length < 2) {
    return [];
  }

  const turns = competition.roundRobinTurns ?? 2;
  const teams: Array<string | null> = [...clubIds];
  if (teams.length % 2 !== 0) {
    teams.push(null);
  }

  const n = teams.length;
  const roundsPerTurn = n - 1;
  const half = n / 2;
  const firstTurnPairings: Array<Array<{ home: string; away: string }>> = [];

  const rotating = teams.slice(1);
  const fixed = teams[0]!;

  for (let r = 0; r < roundsPerTurn; r++) {
    const roundOrder = [fixed, ...rotating];
    const pairings: Array<{ home: string; away: string }> = [];

    for (let i = 0; i < half; i++) {
      const t1 = roundOrder[i];
      const t2 = roundOrder[n - 1 - i];
      if (!t1 || !t2) {
        continue;
      }
      const swap = (r + i) % 2 === 1;
      pairings.push(swap ? { home: t2, away: t1 } : { home: t1, away: t2 });
    }

    firstTurnPairings.push(pairings);
    const last = rotating.pop();
    if (last !== undefined) {
      rotating.unshift(last);
    }
  }

  const clampedStart = Math.max(1, Math.min(52, startWeek));
  const clampedEnd = Math.max(clampedStart, Math.min(52, endWeek));
  const totalRounds = roundsPerTurn * turns;
  const availableWeeks = Math.max(1, clampedEnd - clampedStart + 1);
  const fixtures: CalendarFixture[] = [];
  let seq = 1;

  for (let turn = 0; turn < turns; turn++) {
    for (let r = 0; r < roundsPerTurn; r++) {
      const roundNumber = turn * roundsPerTurn + r + 1;
      const weekOffset = Math.floor(((roundNumber - 1) * availableWeeks) / totalRounds);
      const week = Math.max(clampedStart, Math.min(clampedEnd, clampedStart + weekOffset));
      const pairings = firstTurnPairings[r]!;

      for (const pair of pairings) {
        const homeClubId = turn % 2 === 0 ? pair.home : pair.away;
        const awayClubId = turn % 2 === 0 ? pair.away : pair.home;
        fixtures.push({
          id: `fix_${competition.id}_${year}_r${roundNumber}_${seq++}`,
          competitionId: competition.id,
          round: roundNumber,
          week,
          homeClubId,
          awayClubId,
          neutralVenue: false,
          isKnockout: false,
          played: false,
        });
      }
    }
  }

  return fixtures;
}

function compareHeadToHead(
  clubA: string,
  clubB: string,
  playedFixtures: ReadonlyArray<CalendarFixture>,
): number {
  let ptsA = 0;
  let ptsB = 0;
  let gdA = 0;
  let gdB = 0;

  for (const f of playedFixtures) {
    if (!f.played || f.homeGoals === undefined || f.awayGoals === undefined) {
      continue;
    }
    const isAvsB = f.homeClubId === clubA && f.awayClubId === clubB;
    const isBvsA = f.homeClubId === clubB && f.awayClubId === clubA;
    if (!isAvsB && !isBvsA) {
      continue;
    }

    const goalsA = isAvsB ? f.homeGoals : f.awayGoals;
    const goalsB = isAvsB ? f.awayGoals : f.homeGoals;
    gdA += goalsA - goalsB;
    gdB += goalsB - goalsA;

    if (goalsA > goalsB) {
      ptsA += 3;
    } else if (goalsB > goalsA) {
      ptsB += 3;
    } else {
      ptsA += 1;
      ptsB += 1;
    }
  }

  if (ptsB !== ptsA) {
    return ptsB - ptsA;
  }
  return gdB - gdA;
}

function compareRowsByRule(
  a: LeagueStandingRow,
  b: LeagueStandingRow,
  rule: TiebreakerRule,
  playedFixtures: ReadonlyArray<CalendarFixture>,
): number {
  switch (rule) {
    case 'points':
      return b.points - a.points;
    case 'wins':
      return b.wins - a.wins;
    case 'goalDiff':
      return b.goalDiff - a.goalDiff;
    case 'goalsFor':
      return b.goalsFor - a.goalsFor;
    case 'headToHead':
      return compareHeadToHead(a.clubId, b.clubId, playedFixtures);
  }
}

/**
 * Calcula a classificacao da liga aplicando criterios de desempate e marcadores de zona.
 */
export function computeLeagueStandings(
  competition: CompetitionRule,
  fixtures: ReadonlyArray<CalendarFixture>,
  options?: { promotionDirectSlots?: number; promotionPlayoffTeams?: number },
): LeagueStandingRow[] {
  const rowMap = new Map<string, LeagueStandingRow>();
  for (const clubId of competition.clubIds) {
    rowMap.set(clubId, {
      clubId,
      position: 1,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
      isRelegationDirect: false,
      isRelegationPlayoff: false,
      isPromotionDirect: false,
      isPromotionPlayoff: false,
    });
  }

  const playedFixtures = fixtures.filter(
    (f) => f.competitionId === competition.id && f.played && f.homeGoals !== undefined && f.awayGoals !== undefined,
  );

  for (const f of playedFixtures) {
    const home = rowMap.get(f.homeClubId);
    const away = rowMap.get(f.awayClubId);
    if (!home || !away) {
      continue;
    }
    const hg = f.homeGoals!;
    const ag = f.awayGoals!;

    home.played++;
    away.played++;
    home.goalsFor += hg;
    home.goalsAgainst += ag;
    away.goalsFor += ag;
    away.goalsAgainst += hg;

    if (hg > ag) {
      home.wins++;
      home.points += 3;
      away.losses++;
    } else if (ag > hg) {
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

  const rows = Array.from(rowMap.values());
  for (const row of rows) {
    row.goalDiff = row.goalsFor - row.goalsAgainst;
  }

  const rules: TiebreakerRule[] =
    competition.tiebreakers.length > 0
      ? competition.tiebreakers
      : ['points', 'wins', 'goalDiff', 'goalsFor'];

  rows.sort((a, b) => {
    for (const rule of rules) {
      const diff = compareRowsByRule(a, b, rule, playedFixtures);
      if (diff !== 0) {
        return diff;
      }
    }
    const fallbackPoints = b.points - a.points;
    if (fallbackPoints !== 0) return fallbackPoints;
    const fallbackWins = b.wins - a.wins;
    if (fallbackWins !== 0) return fallbackWins;
    const fallbackGd = b.goalDiff - a.goalDiff;
    if (fallbackGd !== 0) return fallbackGd;
    const fallbackGf = b.goalsFor - a.goalsFor;
    if (fallbackGf !== 0) return fallbackGf;
    return a.clubId.localeCompare(b.clubId);
  });

  const totalClubs = rows.length;
  const directRel = competition.relegation?.directRelegationSlots ?? 0;
  const playoffRel = competition.relegation?.playoffRelegationSlots ?? 0;
  const promoDirect = options?.promotionDirectSlots ?? 0;
  const promoPlayoff = options?.promotionPlayoffTeams ?? 0;

  for (let i = 0; i < totalClubs; i++) {
    const row = rows[i]!;
    const pos = i + 1;
    row.position = pos;

    for (const zone of competition.qualificationZones) {
      if (pos >= zone.fromRank && pos <= zone.toRank) {
        row.zoneColor = zone.colorCode;
        row.qualificationTargetId = zone.targetCompetitionId;
        row.qualificationStage = zone.stage;
        break;
      }
    }

    if (directRel > 0 && pos > totalClubs - directRel) {
      row.isRelegationDirect = true;
      row.zoneColor = 'red';
    } else if (playoffRel > 0 && pos > totalClubs - directRel - playoffRel) {
      row.isRelegationPlayoff = true;
      row.zoneColor = 'orange';
    }

    if (promoDirect > 0 && pos <= promoDirect) {
      row.isPromotionDirect = true;
    } else if (promoPlayoff > 0 && pos <= promoDirect + promoPlayoff) {
      row.isPromotionPlayoff = true;
    }
  }

  return rows;
}

/**
 * Resolve rebaixamento direto, mata-mata de acesso (4 times -> 1 ou 2 vagas)
 * e playoff interligas entre duas divisoes sem duplicar nem perder clubes.
 */
export function resolveLeaguePromotionRelegation(
  upperComp: CompetitionRule,
  upperStandings: ReadonlyArray<LeagueStandingRow>,
  lowerComp: CompetitionRule,
  lowerStandings: ReadonlyArray<LeagueStandingRow>,
  simulateTieFn: TieMatchSimulator,
): PromotionRelegationResult {
  const rel = upperComp.relegation;
  if (!rel) {
    return {
      nextUpperClubIds: upperStandings.map((r) => r.clubId),
      nextLowerClubIds: lowerStandings.map((r) => r.clubId),
      relegatedClubIds: [],
      promotedClubIds: [],
    };
  }

  const upperSize = upperStandings.length;
  const directRelCount = Math.min(rel.directRelegationSlots, Math.floor(upperSize / 2));
  const playoffRelCount = Math.min(
    rel.playoffRelegationSlots,
    Math.max(0, upperSize - directRelCount),
  );

  const directRelegated = upperStandings
    .slice(upperSize - directRelCount)
    .map((r) => r.clubId);

  const upperPlayoffZone =
    playoffRelCount > 0
      ? upperStandings
          .slice(upperSize - directRelCount - playoffRelCount, upperSize - directRelCount)
          .map((r) => r.clubId)
      : [];

  const lowerPool = lowerStandings.map((r) => r.clubId);
  const promoPlayoffTeams = lowerComp.relegation?.promotionPlayoffTeams ?? rel.promotionPlayoffTeams;
  const promoPlayoffSpots = lowerComp.relegation?.promotionPlayoffSpots ?? rel.promotionPlayoffSpots;

  const promotedDirect: string[] = [];
  const promotedViaPlayoff: string[] = [];
  let cursor = 0;

  if (promoPlayoffTeams === 4 && promoPlayoffSpots > 0 && lowerPool.length >= directRelCount + 2) {
    const directCount = Math.max(0, directRelCount - promoPlayoffSpots);
    for (let i = 0; i < directCount && cursor < lowerPool.length; i++) {
      promotedDirect.push(lowerPool[cursor++]!);
    }

    const playoffParticipants = lowerPool.slice(cursor, cursor + 4);
    cursor += playoffParticipants.length;

    if (playoffParticipants.length === 4) {
      const semi1 = simulateTieFn(
        playoffParticipants[0]!,
        playoffParticipants[3]!,
        rel.playoffLegs,
        false,
      );
      const semi2 = simulateTieFn(
        playoffParticipants[1]!,
        playoffParticipants[2]!,
        rel.playoffLegs,
        false,
      );

      if (promoPlayoffSpots === 1) {
        const finalTie = simulateTieFn(semi1.winnerClubId, semi2.winnerClubId, rel.playoffLegs, true);
        promotedViaPlayoff.push(finalTie.winnerClubId);
      } else {
        promotedViaPlayoff.push(semi1.winnerClubId, semi2.winnerClubId);
      }
    }
  } else {
    for (let i = 0; i < directRelCount && cursor < lowerPool.length; i++) {
      promotedDirect.push(lowerPool[cursor++]!);
    }
  }

  const lowerInterleagueZone = lowerPool.slice(cursor, cursor + upperPlayoffZone.length);

  const interleagueUpperWinners: string[] = [];
  const interleagueRelegated: string[] = [];
  const interleaguePromoted: string[] = [];

  for (let i = 0; i < upperPlayoffZone.length; i++) {
    const upperClubId = upperPlayoffZone[i]!;
    const lowerClubId = lowerInterleagueZone[lowerInterleagueZone.length - 1 - i];
    if (!lowerClubId) {
      interleagueUpperWinners.push(upperClubId);
      continue;
    }

    const tie = simulateTieFn(upperClubId, lowerClubId, rel.playoffLegs, false);
    if (tie.winnerClubId === upperClubId) {
      interleagueUpperWinners.push(upperClubId);
    } else {
      interleagueRelegated.push(upperClubId);
      interleaguePromoted.push(lowerClubId);
    }
  }

  const relegatedSet = new Set([...directRelegated, ...interleagueRelegated]);
  const promotedSet = new Set([
    ...promotedDirect,
    ...promotedViaPlayoff,
    ...interleaguePromoted,
  ]);

  const stayingUpper = upperStandings
    .map((r) => r.clubId)
    .filter((id) => !relegatedSet.has(id));
  const stayingLower = lowerPool.filter((id) => !promotedSet.has(id));

  return {
    nextUpperClubIds: [...stayingUpper, ...promotedSet],
    nextLowerClubIds: [...relegatedSet, ...stayingLower],
    relegatedClubIds: [...relegatedSet],
    promotedClubIds: [...promotedSet],
  };
}
