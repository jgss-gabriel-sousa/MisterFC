import type { FieldZoneState } from './markov.js';
import type { SeededRng } from './rng.js';
import type {
  MatchEvent,
  MatchTelemetry,
  PlayerMatchState,
  PlayerRole,
  PlayerTrendBadge,
  TacticalSetup,
} from './schemas.js';

export interface PlayerCounters {
  minutesPlayed: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  saves: number;
  tackles: number;
  xg: number;
  bigChancesCreated: number;
  passesAttempted: number;
  passesCompleted: number;
  keyPasses: number;
  interceptions: number;
  clearances: number;
  duelsWon: number;
  duelsTotal: number;
  errorsLeadingToShot: number;
  xgotFaced: number;
  goalsConcededOnPitch: number;
  difficultSaves: number;
  keeperSweeps: number;
}

export function createEmptyPlayerCounters(): PlayerCounters {
  return {
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    shotsOnTarget: 0,
    saves: 0,
    tackles: 0,
    xg: 0,
    bigChancesCreated: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    keyPasses: 0,
    interceptions: 0,
    clearances: 0,
    duelsWon: 0,
    duelsTotal: 0,
    errorsLeadingToShot: 0,
    xgotFaced: 0,
    goalsConcededOnPitch: 0,
    difficultSaves: 0,
    keeperSweeps: 0,
  };
}

export interface LivePlayerRatingEntry {
  rating: number;
  trends: PlayerTrendBadge[];
}

export interface MatchSessionLiveStats {
  homePossessionPct: number;
  awayPossessionPct: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXg: number;
  awayXg: number;
}

export interface MatchSessionState {
  currentMinute: number;
  durationMinutes: number;
  isFinished: boolean;
  homeGoals: number;
  awayGoals: number;
  homeSubsUsed: number;
  awaySubsUsed: number;
  maxSubstitutions?: number;
  currentZone?: FieldZoneState;
  possessionSide?: 'home' | 'away';
  homeStarters: ReadonlyArray<PlayerMatchState>;
  awayStarters: ReadonlyArray<PlayerMatchState>;
  homeBench: ReadonlyArray<PlayerMatchState>;
  awayBench: ReadonlyArray<PlayerMatchState>;
  homeTactics: TacticalSetup;
  awayTactics: TacticalSetup;
  liveStats: MatchSessionLiveStats;
  events: ReadonlyArray<MatchEvent>;
  telemetry?: MatchTelemetry;
  livePlayerRatings?: Readonly<Record<string, LivePlayerRatingEntry>>;
}

export interface MatchSession {
  getState(): MatchSessionState;
  stepMinute(): MatchSessionState;
  applySubstitution(
    side: 'home' | 'away',
    outPlayerId: string,
    inPlayerId: string,
    newRole?: PlayerRole,
  ): boolean;
  updateTactics(side: 'home' | 'away', patch: Partial<TacticalSetup>): void;
  finish(): import('./schemas.js').MatchResult;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function clonePlayer(player: PlayerMatchState): PlayerMatchState {
  if (player.isGoalkeeper) {
    return {
      ...player,
      secondaryPositions: [...player.secondaryPositions],
      traits: [...player.traits],
      attributes: { ...player.attributes },
    };
  }
  return {
    ...player,
    secondaryPositions: [...player.secondaryPositions],
    traits: [...player.traits],
    attributes: { ...player.attributes },
  };
}

export function cloneTactics(tactics: TacticalSetup): TacticalSetup {
  return {
    ...tactics,
    roleBySlot: { ...tactics.roleBySlot },
  };
}

export function calculateAddedTime(rng: SeededRng): number {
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

export function buildInconsistentMap(
  players: ReadonlyArray<PlayerMatchState>,
  rng: SeededRng,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of players) {
    if (p.traits.includes('inconsistente')) {
      const swing = 0.88 + rng.next() * 0.24; // 0.88 .. 1.12 por partida
      map.set(p.id, swing);
    }
  }
  return map;
}
