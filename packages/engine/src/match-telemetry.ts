import type { FieldZoneState } from './markov.js';
import { clamp, roundTo, type PlayerCounters } from './match-session-types.js';
import { createSeededRng } from './rng.js';
import type {
  ActionZoneGrid,
  HeatmapCell,
  MatchDecisionTrigger,
  MatchDecisionTriggerKind,
  MatchDecisionTriggerSeverity,
  MatchTelemetry,
  MomentumPoint,
  PassNetworkEdge,
  PassNetworkNode,
  PeriodTelemetrySlice,
  PlayerMatchState,
  ShotMapOutcome,
  ShotMapPoint,
  TacticalSetup,
  TeamTelemetryMetrics,
  TelemetryByPeriod,
  TelemetryPeriodKey,
} from './schemas.js';

const ALL_PERIOD_KEYS: ReadonlyArray<TelemetryPeriodKey> = [
  'total',
  'firstHalf',
  'secondHalf',
  '0_15',
  '16_30',
  '31_45',
  '46_60',
  '61_75',
  '76_90',
];

const HEATMAP_COLS = 6;
const HEATMAP_ROWS = 4;
const HEATMAP_SIZE = HEATMAP_COLS * HEATMAP_ROWS;

interface MutableTeamBucket {
  xg: number;
  shots: number;
  shotsOnTarget: number;
  bigChances: number;
  shotsInsideBox: number;
  possessionMinutes: number;
  passesAttempted: number;
  passesCompleted: number;
  finalThirdPasses: number;
  crosses: number;
  buildUpPassesAllowed: number;
  highDefensiveActions: number;
  tackles: number;
  interceptions: number;
  clearances: number;
  groundDuelsWon: number;
  groundDuelsTotal: number;
  aerialDuelsWon: number;
  aerialDuelsTotal: number;
  quickRecoveries: number;
  xgotFaced: number;
  goalsConceded: number;
  difficultSaves: number;
  keeperSweeps: number;
}

function createMutableBucket(): MutableTeamBucket {
  return {
    xg: 0,
    shots: 0,
    shotsOnTarget: 0,
    bigChances: 0,
    shotsInsideBox: 0,
    possessionMinutes: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    finalThirdPasses: 0,
    crosses: 0,
    buildUpPassesAllowed: 0,
    highDefensiveActions: 0,
    tackles: 0,
    interceptions: 0,
    clearances: 0,
    groundDuelsWon: 0,
    groundDuelsTotal: 0,
    aerialDuelsWon: 0,
    aerialDuelsTotal: 0,
    quickRecoveries: 0,
    xgotFaced: 0,
    goalsConceded: 0,
    difficultSaves: 0,
    keeperSweeps: 0,
  };
}

interface MutablePeriodSlice {
  home: MutableTeamBucket;
  away: MutableTeamBucket;
}

interface PlayerPosAccum {
  playerId: string;
  teamId: string;
  sumX: number;
  sumY: number;
  touches: number;
  passesCompleted: number;
}

export function getPeriodKeysForMinute(minute: number): TelemetryPeriodKey[] {
  const half: TelemetryPeriodKey = minute <= 45 ? 'firstHalf' : 'secondHalf';
  let windowKey: TelemetryPeriodKey;
  if (minute <= 15) {
    windowKey = '0_15';
  } else if (minute <= 30) {
    windowKey = '16_30';
  } else if (minute <= 45) {
    windowKey = '31_45';
  } else if (minute <= 60) {
    windowKey = '46_60';
  } else if (minute <= 75) {
    windowKey = '61_75';
  } else {
    windowKey = '76_90';
  }
  return ['total', half, windowKey];
}

function getPreviousWindowKey(minute: number): TelemetryPeriodKey | null {
  if (minute > 75) return '61_75';
  if (minute > 60) return '46_60';
  if (minute > 45) return '31_45';
  if (minute > 30) return '16_30';
  if (minute > 15) return '0_15';
  return null;
}

function finalizeBucket(
  b: MutableTeamBucket,
  oppPossMinutes: number,
  oppBuildUpPasses: number,
): TeamTelemetryMetrics {
  const totalPoss = b.possessionMinutes + oppPossMinutes;
  const possessionPct = totalPoss > 0 ? roundTo((b.possessionMinutes / totalPoss) * 100, 1) : 50;
  const passAccuracyPct =
    b.passesAttempted > 0 ? roundTo((b.passesCompleted / b.passesAttempted) * 100, 1) : 0;
  const ppdaRaw =
    b.highDefensiveActions > 0
      ? oppBuildUpPasses / b.highDefensiveActions
      : oppBuildUpPasses > 0
        ? Math.min(30, oppBuildUpPasses)
        : 0;

  return {
    xg: roundTo(b.xg, 3),
    shots: b.shots,
    shotsOnTarget: b.shotsOnTarget,
    bigChances: b.bigChances,
    shotsInsideBox: b.shotsInsideBox,
    possessionMinutes: b.possessionMinutes,
    possessionPct,
    passesAttempted: b.passesAttempted,
    passesCompleted: b.passesCompleted,
    passAccuracyPct,
    finalThirdPasses: b.finalThirdPasses,
    crosses: b.crosses,
    ppda: roundTo(clamp(ppdaRaw, 0, 40), 1),
    tackles: b.tackles,
    interceptions: b.interceptions,
    clearances: b.clearances,
    groundDuelsWon: b.groundDuelsWon,
    groundDuelsTotal: b.groundDuelsTotal,
    aerialDuelsWon: b.aerialDuelsWon,
    aerialDuelsTotal: b.aerialDuelsTotal,
    quickRecoveries: b.quickRecoveries,
    xgotFaced: roundTo(b.xgotFaced, 3),
    goalsPrevented: roundTo(b.xgotFaced - b.goalsConceded, 3),
    difficultSaves: b.difficultSaves,
    keeperSweeps: b.keeperSweeps,
  };
}

