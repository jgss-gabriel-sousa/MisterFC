import {
  DIRECT_RED_CARD_CHANCE,
  HOME_CONTEXT_ATTACK_BONUS,
  HOME_FINISHING_CROWD_WEIGHT,
  INJURY_BASE_ON_FOUL_CHANCE,
  VIDRO_INJURY_MULTIPLIER,
  YELLOW_CARD_BASE_CHANCE,
} from './constants.js';
import type { PlayContext } from './markov.js';
import { roundTo } from './match-session-types.js';
import type { SeededRng } from './rng.js';
import type {
  MatchConfig,
  MatchEvent,
  PlayerMatchState,
  TacticalSetup,
} from './schemas.js';
import { computeTacticalModifiers, type TacticalModifiers } from './tactics.js';
import type { TeamRatings } from './team-ratings.js';

export function buildPlayContext(
  config: MatchConfig,
  atkRatings: TeamRatings,
  defRatings: TeamRatings,
  atkTactics: TacticalSetup,
  defTactics: TacticalSetup,
  atkPlayers: ReadonlyArray<PlayerMatchState>,
  defPlayers: ReadonlyArray<PlayerMatchState>,
  attackerHomeFactor: number,
  shooter: PlayerMatchState | undefined,
  defenderGk: PlayerMatchState | undefined,
  counterQualityBonus: number,
  precomputedTact?: TacticalModifiers,
): { playContext: PlayContext; tact: TacticalModifiers } {
  const tact =
    precomputedTact ??
    computeTacticalModifiers(
      atkTactics,
      defTactics,
      atkPlayers,
      defPlayers,
      config.pitchCondition,
    );

  let attackCtx = ((atkRatings.attack / 100) * (atkRatings.midfield / 100)) / 2;
  attackCtx *= tact.agressividadeMultiplier;
  if (attackerHomeFactor > 1) {
    attackCtx *= HOME_CONTEXT_ATTACK_BONUS;
  }

  const controlCtx =
    (((atkRatings.defense / 100) * (atkRatings.midfield / 100)) / 2) * tact.controleMultiplier;

  const pressureCtx =
    (((defRatings.defense / 100) * (defRatings.midfield / 100)) / 2) *
    tact.pressaoAdversariaMultiplier;

  const finishingCrowdMultiplier =
    attackerHomeFactor > 1 ? 1 + (attackerHomeFactor - 1) * HOME_FINISHING_CROWD_WEIGHT : 1;

  const shooterFinish =
    shooter && !shooter.isGoalkeeper ? shooter.attributes.finalizacao : atkRatings.attack;
  const gkSave =
    defenderGk && defenderGk.isGoalkeeper
      ? defenderGk.attributes.reflexos * 0.5 + defenderGk.attributes.posicionamento * 0.5
      : defRatings.goalkeeping;

  const qualityRaw =
    (atkRatings.attack / 440 +
      atkRatings.midfield / 880 +
      (shooterFinish - 75) / 900 -
      (gkSave - 75) / 480) *
    tact.qualidadeFinalizacaoMultiplier *
    finishingCrowdMultiplier;

  const playContext: PlayContext = {
    agressividade: (0.2 + attackCtx) / 2,
    controle: (0.3 + controlCtx) / 2,
    pressaoAdversaria: (0.1 + pressureCtx) / 2,
    qualidadeFinalizacao: Math.max(0.02, qualityRaw),
    foulWeightMultiplier: tact.defenderFoulMultiplier,
    counterAttackQualityBonus: counterQualityBonus,
  };

  return { playContext, tact };
}

export function resolveFoulDisciplineAndInjury(params: {
  minute: number;
  foulMaker: PlayerMatchState | undefined;
  victim: PlayerMatchState | undefined;
  defTeamId: string;
  atkTeamId: string;
  defenderFoulMultiplier: number;
  homeGoals: number;
  awayGoals: number;
  isFullMode: boolean;
  events: MatchEvent[];
  rng: SeededRng;
}): { ratingsOrTacticsDirty: boolean } {
  const {
    minute,
    foulMaker,
    victim,
    defTeamId,
    atkTeamId,
    defenderFoulMultiplier,
    homeGoals,
    awayGoals,
    isFullMode,
    events,
    rng,
  } = params;
  let dirty = false;

  if (foulMaker && !foulMaker.redCard) {
    if (rng.next() < DIRECT_RED_CARD_CHANCE * defenderFoulMultiplier) {
      foulMaker.redCard = true;
      dirty = true;
      if (isFullMode) {
        events.push({
          minute,
          type: 'cartaoVermelho',
          teamId: defTeamId,
          opponentTeamId: atkTeamId,
          authorPlayerId: foulMaker.id,
          stateSequence: [],
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }
    } else if (rng.next() < YELLOW_CARD_BASE_CHANCE * defenderFoulMultiplier) {
      foulMaker.yellowCards = Math.min(2, foulMaker.yellowCards + 1);
      if (isFullMode) {
        events.push({
          minute,
          type: 'cartaoAmarelo',
          teamId: defTeamId,
          opponentTeamId: atkTeamId,
          authorPlayerId: foulMaker.id,
          stateSequence: [],
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }
      if (foulMaker.yellowCards >= 2) {
        foulMaker.redCard = true;
        dirty = true;
        if (isFullMode) {
          events.push({
            minute,
            type: 'cartaoVermelho',
            teamId: defTeamId,
            opponentTeamId: atkTeamId,
            authorPlayerId: foulMaker.id,
            stateSequence: [],
            homeScore: homeGoals,
            awayScore: awayGoals,
          });
        }
      }
    }
  }

  if (victim && !victim.injured && !victim.redCard) {
    const injuryMult = victim.traits.includes('vidro') ? VIDRO_INJURY_MULTIPLIER : 1;
    if (rng.next() < INJURY_BASE_ON_FOUL_CHANCE * injuryMult) {
      victim.injured = true;
      dirty = true;
      if (isFullMode) {
        events.push({
          minute,
          type: 'lesao',
          teamId: atkTeamId,
          opponentTeamId: defTeamId,
          authorPlayerId: victim.id,
          stateSequence: [],
          homeScore: homeGoals,
          awayScore: awayGoals,
        });
      }
    }
  }

  return { ratingsOrTacticsDirty: dirty };
}

export function pushMatchEvent(
  events: MatchEvent[],
  event: Omit<MatchEvent, 'xg'> & { xg?: number },
): void {
  events.push({
    ...event,
    ...(event.xg !== undefined ? { xg: roundTo(event.xg, 3) } : {}),
  });
}
