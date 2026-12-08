import { calculateAttendanceAndHomeFactor } from './attendance.js';
import {
  HOME_CONTEXT_ATTACK_BONUS,
  HOME_DEFENSE_CROWD_WEIGHT,
  HOME_FINISHING_CROWD_WEIGHT,
  MAX_PLAY_CHANCE,
  MIN_PLAY_CHANCE,
  PLAY_CHANCE_BASE_OFFSET,
  PLAY_CHANCE_DIVISOR,
} from './constants.js';
import { simulatePlay, type PlayContext } from './markov.js';
import { simulatePenaltyShootout } from './penalties.js';
import { createSeededRng, type SeededRng } from './rng.js';
import {
  SCHEMA_VERSION,
  type MatchEvent,
  type MatchInput,
  type MatchResult,
  type PlayerMatchState,
  type PlayerMatchStats,
  type Posture,
} from './schemas.js';
import { computeTeamRatings, type TeamRatings } from './team-ratings.js';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function calculateAddedTime(rng: SeededRng): number {
  let total = 1;
  while (true) {
    const roll = rng.nextInt(0, 6);
    total += roll;
    if (roll < 6) {
      break;
    }
  }
  return total;
}

function getPostureAttackMultiplier(postura: Posture): number {
  switch (postura) {
    case 'retranca':
      return 0.78;
    case 'defensivo':
      return 0.9;
    case 'equilibrado':
      return 1;
    case 'ofensivo':
      return 1.15;
    case 'tudoOuNada':
      return 1.28;
  }
}

function getPostureDefenseMultiplier(postura: Posture): number {
  switch (postura) {
    case 'retranca':
      return 1.25;
    case 'defensivo':
      return 1.12;
    case 'equilibrado':
      return 1;
    case 'ofensivo':
      return 0.9;
    case 'tudoOuNada':
      return 0.78;
  }
}

function buildPlayContext(
  attackerRatings: TeamRatings,
  defenderRatings: TeamRatings,
  attackerPosture: Posture,
  defenderPosture: Posture,
  attackerHomeFactor: number,
): PlayContext {
  let attackCtx = ((attackerRatings.attack / 100) * (attackerRatings.midfield / 100)) / 2;
  attackCtx *= getPostureAttackMultiplier(attackerPosture);
  if (attackerHomeFactor > 1) {
    attackCtx *= HOME_CONTEXT_ATTACK_BONUS;
  }

  const controlCtx = ((attackerRatings.defense / 100) * (attackerRatings.midfield / 100)) / 2;

  let pressureCtx = ((defenderRatings.defense / 100) * (defenderRatings.midfield / 100)) / 2;
  pressureCtx *= getPostureDefenseMultiplier(defenderPosture);

  const finishingCrowdMultiplier =
    attackerHomeFactor > 1 ? 1 + (attackerHomeFactor - 1) * HOME_FINISHING_CROWD_WEIGHT : 1;

  const qualityRaw =
    (attackerRatings.attack / 420 +
      attackerRatings.midfield / 840 -
      (defenderRatings.goalkeeping - 75) / 450) *
    finishingCrowdMultiplier;

  return {
    agressividade: (0.2 + attackCtx) / 2,
    controle: (0.3 + controlCtx) / 2,
    pressaoAdversaria: (0.1 + pressureCtx) / 2,
    qualidadeFinalizacao: Math.max(0.02, qualityRaw),
  };
}

function pickGoalkeeperId(starters: ReadonlyArray<PlayerMatchState>): string | undefined {
  const gk = starters.find((p) => p.isGoalkeeper && !p.redCard && !p.injured);
  return gk?.id ?? starters[0]?.id;
}

function pickWeightedPlayerId(
  starters: ReadonlyArray<PlayerMatchState>,
  rng: SeededRng,
  weightFn: (player: PlayerMatchState) => number,
): string | undefined {
  const candidates = starters.filter((p) => !p.redCard && !p.injured);
  if (candidates.length === 0) {
    return undefined;
  }

  return rng.pickWeighted(
    candidates.map((player) => ({
      item: player.id,
      weight: Math.max(0.01, weightFn(player)),
    })),
  );
}

