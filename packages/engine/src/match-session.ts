import { calculateAttendanceAndHomeFactor } from './attendance.js';
import {
  CORNER_AFTER_SAVE_CHANCE,
  COUNTER_AFTER_TACKLE_CHANCE,
  HOME_DEFENSE_CROWD_WEIGHT,
  MAX_PLAY_CHANCE,
  MAX_SUBSTITUTIONS_PER_TEAM,
  MIN_PLAY_CHANCE,
  OFFENSIVE_FOUL_SET_PIECE_CHANCE,
  PLAY_CHANCE_BASE_OFFSET,
  PLAY_CHANCE_DIVISOR,
} from './constants.js';
import { drainTeamEnergyInPlace } from './fatigue.js';
import { simulatePlay, type NonTerminalMarkovState } from './markov.js';
import {
  buildPlayContext,
  pushMatchEvent,
  resolveFoulDisciplineAndInjury,
} from './match-play-resolver.js';
import { buildParticipantStats } from './match-ratings.js';
import {
  buildInconsistentMap,
  calculateAddedTime,
  clamp,
  clonePlayer,
  cloneTactics,
  roundTo,
  type MatchSession,
  type MatchSessionLiveStats,
  type MatchSessionState,
  type PlayerCounters,
} from './match-session-types.js';
import { simulatePenaltyShootout } from './penalties.js';
import {
  selectCreator,
  selectDefender,
  selectGoalkeeper,
  selectShooter,
} from './player-selection.js';
import { createSeededRng, type SeededRng } from './rng.js';
import {
  SCHEMA_VERSION,
  type MatchEvent,
  type MatchInput,
  type MatchResult,
  type PlayerMatchState,
  type PlayerRole,
  type TacticalSetup,
} from './schemas.js';
import { computeTacticalModifiers, type TacticalModifiers } from './tactics.js';
import { computeEffectiveTeamRatings, type TeamRatings } from './team-ratings.js';

export type { MatchSession, MatchSessionLiveStats, MatchSessionState };

/**
 * Cria uma sessao interativa de simulacao minuto a minuto, suportando substituicoes,
 * mudancas taticas ao vivo e modo Fast Sim sem mutar o MatchInput original.
 */