function serializeHeatmap(grid: Float64Array): HeatmapCell[] {
  const cells: HeatmapCell[] = [];
  let maxVal = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i]! > maxVal) maxVal = grid[i]!;
  }
  if (maxVal <= 0) {
    return cells;
  }
  for (let gy = 0; gy < HEATMAP_ROWS; gy++) {
    for (let gx = 0; gx < HEATMAP_COLS; gx++) {
      const val = grid[gy * HEATMAP_COLS + gx]!;
      if (val > 0) {
        cells.push({
          gx,
          gy,
          weight: roundTo(val / maxVal, 3),
        });
      }
    }
  }
  return cells;
}

function computeZoneGrid(thirds: Float64Array, lanes: Float64Array): ActionZoneGrid {
  const totalThirds = thirds[0]! + thirds[1]! + thirds[2]!;
  const def = totalThirds > 0 ? Math.round((thirds[0]! / totalThirds) * 100) : 33;
  const mid = totalThirds > 0 ? Math.round((thirds[1]! / totalThirds) * 100) : 34;
  const atk = Math.max(0, Math.min(100, 100 - def - mid));

  const totalLanes = lanes[0]! + lanes[1]! + lanes[2]!;
  const left = totalLanes > 0 ? Math.round((lanes[0]! / totalLanes) * 100) : 33;
  const center = totalLanes > 0 ? Math.round((lanes[1]! / totalLanes) * 100) : 34;
  const right = Math.max(0, Math.min(100, 100 - left - center));

  return {
    defensiveThird: def,
    middleThird: mid,
    attackingThird: atk,
    leftFlank: left,
    centerLane: center,
    rightFlank: right,
  };
}

function getBasePlayerCoords(
  player: PlayerMatchState,
  isHome: boolean,
  zone: FieldZoneState,
  hasBall: boolean,
): { x: number; y: number } {
  const pos = player.assignedPosition ?? player.position;
  const side = player.assignedSide ?? player.preferredSide;

  let baseX: number;
  if (pos === 'GOL') baseX = 7;
  else if (pos === 'ZAG') baseX = 22;
  else if (pos === 'LAT') baseX = 32;
  else if (pos === 'MEI') baseX = 52;
  else baseX = 74;

  let baseY = 50;
  if (side === 'esquerdo') baseY = 20;
  else if (side === 'direito') baseY = 80;

  let shift = 0;
  if (pos !== 'GOL') {
    if (zone === 'posseOfensiva' || zone === 'bolaParada') {
      shift = hasBall ? 14 : -12;
    } else if (zone === 'posseDefensiva') {
      shift = hasBall ? -10 : 12;
    } else {
      shift = hasBall ? 4 : -4;
    }
  }

  const canonicalX = clamp(baseX + shift, 4, 96);
  const x = isHome ? canonicalX : 100 - canonicalX;
  const y = isHome ? baseY : 100 - baseY;
  return { x, y };
}

function addHeatmapSample(grid: Float64Array, x: number, y: number, weight = 1): void {
  const gx = Math.min(HEATMAP_COLS - 1, Math.max(0, Math.floor((x / 100) * HEATMAP_COLS)));
  const gy = Math.min(HEATMAP_ROWS - 1, Math.max(0, Math.floor((y / 100) * HEATMAP_ROWS)));
  grid[gy * HEATMAP_COLS + gx] = (grid[gy * HEATMAP_COLS + gx] ?? 0) + weight;
}

export interface MinuteTickTelemetryInput {
  minute: number;
  possessionSide: 'home' | 'away';
  zone: FieldZoneState;
  homeStarters: ReadonlyArray<PlayerMatchState>;
  awayStarters: ReadonlyArray<PlayerMatchState>;
  homeTactics: TacticalSetup;
  awayTactics: TacticalSetup;
  homeMomentumDelta?: number;
  awayMomentumDelta?: number;
  ensureCounter: (playerId: string | undefined) => PlayerCounters | undefined;
}