function buildPlayerStats(
  starters: ReadonlyArray<PlayerMatchState>,
  teamId: string,
  durationMinutes: number,
  teamGoals: number,
  teamGoalsConceded: number,
  counters: Map<
    string,
    {
      goals: number;
      assists: number;
      shots: number;
      shotsOnTarget: number;
      saves: number;
      tackles: number;
      xg: number;
    }
  >,
): PlayerMatchStats[] {
  const resultBonus =
    teamGoals > teamGoalsConceded ? 0.4 : teamGoals === teamGoalsConceded ? 0.1 : -0.3;

  return starters.map((player) => {
    const c = counters.get(player.id) ?? {
      goals: 0,
      assists: 0,
      shots: 0,
      shotsOnTarget: 0,
      saves: 0,
      tackles: 0,
      xg: 0,
    };

    const cleanSheetBonus = player.isGoalkeeper && teamGoalsConceded === 0 ? 0.7 : 0;
    const rawRating =
      6.2 +
      resultBonus +
      cleanSheetBonus +
      c.goals * 1.1 +
      c.assists * 0.65 +
      c.saves * 0.22 +
      c.tackles * 0.12 +
      c.shotsOnTarget * 0.12 -
      (player.isGoalkeeper ? teamGoalsConceded * 0.25 : 0);

    return {
      playerId: player.id,
      teamId,
      minutesPlayed: durationMinutes,
      goals: c.goals,
      assists: c.assists,
      shots: c.shots,
      shotsOnTarget: c.shotsOnTarget,
      saves: c.saves,
      tackles: c.tackles,
      xg: roundTo(c.xg, 3),
      rating: roundTo(clamp(rawRating, 0, 10), 1),
      endEnergy: player.energy,
      yellowCards: player.yellowCards,
      redCard: player.redCard,
      injured: player.injured,
    };
  });
}

/**
 * Simula uma partida completa de forma pura e deterministica (sem I/O nem mutacao dos inputs).
 */
