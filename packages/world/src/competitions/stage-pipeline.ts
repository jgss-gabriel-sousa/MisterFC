import type { SeededRng } from '@misterfc/engine';
import type {
  CalendarFixture,
  CompetitionPipelineState,
  CompetitionRule,
  CompetitionStage,
  CupStageRule,
  DatabasePack,
  PointsSystem,
  SaveGame,
  StageQualificationSource,
  StageRuntimeState,
} from '../schemas/index.js';
import {
  alignCupStagesToRoundCount,
  largestPowerOfTwoAtMost,
} from './knockout.js';
import {
  computeLeagueStandings,
  generateRoundRobinFixtures,
  type LeagueStandingRow,
} from './league.js';
import {
  computeKnockoutStageWeeks,
  generateKnockoutStageFixtures,
} from './live-tournaments.js';

export interface InitializeDeclarativeOptions {
  standingsByLeagueId?: ReadonlyMap<string, ReadonlyArray<LeagueStandingRow>>;
  defendingChampions?: Readonly<Record<string, string>>;
}

export interface InitializedDeclarativeResult {
  fixtures: CalendarFixture[];
  stagePipelines: Record<string, CompetitionPipelineState>;
}

function getEffectivePointsSystem(
  comp: CompetitionRule,
  manifestPoints?: PointsSystem,
): PointsSystem {
  return comp.pointsSystem ?? manifestPoints ?? { win: 3, draw: 1, loss: 0 };
}

function getEffectiveAwayGoalsRule(
  stage: CompetitionStage,
  manifestAwayGoals?: boolean,
): boolean {
  return stage.awayGoalsRule ?? manifestAwayGoals ?? false;
}

