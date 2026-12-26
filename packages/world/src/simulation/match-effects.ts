import {
  SCHEMA_VERSION,
  type MatchInput,
  type MatchResult,
  type SeededRng,
  type TeamSheet,
} from '@misterfc/engine';
import { resolveFixtureAllowPenalties } from '../competitions/index.js';
import {
  calculateMatchManagerPoints,
  recordClubPointsMatch,
  recordHeadToHead,
} from '../history/index.js';
import {
  applyPostMatchDressingRoomFeedback,
  calculateMatchGateRevenue,
  getClubStadium,
  getEffectiveStadiumCapacity,
  postFinanceTransaction,
  recordOfficialMatchForManager,
  updatePostMatchReputationAndTrust,
} from '../management/index.js';
import type {
  CalendarFixture,
  Club,
  CompetitionRule,
  Manager,
  Player,
  PlayerSeasonTracker,
  SaveGame,
} from '../schemas/index.js';
import { buildClubTeamSheet, getRivalryWeightMultiplier } from './team-sheet-builder.js';

export function indexPlayersByClub(players: ReadonlyArray<Player>): Map<string, Player[]> {
  const byClub = new Map<string, Player[]>();
  for (const p of players) {
    if (!p.clubId) {
      continue;
    }
    let list = byClub.get(p.clubId);
    if (!list) {
      list = [];
      byClub.set(p.clubId, list);
    }
    list.push(p);
  }
  return byClub;
}

export function distributeFastSimPlayerStats(
  trackers: Record<string, PlayerSeasonTracker>,
  startersIds: ReadonlyArray<string>,
  playersById: ReadonlyMap<string, Player>,
  clubId: string,
  competitionId: string,
  goalsScored: number,
  goalsConceded: number,
  rng: SeededRng,
): void {
  const won = goalsScored > goalsConceded;
  const drew = goalsScored === goalsConceded;
  const baseRating = won ? 7.1 : drew ? 6.5 : 5.9;

  const starterPlayers: Player[] = [];
  for (const id of startersIds) {
    const p = playersById.get(id);
    if (p) {
      starterPlayers.push(p);
      let tr = trackers[p.id];
      if (!tr) {
        tr = {
          playerId: p.id,
          clubId,
          naturalPosition: p.position,
          matchesInNaturalPos: 0,
          goals: 0,
          assists: 0,
          ratingSum: 0,
          ratingCount: 0,
          xg: 0,
          shots: 0,
          shotsOnTarget: 0,
          keyPasses: 0,
          tackles: 0,
          interceptions: 0,
          goalsPrevented: 0,
        };
        trackers[p.id] = tr;
      }
      tr.matchesInNaturalPos++;
      const perf = Math.max(
        4.5,
        Math.min(9.8, baseRating + (p.currentAbility - 75) / 40 + (rng.next() - 0.5) * 0.8),
      );
      tr.ratingSum += perf;
      tr.ratingCount++;
      tr.lastMatchRating = Math.round(perf * 10) / 10;
      if (!p.isGoalkeeper) {
        const expectedXgShare = p.position === 'ATA' ? 0.24 : p.position === 'MEI' ? 0.1 : 0.03;
        const estXg = Math.max(0, expectedXgShare + (rng.next() - 0.5) * 0.12);
        tr.xg = (tr.xg ?? 0) + Math.round(estXg * 100) / 100;
        tr.shots = (tr.shots ?? 0) + (p.position === 'ATA' ? 2 : p.position === 'MEI' ? 1 : 0);
      }
    }
  }

  const outfield = starterPlayers.filter((p) => !p.isGoalkeeper);
  if (outfield.length === 0) {
    return;
  }

  for (let g = 0; g < goalsScored; g++) {
    const scorer = rng.pickWeighted(
      outfield.map((p) => ({
        item: p,
        weight:
          (p.position === 'ATA' ? 4 : p.position === 'MEI' ? 2 : 0.4) *
          Math.max(10, p.attributes.finalizacao),
      })),
    );
    const scorerTracker = trackers[scorer.id];
    if (scorerTracker) {
      scorerTracker.goals++;
      scorerTracker.xg = (scorerTracker.xg ?? 0) + 0.14;
      if (!scorerTracker.competitionGoals) {
        scorerTracker.competitionGoals = {};
      }
      scorerTracker.competitionGoals[competitionId] =
        (scorerTracker.competitionGoals[competitionId] ?? 0) + 1;
      scorerTracker.ratingSum += 0.9;
    }

    const creators = outfield.filter((p) => p.id !== scorer.id);
    if (creators.length > 0) {
      const creator = rng.pickWeighted(
        creators.map((p) => ({
          item: p,
          weight: (p.position === 'MEI' ? 2.5 : 1) * Math.max(10, p.attributes.visaoJogo),
        })),
      );
      const creatorTracker = trackers[creator.id];
      if (creatorTracker) {
        creatorTracker.assists++;
        creatorTracker.ratingSum += 0.4;
      }
    }
  }
}