export interface ShotTelemetryInput {
  minute: number;
  atkSide: 'home' | 'away';
  shooter: PlayerMatchState | undefined;
  assistPlayer: PlayerMatchState | undefined;
  defenderGk: PlayerMatchState | undefined;
  defenderErrorPlayer?: PlayerMatchState | undefined;
  xg: number;
  outcome: ShotMapOutcome;
  isPenalty: boolean;
  isRebound: boolean;
  isFromCounterAttack: boolean;
  eventIndex: number;
  ensureCounter: (playerId: string | undefined) => PlayerCounters | undefined;
}

export interface DefensiveActionTelemetryInput {
  minute: number;
  defSide: 'home' | 'away';
  zone: FieldZoneState;
  kind: 'desarme' | 'falta';
  player: PlayerMatchState | undefined;
  isSecondYellowOrRed?: boolean;
  ensureCounter: (playerId: string | undefined) => PlayerCounters | undefined;
}

export interface MatchTelemetryCollector {
  recordMinuteTick(input: MinuteTickTelemetryInput): void;
  recordShot(input: ShotTelemetryInput): void;
  recordDefensiveAction(input: DefensiveActionTelemetryInput): void;
  recordSubstitution(side: 'home' | 'away', outPlayerId: string, inPlayerId: string): void;
  evaluateTriggers(params: {
    minute: number;
    homeStarters: ReadonlyArray<PlayerMatchState>;
    awayStarters: ReadonlyArray<PlayerMatchState>;
    homeTactics: TacticalSetup;
    awayTactics: TacticalSetup;
  }): void;
  snapshot(): MatchTelemetry;
}

/**
 * Coletor deterministico de telemetria avancada e espacial (somente mode: 'full').
 * Utiliza PRNG derivado proprio para nunca alterar a sequencia aleatoria da Markov.
 */