export function simulateMatch(input: MatchInput, injectedRng?: SeededRng): MatchResult {
  const rng = injectedRng ?? createSeededRng(input.config.seed);
  const { homeTeam, awayTeam, config } = input;
  const isFullMode = config.mode === 'full';

  const homeRatings = computeTeamRatings(homeTeam);
  const awayRatings = computeTeamRatings(awayTeam);
  const { attendance, homeFactor } = calculateAttendanceAndHomeFactor(homeTeam, awayTeam, config);

  const addedTime = calculateAddedTime(rng);
  const durationMinutes = rng.nextInt(90, 90 + addedTime);

  let homeGoals = 0;
  let awayGoals = 0;
  let possessionSide: 'home' | 'away' = rng.next() < 0.5 ? 'home' : 'away';

  let homePossessionMinutes = 0;
  let awayPossessionMinutes = 0;
  let homeShots = 0;
  let awayShots = 0;
  let homeShotsOnTarget = 0;
  let awayShotsOnTarget = 0;
  let homeXg = 0;
  let awayXg = 0;
  let homeTackles = 0;
  let awayTackles = 0;
  let homeSaves = 0;
  let awaySaves = 0;

  const events: MatchEvent[] = [];
  const playerCounters = new Map<
    string,
    {
      goals: number;
      assists: number;
      shots: number;
      shotsOnTarget: number;
      saves: number;
      tackles: number;
      xg: number;
    }
  >();

  const ensureCounter = (playerId: string | undefined) => {
    if (!playerId) {
      return undefined;
    }
    let entry = playerCounters.get(playerId);
    if (!entry) {
      entry = { goals: 0, assists: 0, shots: 0, shotsOnTarget: 0, saves: 0, tackles: 0, xg: 0 };
      playerCounters.set(playerId, entry);
    }
    return entry;
  };

  if (isFullMode) {
    events.push({
      minute: 0,
      type: 'inicioPartida',
      teamId: homeTeam.clubId,
      opponentTeamId: awayTeam.clubId,
      stateSequence: [],
      homeScore: 0,
      awayScore: 0,
    });
  }

  for (let minute = 1; minute <= durationMinutes; minute++) {
    const homeHasBall = possessionSide === 'home';
    const atkTeam = homeHasBall ? homeTeam : awayTeam;
    const defTeam = homeHasBall ? awayTeam : homeTeam;
    const atkRatings = homeHasBall ? homeRatings : awayRatings;
    const defRatings = homeHasBall ? awayRatings : homeRatings;

    if (homeHasBall) {
      homePossessionMinutes++;
    } else {
      awayPossessionMinutes++;
    }

    let attackPower = 1.5 * atkRatings.attack + atkRatings.midfield;
    if (homeHasBall && !config.neutralVenue) {
      attackPower *= homeFactor;
    }
    let defensePower = 1.5 * defRatings.defense + defRatings.midfield;
    if (!homeHasBall && !config.neutralVenue) {
      defensePower *= 1 + (homeFactor - 1) * HOME_DEFENSE_CROWD_WEIGHT;
    }

    const playChance = clamp(
      (attackPower - defensePower + PLAY_CHANCE_BASE_OFFSET) / PLAY_CHANCE_DIVISOR,
      MIN_PLAY_CHANCE,
      MAX_PLAY_CHANCE,
    );

    if (rng.next() < playChance) {
      const ctx = buildPlayContext(
        atkRatings,
        defRatings,
        atkTeam.tactics.postura,
        defTeam.tactics.postura,
        homeHasBall && !config.neutralVenue ? homeFactor : 1,
      );

      const outcome = simulatePlay(ctx, atkTeam.clubId, defTeam.clubId, rng, isFullMode);
      const shotXg = outcome.xg ?? 0;

      let authorPlayerId: string | undefined;
      let assistPlayerId: string | undefined;

      if (outcome.terminalState === 'gol') {
        if (homeHasBall) {
          homeGoals++;
          homeShots++;
          homeShotsOnTarget++;
          homeXg += shotXg;
        } else {
          awayGoals++;
          awayShots++;
          awayShotsOnTarget++;
          awayXg += shotXg;
        }

        if (isFullMode) {
          authorPlayerId = pickWeightedPlayerId(atkTeam.starters, rng, (p) =>
            p.isGoalkeeper ? 0.01 : p.position === 'ATA' ? p.attributes.finalizacao * 2.5 : p.attributes.finalizacao,
          );
          assistPlayerId = pickWeightedPlayerId(atkTeam.starters, rng, (p) =>
            p.id === authorPlayerId || p.isGoalkeeper
              ? 0.01
              : p.attributes.passe + p.attributes.visaoJogo,
          );
          const scorer = ensureCounter(authorPlayerId);
          if (scorer) {
            scorer.goals++;
            scorer.shots++;
            scorer.shotsOnTarget++;
            scorer.xg += shotXg;
          }
          const assister = ensureCounter(assistPlayerId);
          if (assister) {
            assister.assists++;
          }
        }

        possessionSide = homeHasBall ? 'away' : 'home';
      } else if (outcome.terminalState === 'defesaGoleiro') {
        if (homeHasBall) {
          homeShots++;
          homeShotsOnTarget++;
          homeXg += shotXg;
          awaySaves++;
        } else {
          awayShots++;
          awayShotsOnTarget++;
          awayXg += shotXg;
          homeSaves++;
        }

        if (isFullMode) {
          const shooterId = pickWeightedPlayerId(atkTeam.starters, rng, (p) =>
            p.isGoalkeeper ? 0.01 : p.attributes.finalizacao,
          );
          const shooter = ensureCounter(shooterId);
          if (shooter) {
            shooter.shots++;
            shooter.shotsOnTarget++;
            shooter.xg += shotXg;
          }
          authorPlayerId = pickGoalkeeperId(defTeam.starters);
          const gk = ensureCounter(authorPlayerId);
          if (gk) {
            gk.saves++;
          }
        }

        possessionSide = homeHasBall ? 'away' : 'home';
      } else if (outcome.terminalState === 'finalizacaoFora') {
        if (homeHasBall) {
          homeShots++;
          homeXg += shotXg;
        } else {
          awayShots++;
          awayXg += shotXg;
        }

        if (isFullMode) {
          authorPlayerId = pickWeightedPlayerId(atkTeam.starters, rng, (p) =>
            p.isGoalkeeper ? 0.01 : p.attributes.finalizacao,
          );
          const shooter = ensureCounter(authorPlayerId);
          if (shooter) {
            shooter.shots++;
            shooter.xg += shotXg;
          }
        }

        possessionSide = homeHasBall ? 'away' : 'home';
      } else {
        // desarme
        if (homeHasBall) {
          awayTackles++;
        } else {
          homeTackles++;
        }

        if (isFullMode) {
          authorPlayerId = pickWeightedPlayerId(defTeam.starters, rng, (p) =>
            p.isGoalkeeper ? 0.01 : p.attributes.defesa * 2 + p.attributes.fisico,
          );
          const tackler = ensureCounter(authorPlayerId);
          if (tackler) {
            tackler.tackles++;
          }
        }

        possessionSide = homeHasBall ? 'away' : 'home';
      }

      if (isFullMode) {
        events.push({
          minute,
          type: outcome.terminalState,
          teamId: outcome.authorTeamId,
          opponentTeamId: outcome.opponentTeamId,
          authorPlayerId,
          assistPlayerId,
          stateSequence: outcome.stateSequence,
          xg: outcome.xg !== undefined ? roundTo(outcome.xg, 3) : undefined,
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }
    } else {
      const atkControl = ((atkRatings.defense / 100) * (atkRatings.midfield / 100)) / 2;
      const defControl = ((defRatings.defense / 100) * (defRatings.midfield / 100)) / 2;
      const totalControl = atkControl + defControl;
      const keepPossessionProb = totalControl > 0 ? atkControl / totalControl : 0.5;

      if (rng.next() > keepPossessionProb) {
        possessionSide = homeHasBall ? 'away' : 'home';
      }
    }
  }

  if (isFullMode) {
    events.push({
      minute: durationMinutes,
      type: 'fimPartida',
      teamId: homeTeam.clubId,
      opponentTeamId: awayTeam.clubId,
      stateSequence: [],
      homeScore: homeGoals,
      awayScore: awayGoals,
    });
  }

  const penaltyShootout =
    homeGoals === awayGoals && config.allowPenalties
      ? simulatePenaltyShootout(homeTeam, awayTeam, homeRatings, awayRatings, rng)
      : undefined;

  const homePossessionPct = roundTo((homePossessionMinutes / durationMinutes) * 100, 1);
  const awayPossessionPct = roundTo(100 - homePossessionPct, 1);

  const playerStats = isFullMode
    ? [
        ...buildPlayerStats(
          homeTeam.starters,
          homeTeam.clubId,
          durationMinutes,
          homeGoals,
          awayGoals,
          playerCounters,
        ),
        ...buildPlayerStats(
          awayTeam.starters,
          awayTeam.clubId,
          durationMinutes,
          awayGoals,
          homeGoals,
          playerCounters,
        ),
      ]
    : [];

  return {
    schemaVersion: SCHEMA_VERSION,
    seed: config.seed,
    durationMinutes,
    homeTeamId: homeTeam.clubId,
    awayTeamId: awayTeam.clubId,
    homeGoals,
    awayGoals,
    penaltyShootout,
    stats: {
      homePossessionMinutes,
      awayPossessionMinutes,
      homePossessionPct,
      awayPossessionPct,
      homeShots,
      awayShots,
      homeShotsOnTarget,
      awayShotsOnTarget,
      homeXg: roundTo(homeXg, 3),
      awayXg: roundTo(awayXg, 3),
      homeTackles,
      awayTackles,
      homeSaves,
      awaySaves,
      attendance,
    },
    events,
    playerStats,
  };
}
