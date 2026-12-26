import { calculateAttendanceAndHomeFactor } from './attendance.js';
import {
  BASE_PLAY_CHANCE,
  MAX_PLAY_CHANCE,
  MAX_SUBSTITUTIONS_PER_TEAM,
  MIN_PLAY_CHANCE,
} from './constants.js';
import { drainTeamEnergyInPlace } from './fatigue.js';
import {
  createFastPlayResult,
  mirrorZone,
  simulatePlay,
  simulatePlayFast,
  type FieldZoneState,
  type PlayContext,
} from './markov.js';
import {
  fillPlayContextInPlace,
  pushMatchEvent,
  resolveFoulDisciplineAndInjury,
} from './match-play-resolver.js';
import { buildParticipantStats, computeLivePlayerRatings } from './match-ratings.js';
import {
  buildInconsistentMap,
  calculateAddedTime,
  clamp,
  clonePlayer,
  cloneTactics,
  createEmptyPlayerCounters,
  roundTo,
  type MatchSession,
  type MatchSessionLiveStats,
  type MatchSessionState,
  type PlayerCounters,
} from './match-session-types.js';
import { createMatchTelemetryCollector } from './match-telemetry.js';
import { simulatePenaltyShootout } from './penalties.js';
import {
  createTeamSelectionCache,
  pickCachedDefender,
  pickCachedShooter,
  refreshTeamSelectionCache,
  selectCreator,
  selectDefender,
  selectGoalkeeper,
  selectPenaltyTaker,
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
import { computeTacticalModifiers } from './tactics.js';
import { computeEffectiveTeamRatings } from './team-ratings.js';

export type { MatchSession, MatchSessionLiveStats, MatchSessionState };

function hasInconsistentTrait(players: ReadonlyArray<PlayerMatchState>): boolean {
  for (let i = 0; i < players.length; i++) {
    if (players[i]!.traits.includes('inconsistente')) {
      return true;
    }
  }
  return false;
}

/**
 * Cria uma sessao interativa de simulacao minuto a minuto com Cadeia de Markov em ciclo fechado,
 * suportando substituicoes, mudancas taticas ao vivo e modo Fast Sim sem mutar o MatchInput.
 */
export function createMatchSession(input: MatchInput, injectedRng?: SeededRng): MatchSession {
  const rng = injectedRng ?? createSeededRng(input.config.seed);
  const { homeTeam, awayTeam, config } = input;
  const isFullMode = config.mode === 'full';
  const maxSubsPerTeam = config.maxSubstitutions ?? MAX_SUBSTITUTIONS_PER_TEAM;

  const fastClonePlayer = (player: PlayerMatchState): PlayerMatchState => ({ ...player });
  const homeStarters = isFullMode
    ? homeTeam.starters.map(clonePlayer)
    : homeTeam.starters.map(fastClonePlayer);
  const awayStarters = isFullMode
    ? awayTeam.starters.map(clonePlayer)
    : awayTeam.starters.map(fastClonePlayer);
  let homeBench: PlayerMatchState[] | undefined = isFullMode
    ? homeTeam.bench.map(clonePlayer)
    : undefined;
  let awayBench: PlayerMatchState[] | undefined = isFullMode
    ? awayTeam.bench.map(clonePlayer)
    : undefined;

  const ensureHomeBench = (): PlayerMatchState[] => {
    if (!homeBench) {
      homeBench = homeTeam.bench.map(fastClonePlayer);
    }
    return homeBench;
  };
  const ensureAwayBench = (): PlayerMatchState[] => {
    if (!awayBench) {
      awayBench = awayTeam.bench.map(fastClonePlayer);
    }
    return awayBench;
  };

  const homeParticipants: PlayerMatchState[] = isFullMode ? [...homeStarters] : [];
  const awayParticipants: PlayerMatchState[] = isFullMode ? [...awayStarters] : [];

  let homeTactics: TacticalSetup = isFullMode ? cloneTactics(homeTeam.tactics) : homeTeam.tactics;
  let awayTactics: TacticalSetup = isFullMode ? cloneTactics(awayTeam.tactics) : awayTeam.tactics;

  let inconsistentModifiers: Map<string, number> | undefined;
  if (
    hasInconsistentTrait(homeStarters) ||
    hasInconsistentTrait(awayStarters) ||
    hasInconsistentTrait(homeTeam.bench) ||
    hasInconsistentTrait(awayTeam.bench)
  ) {
    const rawInconsistent = buildInconsistentMap(
      [...homeStarters, ...homeTeam.bench, ...awayStarters, ...awayTeam.bench],
      rng,
    );
    if (rawInconsistent.size > 0) {
      inconsistentModifiers = rawInconsistent;
    }
  }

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
  const homeSelectionCache = createTeamSelectionCache(homeStarters);
  const awaySelectionCache = createTeamSelectionCache(awayStarters);

  let ratingsDirty = false;
  let tacticsDirty = false;
  let selectionDirty = false;

  const { attendance, homeBonusPoints } = calculateAttendanceAndHomeFactor(
    homeTeam,
    awayTeam,
    config,
  );
  const addedTime = calculateAddedTime(rng);
  const durationMinutes = rng.nextInt(90, 90 + addedTime);

  let currentMinute = 0;
  let homeGoals = 0;
  let awayGoals = 0;
  let homeSubsUsed = 0;
  let awaySubsUsed = 0;

  const kickoffSide: 'home' | 'away' = rng.next() < 0.5 ? 'home' : 'away';
  let possessionSide: 'home' | 'away' = kickoffSide;
  let currentZone: FieldZoneState = 'posseIntermediaria';
  let afterDefensiveTackle = false;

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
  const telemetryCollector = isFullMode
    ? createMatchTelemetryCollector(config.seed, homeTeam.clubId, awayTeam.clubId)
    : undefined;
  const reusablePlayContext: PlayContext = {
    deltaAtk: 0,
    deltaCtrl: 0,
    deltaFin: 0,
    qualidadeMedia: 0,
  };
  const reusableFastResult = createFastPlayResult();

  const ensureCounter = (playerId: string | undefined): PlayerCounters | undefined => {
    if (!playerId || !isFullMode) {
      return undefined;
    }
    let entry = counters.get(playerId);
    if (!entry) {
      entry = createEmptyPlayerCounters();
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

  const refreshCachesIfDirty = (): void => {
    if (selectionDirty) {
      refreshTeamSelectionCache(homeSelectionCache, homeStarters);
      refreshTeamSelectionCache(awaySelectionCache, awayStarters);
      selectionDirty = false;
    }
    if (ratingsDirty) {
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
      maxSubstitutions: maxSubsPerTeam,
      currentZone,
      possessionSide,
      homeStarters: homeStarters.map(clonePlayer),
      awayStarters: awayStarters.map(clonePlayer),
      homeBench: (homeBench ?? homeTeam.bench).map(clonePlayer),
      awayBench: (awayBench ?? awayTeam.bench).map(clonePlayer),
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
      ...(telemetryCollector
        ? {
            telemetry: telemetryCollector.snapshot(),
            livePlayerRatings: computeLivePlayerRatings(
              homeStarters,
              awayStarters,
              homeGoals,
              awayGoals,
              counters,
            ),
          }
        : {}),
    };
  };

  const advanceOneMinute = (): void => {
    if (currentMinute >= durationMinutes) {
      return;
    }

    currentMinute++;

    // Reset oficial do 2o tempo: posse inverte vs kick-off do 1o tempo em posseIntermediaria
    if (currentMinute === 46) {
      possessionSide = kickoffSide === 'home' ? 'away' : 'home';
      currentZone = 'posseIntermediaria';
      afterDefensiveTackle = false;
      if (isFullMode) {
        const restartTeamId = possessionSide === 'home' ? homeTeam.clubId : awayTeam.clubId;
        const otherTeamId = possessionSide === 'home' ? awayTeam.clubId : homeTeam.clubId;
        events.push({
          minute: 46,
          type: 'inicioSegundoTempo',
          teamId: restartTeamId,
          opponentTeamId: otherTeamId,
          stateSequence: ['posseIntermediaria'],
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }
    }

    drainTeamEnergyInPlace(homeStarters, homeTactics.intensidadeMarcacao, currentMinute);
    drainTeamEnergyInPlace(awayStarters, awayTactics.intensidadeMarcacao, currentMinute);

    if (isFullMode) {
      for (let i = 0; i < homeStarters.length; i++) {
        const p = homeStarters[i]!;
        if (!p.redCard && !p.injured) {
          const c = ensureCounter(p.id);
          if (c) c.minutesPlayed++;
        }
      }
      for (let i = 0; i < awayStarters.length; i++) {
        const p = awayStarters[i]!;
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

    if (tacticsDirty || selectionDirty) {
      refreshCachesIfDirty();
    }

    const homeHasBall = possessionSide === 'home';
    const atkRatings = homeHasBall ? cachedHomeRatings : cachedAwayRatings;
    const defRatings = homeHasBall ? cachedAwayRatings : cachedHomeRatings;
    const tact = homeHasBall ? cachedHomeAttackTact : cachedAwayAttackTact;

    if (homeHasBall) {
      homePossessionMinutes++;
    } else {
      awayPossessionMinutes++;
    }

    if (telemetryCollector) {
      telemetryCollector.recordMinuteTick({
        minute: currentMinute,
        possessionSide,
        zone: currentZone,
        homeStarters,
        awayStarters,
        homeTactics,
        awayTactics,
        ensureCounter,
      });
    }

    const homeAtkBonus = homeHasBall && !config.neutralVenue ? homeBonusPoints : 0;
    const homeDefBonus = !homeHasBall && !config.neutralVenue ? homeBonusPoints : 0;

    const atkEff = atkRatings.attack + homeAtkBonus + (tact.agressividadeMultiplier - 1) * 40;
    const meiAtkEff = atkRatings.midfield + homeAtkBonus;
    const defAtkEff = atkRatings.defense + homeAtkBonus;
    const defEff = defRatings.defense + homeDefBonus + (tact.pressaoAdversariaMultiplier - 1) * 45;
    const meiDefEff = defRatings.midfield + homeDefBonus;

    const deltaAtkMacro = clamp(
      (atkEff * 0.6 + meiAtkEff * 0.4 - (defEff * 0.6 + meiDefEff * 0.4)) / 100,
      -1,
      1,
    );
    const qualidadeMediaMacro = clamp(
      ((atkRatings.attack + atkRatings.midfield + defRatings.defense + defRatings.midfield) / 4 -
        70) /
        100,
      -1,
      1,
    );

    const playChance = clamp(
      BASE_PLAY_CHANCE +
        0.2 * deltaAtkMacro +
        0.04 * qualidadeMediaMacro +
        tact.playChanceOffsetDelta / 500,
      MIN_PLAY_CHANCE,
      MAX_PLAY_CHANCE,
    );

    if (rng.next() < playChance) {
      const atkSel = homeHasBall ? homeSelectionCache : awaySelectionCache;
      const defSel = homeHasBall ? awaySelectionCache : homeSelectionCache;

      const shooter = isFullMode
        ? selectShooter(homeHasBall ? homeStarters : awayStarters, rng)
        : pickCachedShooter(atkSel, rng);
      const penaltyTaker = isFullMode
        ? selectPenaltyTaker(homeHasBall ? homeStarters : awayStarters)
        : atkSel.penaltyTaker;
      const defenderGk = isFullMode
        ? selectGoalkeeper(homeHasBall ? awayStarters : homeStarters)
        : defSel.goalkeeper;

      fillPlayContextInPlace(
        reusablePlayContext,
        config,
        homeHasBall,
        homeBonusPoints,
        atkRatings,
        defRatings,
        tact,
        shooter,
        penaltyTaker,
        defenderGk,
        afterDefensiveTackle,
      );

      if (!isFullMode) {
        simulatePlayFast(reusablePlayContext, rng, currentZone, reusableFastResult);

        if (homeHasBall) {
          homeGoals += reusableFastResult.goals;
          homeShots += reusableFastResult.shots;
          homeShotsOnTarget += reusableFastResult.shotsOnTarget;
          homeXg += reusableFastResult.totalXg;
          awaySaves += reusableFastResult.saves;
          awayTackles += reusableFastResult.tackles;
        } else {
          awayGoals += reusableFastResult.goals;
          awayShots += reusableFastResult.shots;
          awayShotsOnTarget += reusableFastResult.shotsOnTarget;
          awayXg += reusableFastResult.totalXg;
          homeSaves += reusableFastResult.saves;
          homeTackles += reusableFastResult.tackles;
        }

        if (reusableFastResult.fouls > 0) {
          const defTeamId = homeHasBall ? awayTeam.clubId : homeTeam.clubId;
          const atkTeamId = homeHasBall ? homeTeam.clubId : awayTeam.clubId;
          for (let f = 0; f < reusableFastResult.fouls; f++) {
            const foulMaker = pickCachedDefender(defSel, rng);
            const { ratingsOrTacticsDirty } = resolveFoulDisciplineAndInjury({
              minute: currentMinute,
              foulMaker,
              victim: shooter,
              defTeamId,
              atkTeamId,
              defenderFoulMultiplier: tact.defenderFoulMultiplier,
              homeGoals,
              awayGoals,
              isFullMode: false,
              events,
              rng,
            });
            if (ratingsOrTacticsDirty) {
              ratingsDirty = true;
              tacticsDirty = true;
              selectionDirty = true;
            }
          }
        }

        currentZone = reusableFastResult.nextZone;
        afterDefensiveTackle = reusableFastResult.afterDefensiveTackle;
        if (reusableFastResult.flipPossession) {
          possessionSide = homeHasBall ? 'away' : 'home';
        }
        return;
      }

      const atkTeam = homeHasBall ? homeTeam : awayTeam;
      const defTeam = homeHasBall ? awayTeam : homeTeam;
      const atkPlayers = homeHasBall ? homeStarters : awayStarters;
      const defPlayers = homeHasBall ? awayStarters : homeStarters;

      const outcome = simulatePlay(
        reusablePlayContext,
        atkTeam.clubId,
        defTeam.clubId,
        rng,
        true,
        currentZone,
      );

      let currentShooter = shooter;
      const playStartedInDefZone = currentZone === 'posseDefensiva';
      let fromRebound = false;
      let fromCounterAttack = false;
      let lastDefenderErrorPlayer: PlayerMatchState | undefined;
      for (let i = 0; i < outcome.subEvents.length; i++) {
        const sub = outcome.subEvents[i]!;
        const teamId = sub.authorSide === 'attacker' ? atkTeam.clubId : defTeam.clubId;
        const oppTeamId = sub.authorSide === 'attacker' ? defTeam.clubId : atkTeam.clubId;

        if (sub.type === 'gol') {
          const shotXg = sub.xg ?? 0;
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

          const scorerPlayer = sub.isPenalty ? (penaltyTaker ?? currentShooter) : currentShooter;
          const authorPlayerId = scorerPlayer?.id;
          const assistPlayer = sub.isPenalty
            ? undefined
            : selectCreator(atkPlayers, authorPlayerId, rng);
          const assistPlayerId = assistPlayer?.id;

          const scorerCounter = ensureCounter(authorPlayerId);
          if (scorerCounter) {
            scorerCounter.goals++;
            scorerCounter.shots++;
            scorerCounter.shotsOnTarget++;
            scorerCounter.xg += shotXg;
          }
          const assisterCounter = ensureCounter(assistPlayerId);
          if (assisterCounter) {
            assisterCounter.assists++;
          }

          const eventIndex = events.length;
          pushMatchEvent(events, {
            minute: currentMinute,
            type: 'gol',
            teamId,
            opponentTeamId: oppTeamId,
            authorPlayerId,
            assistPlayerId,
            stateSequence: sub.stateSequence,
            xg: shotXg,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
          if (telemetryCollector) {
            telemetryCollector.recordShot({
              minute: currentMinute,
              atkSide: homeHasBall ? 'home' : 'away',
              shooter: scorerPlayer,
              assistPlayer,
              defenderGk,
              defenderErrorPlayer: lastDefenderErrorPlayer,
              xg: shotXg,
              outcome: 'gol',
              isPenalty: Boolean(sub.isPenalty),
              isRebound: fromRebound,
              isFromCounterAttack: fromCounterAttack,
              eventIndex,
              ensureCounter,
            });
          }
          fromRebound = false;
        } else if (sub.type === 'defesaGoleiro') {
          const shotXg = sub.xg ?? 0;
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

          const shooterPlayer = sub.isPenalty ? (penaltyTaker ?? currentShooter) : currentShooter;
          const shooterCounter = ensureCounter(shooterPlayer?.id);
          if (shooterCounter) {
            shooterCounter.shots++;
            shooterCounter.shotsOnTarget++;
            shooterCounter.xg += shotXg;
          }

          const gkId = defenderGk?.id;
          const gkCounter = ensureCounter(gkId);
          if (gkCounter) {
            gkCounter.saves++;
          }

          const eventIndex = events.length;
          pushMatchEvent(events, {
            minute: currentMinute,
            type: 'defesaGoleiro',
            teamId,
            opponentTeamId: oppTeamId,
            authorPlayerId: gkId,
            stateSequence: sub.stateSequence,
            xg: shotXg,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
          if (telemetryCollector) {
            telemetryCollector.recordShot({
              minute: currentMinute,
              atkSide: homeHasBall ? 'home' : 'away',
              shooter: shooterPlayer,
              assistPlayer: undefined,
              defenderGk,
              defenderErrorPlayer: lastDefenderErrorPlayer,
              xg: shotXg,
              outcome: 'defesaGoleiro',
              isPenalty: Boolean(sub.isPenalty),
              isRebound: fromRebound,
              isFromCounterAttack: fromCounterAttack,
              eventIndex,
              ensureCounter,
            });
          }
          fromRebound = false;
        } else if (sub.type === 'finalizacaoFora') {
          const shotXg = sub.xg ?? 0;
          if (homeHasBall) {
            homeShots++;
            homeXg += shotXg;
          } else {
            awayShots++;
            awayXg += shotXg;
          }

          const shooterPlayer = sub.isPenalty ? (penaltyTaker ?? currentShooter) : currentShooter;
          const shooterCounter = ensureCounter(shooterPlayer?.id);
          if (shooterCounter) {
            shooterCounter.shots++;
            shooterCounter.xg += shotXg;
          }

          const eventIndex = events.length;
          pushMatchEvent(events, {
            minute: currentMinute,
            type: 'finalizacaoFora',
            teamId,
            opponentTeamId: oppTeamId,
            authorPlayerId: shooterPlayer?.id,
            stateSequence: sub.stateSequence,
            xg: shotXg,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
          if (telemetryCollector) {
            telemetryCollector.recordShot({
              minute: currentMinute,
              atkSide: homeHasBall ? 'home' : 'away',
              shooter: shooterPlayer,
              assistPlayer: undefined,
              defenderGk,
              defenderErrorPlayer: lastDefenderErrorPlayer,
              xg: shotXg,
              outcome: 'finalizacaoFora',
              isPenalty: Boolean(sub.isPenalty),
              isRebound: fromRebound,
              isFromCounterAttack: fromCounterAttack,
              eventIndex,
              ensureCounter,
            });
          }
          fromRebound = false;
        } else if (sub.type === 'desarme') {
          if (homeHasBall) {
            awayTackles++;
          } else {
            homeTackles++;
          }
          const tackler = selectDefender(defPlayers, rng);
          const tacklerCounter = ensureCounter(tackler?.id);
          if (tacklerCounter) {
            tacklerCounter.tackles++;
          }
          if (playStartedInDefZone) {
            lastDefenderErrorPlayer = tackler;
          }
          events.push({
            minute: currentMinute,
            type: 'desarme',
            teamId,
            opponentTeamId: oppTeamId,
            authorPlayerId: tackler?.id,
            stateSequence: sub.stateSequence,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
          if (telemetryCollector) {
            telemetryCollector.recordDefensiveAction({
              minute: currentMinute,
              defSide: homeHasBall ? 'away' : 'home',
              zone: currentZone,
              kind: 'desarme',
              player: tackler,
              ensureCounter,
            });
          }
        } else if (sub.type === 'falta') {
          const foulMaker = selectDefender(defPlayers, rng);
          events.push({
            minute: currentMinute,
            type: 'falta',
            teamId,
            opponentTeamId: oppTeamId,
            authorPlayerId: foulMaker?.id,
            stateSequence: sub.stateSequence,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });

          const { ratingsOrTacticsDirty } = resolveFoulDisciplineAndInjury({
            minute: currentMinute,
            foulMaker,
            victim: currentShooter,
            defTeamId: defTeam.clubId,
            atkTeamId: atkTeam.clubId,
            defenderFoulMultiplier: tact.defenderFoulMultiplier,
            homeGoals,
            awayGoals,
            isFullMode: true,
            events,
            rng,
          });
          if (telemetryCollector) {
            telemetryCollector.recordDefensiveAction({
              minute: currentMinute,
              defSide: homeHasBall ? 'away' : 'home',
              zone: currentZone,
              kind: 'falta',
              player: foulMaker,
              isSecondYellowOrRed: Boolean(foulMaker?.redCard),
              ensureCounter,
            });
          }
          if (ratingsOrTacticsDirty) {
            ratingsDirty = true;
            tacticsDirty = true;
            selectionDirty = true;
          }
        } else if (sub.type === 'rebote') {
          fromRebound = true;
          currentShooter = selectShooter(atkPlayers, rng) ?? currentShooter;
          events.push({
            minute: currentMinute,
            type: 'rebote',
            teamId,
            opponentTeamId: oppTeamId,
            authorPlayerId: currentShooter?.id,
            stateSequence: sub.stateSequence,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
        } else if (sub.type === 'encaixe') {
          events.push({
            minute: currentMinute,
            type: 'encaixe',
            teamId,
            opponentTeamId: oppTeamId,
            authorPlayerId: defenderGk?.id,
            stateSequence: sub.stateSequence,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
        } else if (sub.type === 'penalti') {
          events.push({
            minute: currentMinute,
            type: 'penalti',
            teamId,
            opponentTeamId: oppTeamId,
            authorPlayerId: penaltyTaker?.id ?? currentShooter?.id,
            stateSequence: sub.stateSequence,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
        } else {
          if (sub.type === 'contraAtaque') {
            fromCounterAttack = true;
          }
          // contraAtaque, escanteio, sobra
          events.push({
            minute: currentMinute,
            type: sub.type,
            teamId,
            opponentTeamId: oppTeamId,
            stateSequence: sub.stateSequence,
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
        }
      }

      if (telemetryCollector) {
        telemetryCollector.evaluateTriggers({
          minute: currentMinute,
          homeStarters,
          awayStarters,
          homeTactics,
          awayTactics,
        });
      }

      currentZone = outcome.nextZone;
      afterDefensiveTackle = outcome.afterDefensiveTackle;
      if (outcome.flipPossession) {
        possessionSide = homeHasBall ? 'away' : 'home';
      }
    } else {
      const deltaCtrlMacro = clamp(
        (meiAtkEff * 0.6 +
          defAtkEff * 0.4 +
          (tact.controleMultiplier - 1) * 45 -
          (defEff * 0.6 + meiDefEff * 0.4)) /
          100,
        -1,
        1,
      );
      const keepPossessionProb = clamp(
        0.5 + 0.25 * deltaCtrlMacro + (tact.controlDisputeMultiplier - 1) * 0.35,
        0.25,
        0.75,
      );

      if (rng.next() > keepPossessionProb) {
        possessionSide = homeHasBall ? 'away' : 'home';
        currentZone = mirrorZone(currentZone);
        afterDefensiveTackle = false;
      }

      if (telemetryCollector) {
        telemetryCollector.evaluateTriggers({
          minute: currentMinute,
          homeStarters,
          awayStarters,
          homeTactics,
          awayTactics,
        });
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
    const bench = side === 'home' ? ensureHomeBench() : ensureAwayBench();
    const participants = side === 'home' ? homeParticipants : awayParticipants;
    const subsUsed = side === 'home' ? homeSubsUsed : awaySubsUsed;

    if (subsUsed >= maxSubsPerTeam) {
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
    selectionDirty = true;

    if (side === 'home') {
      homeSubsUsed++;
    } else {
      awaySubsUsed++;
    }

    if (telemetryCollector) {
      telemetryCollector.recordSubstitution(side, outPlayer.id, inPlayer.id);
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

    const needPenalties = homeGoals === awayGoals && config.allowPenalties;
    const penaltyShootout = needPenalties
      ? simulatePenaltyShootout(
          homeTeam,
          awayTeam,
          computeEffectiveTeamRatings(homeStarters, config, inconsistentModifiers, true),
          computeEffectiveTeamRatings(awayStarters, config, inconsistentModifiers, true),
          rng,
        )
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
      ...(telemetryCollector ? { telemetry: telemetryCollector.snapshot() } : {}),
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