export function createMatchSession(input: MatchInput, injectedRng?: SeededRng): MatchSession {
  const rng = injectedRng ?? createSeededRng(input.config.seed);
  const { homeTeam, awayTeam, config } = input;
  const isFullMode = config.mode === 'full';

  const fastClonePlayer = (player: PlayerMatchState): PlayerMatchState => ({ ...player });
  const homeStarters = isFullMode
    ? homeTeam.starters.map(clonePlayer)
    : homeTeam.starters.map(fastClonePlayer);
  const awayStarters = isFullMode
    ? awayTeam.starters.map(clonePlayer)
    : awayTeam.starters.map(fastClonePlayer);
  const homeBench = isFullMode
    ? homeTeam.bench.map(clonePlayer)
    : homeTeam.bench.map(fastClonePlayer);
  const awayBench = isFullMode
    ? awayTeam.bench.map(clonePlayer)
    : awayTeam.bench.map(fastClonePlayer);

  const homeParticipants: PlayerMatchState[] = isFullMode ? [...homeStarters] : [];
  const awayParticipants: PlayerMatchState[] = isFullMode ? [...awayStarters] : [];

  let homeTactics = cloneTactics(homeTeam.tactics);
  let awayTactics = cloneTactics(awayTeam.tactics);

  let rawInconsistent: Map<string, number> | undefined;
  if (
    homeStarters.some((p) => p.traits.includes('inconsistente')) ||
    awayStarters.some((p) => p.traits.includes('inconsistente')) ||
    homeBench.some((p) => p.traits.includes('inconsistente')) ||
    awayBench.some((p) => p.traits.includes('inconsistente'))
  ) {
    rawInconsistent = buildInconsistentMap(
      [...homeStarters, ...homeBench, ...awayStarters, ...awayBench],
      rng,
    );
  }
  const inconsistentModifiers =
    rawInconsistent && rawInconsistent.size > 0 ? rawInconsistent : undefined;

  let cachedHomeRatings = computeEffectiveTeamRatings(homeStarters, config, inconsistentModifiers);
  let cachedAwayRatings = computeEffectiveTeamRatings(awayStarters, config, inconsistentModifiers);
  let cachedHomeAttackTact = computeTacticalModifiers(
    homeTactics,
    awayTactics,
    homeStarters,
    awayStarters,
    config.pitchCondition,
  );
  let cachedAwayAttackTact = computeTacticalModifiers(
    awayTactics,
    homeTactics,
    awayStarters,
    homeStarters,
    config.pitchCondition,
  );
  let ratingsDirty = false;
  let tacticsDirty = false;

  const { attendance, homeFactor } = calculateAttendanceAndHomeFactor(homeTeam, awayTeam, config);
  const addedTime = calculateAddedTime(rng);
  const durationMinutes = rng.nextInt(90, 90 + addedTime);

  let currentMinute = 0;
  let homeGoals = 0;
  let awayGoals = 0;
  let homeSubsUsed = 0;
  let awaySubsUsed = 0;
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
  let finalized = false;

  const events: MatchEvent[] = [];
  const counters = new Map<string, PlayerCounters>();

  const ensureCounter = (playerId: string | undefined): PlayerCounters | undefined => {
    if (!playerId || !isFullMode) {
      return undefined;
    }
    let entry = counters.get(playerId);
    if (!entry) {
      entry = {
        minutesPlayed: 0,
        goals: 0,
        assists: 0,
        shots: 0,
        shotsOnTarget: 0,
        saves: 0,
        tackles: 0,
        xg: 0,
      };
      counters.set(playerId, entry);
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

  const resolvePlaySequence = (
    minute: number,
    atkIsHome: boolean,
    atkRatings: TeamRatings,
    defRatings: TeamRatings,
    initialState: NonTerminalMarkovState,
    allowFollowUp: boolean,
    counterQualityBonus = 0,
    precomputedTact?: TacticalModifiers,
  ): void => {
    const atkTeam = atkIsHome ? homeTeam : awayTeam;
    const defTeam = atkIsHome ? awayTeam : homeTeam;
    const atkPlayers = atkIsHome ? homeStarters : awayStarters;
    const defPlayers = atkIsHome ? awayStarters : homeStarters;
    const atkTactics = atkIsHome ? homeTactics : awayTactics;
    const defTactics = atkIsHome ? awayTactics : homeTactics;
    const atkHomeFactor = atkIsHome && !config.neutralVenue ? homeFactor : 1;

    const shooter = selectShooter(atkPlayers, rng);
    const defenderGk = selectGoalkeeper(defPlayers);
    const { playContext, tact } = buildPlayContext(
      config,
      atkRatings,
      defRatings,
      atkTactics,
      defTactics,
      atkPlayers,
      defPlayers,
      atkHomeFactor,
      shooter,
      defenderGk,
      counterQualityBonus,
      precomputedTact,
    );

    const outcome = simulatePlay(
      playContext,
      atkTeam.clubId,
      defTeam.clubId,
      rng,
      isFullMode,
      initialState,
    );

    const shotXg = outcome.xg ?? 0;
    let authorPlayerId: string | undefined;
    let assistPlayerId: string | undefined;

    if (outcome.terminalState === 'gol') {
      if (atkIsHome) {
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
        authorPlayerId = shooter?.id;
        const creator = selectCreator(atkPlayers, authorPlayerId, rng);
        assistPlayerId = creator?.id;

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

        pushMatchEvent(events, {
          minute,
          type: 'gol',
          teamId: outcome.authorTeamId,
          opponentTeamId: outcome.opponentTeamId,
          authorPlayerId,
          assistPlayerId,
          stateSequence: outcome.stateSequence,
          xg: shotXg,
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }

      possessionSide = atkIsHome ? 'away' : 'home';
    } else if (outcome.terminalState === 'defesaGoleiro') {
      if (atkIsHome) {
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

      const shooterCounter = ensureCounter(shooter?.id);
      if (shooterCounter) {
        shooterCounter.shots++;
        shooterCounter.shotsOnTarget++;
        shooterCounter.xg += shotXg;
      }

      authorPlayerId = defenderGk?.id;
      const gkCounter = ensureCounter(authorPlayerId);
      if (gkCounter) {
        gkCounter.saves++;
      }

      possessionSide = atkIsHome ? 'away' : 'home';

      if (isFullMode) {
        pushMatchEvent(events, {
          minute,
          type: 'defesaGoleiro',
          teamId: outcome.authorTeamId,
          opponentTeamId: outcome.opponentTeamId,
          authorPlayerId,
          stateSequence: outcome.stateSequence,
          xg: shotXg,
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }

      if (allowFollowUp && rng.next() < CORNER_AFTER_SAVE_CHANCE) {
        possessionSide = atkIsHome ? 'home' : 'away';
        if (isFullMode) {
          events.push({
            minute,
            type: 'escanteio',
            teamId: atkTeam.clubId,
            opponentTeamId: defTeam.clubId,
            stateSequence: ['escanteio'],
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
        }
        resolvePlaySequence(minute, atkIsHome, atkRatings, defRatings, 'escanteio', false);
      }
    } else if (outcome.terminalState === 'finalizacaoFora') {
      if (atkIsHome) {
        homeShots++;
        homeXg += shotXg;
      } else {
        awayShots++;
        awayXg += shotXg;
      }

      authorPlayerId = shooter?.id;
      const shooterCounter = ensureCounter(authorPlayerId);
      if (shooterCounter) {
        shooterCounter.shots++;
        shooterCounter.xg += shotXg;
      }

      possessionSide = atkIsHome ? 'away' : 'home';

      if (isFullMode) {
        pushMatchEvent(events, {
          minute,
          type: 'finalizacaoFora',
          teamId: outcome.authorTeamId,
          opponentTeamId: outcome.opponentTeamId,
          authorPlayerId,
          stateSequence: outcome.stateSequence,
          xg: shotXg,
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }
    } else if (outcome.terminalState === 'desarme') {
      if (atkIsHome) {
        awayTackles++;
      } else {
        homeTackles++;
      }

      if (isFullMode) {
        const tackler = selectDefender(defPlayers, rng);
        authorPlayerId = tackler?.id;
        const tacklerCounter = ensureCounter(authorPlayerId);
        if (tacklerCounter) {
          tacklerCounter.tackles++;
        }

        events.push({
          minute,
          type: 'desarme',
          teamId: outcome.authorTeamId,
          opponentTeamId: outcome.opponentTeamId,
          authorPlayerId,
          stateSequence: outcome.stateSequence,
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }

      possessionSide = atkIsHome ? 'away' : 'home';

      const defTactForCounter = atkIsHome ? cachedAwayAttackTact : cachedHomeAttackTact;
      const counterChance = clamp(
        COUNTER_AFTER_TACKLE_CHANCE + defTactForCounter.counterAttackChanceBonus,
        0,
        0.55,
      );

      if (allowFollowUp && rng.next() < counterChance) {
        if (isFullMode) {
          events.push({
            minute,
            type: 'contraAtaque',
            teamId: defTeam.clubId,
            opponentTeamId: atkTeam.clubId,
            authorPlayerId,
            stateSequence: ['contraAtaque'],
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
        }
        resolvePlaySequence(
          minute,
          !atkIsHome,
          defRatings,
          atkRatings,
          'contraAtaque',
          false,
          defTactForCounter.counterAttackQualityBonus,
        );
      }
    } else {
      const foulMaker = selectDefender(defPlayers, rng);
      const victim = shooter;

      if (isFullMode) {
        events.push({
          minute,
          type: 'falta',
          teamId: outcome.authorTeamId,
          opponentTeamId: outcome.opponentTeamId,
          authorPlayerId: foulMaker?.id,
          stateSequence: outcome.stateSequence,
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }

      const { ratingsOrTacticsDirty } = resolveFoulDisciplineAndInjury({
        minute,
        foulMaker,
        victim,
        defTeamId: defTeam.clubId,
        atkTeamId: atkTeam.clubId,
        defenderFoulMultiplier: tact.defenderFoulMultiplier,
        homeGoals,
        awayGoals,
        isFullMode,
        events,
        rng,
      });
      if (ratingsOrTacticsDirty) {
        ratingsDirty = true;
        tacticsDirty = true;
      }

      possessionSide = atkIsHome ? 'home' : 'away';
      if (allowFollowUp && outcome.inOffensiveZone && rng.next() < OFFENSIVE_FOUL_SET_PIECE_CHANCE) {
        resolvePlaySequence(minute, atkIsHome, atkRatings, defRatings, 'bolaParada', false);
      }
    }
  };

  const getState = (): MatchSessionState => {
    const totalPoss = homePossessionMinutes + awayPossessionMinutes;
    const homePossPct =
      totalPoss > 0 ? roundTo((homePossessionMinutes / totalPoss) * 100, 1) : 50;
    const awayPossPct = totalPoss > 0 ? roundTo(100 - homePossPct, 1) : 50;

    return {
      currentMinute,
      durationMinutes,
      isFinished: currentMinute >= durationMinutes,
      homeGoals,
      awayGoals,
      homeSubsUsed,
      awaySubsUsed,
      homeStarters: homeStarters.map(clonePlayer),
      awayStarters: awayStarters.map(clonePlayer),
      homeBench: homeBench.map(clonePlayer),
      awayBench: awayBench.map(clonePlayer),
      homeTactics: cloneTactics(homeTactics),
      awayTactics: cloneTactics(awayTactics),
      liveStats: {
        homePossessionPct: homePossPct,
        awayPossessionPct: awayPossPct,
        homeShots,
        awayShots,
        homeShotsOnTarget,
        awayShotsOnTarget,
        homeXg: roundTo(homeXg, 3),
        awayXg: roundTo(awayXg, 3),
      },
      events: [...events],
    };
  };

  const advanceOneMinute = (): void => {
    if (currentMinute >= durationMinutes) {
      return;
    }

    currentMinute++;

    drainTeamEnergyInPlace(homeStarters, homeTactics.intensidadeMarcacao, currentMinute);
    drainTeamEnergyInPlace(awayStarters, awayTactics.intensidadeMarcacao, currentMinute);

    if (isFullMode) {
      for (const p of homeStarters) {
        if (!p.redCard && !p.injured) {
          const c = ensureCounter(p.id);
          if (c) c.minutesPlayed++;
        }
      }
      for (const p of awayStarters) {
        if (!p.redCard && !p.injured) {
          const c = ensureCounter(p.id);
          if (c) c.minutesPlayed++;
        }
      }
    }

    if (ratingsDirty || isFullMode || currentMinute % 10 === 1) {
      cachedHomeRatings = computeEffectiveTeamRatings(homeStarters, config, inconsistentModifiers);
      cachedAwayRatings = computeEffectiveTeamRatings(awayStarters, config, inconsistentModifiers);
      ratingsDirty = false;
    }

    if (tacticsDirty) {
      cachedHomeAttackTact = computeTacticalModifiers(
        homeTactics,
        awayTactics,
        homeStarters,
        awayStarters,
        config.pitchCondition,
      );
      cachedAwayAttackTact = computeTacticalModifiers(
        awayTactics,
        homeTactics,
        awayStarters,
        homeStarters,
        config.pitchCondition,
      );
      tacticsDirty = false;
    }

    const homeHasBall = possessionSide === 'home';
    const atkRatings = homeHasBall ? cachedHomeRatings : cachedAwayRatings;
    const defRatings = homeHasBall ? cachedAwayRatings : cachedHomeRatings;

    if (homeHasBall) {
      homePossessionMinutes++;
    } else {
      awayPossessionMinutes++;
    }

    const tact = homeHasBall ? cachedHomeAttackTact : cachedAwayAttackTact;

    let attackPower = 1.5 * atkRatings.attack + atkRatings.midfield;
    if (homeHasBall && !config.neutralVenue) {
      attackPower *= homeFactor;
    }
    let defensePower = 1.5 * defRatings.defense + defRatings.midfield;
    if (!homeHasBall && !config.neutralVenue) {
      defensePower *= 1 + (homeFactor - 1) * HOME_DEFENSE_CROWD_WEIGHT;
    }

    const playChance = clamp(
      (attackPower - defensePower + PLAY_CHANCE_BASE_OFFSET + tact.playChanceOffsetDelta) /
        PLAY_CHANCE_DIVISOR,
      MIN_PLAY_CHANCE,
      MAX_PLAY_CHANCE,
    );

    if (rng.next() < playChance) {
      resolvePlaySequence(
        currentMinute,
        homeHasBall,
        atkRatings,
        defRatings,
        'posseIntermediaria',
        true,
        0,
        tact,
      );
    } else {
      const atkControl =
        (((atkRatings.defense / 100) * (atkRatings.midfield / 100)) / 2) *
        tact.controlDisputeMultiplier;
      const defControl = ((defRatings.defense / 100) * (defRatings.midfield / 100)) / 2;
      const totalControl = atkControl + defControl;
      const keepPossessionProb = totalControl > 0 ? atkControl / totalControl : 0.5;

      if (rng.next() > keepPossessionProb) {
        possessionSide = homeHasBall ? 'away' : 'home';
      }
    }
  };

  const stepMinute = (): MatchSessionState => {
    advanceOneMinute();
    return getState();
  };

  const applySubstitution = (
    side: 'home' | 'away',
    outPlayerId: string,
    inPlayerId: string,
    newRole?: PlayerRole,
  ): boolean => {
    if (currentMinute >= durationMinutes) {
      return false;
    }

    const starters = side === 'home' ? homeStarters : awayStarters;
    const bench = side === 'home' ? homeBench : awayBench;
    const participants = side === 'home' ? homeParticipants : awayParticipants;
    const subsUsed = side === 'home' ? homeSubsUsed : awaySubsUsed;

    if (subsUsed >= MAX_SUBSTITUTIONS_PER_TEAM) {
      return false;
    }

    const outIdx = starters.findIndex((p) => p.id === outPlayerId && !p.redCard);
    const inIdx = bench.findIndex((p) => p.id === inPlayerId && !p.redCard && !p.injured);

    if (outIdx === -1 || inIdx === -1) {
      return false;
    }

    const outPlayer = starters[outIdx]!;
    const inPlayer = bench[inIdx]!;

    inPlayer.assignedPosition = outPlayer.assignedPosition ?? outPlayer.position;
    inPlayer.assignedSide = outPlayer.assignedSide ?? outPlayer.preferredSide;
    inPlayer.role = newRole ?? outPlayer.role;

    starters[outIdx] = inPlayer;
    bench.splice(inIdx, 1);
    if (isFullMode) {
      participants.push(inPlayer);
    }
    ratingsDirty = true;
    tacticsDirty = true;

    if (side === 'home') {
      homeSubsUsed++;
    } else {
      awaySubsUsed++;
    }

    if (isFullMode) {
      events.push({
        minute: currentMinute,
        type: 'substituicao',
        teamId: side === 'home' ? homeTeam.clubId : awayTeam.clubId,
        opponentTeamId: side === 'home' ? awayTeam.clubId : homeTeam.clubId,
        authorPlayerId: inPlayer.id,
        assistPlayerId: outPlayer.id,
        stateSequence: [],
        homeScore: homeGoals,
        awayScore: awayGoals,
      });
    }

    return true;
  };

  const updateTactics = (side: 'home' | 'away', patch: Partial<TacticalSetup>): void => {
    const current = side === 'home' ? homeTactics : awayTactics;
    const updated: TacticalSetup = {
      ...current,
      ...patch,
      roleBySlot: patch.roleBySlot ? { ...patch.roleBySlot } : { ...current.roleBySlot },
    };
    if (side === 'home') {
      homeTactics = updated;
    } else {
      awayTactics = updated;
    }
    ratingsDirty = true;
    tacticsDirty = true;
  };

  const finish = (): MatchResult => {
    while (currentMinute < durationMinutes) {
      advanceOneMinute();
    }

    if (isFullMode && !finalized) {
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
    finalized = true;

    const finalHomeRatings = computeEffectiveTeamRatings(
      homeStarters,
      config,
      inconsistentModifiers,
      homeGoals === awayGoals && config.allowPenalties,
    );
    const finalAwayRatings = computeEffectiveTeamRatings(
      awayStarters,
      config,
      inconsistentModifiers,
      homeGoals === awayGoals && config.allowPenalties,
    );

    const penaltyShootout =
      homeGoals === awayGoals && config.allowPenalties
        ? simulatePenaltyShootout(homeTeam, awayTeam, finalHomeRatings, finalAwayRatings, rng)
        : undefined;

    const homePossessionPct = roundTo((homePossessionMinutes / durationMinutes) * 100, 1);
    const awayPossessionPct = roundTo(100 - homePossessionPct, 1);

    const playerStats = isFullMode
      ? [
          ...buildParticipantStats(
            homeParticipants,
            homeTeam.clubId,
            homeGoals,
            awayGoals,
            counters,
          ),
          ...buildParticipantStats(
            awayParticipants,
            awayTeam.clubId,
            awayGoals,
            homeGoals,
            counters,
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
  };

  return {
    getState,
    stepMinute,
    applySubstitution,
    updateTactics,
    finish,
  };
}