export function addTitlePoints(
  ranking: Record<string, number>,
  clubId: string,
  points: number,
): void {
  if (points <= 0) return;
  ranking[clubId] = (ranking[clubId] ?? 0) + points;
}

export function applyMatchEffectsToSave(
  save: SaveGame,
  fixture: CalendarFixture,
  homeClub: Club,
  awayClub: Club,
  comp: CompetitionRule,
  result: MatchResult,
  managersByClubId: ReadonlyMap<string, Manager>,
): void {
  fixture.played = true;
  fixture.homeGoals = result.homeGoals;
  fixture.awayGoals = result.awayGoals;
  fixture.attendance = result.stats.attendance;
  if (result.penaltyShootout?.winnerTeamId) {
    fixture.penaltyWinnerClubId = result.penaltyShootout.winnerTeamId;
  }

  recordHeadToHead(
    save.headToHead,
    homeClub.id,
    awayClub.id,
    result.homeGoals,
    result.awayGoals,
  );
  recordClubPointsMatch(
    save.clubPointsRanking,
    homeClub.id,
    awayClub.id,
    result.homeGoals,
    result.awayGoals,
  );

  const splitGate = comp.type !== 'league' || fixture.neutralVenue;
  const gateCategory = comp.type === 'friendly' ? 'amistosos' : 'bilheteria';
  const gateSplit = calculateMatchGateRevenue(
    result.stats.attendance,
    homeClub,
    splitGate,
    fixture.neutralVenue,
  );
  if (gateSplit.homeGrossRevenue > 0) {
    postFinanceTransaction(save, homeClub.id, gateCategory, gateSplit.homeGrossRevenue, {
      refId: fixture.id,
      description: `Renda ${comp.shortName} (${homeClub.shortName} x ${awayClub.shortName})`,
    });
  }
  if (gateSplit.awayRevenue > 0) {
    postFinanceTransaction(save, awayClub.id, gateCategory, gateSplit.awayRevenue, {
      refId: fixture.id,
      description: `Cota visitante ${comp.shortName} (${homeClub.shortName} x ${awayClub.shortName})`,
    });
  }
  if (gateSplit.homeLeaseDeduction > 0) {
    postFinanceTransaction(
      save,
      homeClub.id,
      'arrendamentoEstadio',
      -gateSplit.homeLeaseDeduction,
      {
        refId: fixture.id,
        description: `Taxa/arrendamento partida ${comp.shortName}`,
      },
    );
  }

  updatePostMatchReputationAndTrust(
    homeClub,
    awayClub,
    result.homeGoals,
    result.awayGoals,
    comp.matchWeight,
  );

  const divLevel = comp.divisionLevel ?? 1;
  const homeOutcome =
    result.homeGoals > result.awayGoals
      ? 'win'
      : result.homeGoals === result.awayGoals
        ? 'draw'
        : 'loss';
  const awayOutcome =
    result.awayGoals > result.homeGoals
      ? 'win'
      : result.awayGoals === result.homeGoals
        ? 'draw'
        : 'loss';

  const homeMgr = managersByClubId.get(homeClub.id);
  if (homeMgr) {
    homeMgr.rankingPoints += calculateMatchManagerPoints(homeOutcome, divLevel, comp.type, false);
    if (comp.type !== 'friendly') {
      recordOfficialMatchForManager(homeMgr, homeClub.id);
    }
  }
  const awayMgr = managersByClubId.get(awayClub.id);
  if (awayMgr) {
    awayMgr.rankingPoints += calculateMatchManagerPoints(awayOutcome, divLevel, comp.type, true);
    if (comp.type !== 'friendly') {
      recordOfficialMatchForManager(awayMgr, awayClub.id);
    }
  }
}

export function buildFixtureMatchInput(
  save: SaveGame,
  fixture: CalendarFixture,
  customTeamSheets?: Partial<Record<string, TeamSheet>>,
): MatchInput | null {
  const homeClub = save.database.clubs.find((c) => c.id === fixture.homeClubId);
  const awayClub = save.database.clubs.find((c) => c.id === fixture.awayClubId);
  const comp = save.database.competitions.find((c) => c.id === fixture.competitionId);
  if (!homeClub || !awayClub || !comp) {
    return null;
  }

  const homeTeam =
    customTeamSheets?.[homeClub.id] ??
    buildClubTeamSheet(
      homeClub,
      save.database.players.filter((p) => p.clubId === homeClub.id),
    );
  const awayTeam =
    customTeamSheets?.[awayClub.id] ??
    buildClubTeamSheet(
      awayClub,
      save.database.players.filter((p) => p.clubId === awayClub.id),
    );
  const rivalryMult = getRivalryWeightMultiplier(
    homeClub.id,
    awayClub.id,
    save.database.rivalries,
  );

  const homeStadium = getClubStadium(save.database, homeClub);
  return {
    schemaVersion: SCHEMA_VERSION,
    homeTeam,
    awayTeam,
    config: {
      seed: save.seed + save.season.year * 10_000 + fixture.week * 1_000 + fixture.round,
      neutralVenue: fixture.neutralVenue,
      isFinal: Boolean(fixture.isFinal),
      isKnockout: fixture.isKnockout,
      allowPenalties: resolveFixtureAllowPenalties(save, fixture),
      matchWeight: Math.min(5, comp.matchWeight * rivalryMult),
      stadiumCapacity: getEffectiveStadiumCapacity(homeStadium),
      pitchCondition: homeStadium.pitchCondition,
      maxSubstitutions: save.database.manifest.eraRules.maxSubstitutions,
      mode: 'full',
    },
  };
}

