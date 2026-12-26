import {
  DIRECT_RED_CARD_CHANCE,
  INJURY_BASE_ON_FOUL_CHANCE,
  VIDRO_INJURY_MULTIPLIER,
  YELLOW_CARD_BASE_CHANCE,
} from './constants.js';
import type { PlayContext } from './markov.js';
import { clamp, roundTo } from './match-session-types.js';
import type { SeededRng } from './rng.js';
import type {
  MatchConfig,
  MatchEvent,
  PlayerMatchState,
  TacticalSetup,
} from './schemas.js';
import { computeTacticalModifiers, type TacticalModifiers } from './tactics.js';
import type { TeamRatings } from './team-ratings.js';

export function fillPlayContextInPlace(
  out: PlayContext,
  config: MatchConfig,
  atkIsHome: boolean,
  homeBonusPoints: number,
  atkRatings: TeamRatings,
  defRatings: TeamRatings,
  tact: TacticalModifiers,
  shooter: PlayerMatchState | undefined,
  penaltyTaker: PlayerMatchState | undefined,
  defenderGk: PlayerMatchState | undefined,
  afterDefensiveTackle: boolean,
): void {
  const homeAtkBonus = atkIsHome && !config.neutralVenue ? homeBonusPoints : 0;
  const homeDefBonus = !atkIsHome && !config.neutralVenue ? homeBonusPoints : 0;

  const atkEff = atkRatings.attack + homeAtkBonus + (tact.agressividadeMultiplier - 1) * 40;
  const meiAtkEff = atkRatings.midfield + homeAtkBonus;
  const defAtkEff = atkRatings.defense + homeAtkBonus;

  const defEff = defRatings.defense + homeDefBonus + (tact.pressaoAdversariaMultiplier - 1) * 45;
  const meiDefEff = defRatings.midfield + homeDefBonus;

  const shooterFinish =
    shooter && !shooter.isGoalkeeper ? shooter.attributes.finalizacao : atkRatings.attack;
  const shooterDribble =
    shooter && !shooter.isGoalkeeper ? shooter.attributes.drible : atkRatings.attack;

  const gkSave =
    defenderGk && defenderGk.isGoalkeeper
      ? defenderGk.attributes.reflexos * 0.5 + defenderGk.attributes.posicionamento * 0.5
      : defRatings.goalkeeping;
  const gkPenSave =
    defenderGk && defenderGk.isGoalkeeper
      ? defenderGk.attributes.defesaPenaltis * 0.7 + defenderGk.attributes.reflexos * 0.3
      : defRatings.goalkeeping;

  const takerFinish =
    penaltyTaker && !penaltyTaker.isGoalkeeper
      ? penaltyTaker.attributes.finalizacao * 0.8 + penaltyTaker.attributes.visaoJogo * 0.2
      : shooterFinish;

  const deltaAtk = clamp(
    (atkEff * 0.6 + meiAtkEff * 0.4 - (defEff * 0.6 + meiDefEff * 0.4)) / 100,
    -1,
    1,
  );
  const deltaCtrl = clamp(
    (meiAtkEff * 0.6 +
      defAtkEff * 0.4 +
      (tact.controleMultiplier - 1) * 45 -
      (defEff * 0.6 + meiDefEff * 0.4)) /
      100,
    -1,
    1,
  );
  const finishingPower =
    atkEff * 0.55 +
    meiAtkEff * 0.2 +
    shooterFinish * 0.25 +
    (tact.qualidadeFinalizacaoMultiplier - 1) * 45;
  const defendingShotPower = defEff * 0.55 + gkSave * 0.45;
  const deltaFin = clamp((finishingPower - defendingShotPower) / 100, -1, 1);

  const qualidadeMedia = clamp(
    ((atkRatings.attack + atkRatings.midfield + defRatings.defense + defRatings.midfield) / 4 -
      70) /
      100,
    -1,
    1,
  );

  out.deltaAtk = deltaAtk;
  out.deltaCtrl = deltaCtrl;
  out.deltaFin = deltaFin;
  out.qualidadeMedia = qualidadeMedia;
  out.offensiveBonus = clamp((tact.agressividadeMultiplier - 1) * 0.25, -0.1, 0.12);
  out.counterAttackBonus = tact.counterAttackChanceBonus;
  out.counterAttackQualityBonus = tact.counterAttackQualityBonus;
  out.afterDefensiveTackle = afterDefensiveTackle;
  out.foulWeightMultiplier = tact.defenderFoulMultiplier;
  out.penaltyChanceMultiplier = clamp(
    tact.defenderFoulMultiplier * (1 + (shooterDribble - defRatings.defense) / 120),
    0.4,
    2.5,
  );
  out.penaltyDelta = clamp((takerFinish - gkPenSave) / 100, -1, 1);
}

export function buildPlayContext(
  config: MatchConfig,
  atkRatings: TeamRatings,
  defRatings: TeamRatings,
  atkTactics: TacticalSetup,
  defTactics: TacticalSetup,
  atkPlayers: ReadonlyArray<PlayerMatchState>,
  defPlayers: ReadonlyArray<PlayerMatchState>,
  atkIsHome: boolean,
  homeBonusPoints: number,
  shooter: PlayerMatchState | undefined,
  penaltyTaker: PlayerMatchState | undefined,
  defenderGk: PlayerMatchState | undefined,
  afterDefensiveTackle = false,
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

  const playContext: PlayContext = {
    deltaAtk: 0,
    deltaCtrl: 0,
    deltaFin: 0,
    qualidadeMedia: 0,
  };

  fillPlayContextInPlace(
    playContext,
    config,
    atkIsHome,
    homeBonusPoints,
    atkRatings,
    defRatings,
    tact,
    shooter,
    penaltyTaker,
    defenderGk,
    afterDefensiveTackle,
  );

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