export function createMatchTelemetryCollector(
  seed: number,
  homeTeamId: string,
  awayTeamId: string,
): MatchTelemetryCollector {
  const rng = createSeededRng((seed ^ 0x9e3779b9) >>> 0);

  const slices = {} as Record<TelemetryPeriodKey, MutablePeriodSlice>;
  for (const key of ALL_PERIOD_KEYS) {
    slices[key] = {
      home: createMutableBucket(),
      away: createMutableBucket(),
    };
  }

  const momentum: MomentumPoint[] = [];
  const shots: ShotMapPoint[] = [];
  const triggers: MatchDecisionTrigger[] = [];
  const triggerDedup = new Set<string>();

  const homeThirds = new Float64Array(3);
  const awayThirds = new Float64Array(3);
  const homeLanes = new Float64Array(3);
  const awayLanes = new Float64Array(3);

  const homeHeatmap = new Float64Array(HEATMAP_SIZE);
  const awayHeatmap = new Float64Array(HEATMAP_SIZE);
  const playerHeatmaps = new Map<string, Float64Array>();
  const passNodes = new Map<string, PlayerPosAccum>();
  const passEdges = new Map<string, { from: string; to: string; teamId: string; count: number }>();

  const subbedInPlayers = new Set<string>();
  const fouledCountByPlayer = new Map<string, number>();
  let shotSeq = 1;
  let triggerSeq = 1;
  let smoothedMomentum = 0;

  const ensurePlayerHeatmap = (playerId: string): Float64Array => {
    let grid = playerHeatmaps.get(playerId);
    if (!grid) {
      grid = new Float64Array(HEATMAP_SIZE);
      playerHeatmaps.set(playerId, grid);
    }
    return grid;
  };

  const ensurePassNode = (playerId: string, teamId: string): PlayerPosAccum => {
    let node = passNodes.get(playerId);
    if (!node) {
      node = { playerId, teamId, sumX: 0, sumY: 0, touches: 0, passesCompleted: 0 };
      passNodes.set(playerId, node);
    }
    return node;
  };

  const emitTrigger = (
    minute: number,
    teamId: string,
    severity: MatchDecisionTriggerSeverity,
    kind: MatchDecisionTriggerKind,
    playerId?: string,
    metricValue?: number,
    dedupKey?: string,
  ): void => {
    const key = dedupKey ?? `${kind}_${teamId}_${playerId ?? 'team'}`;
    if (triggerDedup.has(key)) {
      return;
    }
    triggerDedup.add(key);
    triggers.push({
      id: `trg_${triggerSeq++}`,
      minute,
      teamId,
      severity,
      kind,
      ...(playerId ? { playerId } : {}),
      ...(metricValue !== undefined ? { metricValue: roundTo(metricValue, 2) } : {}),
    });
  };

  const recordEdge = (fromId: string, toId: string, teamId: string): void => {
    if (fromId === toId) return;
    const key = `${teamId}:${fromId}->${toId}`;
    const existing = passEdges.get(key);
    if (existing) {
      existing.count++;
    } else {
      passEdges.set(key, { from: fromId, to: toId, teamId, count: 1 });
    }
  };

  const recordMinuteTick = (input: MinuteTickTelemetryInput): void => {
    const {
      minute,
      possessionSide,
      zone,
      homeStarters,
      awayStarters,
      homeTactics,
      awayTactics,
      homeMomentumDelta = 0,
      awayMomentumDelta = 0,
      ensureCounter,
    } = input;

    const periodKeys = getPeriodKeysForMinute(minute);
    const atkIsHome = possessionSide === 'home';
    const atkTeamId = atkIsHome ? homeTeamId : awayTeamId;
    const atkTactics = atkIsHome ? homeTactics : awayTactics;
    const defTactics = atkIsHome ? awayTactics : homeTactics;
    const atkPlayers = (atkIsHome ? homeStarters : awayStarters).filter(
      (p) => !p.redCard && !p.injured,
    );
    const defPlayers = (atkIsHome ? awayStarters : homeStarters).filter(
      (p) => !p.redCard && !p.injured,
    );

    const stylePassBonus =
      atkTactics.estiloPasse === 'curto' ? 1.5 : atkTactics.estiloPasse === 'direto' ? -1 : 0;
    const passesAttempted = Math.max(
      2,
      Math.round(4 + rng.next() * 4 + stylePassBonus + (zone === 'posseDefensiva' ? 1 : 0)),
    );
    const baseAcc =
      atkTactics.estiloPasse === 'curto'
        ? 0.87
        : atkTactics.estiloPasse === 'direto'
          ? 0.72
          : 0.8;
    const zoneAccDelta = zone === 'posseOfensiva' ? -0.05 : zone === 'posseDefensiva' ? 0.04 : 0;
    const passesCompleted = Math.min(
      passesAttempted,
      Math.max(1, Math.round(passesAttempted * clamp(baseAcc + zoneAccDelta + (rng.next() - 0.5) * 0.14, 0.45, 0.96))),
    );
    const finalThirdPasses =
      zone === 'posseOfensiva' || zone === 'bolaParada'
        ? Math.max(1, Math.round(passesCompleted * 0.55))
        : zone === 'posseIntermediaria' && rng.next() < 0.35
          ? 1
          : 0;
    const crosses =
      (zone === 'posseOfensiva' || zone === 'bolaParada') && rng.next() < 0.24 ? 1 : 0;
    const buildUpPassesAllowed =
      zone === 'posseDefensiva' || zone === 'posseIntermediaria'
        ? Math.max(1, Math.round(passesAttempted * (zone === 'posseDefensiva' ? 0.9 : 0.45)))
        : 0;

    const pressIntensity =
      defTactics.intensidadeMarcacao === 'pressaoAlta'
        ? 0.34
        : defTactics.intensidadeMarcacao === 'baixa'
          ? 0.12
          : 0.22;
    const highLineBonus =
      defTactics.linhaDefensiva === 'alta'
        ? 0.08
        : defTactics.linhaDefensiva === 'baixa'
          ? -0.05
          : 0;
    const interception = rng.next() < 0.14 ? 1 : 0;
    const clearance =
      (zone === 'posseOfensiva' || zone === 'bolaParada') && rng.next() < 0.28 ? 1 : 0;
    const highDefAction =
      (zone === 'posseDefensiva' || zone === 'posseIntermediaria') &&
      rng.next() < clamp(pressIntensity + highLineBonus, 0.05, 0.55)
        ? 1
        : 0;
    const quickRecovery = highDefAction && rng.next() < 0.45 ? 1 : 0;
    const keeperSweep =
      zone === 'posseOfensiva' &&
      atkTactics.estiloPasse === 'direto' &&
      rng.next() < 0.12
        ? 1
        : 0;

    const groundDuelOccur = rng.next() < 0.42;
    const aerialDuelOccur = (zone === 'bolaParada' || crosses > 0 || rng.next() < 0.18) && rng.next() < 0.55;
    const atkWinsGround = rng.next() < 0.52;
    const atkWinsAerial = rng.next() < 0.48;

    for (const key of periodKeys) {
      const slice = slices[key];
      const atkBucket = atkIsHome ? slice.home : slice.away;
      const defBucket = atkIsHome ? slice.away : slice.home;

      atkBucket.possessionMinutes++;
      atkBucket.passesAttempted += passesAttempted;
      atkBucket.passesCompleted += passesCompleted;
      atkBucket.finalThirdPasses += finalThirdPasses;
      atkBucket.crosses += crosses;
      defBucket.buildUpPassesAllowed += buildUpPassesAllowed;

      defBucket.interceptions += interception;
      defBucket.clearances += clearance;
      defBucket.highDefensiveActions += highDefAction;
      defBucket.quickRecoveries += quickRecovery;
      defBucket.keeperSweeps += keeperSweep;

      if (groundDuelOccur) {
        atkBucket.groundDuelsTotal++;
        defBucket.groundDuelsTotal++;
        if (atkWinsGround) atkBucket.groundDuelsWon++;
        else defBucket.groundDuelsWon++;
      }
      if (aerialDuelOccur) {
        atkBucket.aerialDuelsTotal++;
        defBucket.aerialDuelsTotal++;
        if (atkWinsAerial) atkBucket.aerialDuelsWon++;
        else defBucket.aerialDuelsWon++;
      }
    }

    // Atribui estatisticas individuais determinísticas
    if (atkPlayers.length >= 2) {
      const actorA = atkPlayers[rng.nextInt(0, atkPlayers.length - 1)]!;
      const actorB = atkPlayers[rng.nextInt(0, atkPlayers.length - 1)]!;
      const cA = ensureCounter(actorA.id);
      if (cA) {
        cA.passesAttempted += passesAttempted;
        cA.passesCompleted += passesCompleted;
      }
      const posA = getBasePlayerCoords(actorA, atkIsHome, zone, true);
      const posB = getBasePlayerCoords(actorB, atkIsHome, zone, true);
      const jxA = clamp(posA.x + (rng.next() - 0.5) * 14, 3, 97);
      const jyA = clamp(posA.y + (rng.next() - 0.5) * 16, 4, 96);
      const jxB = clamp(posB.x + (rng.next() - 0.5) * 14, 3, 97);
      const jyB = clamp(posB.y + (rng.next() - 0.5) * 16, 4, 96);

      const nodeA = ensurePassNode(actorA.id, atkTeamId);
      nodeA.sumX += jxA;
      nodeA.sumY += jyA;
      nodeA.touches++;
      nodeA.passesCompleted += passesCompleted;

      const nodeB = ensurePassNode(actorB.id, atkTeamId);
      nodeB.sumX += jxB;
      nodeB.sumY += jyB;
      nodeB.touches++;

      if (passesCompleted >= 2) {
        recordEdge(actorA.id, actorB.id, atkTeamId);
      }

      const atkGrid = atkIsHome ? homeHeatmap : awayHeatmap;
      addHeatmapSample(atkGrid, jxA, jyA, 1);
      addHeatmapSample(atkGrid, jxB, jyB, 0.7);
      addHeatmapSample(ensurePlayerHeatmap(actorA.id), jxA, jyA, 1);
      addHeatmapSample(ensurePlayerHeatmap(actorB.id), jxB, jyB, 0.6);

      // Zonas de acao (na perspectiva do time atacante)
      const atkThirds = atkIsHome ? homeThirds : awayThirds;
      const atkLanes = atkIsHome ? homeLanes : awayLanes;
      const thirdIdx = zone === 'posseDefensiva' ? 0 : zone === 'posseIntermediaria' ? 1 : 2;
      atkThirds[thirdIdx] = (atkThirds[thirdIdx] ?? 0) + 1;
      const laneIdx = jyA < 33 ? 0 : jyA > 66 ? 2 : 1;
      atkLanes[laneIdx] = (atkLanes[laneIdx] ?? 0) + 1;

      if (groundDuelOccur) {
        const cDuel = ensureCounter(actorA.id);
        if (cDuel) {
          cDuel.duelsTotal++;
          if (atkWinsGround) cDuel.duelsWon++;
        }
      }
      if (aerialDuelOccur) {
        const cAer = ensureCounter(actorB.id);
        if (cAer) {
          cAer.duelsTotal++;
          if (atkWinsAerial) cAer.duelsWon++;
        }
      }
    }

    if (defPlayers.length > 0) {
      const defIsHome = !atkIsHome;
      const defTeamId = defIsHome ? homeTeamId : awayTeamId;
      const defOutfield = defPlayers.filter((p) => !p.isGoalkeeper);
      const defActor =
        defOutfield.length > 0
          ? defOutfield[rng.nextInt(0, defOutfield.length - 1)]!
          : defPlayers[0]!;
      const defGk = defPlayers.find((p) => p.isGoalkeeper);

      if (interception > 0) {
        const c = ensureCounter(defActor.id);
        if (c) c.interceptions += interception;
      }
      if (clearance > 0) {
        const zags = defOutfield.filter((p) => p.position === 'ZAG' || p.position === 'LAT');
        const clearer = zags.length > 0 ? zags[rng.nextInt(0, zags.length - 1)]! : defActor;
        const c = ensureCounter(clearer.id);
        if (c) c.clearances += clearance;
      }
      if (keeperSweep > 0 && defGk) {
        const c = ensureCounter(defGk.id);
        if (c) c.keeperSweeps += keeperSweep;
      }
      if (groundDuelOccur || aerialDuelOccur) {
        const c = ensureCounter(defActor.id);
        if (c) {
          if (groundDuelOccur) {
            c.duelsTotal++;
            if (!atkWinsGround) c.duelsWon++;
          }
          if (aerialDuelOccur) {
            c.duelsTotal++;
            if (!atkWinsAerial) c.duelsWon++;
          }
        }
      }

      const defPos = getBasePlayerCoords(defActor, defIsHome, zone, false);
      const djx = clamp(defPos.x + (rng.next() - 0.5) * 12, 3, 97);
      const djy = clamp(defPos.y + (rng.next() - 0.5) * 16, 4, 96);
      const defGrid = defIsHome ? homeHeatmap : awayHeatmap;
      addHeatmapSample(defGrid, djx, djy, 0.5);
      addHeatmapSample(ensurePlayerHeatmap(defActor.id), djx, djy, 0.6);

      const dNode = ensurePassNode(defActor.id, defTeamId);
      dNode.sumX += djx;
      dNode.sumY += djy;
      dNode.touches += 0;
    }

    // Momentum / Pressao minuto a minuto (-100 visitante .. +100 mandante)
    const zonePressure =
      zone === 'posseOfensiva' || zone === 'bolaParada'
        ? 44
        : zone === 'posseIntermediaria'
          ? 24
          : 12;
    const rawHome = (atkIsHome ? zonePressure : 8) + homeMomentumDelta + rng.next() * 14;
    const rawAway = (!atkIsHome ? zonePressure : 8) + awayMomentumDelta + rng.next() * 14;
    const homePressure = clamp(roundTo(rawHome, 1), 0, 100);
    const awayPressure = clamp(roundTo(rawAway, 1), 0, 100);
    const rawNet = homePressure - awayPressure;
    smoothedMomentum = roundTo(clamp(smoothedMomentum * 0.45 + rawNet * 0.55, -100, 100), 1);

    momentum.push({
      minute,
      homePressure,
      awayPressure,
      netMomentum: smoothedMomentum,
    });
  };

  const recordShot = (input: ShotTelemetryInput): void => {
    const {
      minute,
      atkSide,
      shooter,
      assistPlayer,
      defenderGk,
      defenderErrorPlayer,
      xg,
      outcome,
      isPenalty,
      isRebound,
      isFromCounterAttack,
      eventIndex,
      ensureCounter,
    } = input;

    const atkIsHome = atkSide === 'home';
    const atkTeamId = atkIsHome ? homeTeamId : awayTeamId;
    const defTeamId = atkIsHome ? awayTeamId : homeTeamId;
    const clampedXg = clamp(xg, 0.01, 0.99);
    const insideBox = isPenalty || isRebound || clampedXg >= 0.095 || rng.next() < 0.58;
    const isBigChance = isPenalty || isRebound || clampedXg >= 0.22;

    // Coordenadas canonicas: mandante ataca x->100, visitante x->0
    const distFromGoal = isPenalty
      ? 11
      : isRebound
        ? 4 + rng.next() * 7
        : insideBox
          ? 6 + rng.next() * 11
          : 17 + rng.next() * 12;
    const spreadY = isPenalty ? 0 : (rng.next() - 0.5) * (insideBox ? 34 : 46);
    const canonicalX = clamp(100 - distFromGoal, 55, 97);
    const canonicalY = clamp(50 + spreadY, 12, 88);
    const x = roundTo(atkIsHome ? canonicalX : 100 - canonicalX, 1);
    const y = roundTo(atkIsHome ? canonicalY : 100 - canonicalY, 1);

    // xGOT calibrado: 0 fora do alvo; centrado ao redor de 1.0 * xg (gols sofridos balanceados)
    let xgot = 0;
    if (outcome === 'gol') {
      xgot = clamp(roundTo(clampedXg * (1.25 + rng.next() * 0.65) + 0.14, 3), 0.12, 0.97);
    } else if (outcome === 'defesaGoleiro') {
      xgot = clamp(roundTo(clampedXg * (0.95 + rng.next() * 0.55) + 0.05, 3), 0.06, 0.85);
    }
    const isDifficultSave = outcome === 'defesaGoleiro' && xgot >= 0.26;

    const periodKeys = getPeriodKeysForMinute(minute);
    for (const key of periodKeys) {
      const slice = slices[key];
      const atkBucket = atkIsHome ? slice.home : slice.away;
      const defBucket = atkIsHome ? slice.away : slice.home;

      atkBucket.xg += clampedXg;
      atkBucket.shots++;
      if (insideBox) atkBucket.shotsInsideBox++;
      if (isBigChance) atkBucket.bigChances++;
      if (outcome === 'gol' || outcome === 'defesaGoleiro') {
        atkBucket.shotsOnTarget++;
        defBucket.xgotFaced += xgot;
      }
      if (outcome === 'gol') {
        defBucket.goalsConceded++;
      }
      if (isDifficultSave) {
        defBucket.difficultSaves++;
      }
    }

    // Heatmap do chute e criador
    const atkGrid = atkIsHome ? homeHeatmap : awayHeatmap;
    addHeatmapSample(atkGrid, x, y, 1.4);
    if (shooter) {
      addHeatmapSample(ensurePlayerHeatmap(shooter.id), x, y, 1.5);
    }

    if (assistPlayer) {
      const creatorCounter = ensureCounter(assistPlayer.id);
      if (creatorCounter) {
        creatorCounter.keyPasses++;
        if (isBigChance) {
          creatorCounter.bigChancesCreated++;
        }
      }
      if (shooter) {
        recordEdge(assistPlayer.id, shooter.id, atkTeamId);
      }
    }

    if (defenderGk && (outcome === 'gol' || outcome === 'defesaGoleiro')) {
      const gkCounter = ensureCounter(defenderGk.id);
      if (gkCounter) {
        gkCounter.xgotFaced += xgot;
        if (outcome === 'gol') {
          gkCounter.goalsConcededOnPitch++;
        } else if (isDifficultSave) {
          gkCounter.difficultSaves++;
        }
      }
    }

    if (defenderErrorPlayer && !isPenalty) {
      const errCounter = ensureCounter(defenderErrorPlayer.id);
      if (errCounter) {
        errCounter.errorsLeadingToShot++;
      }
    }

    if (shooter && subbedInPlayers.has(shooter.id) && (outcome === 'gol' || isBigChance)) {
      emitTrigger(
        minute,
        atkTeamId,
        'info',
        'substituicaoImpacto',
        shooter.id,
        outcome === 'gol' ? 1 : clampedXg,
        `substituicaoImpacto_${shooter.id}`,
      );
    }
    if (assistPlayer && subbedInPlayers.has(assistPlayer.id) && outcome === 'gol') {
      emitTrigger(
        minute,
        atkTeamId,
        'info',
        'substituicaoImpacto',
        assistPlayer.id,
        1,
        `substituicaoImpacto_${assistPlayer.id}`,
      );
    }

    shots.push({
      id: `shot_${shotSeq++}`,
      minute,
      teamId: atkTeamId,
      ...(shooter ? { playerId: shooter.id } : {}),
      ...(assistPlayer ? { assistPlayerId: assistPlayer.id } : {}),
      x,
      y,
      xg: roundTo(clampedXg, 3),
      xgot,
      outcome,
      insideBox,
      isBigChance,
      isPenalty,
      isRebound,
      eventIndex,
    });

    // Pequeno reforco visual de pressao no momentum para gols/finalizacoes
    const lastMom = momentum[momentum.length - 1];
    if (lastMom && lastMom.minute === minute) {
      const boost = outcome === 'gol' ? 28 : isBigChance ? 18 : isFromCounterAttack ? 14 : 10;
      if (atkIsHome) {
        lastMom.homePressure = clamp(roundTo(lastMom.homePressure + boost, 1), 0, 100);
      } else {
        lastMom.awayPressure = clamp(roundTo(lastMom.awayPressure + boost, 1), 0, 100);
      }
      lastMom.netMomentum = clamp(roundTo(lastMom.homePressure - lastMom.awayPressure, 1), -100, 100);
    }

    if (defenderErrorPlayer && outcome === 'gol') {
      emitTrigger(
        minute,
        defTeamId,
        'warning',
        'pressaoAdversaria',
        defenderErrorPlayer.id,
        clampedXg,
        `erro_gol_${defTeamId}_${minute}`,
      );
    }
  };

  const recordDefensiveAction = (input: DefensiveActionTelemetryInput): void => {
    const { minute, defSide, kind, player, isSecondYellowOrRed } = input;
    const defIsHome = defSide === 'home';
    const defTeamId = defIsHome ? homeTeamId : awayTeamId;
    const periodKeys = getPeriodKeysForMinute(minute);

    if (kind === 'desarme') {
      for (const key of periodKeys) {
        const defBucket = defIsHome ? slices[key].home : slices[key].away;
        defBucket.tackles++;
      }
    } else if (player) {
      const count = (fouledCountByPlayer.get(player.id) ?? 0) + 1;
      fouledCountByPlayer.set(player.id, count);
      if (isSecondYellowOrRed) {
        emitTrigger(
          minute,
          defTeamId,
          'danger',
          'riscoExpulsao',
          player.id,
          2,
          `expulsao_${player.id}`,
        );
      } else if (player.yellowCards >= 1 && count >= 2) {
        emitTrigger(
          minute,
          defTeamId,
          'danger',
          'riscoExpulsao',
          player.id,
          player.yellowCards,
          `riscoExpulsao_${player.id}`,
        );
      }
    }
  };

  const recordSubstitution = (_side: 'home' | 'away', _outPlayerId: string, inPlayerId: string): void => {
    subbedInPlayers.add(inPlayerId);
  };

  const evaluateTriggers = (params: {
    minute: number;
    homeStarters: ReadonlyArray<PlayerMatchState>;
    awayStarters: ReadonlyArray<PlayerMatchState>;
    homeTactics: TacticalSetup;
    awayTactics: TacticalSetup;
  }): void => {
    const { minute, homeStarters, awayStarters, homeTactics, awayTactics } = params;

    // 1) Fadiga critica apos 55'
    if (minute >= 55) {
      for (const p of homeStarters) {
        if (!p.redCard && !p.injured && p.energy < 52) {
          emitTrigger(minute, homeTeamId, 'warning', 'fadigaCritica', p.id, p.energy);
        }
      }
      for (const p of awayStarters) {
        if (!p.redCard && !p.injured && p.energy < 52) {
          emitTrigger(minute, awayTeamId, 'warning', 'fadigaCritica', p.id, p.energy);
        }
      }
    }

    // 2) Risco de expulsao com pressao alta
    if (homeTactics.intensidadeMarcacao === 'pressaoAlta') {
      for (const p of homeStarters) {
        if (!p.redCard && p.yellowCards >= 1) {
          emitTrigger(minute, homeTeamId, 'warning', 'riscoExpulsao', p.id, p.yellowCards);
        }
      }
    }
    if (awayTactics.intensidadeMarcacao === 'pressaoAlta') {
      for (const p of awayStarters) {
        if (!p.redCard && p.yellowCards >= 1) {
          emitTrigger(minute, awayTeamId, 'warning', 'riscoExpulsao', p.id, p.yellowCards);
        }
      }
    }

    // 3) Queda de xG entre janelas de 15' apos 60'
    if (minute === 60 || minute === 75) {
      const prevKey = getPreviousWindowKey(minute);
      const currKey = getPeriodKeysForMinute(minute)[2]!;
      if (prevKey) {
        const homeDrop = slices[prevKey].home.xg - slices[currKey].home.xg;
        if (homeDrop >= 0.25) {
          emitTrigger(minute, homeTeamId, 'info', 'quedaXg', undefined, homeDrop, `quedaXg_h_${currKey}`);
        }
        const awayDrop = slices[prevKey].away.xg - slices[currKey].away.xg;
        if (awayDrop >= 0.25) {
          emitTrigger(minute, awayTeamId, 'info', 'quedaXg', undefined, awayDrop, `quedaXg_a_${currKey}`);
        }
      }
    }

    // 4) Pressao adversaria sustentada por 5 minutos
    if (momentum.length >= 5) {
      const tail = momentum.slice(-5);
      if (tail.every((m) => m.netMomentum >= 32)) {
        emitTrigger(
          minute,
          awayTeamId,
          'warning',
          'pressaoAdversaria',
          undefined,
          tail[tail.length - 1]!.netMomentum,
          `pressaoAdv_a_${Math.floor(minute / 20)}`,
        );
      } else if (tail.every((m) => m.netMomentum <= -32)) {
        emitTrigger(
          minute,
          homeTeamId,
          'warning',
          'pressaoAdversaria',
          undefined,
          Math.abs(tail[tail.length - 1]!.netMomentum),
          `pressaoAdv_h_${Math.floor(minute / 20)}`,
        );
      }
    }
  };

  const snapshot = (): MatchTelemetry => {
    const byPeriod = {} as TelemetryByPeriod;
    for (const key of ALL_PERIOD_KEYS) {
      const raw = slices[key];
      const slice: PeriodTelemetrySlice = {
        home: finalizeBucket(raw.home, raw.away.possessionMinutes, raw.away.buildUpPassesAllowed),
        away: finalizeBucket(raw.away, raw.home.possessionMinutes, raw.home.buildUpPassesAllowed),
      };
      byPeriod[key] = slice;
    }

    const serializedPlayerHeatmaps: Record<string, HeatmapCell[]> = {};
    for (const [playerId, grid] of playerHeatmaps.entries()) {
      const cells = serializeHeatmap(grid);
      if (cells.length > 0) {
        serializedPlayerHeatmaps[playerId] = cells;
      }
    }

    const serializedNodes: PassNetworkNode[] = Array.from(passNodes.values())
      .filter((n) => n.touches > 0)
      .map((n) => ({
        playerId: n.playerId,
        teamId: n.teamId,
        avgX: roundTo(clamp(n.sumX / n.touches, 3, 97), 1),
        avgY: roundTo(clamp(n.sumY / n.touches, 4, 96), 1),
        touches: n.touches,
        passesCompleted: n.passesCompleted,
      }));

    const serializedEdges: PassNetworkEdge[] = Array.from(passEdges.values())
      .filter((e) => e.count >= 1)
      .sort((a, b) => b.count - a.count)
      .slice(0, 60)
      .map((e) => ({
        fromPlayerId: e.from,
        toPlayerId: e.to,
        teamId: e.teamId,
        count: e.count,
      }));

    return {
      byPeriod,
      momentum: momentum.map((m) => ({ ...m })),
      shots: shots.map((s) => ({ ...s })),
      zones: {
        home: computeZoneGrid(homeThirds, homeLanes),
        away: computeZoneGrid(awayThirds, awayLanes),
      },
      teamHeatmaps: {
        home: serializeHeatmap(homeHeatmap),
        away: serializeHeatmap(awayHeatmap),
      },
      playerHeatmaps: serializedPlayerHeatmaps,
      passNodes: serializedNodes,
      passEdges: serializedEdges,
      triggers: triggers.map((t) => ({ ...t })),
    };
  };

  return {
    recordMinuteTick,
    recordShot,
    recordDefensiveAction,
    recordSubstitution,
    evaluateTriggers,
    snapshot,
  };
}