/**
 * Registra o resultado de uma partida simulada interativamente (ex: Dia de Jogo humano),
 * aplicando efeitos economicos, ranking, estatisticas reais e estados clinicos/disciplinares.
 */
export function recordCompletedMatchResult(
  save: SaveGame,
  fixtureId: string,
  result: MatchResult,
): boolean {
  const fixture = save.season.fixtures.find((f) => f.id === fixtureId);
  if (!fixture || fixture.played) {
    return false;
  }

  const homeClub = save.database.clubs.find((c) => c.id === fixture.homeClubId);
  const awayClub = save.database.clubs.find((c) => c.id === fixture.awayClubId);
  const comp = save.database.competitions.find((c) => c.id === fixture.competitionId);
  if (!homeClub || !awayClub || !comp) {
    return false;
  }

  const managersByClubId = new Map<string, Manager>();
  for (const mgr of save.database.managers) {
    if (mgr.clubId) {
      managersByClubId.set(mgr.clubId, mgr);
    }
  }

  applyMatchEffectsToSave(save, fixture, homeClub, awayClub, comp, result, managersByClubId);

  const playersById = new Map<string, Player>(save.database.players.map((p) => [p.id, p]));
  for (const stat of result.playerStats) {
    const player = playersById.get(stat.playerId);
    if (!player) {
      continue;
    }

    player.energy = Math.max(0, Math.min(100, stat.endEnergy));
    if (stat.injured) {
      player.status = 'lesionado';
      player.injuryDaysRemaining = Math.max(player.injuryDaysRemaining, 14);
    }
    if (stat.redCard) {
      player.status = 'suspenso';
      player.suspensionGamesRemaining = Math.max(player.suspensionGamesRemaining, 1);
    }

    if (stat.minutesPlayed <= 0) {
      continue;
    }

    let tracker = save.playerSeasonStats[player.id];
    if (!tracker) {
      tracker = {
        playerId: player.id,
        clubId: stat.teamId,
        naturalPosition: player.position,
        matchesInNaturalPos: 0,
        goals: 0,
        assists: 0,
        ratingSum: 0,
        ratingCount: 0,
        xg: 0,
        shots: 0,
        shotsOnTarget: 0,
        keyPasses: 0,
        tackles: 0,
        interceptions: 0,
        goalsPrevented: 0,
      };
      save.playerSeasonStats[player.id] = tracker;
    }
    tracker.clubId = stat.teamId;
    tracker.matchesInNaturalPos++;
    tracker.goals += stat.goals;
    if (stat.goals > 0) {
      if (!tracker.competitionGoals) {
        tracker.competitionGoals = {};
      }
      tracker.competitionGoals[comp.id] = (tracker.competitionGoals[comp.id] ?? 0) + stat.goals;
    }
    tracker.assists += stat.assists;
    tracker.ratingSum += stat.rating;
    tracker.ratingCount++;
    tracker.xg = Math.round(((tracker.xg ?? 0) + stat.xg) * 1000) / 1000;
    tracker.shots = (tracker.shots ?? 0) + stat.shots;
    tracker.shotsOnTarget = (tracker.shotsOnTarget ?? 0) + stat.shotsOnTarget;
    tracker.keyPasses = (tracker.keyPasses ?? 0) + (stat.keyPasses ?? 0);
    tracker.tackles = (tracker.tackles ?? 0) + stat.tackles;
    tracker.interceptions = (tracker.interceptions ?? 0) + (stat.interceptions ?? 0);
    tracker.goalsPrevented =
      Math.round(((tracker.goalsPrevented ?? 0) + (stat.goalsPrevented ?? 0)) * 1000) / 1000;
    tracker.lastMatchRating = stat.rating;
  }

  const MAX_RECENT_MATCH_REPORTS = 10;
  save.recentMatchReports = [
    ...save.recentMatchReports.filter((r) => r.fixtureId !== fixture.id),
    {
      fixtureId: fixture.id,
      year: save.season.year,
      week: fixture.week,
      competitionId: comp.id,
      result,
    },
  ].slice(-MAX_RECENT_MATCH_REPORTS);

  const humanClubIds = new Set(
    save.database.managers
      .filter((m) => save.humanManagerIds.includes(m.id) && m.clubId !== null)
      .map((m) => m.clubId as string),
  );
  if (humanClubIds.has(homeClub.id)) {
    applyPostMatchDressingRoomFeedback(save, homeClub.id, result);
  }
  if (humanClubIds.has(awayClub.id)) {
    applyPostMatchDressingRoomFeedback(save, awayClub.id, result);
  }

  return true;
}