function getStageWindow(
  comp: CompetitionRule,
  stage: CompetitionStage,
): { startWeek: number; endWeek: number } {
  const start = stage.calendarWindow?.startWeek ?? comp.calendarWindow?.startWeek ?? 1;
  const end = stage.calendarWindow?.endWeek ?? comp.calendarWindow?.endWeek ?? 51;
  return {
    startWeek: Math.max(1, Math.min(52, start)),
    endWeek: Math.max(Math.max(1, Math.min(52, start)), Math.min(52, end)),
  };
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function dedupeIds(ids: ReadonlyArray<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function buildDeterministicGroups(
  participants: ReadonlyArray<string>,
  groupSize: number,
  reputationByClubId?: ReadonlyMap<string, number>,
): string[][] {
  const ordered = reputationByClubId
    ? [...participants].sort(
        (a, b) => (reputationByClubId.get(b) ?? 50) - (reputationByClubId.get(a) ?? 50),
      )
    : [...participants];

  const groupCount = Math.max(1, Math.floor(ordered.length / groupSize));
  const groups: string[][] = Array.from({ length: groupCount }, () => []);
  ordered.forEach((cid, idx) => {
    const pot = Math.floor(idx / groupCount);
    const slot = pot % 2 === 0 ? idx % groupCount : groupCount - 1 - (idx % groupCount);
    groups[slot]!.push(cid);
  });
  return groups;
}

function buildGroupFixtures(
  comp: CompetitionRule,
  stage: CompetitionStage,
  year: number,
  groups: ReadonlyArray<ReadonlyArray<string>>,
): CalendarFixture[] {
  const { startWeek, endWeek } = getStageWindow(comp, stage);
  const turns = stage.turns ?? 2;
  const fixtures: CalendarFixture[] = [];

  groups.forEach((groupClubs, gIdx) => {
    if (groupClubs.length < 2) return;
    const groupLetter = String.fromCharCode(65 + gIdx);
    const raw = generateRoundRobinFixtures(comp, year, startWeek, endWeek, {
      turns,
      clubIdsOverride: groupClubs,
      stageId: stage.id,
      stageName: `${stage.name} · Grupo ${groupLetter}`,
    });
    raw.forEach((f, seq) => {
      fixtures.push({
        ...f,
        id: `fix_${comp.id}_${stage.id}_${year}_g${gIdx + 1}_r${f.round}_${seq + 1}`,
        groupIndex: gIdx + 1,
        stageId: stage.id,
        stageName: `${stage.name} · Grupo ${groupLetter}`,
        isKnockout: false,
      });
    });
  });

  return fixtures;
}

function buildSwissMatching(
  orderedClubIds: ReadonlyArray<string>,
  playedPairs: ReadonlySet<string>,
): Array<[string, string]> {
  const teams = [...orderedClubIds];
  if (teams.length % 2 !== 0) {
    teams.pop();
  }
  const n = teams.length;
  if (n < 2) return [];

  const maxExactSearch = 16;
  if (n <= maxExactSearch) {
    const used = new Array<boolean>(n).fill(false);
    const result: Array<[string, string]> = [];

    const backtrack = (allowRematch: boolean): boolean => {
      let first = -1;
      for (let i = 0; i < n; i++) {
        if (!used[i]) {
          first = i;
          break;
        }
      }
      if (first === -1) return true;
      used[first] = true;
      const a = teams[first]!;

      for (let j = first + 1; j < n; j++) {
        if (used[j]) continue;
        const b = teams[j]!;
        if (!allowRematch && playedPairs.has(pairKey(a, b))) {
          continue;
        }
        used[j] = true;
        result.push([a, b]);
        if (backtrack(allowRematch)) return true;
        result.pop();
        used[j] = false;
      }

      used[first] = false;
      return false;
    };

    if (backtrack(false)) return result;
    result.length = 0;
    used.fill(false);
    if (backtrack(true)) return result;
  }

  // Estrategia gulosa com reparo por troca (escalavel para 18-64 clubes sem deadlock)
  const remaining = [...teams];
  const pairs: Array<[string, string]> = [];

  while (remaining.length >= 2) {
    const home = remaining.shift()!;
    const chosenIdx = remaining.findIndex((opp) => !playedPairs.has(pairKey(home, opp)));
    if (chosenIdx === -1) {
      // Tenta trocar com um par ja formado para eliminar rematch
      const forcedOpp = remaining.shift()!;
      let swapped = false;
      for (let pIdx = pairs.length - 1; pIdx >= 0; pIdx--) {
        const [pa, pb] = pairs[pIdx]!;
        if (!playedPairs.has(pairKey(home, pa)) && !playedPairs.has(pairKey(forcedOpp, pb))) {
          pairs[pIdx] = [home, pa];
          pairs.push([forcedOpp, pb]);
          swapped = true;
          break;
        }
        if (!playedPairs.has(pairKey(home, pb)) && !playedPairs.has(pairKey(forcedOpp, pa))) {
          pairs[pIdx] = [home, pb];
          pairs.push([forcedOpp, pa]);
          swapped = true;
          break;
        }
      }
      if (!swapped) {
        pairs.push([home, forcedOpp]);
      }
      continue;
    }
    const away = remaining.splice(chosenIdx, 1)[0]!;
    pairs.push([home, away]);
  }

  return pairs;
}

function generateSwissRoundFixtures(
  comp: CompetitionRule,
  stage: CompetitionStage,
  year: number,
  roundNumber: number,
  totalRounds: number,
  participants: ReadonlyArray<string>,
  existingStageFixtures: ReadonlyArray<CalendarFixture>,
  pointsSystem: PointsSystem,
): CalendarFixture[] {
  const { startWeek, endWeek } = getStageWindow(comp, stage);
  const availableWeeks = Math.max(1, endWeek - startWeek + 1);
  const weekOffset = Math.floor(((roundNumber - 1) * availableWeeks) / Math.max(1, totalRounds));
  const week = Math.max(startWeek, Math.min(endWeek, startWeek + weekOffset));

  const standings = computeLeagueStandings(comp, existingStageFixtures, {
    pointsSystem,
    stageId: stage.id,
    clubIdsOverride: participants,
  });
  const orderedIds =
    roundNumber === 1 ? [...participants] : standings.map((r) => r.clubId);

  const playedPairs = new Set<string>();
  const homeCount = new Map<string, number>();
  for (const f of existingStageFixtures) {
    playedPairs.add(pairKey(f.homeClubId, f.awayClubId));
    homeCount.set(f.homeClubId, (homeCount.get(f.homeClubId) ?? 0) + 1);
  }

  const pairs = buildSwissMatching(orderedIds, playedPairs);
  return pairs.map(([a, b], idx) => {
    const aHomes = homeCount.get(a) ?? 0;
    const bHomes = homeCount.get(b) ?? 0;
    const swap = aHomes > bHomes || (aHomes === bHomes && (roundNumber + idx) % 2 === 1);
    const homeClubId = swap ? b : a;
    const awayClubId = swap ? a : b;
    return {
      id: `fix_${comp.id}_${stage.id}_${year}_sw${roundNumber}_${idx + 1}`,
      competitionId: comp.id,
      round: roundNumber,
      week,
      homeClubId,
      awayClubId,
      neutralVenue: false,
      isKnockout: false,
      played: false,
      stageId: stage.id,
      stageName: `${stage.name} · Rodada ${roundNumber}`,
    };
  });
}

function buildAlignedStageKnockoutRules(
  stage: CompetitionStage,
  participantsCount: number,
): CupStageRule[] {
  const bracketSize = largestPowerOfTwoAtMost(participantsCount);
  const roundsNeeded = bracketSize >= 2 ? Math.round(Math.log2(bracketSize)) : 1;

  if (stage.knockoutRounds && stage.knockoutRounds.length > 0) {
    return alignCupStagesToRoundCount(stage.knockoutRounds, roundsNeeded);
  }

  const legs = stage.legs ?? 2;
  const tieResolution = stage.tieResolution ?? (legs === 1 ? 'penalties' : 'aggregateThenPenalties');
  const neutralBase = Boolean(stage.neutralVenue);
  const neutralFinal = stage.neutralFinal ?? neutralBase;

  return Array.from({ length: roundsNeeded }, (_, idx) => {
    const isFinal = idx === roundsNeeded - 1;
    const name = isFinal
      ? `${stage.name} · Final`
      : idx === roundsNeeded - 2
        ? `${stage.name} · Semifinal`
        : idx === roundsNeeded - 3
          ? `${stage.name} · Quartas`
          : idx === roundsNeeded - 4
            ? `${stage.name} · Oitavas`
            : `${stage.name} · Fase ${idx + 1}`;
    return {
      stageNumber: idx + 1,
      name,
      legs: isFinal && stage.legs === undefined ? 1 : legs,
      tieResolution: isFinal && stage.legs === undefined ? 'penalties' : tieResolution,
      splitGateRevenue: true,
      neutralVenue: isFinal ? neutralFinal : neutralBase,
    };
  });
}

function activateStage(
  comp: CompetitionRule,
  stage: CompetitionStage,
  runtime: StageRuntimeState,
  participants: string[],
  year: number,
  currentWeek: number,
  pointsSystem: PointsSystem,
  reputationByClubId?: ReadonlyMap<string, number>,
): CalendarFixture[] {
  const cleanParticipants = dedupeIds(participants);
  runtime.participants = cleanParticipants;
  runtime.phase = 'active';
  runtime.winners = [];
  runtime.losers = [];
  runtime.roundLosersHistory = [];
  runtime.groups = [];
  runtime.swissRoundsGenerated = 0;
  runtime.currentKnockoutIndex = 0;

  if (cleanParticipants.length < 2) {
    runtime.phase = 'finished';
    runtime.championClubId = cleanParticipants[0];
    runtime.runnerUpClubId = cleanParticipants[0];
    if (cleanParticipants[0]) runtime.winners = [cleanParticipants[0]];
    return [];
  }

  const { startWeek, endWeek } = getStageWindow(comp, stage);
  const effStart = Math.max(startWeek, Math.min(endWeek, currentWeek));

  if (stage.kind === 'roundRobin') {
    return generateRoundRobinFixtures(comp, year, effStart, endWeek, {
      turns: stage.turns ?? comp.roundRobinTurns ?? 2,
      clubIdsOverride: cleanParticipants,
      stageId: stage.id,
      stageName: stage.name,
    });
  }

  if (stage.kind === 'groups') {
    const groupSize = stage.groupSize ?? 4;
    const groups = buildDeterministicGroups(cleanParticipants, groupSize, reputationByClubId);
    runtime.groups = groups;
    return buildGroupFixtures(comp, stage, year, groups);
  }

  if (stage.kind === 'swissLeague') {
    const totalRounds = Math.min(
      stage.swissRounds ?? 6,
      Math.max(1, cleanParticipants.length - 1),
    );
    runtime.swissRoundsGenerated = 1;
    return generateSwissRoundFixtures(
      comp,
      stage,
      year,
      1,
      totalRounds,
      cleanParticipants,
      [],
      pointsSystem,
    );
  }

  // knockout
  const bracketSize = largestPowerOfTwoAtMost(cleanParticipants.length);
  const activeBracket = cleanParticipants.slice(0, bracketSize);
  runtime.participants = activeBracket;
  const alignedStages = buildAlignedStageKnockoutRules(stage, activeBracket.length);
  const stageWeeks = computeKnockoutStageWeeks(alignedStages, effStart, endWeek);
  runtime.alignedStages = alignedStages;
  runtime.stageWeeks = stageWeeks;
  runtime.currentKnockoutIndex = 0;

  const firstRule = alignedStages[0]!;
  return generateKnockoutStageFixtures(
    comp.id,
    year,
    firstRule,
    0,
    1,
    stageWeeks[0] ?? effStart,
    activeBracket,
    alignedStages.length === 1,
  ).map((f, idx) => ({
    ...f,
    id: `fix_${comp.id}_${stage.id}_${year}_k1_${idx + 1}`,
    ...(f.tieId ? { tieId: `${f.tieId}_${stage.id}` } : {}),
    stageId: stage.id,
    stageName: alignedStages.length === 1 ? stage.name : firstRule.name,
  }));
}

function pairSeededBracket(seeded: ReadonlyArray<string>): string[] {
  const n = largestPowerOfTwoAtMost(seeded.length);
  const pool = seeded.slice(0, n);
  const paired: string[] = [];
  for (let i = 0; i < n / 2; i++) {
    paired.push(pool[i]!, pool[n - 1 - i]!);
  }
  return paired;
}

function computeGroupTablesForStage(
  comp: CompetitionRule,
  stageRuntime: StageRuntimeState,
  fixtures: ReadonlyArray<CalendarFixture>,
  pointsSystem: PointsSystem,
): LeagueStandingRow[][] {
  return stageRuntime.groups.map((groupClubs, gIdx) => {
    const gFixtures = fixtures.filter(
      (f) =>
        f.competitionId === comp.id &&
        f.stageId === stageRuntime.stageId &&
        f.groupIndex === gIdx + 1,
    );
    return computeLeagueStandings(comp, gFixtures, {
      pointsSystem,
      stageId: stageRuntime.stageId,
      clubIdsOverride: groupClubs,
    });
  });
}

function resolveQualificationSource(
  source: StageQualificationSource,
  depStage: CompetitionStage,
  depRuntime: StageRuntimeState,
  comp: CompetitionRule,
  fixtures: ReadonlyArray<CalendarFixture>,
  pointsSystem: PointsSystem,
): string[] {
  if (source.rule === 'stageWinners') {
    return depRuntime.winners.slice(0, source.count ?? 1);
  }
  if (source.rule === 'knockoutWinners') {
    const count = source.count ?? depRuntime.winners.length;
    return depRuntime.winners.slice(0, count);
  }

  if (depStage.kind === 'groups') {
    const tables = computeGroupTablesForStage(comp, depRuntime, fixtures, pointsSystem);
    if (source.rule === 'groupTopN') {
      const perGroup = source.count ?? depStage.advancePerGroup ?? 2;
      const out: string[] = [];
      for (let i = 0; i < tables.length; i += 2) {
        const gA = tables[i];
        const gB = tables[i + 1];
        if (gA && gB && perGroup === 2 && gA.length >= 2 && gB.length >= 2) {
          out.push(gA[0]!.clubId, gB[1]!.clubId, gB[0]!.clubId, gA[1]!.clubId);
        } else {
          if (gA) out.push(...gA.slice(0, perGroup).map((r) => r.clubId));
          if (gB) out.push(...gB.slice(0, perGroup).map((r) => r.clubId));
        }
      }
      return out;
    }
    if (source.rule === 'bestThird') {
      const thirdRows = tables
        .map((t) => t[2])
        .filter((r): r is LeagueStandingRow => Boolean(r))
        .sort(
          (a, b) =>
            b.points - a.points ||
            b.goalDiff - a.goalDiff ||
            b.goalsFor - a.goalsFor ||
            a.clubId.localeCompare(b.clubId),
        );
      return thirdRows
        .slice(0, source.count ?? depStage.bestThirdCount ?? 0)
        .map((r) => r.clubId);
    }
  }

  const stageFixtures = fixtures.filter(
    (f) => f.competitionId === comp.id && f.stageId === depStage.id,
  );
  const table = computeLeagueStandings(comp, stageFixtures, {
    pointsSystem,
    stageId: depStage.id,
    clubIdsOverride: depRuntime.participants,
  });

  if (source.rule === 'topN') {
    return table.slice(0, source.count ?? 4).map((r) => r.clubId);
  }
  if (source.rule === 'range') {
    const startIdx = Math.max(0, (source.fromRank ?? 1) - 1);
    const endIdx = source.toRank ?? table.length;
    return table.slice(startIdx, endIdx).map((r) => r.clubId);
  }
  return [];
}

function recordDropDowns(
  pipeline: CompetitionPipelineState,
  stage: CompetitionStage,
  runtime: StageRuntimeState,
  comp: CompetitionRule,
  fixtures: ReadonlyArray<CalendarFixture>,
  pointsSystem: PointsSystem,
): void {
  for (const drop of stage.dropDownTo) {
    const dropped: string[] = [];
    if (drop.fromRank !== undefined || drop.toRank !== undefined) {
      if (stage.kind === 'groups') {
        const tables = computeGroupTablesForStage(comp, runtime, fixtures, pointsSystem);
        const startIdx = Math.max(0, (drop.fromRank ?? 1) - 1);
        const endIdx = drop.toRank ?? startIdx + 1;
        for (const table of tables) {
          dropped.push(...table.slice(startIdx, endIdx).map((r) => r.clubId));
        }
      } else {
        const stageFixtures = fixtures.filter(
          (f) => f.competitionId === comp.id && f.stageId === stage.id,
        );
        const table = computeLeagueStandings(comp, stageFixtures, {
          pointsSystem,
          stageId: stage.id,
          clubIdsOverride: runtime.participants,
        });
        const startIdx = Math.max(0, (drop.fromRank ?? 1) - 1);
        const endIdx = drop.toRank ?? startIdx + 1;
        dropped.push(...table.slice(startIdx, endIdx).map((r) => r.clubId));
      }
    } else if (drop.onElimination) {
      dropped.push(...runtime.losers);
    }

    if (dropped.length > 0) {
      const existing = pipeline.droppedDownByTarget[drop.targetCompetitionId] ?? [];
      pipeline.droppedDownByTarget[drop.targetCompetitionId] = dedupeIds([
        ...existing,
        ...dropped,
      ]);
    }
  }
}

/**
 * Inicializa todas as competições com pipeline declarativo (`stages.length > 0`).
 */
export function initializeDeclarativeCompetitions(
  database: DatabasePack,
  year: number,
  _rng?: SeededRng,
  _options?: InitializeDeclarativeOptions,
): InitializedDeclarativeResult {
  const fixtures: CalendarFixture[] = [];
  const stagePipelines: Record<string, CompetitionPipelineState> = {};
  const repByClubId = new Map(database.clubs.map((c) => [c.id, c.reputation]));

  for (const comp of database.competitions) {
    if (comp.stages.length === 0 || comp.clubIds.length < 2) {
      continue;
    }
    const pointsSystem = getEffectivePointsSystem(comp, database.manifest.eraRules.pointsSystem);
    const stageStates: StageRuntimeState[] = comp.stages.map((stage) => ({
      stageId: stage.id,
      phase: 'pending',
      participants: [],
      groups: [],
      swissRoundsGenerated: 0,
      alignedStages: [],
      currentKnockoutIndex: 0,
      stageWeeks: [],
      roundOffset: 0,
      winners: [],
      losers: [],
      roundLosersHistory: [],
    }));

    comp.stages.forEach((stage, idx) => {
      if (stage.qualifiersFrom.length === 0) {
        const runtime = stageStates[idx]!;
        const initialParticipants =
          stage.kind === 'knockout'
            ? pairSeededBracket(comp.clubIds)
            : [...comp.clubIds];
        fixtures.push(
          ...activateStage(
            comp,
            stage,
            runtime,
            initialParticipants,
            year,
            1,
            pointsSystem,
            repByClubId,
          ),
        );
      }
    });

    stagePipelines[comp.id] = {
      competitionId: comp.id,
      phase: 'active',
      stages: stageStates,
      droppedDownByTarget: {},
    };
  }

  return { fixtures, stagePipelines };
}

function decideTieWinner(
  clubA: string,
  clubB: string,
  awayGoalsA: number,
  awayGoalsB: number,
  useAwayGoals: boolean,
  penaltyWinnerClubId: string | undefined,
  rng: SeededRng,
): { winnerId: string; loserId: string; usedPenalty: boolean } {
  if (useAwayGoals) {
    if (awayGoalsA > awayGoalsB) {
      return { winnerId: clubA, loserId: clubB, usedPenalty: false };
    }
    if (awayGoalsB > awayGoalsA) {
      return { winnerId: clubB, loserId: clubA, usedPenalty: false };
    }
  }
  const winnerId = penaltyWinnerClubId ?? (rng.next() < 0.5 ? clubA : clubB);
  return {
    winnerId,
    loserId: winnerId === clubA ? clubB : clubA,
    usedPenalty: true,
  };
}

/**
 * Avanca todas as etapas ativas e pendentes dos pipelines declarativos no calendario semanal.
 */
export function progressDeclarativeCompetitions(save: SaveGame, rng: SeededRng): void {
  const pipelines = save.season.stagePipelines;
  if (!pipelines) return;

  const compsById = new Map(save.database.competitions.map((c) => [c.id, c]));
  const repByClubId = new Map(save.database.clubs.map((c) => [c.id, c.reputation]));
  const manifestEra = save.database.manifest.eraRules;

  for (const pipeline of Object.values(pipelines)) {
    if (pipeline.phase === 'finished') continue;
    const comp = compsById.get(pipeline.competitionId);
    if (!comp || comp.stages.length === 0) {
      pipeline.phase = 'finished';
      continue;
    }
    const pointsSystem = getEffectivePointsSystem(comp, manifestEra.pointsSystem);
    const stageRuntimeMap = new Map(pipeline.stages.map((s) => [s.stageId, s]));
    const stageDefMap = new Map(comp.stages.map((s) => [s.id, s]));

    let madeProgress = true;
    let safety = 0;

    while (madeProgress && safety < 16) {
      madeProgress = false;
      safety++;

      // 1) Processa etapas ativas cujos jogos ja foram concluidos
      for (const stage of comp.stages) {
        const runtime = stageRuntimeMap.get(stage.id);
        if (!runtime || runtime.phase !== 'active') continue;

        const stageFixtures = save.season.fixtures.filter(
          (f) => f.competitionId === comp.id && f.stageId === stage.id,
        );
        if (stageFixtures.length === 0 || stageFixtures.some((f) => !f.played)) {
          continue;
        }

        if (stage.kind === 'swissLeague') {
          const totalRounds = Math.min(
            stage.swissRounds ?? 6,
            Math.max(1, runtime.participants.length - 1),
          );
          if (runtime.swissRoundsGenerated < totalRounds) {
            const nextRound = runtime.swissRoundsGenerated + 1;
            const nextFixtures = generateSwissRoundFixtures(
              comp,
              stage,
              save.season.year,
              nextRound,
              totalRounds,
              runtime.participants,
              stageFixtures,
              pointsSystem,
            );
            save.season.fixtures.push(...nextFixtures);
            runtime.swissRoundsGenerated = nextRound;
            continue;
          }

          const table = computeLeagueStandings(comp, stageFixtures, {
            pointsSystem,
            stageId: stage.id,
            clubIdsOverride: runtime.participants,
          });
          runtime.phase = 'finished';
          runtime.championClubId = table[0]?.clubId;
          runtime.runnerUpClubId = table[1]?.clubId;
          runtime.winners = table[0] ? [table[0].clubId] : [];
          runtime.losers = table.slice(1).map((r) => r.clubId);
          recordDropDowns(pipeline, stage, runtime, comp, save.season.fixtures, pointsSystem);
          madeProgress = true;
          continue;
        }

        if (stage.kind === 'roundRobin') {
          const table = computeLeagueStandings(comp, stageFixtures, {
            pointsSystem,
            stageId: stage.id,
            clubIdsOverride: runtime.participants,
          });
          runtime.phase = 'finished';
          runtime.championClubId = table[0]?.clubId;
          runtime.runnerUpClubId = table[1]?.clubId;
          runtime.winners = table[0] ? [table[0].clubId] : [];
          runtime.losers = table.slice(1).map((r) => r.clubId);
          recordDropDowns(pipeline, stage, runtime, comp, save.season.fixtures, pointsSystem);
          madeProgress = true;
          continue;
        }

        if (stage.kind === 'groups') {
          const tables = computeGroupTablesForStage(
            comp,
            runtime,
            save.season.fixtures,
            pointsSystem,
          );
          const winners: string[] = [];
          const losers: string[] = [];
          const advanceCount = stage.advancePerGroup ?? 2;
          for (const table of tables) {
            winners.push(...table.slice(0, advanceCount).map((r) => r.clubId));
            losers.push(...table.slice(advanceCount).map((r) => r.clubId));
          }
          runtime.phase = 'finished';
          runtime.winners = dedupeIds(winners);
          runtime.losers = dedupeIds(losers);
          runtime.championClubId = winners[0];
          runtime.runnerUpClubId = winners[1];
          recordDropDowns(pipeline, stage, runtime, comp, save.season.fixtures, pointsSystem);
          madeProgress = true;
          continue;
        }

        // stage.kind === 'knockout'
        const currentRound = runtime.currentKnockoutIndex + 1;
        const koRule = runtime.alignedStages[runtime.currentKnockoutIndex];
        if (!koRule) {
          runtime.phase = 'finished';
          madeProgress = true;
          continue;
        }

        const roundFixtures = stageFixtures.filter((f) => f.round === currentRound);
        if (roundFixtures.length === 0 || roundFixtures.some((f) => !f.played)) {
          continue;
        }

        const tiesOrder: string[] = [];
        const tiesMap = new Map<string, CalendarFixture[]>();
        for (const f of roundFixtures) {
          const key = f.tieId ?? f.id;
          let list = tiesMap.get(key);
          if (!list) {
            list = [];
            tiesMap.set(key, list);
            tiesOrder.push(key);
          }
          list.push(f);
        }

        const useAwayGoals = getEffectiveAwayGoalsRule(stage, manifestEra.awayGoalsRule);
        const winners: string[] = [];
        const losers: string[] = [];

        for (const key of tiesOrder) {
          const legs = tiesMap.get(key)!.sort((a, b) => (a.leg ?? 1) - (b.leg ?? 1));
          const leg1 = legs[0]!;
          const leg2 = legs[1];
          if (!leg2) {
            const hg = leg1.homeGoals ?? 0;
            const ag = leg1.awayGoals ?? 0;
            let winnerId: string;
            if (hg > ag) {
              winnerId = leg1.homeClubId;
            } else if (ag > hg) {
              winnerId = leg1.awayClubId;
            } else if (koRule.tieResolution === 'awayAdvances') {
              winnerId = leg1.awayClubId;
            } else {
              winnerId =
                leg1.penaltyWinnerClubId ??
                (rng.next() < 0.5 ? leg1.homeClubId : leg1.awayClubId);
              leg1.penaltyWinnerClubId = winnerId;
            }
            winners.push(winnerId);
            losers.push(winnerId === leg1.homeClubId ? leg1.awayClubId : leg1.homeClubId);
          } else {
            const teamA = leg1.homeClubId;
            const teamB = leg1.awayClubId;
            const goalsA = (leg1.homeGoals ?? 0) + (leg2.awayGoals ?? 0);
            const goalsB = (leg1.awayGoals ?? 0) + (leg2.homeGoals ?? 0);
            let winnerId: string;
            let loserId: string;
            if (goalsA > goalsB) {
              winnerId = teamA;
              loserId = teamB;
            } else if (goalsB > goalsA) {
              winnerId = teamB;
              loserId = teamA;
            } else {
              const decided = decideTieWinner(
                teamA,
                teamB,
                leg2.awayGoals ?? 0,
                leg1.awayGoals ?? 0,
                useAwayGoals,
                leg2.penaltyWinnerClubId,
                rng,
              );
              winnerId = decided.winnerId;
              loserId = decided.loserId;
              if (decided.usedPenalty) {
                leg2.penaltyWinnerClubId = winnerId;
              }
            }
            winners.push(winnerId);
            losers.push(loserId);
          }
        }

        runtime.roundLosersHistory.push(losers);
        if (koRule.dropDownToCompetitionId) {
          const existing = pipeline.droppedDownByTarget[koRule.dropDownToCompetitionId] ?? [];
          pipeline.droppedDownByTarget[koRule.dropDownToCompetitionId] = dedupeIds([
            ...existing,
            ...losers,
          ]);
        }

        if (
          winners.length <= 1 ||
          runtime.currentKnockoutIndex + 1 >= runtime.alignedStages.length
        ) {
          runtime.phase = 'finished';
          runtime.winners = winners;
          runtime.losers = losers;
          runtime.championClubId = winners[0];
          runtime.runnerUpClubId = losers[0];
          recordDropDowns(pipeline, stage, runtime, comp, save.season.fixtures, pointsSystem);
          madeProgress = true;
        } else {
          runtime.currentKnockoutIndex++;
          const nextIdx = runtime.currentKnockoutIndex;
          const nextRule = runtime.alignedStages[nextIdx]!;
          const { endWeek } = getStageWindow(comp, stage);
          const nextStartWeek = Math.min(
            endWeek,
            Math.max(save.season.currentWeek + 1, runtime.stageWeeks[nextIdx] ?? save.season.currentWeek + 1),
          );
          const nextFixtures = generateKnockoutStageFixtures(
            comp.id,
            save.season.year,
            nextRule,
            nextIdx,
            nextIdx + 1,
            nextStartWeek,
            winners,
            nextIdx === runtime.alignedStages.length - 1,
          ).map((f, idx) => ({
            ...f,
            id: `fix_${comp.id}_${stage.id}_${save.season.year}_k${nextIdx + 1}_${idx + 1}`,
            ...(f.tieId ? { tieId: `${f.tieId}_${stage.id}` } : {}),
            stageId: stage.id,
            stageName: nextRule.name,
          }));
          save.season.fixtures.push(...nextFixtures);
        }
      }

      // 2) Ativa etapas pendentes cujas dependencias terminaram
      for (const stage of comp.stages) {
        const runtime = stageRuntimeMap.get(stage.id);
        if (!runtime || runtime.phase !== 'pending') continue;
        const depsReady = stage.qualifiersFrom.every((q) => {
          const depRuntime = stageRuntimeMap.get(q.fromStageId);
          return depRuntime?.phase === 'finished';
        });
        if (!depsReady) continue;

        const incoming: string[] = [];
        for (const q of stage.qualifiersFrom) {
          const depStage = stageDefMap.get(q.fromStageId);
          const depRuntime = stageRuntimeMap.get(q.fromStageId);
          if (!depStage || !depRuntime) continue;
          incoming.push(
            ...resolveQualificationSource(
              q,
              depStage,
              depRuntime,
              comp,
              save.season.fixtures,
              pointsSystem,
            ),
          );
        }

        const uniqueIncoming = dedupeIds(incoming);
        // Caso especial Apertura + Clausura: mesmo clube vence os dois torneios
        if (stage.isOptionalFinal && uniqueIncoming.length === 1) {
          runtime.phase = 'finished';
          runtime.participants = uniqueIncoming;
          runtime.championClubId = uniqueIncoming[0];
          runtime.runnerUpClubId = undefined;
          runtime.winners = uniqueIncoming;
          madeProgress = true;
          continue;
        }

        const orderedParticipants =
          stage.kind === 'knockout' &&
          stage.qualifiersFrom.every((q) => q.rule !== 'groupTopN')
            ? stage.qualifiersFrom.some((q) => q.rule === 'range') ||
              stage.qualifiersFrom.some((q) => q.rule === 'topN')
              ? pairSeededBracket(uniqueIncoming)
              : uniqueIncoming
            : uniqueIncoming;

        const spawned = activateStage(
          comp,
          stage,
          runtime,
          orderedParticipants,
          save.season.year,
          Math.min(52, save.season.currentWeek + 1),
          pointsSystem,
          repByClubId,
        );
        save.season.fixtures.push(...spawned);
        madeProgress = true;
      }
    }

    const allDone = pipeline.stages.every((s) => s.phase === 'finished');
    if (allDone) {
      pipeline.phase = 'finished';
      const titleStages = comp.stages.filter((s) => s.countsForTitle !== false);
      const lastTitleStageDef =
        titleStages[titleStages.length - 1] ?? comp.stages[comp.stages.length - 1];
      const lastTitleRuntime = lastTitleStageDef
        ? stageRuntimeMap.get(lastTitleStageDef.id)
        : undefined;
      if (lastTitleRuntime) {
        pipeline.championClubId = lastTitleRuntime.championClubId;
        if (lastTitleRuntime.runnerUpClubId) {
          pipeline.runnerUpClubId = lastTitleRuntime.runnerUpClubId;
        } else {
          // Fallback para Apertura+Clausura vencido pelo mesmo clube: pega melhor 2o geral
          const fallbackStage = comp.stages.find(
            (s) => s.kind === 'roundRobin' || s.kind === 'swissLeague',
          );
          if (fallbackStage) {
            const stFix = save.season.fixtures.filter(
              (f) => f.competitionId === comp.id && f.stageId === fallbackStage.id,
            );
            const table = computeLeagueStandings(comp, stFix, { pointsSystem });
            pipeline.runnerUpClubId =
              table.find((r) => r.clubId !== pipeline.championClubId)?.clubId ??
              pipeline.championClubId;
          } else {
            pipeline.runnerUpClubId = pipeline.championClubId;
          }
        }
      }
    }
  }
}

/**
 * Informa se uma partida de etapa declarativa `knockout` pode ir aos penaltis.
 */
export function resolveDeclarativeFixtureAllowPenalties(
  save: SaveGame,
  fixture: CalendarFixture,
): boolean | undefined {
  if (!fixture.stageId) return undefined;
  const pipeline = save.season.stagePipelines?.[fixture.competitionId];
  const comp = save.database.competitions.find((c) => c.id === fixture.competitionId);
  const stage = comp?.stages.find((s) => s.id === fixture.stageId);
  const runtime = pipeline?.stages.find((s) => s.stageId === fixture.stageId);
  if (!stage || !runtime || stage.kind !== 'knockout') {
    return undefined;
  }

  if (fixture.tieId) {
    const tieFixtures = save.season.fixtures.filter((f) => f.tieId === fixture.tieId);
    if (tieFixtures.length > 1) {
      return false;
    }
  }

  const koRule = runtime.alignedStages[fixture.round - 1];
  if (koRule) {
    return koRule.tieResolution !== 'awayAdvances';
  }
  return true;
}

/**
 * Calcula a classificacao de uma etapa especifica declarativa (pontos, suico ou grupos).
 */
export function getDeclarativeStageStandings(
  save: SaveGame,
  competition: CompetitionRule,
  stageId: string,
  groupIndex?: number,
): LeagueStandingRow[] {
  const pointsSystem = getEffectivePointsSystem(
    competition,
    save.database.manifest.eraRules.pointsSystem,
  );
  const runtime = save.season.stagePipelines?.[competition.id]?.stages.find(
    (s) => s.stageId === stageId,
  );
  const stageFixtures = save.season.fixtures.filter(
    (f) =>
      f.competitionId === competition.id &&
      f.stageId === stageId &&
      (groupIndex === undefined || f.groupIndex === groupIndex),
  );
  const clubIdsOverride =
    groupIndex !== undefined && runtime?.groups[groupIndex - 1]
      ? runtime.groups[groupIndex - 1]
      : runtime && runtime.participants.length > 0
        ? runtime.participants
        : competition.clubIds;

  return computeLeagueStandings(competition, stageFixtures, {
    pointsSystem,
    stageId,
    clubIdsOverride,
  });
}
