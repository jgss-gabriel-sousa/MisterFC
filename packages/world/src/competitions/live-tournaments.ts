import type { SeededRng } from '@misterfc/engine';
import type {
  CalendarFixture,
  Club,
  CompetitionRule,
  Continent,
  CupStageRule,
  DatabasePack,
  SaveGame,
  TournamentBracketState,
} from '../schemas/index.js';
import {
  buildProportionalContinentalPool,
  computeDynamicContinentalTargetSize,
  resolveContinentalQualifiers,
  type ContinentalQualificationResult,
} from './continental.js';
import {
  alignCupStagesToRoundCount,
  resolveDynamicNationalCupParticipants,
  selectDynamicCupParticipants,
} from './knockout.js';
import {
  computeLeagueStandings,
  generateRoundRobinFixtures,
  type LeagueStandingRow,
} from './league.js';
import { resolveDeclarativeFixtureAllowPenalties } from './stage-pipeline.js';

export interface InitializeTournamentsOptions {
  standingsByLeagueId?: ReadonlyMap<string, ReadonlyArray<LeagueStandingRow>>;
  cupChampionByCountryId?: ReadonlyMap<string, string>;
  defendingChampions?: Readonly<Record<string, string>>;
}

export interface InitializedTournamentsResult {
  fixtures: CalendarFixture[];
  tournaments: Record<string, TournamentBracketState>;
}

const DEFAULT_GROUP_WEEKS = [13, 17, 21, 25, 29, 31] as const;

export function isSecondaryContinentalId(compId: string): boolean {
  return compId.includes('sul_americana') || compId.includes('europa');
}

export function inferContinentalRegion(
  comp: CompetitionRule,
  database: DatabasePack,
): Continent {
  if (comp.continent) {
    return comp.continent;
  }
  const countriesById = new Map(database.manifest.countries.map((c) => [c.id, c]));
  for (const lg of database.competitions) {
    if (
      lg.type === 'league' &&
      lg.countryId &&
      lg.qualificationZones.some((z) => z.targetCompetitionId === comp.id)
    ) {
      const c = countriesById.get(lg.countryId);
      if (c) return c.continent;
    }
  }
  const clubsById = new Map(database.clubs.map((c) => [c.id, c]));
  for (const cid of comp.clubIds) {
    const club = clubsById.get(cid);
    const c = club ? countriesById.get(club.countryId) : undefined;
    if (c) return c.continent;
  }
  return 'americaSul';
}

/**
 * Distribui as semanas iniciais de cada fase eliminatoria entre `startWeek` e `endWeek`,
 * garantindo espaco para jogos de ida e volta (volta em `week + 2`) sem passar da semana 50.
 */
export function computeKnockoutStageWeeks(
  alignedStages: ReadonlyArray<CupStageRule>,
  startWeek: number,
  endWeek: number,
): number[] {
  const n = alignedStages.length;
  if (n === 0) return [];
  if (n === 1) {
    const singleStart = alignedStages[0]!.legs === 2 ? Math.min(48, endWeek - 2) : Math.min(50, endWeek);
    return [Math.max(1, singleStart)];
  }

  const lastStart =
    alignedStages[n - 1]!.legs === 2 ? Math.min(48, endWeek - 2) : Math.min(50, endWeek);
  const firstStart = Math.max(1, Math.min(lastStart - (n - 1), startWeek));
  const weeks: number[] = [];

  for (let i = 0; i < n; i++) {
    const ideal = Math.round(firstStart + (i * (lastStart - firstStart)) / (n - 1));
    if (i === 0) {
      weeks.push(ideal);
      continue;
    }
    const prevLegs = alignedStages[i - 1]!.legs;
    const minStep = prevLegs === 2 ? 3 : 2;
    const minWeek = weeks[i - 1]! + minStep;
    const maxAllowed = lastStart - (n - 1 - i) * 2;
    const chosen = Math.max(weeks[i - 1]! + 1, Math.min(50, Math.min(Math.max(ideal, minWeek), Math.max(weeks[i - 1]! + 1, maxAllowed))));
    weeks.push(chosen);
  }

  return weeks;
}

/**
 * Gera os confrontos (1 ou 2 jogos) de uma fase de mata-mata no calendario semanal.
 */
export function generateKnockoutStageFixtures(
  competitionId: string,
  year: number,
  stageRule: CupStageRule,
  stageIndex: number,
  roundNumber: number,
  startWeek: number,
  activeClubIds: ReadonlyArray<string>,
  isFinal: boolean,
): CalendarFixture[] {
  const fixtures: CalendarFixture[] = [];
  const safeWeek1 = Math.max(1, Math.min(stageRule.legs === 2 ? 49 : 51, startWeek));
  const safeWeek2 = Math.min(51, safeWeek1 + 2);

  for (let i = 0; i + 1 < activeClubIds.length; i += 2) {
    const homeClubId = activeClubIds[i]!;
    const awayClubId = activeClubIds[i + 1]!;
    const pairSeq = Math.floor(i / 2) + 1;
    const tieId = `tie_${competitionId}_${year}_k${stageIndex + 1}_${pairSeq}`;

    if (stageRule.legs === 1) {
      fixtures.push({
        id: `fix_${competitionId}_${year}_k${stageIndex + 1}_${pairSeq}_l1`,
        competitionId,
        round: roundNumber,
        week: safeWeek1,
        homeClubId,
        awayClubId,
        neutralVenue: stageRule.neutralVenue,
        isKnockout: true,
        played: false,
        stageName: stageRule.name,
        tieId,
        leg: 1,
        isFinal,
      });
    } else {
      fixtures.push({
        id: `fix_${competitionId}_${year}_k${stageIndex + 1}_${pairSeq}_l1`,
        competitionId,
        round: roundNumber,
        week: safeWeek1,
        homeClubId,
        awayClubId,
        neutralVenue: stageRule.neutralVenue,
        isKnockout: true,
        played: false,
        stageName: `${stageRule.name} (Ida)`,
        tieId,
        leg: 1,
        isFinal: false,
      });
      fixtures.push({
        id: `fix_${competitionId}_${year}_k${stageIndex + 1}_${pairSeq}_l2`,
        competitionId,
        round: roundNumber,
        week: safeWeek2,
        homeClubId: awayClubId,
        awayClubId: homeClubId,
        neutralVenue: stageRule.neutralVenue,
        isKnockout: true,
        played: false,
        stageName: `${stageRule.name} (Volta)`,
        tieId,
        leg: 2,
        isFinal,
      });
    }
  }

  return fixtures;
}

/**
 * Gera os jogos da fase de grupos de uma competicao continental no calendario.
 */
export function generateContinentalGroupFixtures(
  competitionId: string,
  year: number,
  groups: ReadonlyArray<ReadonlyArray<string>>,
  groupWeeks: ReadonlyArray<number> = DEFAULT_GROUP_WEEKS,
): CalendarFixture[] {
  const fixtures: CalendarFixture[] = [];

  groups.forEach((groupClubs, gIdx) => {
    if (groupClubs.length < 2) return;
    const groupLetter = String.fromCharCode(65 + gIdx);
    const groupRule: CompetitionRule = {
      id: competitionId,
      name: `Grupo ${groupLetter}`,
      shortName: `G${groupLetter}`,
      countryId: null,
      type: 'continental',
      minClubsRequired: 2,
      roundRobinTurns: 2,
      tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
      matchWeight: 2,
      clubIds: [...groupClubs],
      qualificationZones: [],
      cupStages: [],
      stages: [],
      usePromedioRelegation: false,
    };
    const rawFixtures = generateRoundRobinFixtures(
      groupRule,
      year,
      groupWeeks[0] ?? 13,
      groupWeeks[groupWeeks.length - 1] ?? 31,
    );
    rawFixtures.forEach((f, seqIdx) => {
      const week = groupWeeks[Math.min(groupWeeks.length - 1, f.round - 1)] ?? f.week;
      fixtures.push({
        ...f,
        id: `fix_${competitionId}_${year}_g${gIdx + 1}_r${f.round}_${seqIdx + 1}`,
        week,
        groupIndex: gIdx + 1,
        stageName: `Grupo ${groupLetter} · Rodada ${f.round}`,
        isKnockout: false,
      });
    });
  });

  return fixtures;
}

function buildSeededStandingsFallback(
  leagues: ReadonlyArray<CompetitionRule>,
  clubs: ReadonlyArray<Club>,
): Map<string, LeagueStandingRow[]> {
  const repById = new Map(clubs.map((c) => [c.id, c.reputation]));
  const map = new Map<string, LeagueStandingRow[]>();

  for (const lg of leagues) {
    const orderedIds = [...lg.clubIds].sort(
      (a, b) => (repById.get(b) ?? 50) - (repById.get(a) ?? 50),
    );
    map.set(
      lg.id,
      orderedIds.map((clubId, idx) => ({
        clubId,
        position: idx + 1,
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
      })),
    );
  }
  return map;
}

/**
 * Inicializa as copas nacionais e continentais da temporada ja gerando seus jogos iniciais no calendario.
 */
export function initializeSeasonTournaments(
  database: DatabasePack,
  year: number,
  options?: InitializeTournamentsOptions,
): InitializedTournamentsResult {
  const fixtures: CalendarFixture[] = [];
  const tournaments: Record<string, TournamentBracketState> = {};

  const leagues = database.competitions
    .filter((c) => c.type === 'league' && c.clubIds.length >= 2)
    .sort((a, b) => (a.divisionLevel ?? 99) - (b.divisionLevel ?? 99));

  const hasPreviousStandings = Boolean(
    options?.standingsByLeagueId && options.standingsByLeagueId.size > 0,
  );
  const effectiveStandings: ReadonlyMap<string, ReadonlyArray<LeagueStandingRow>> =
    hasPreviousStandings
      ? options!.standingsByLeagueId!
      : buildSeededStandingsFallback(leagues, database.clubs);

  // 1) Copas Nacionais (ignora competicoes com pipeline declarativo stages[])
  for (const comp of database.competitions) {
    if (comp.type !== 'cup' || comp.stages.length > 0) continue;
    const participants = resolveDynamicNationalCupParticipants(
      comp,
      database.clubs,
      leagues,
      effectiveStandings,
    );
    if (participants.length < 2) continue;

    const roundsNeeded = Math.round(Math.log2(participants.length));
    const alignedStages = alignCupStagesToRoundCount(comp.cupStages, roundsNeeded);
    const stageWeeks = computeKnockoutStageWeeks(alignedStages, 14, 48);

    fixtures.push(
      ...generateKnockoutStageFixtures(
        comp.id,
        year,
        alignedStages[0]!,
        0,
        1,
        stageWeeks[0]!,
        participants,
        alignedStages.length === 1,
      ),
    );

    tournaments[comp.id] = {
      competitionId: comp.id,
      kind: 'cup',
      phase: 'knockout',
      participants,
      groups: [],
      alignedStages,
      currentStageIndex: 0,
      stageWeeks,
      roundOffset: 0,
      roundLosersHistory: [],
      droppedDownByTarget: {},
    };
  }

  // 2) Continentais por continente (ignora competicoes com pipeline declarativo stages[])
  const continentalsByRegion = new Map<Continent, CompetitionRule[]>();
  for (const comp of database.competitions) {
    if (comp.type !== 'continental' || comp.stages.length > 0) continue;
    const region = inferContinentalRegion(comp, database);
    const list = continentalsByRegion.get(region) ?? [];
    list.push(comp);
    continentalsByRegion.set(region, list);
  }

  for (const [region, regionComps] of continentalsByRegion.entries()) {
    const orderedComps = [...regionComps].sort(
      (a, b) => Number(isSecondaryContinentalId(a.id)) - Number(isSecondaryContinentalId(b.id)),
    );
    const primaryComp =
      orderedComps.find((c) => !isSecondaryContinentalId(c.id)) ?? orderedComps[0];
    const secondaryComp = orderedComps.find((c) => isSecondaryContinentalId(c.id));
    if (!primaryComp) continue;

    const regionCountryIds = new Set(
      database.manifest.countries
        .filter((c) => c.continent === region)
        .map((c) => c.id),
    );
    const regionClubs = database.clubs
      .filter((c) => regionCountryIds.has(c.countryId))
      .sort((a, b) => b.reputation - a.reputation);
    const regionClubIdsSet = new Set(regionClubs.map((c) => c.id));
    if (regionClubs.length < 2) continue;

    const topDivLeagues = leagues.filter(
      (l) =>
        (l.divisionLevel ?? 1) === 1 &&
        l.countryId !== null &&
        regionCountryIds.has(l.countryId),
    );
    const defendingPrimaryId = options?.defendingChampions?.[primaryComp.id];
    const primaryId = primaryComp.id;
    const secondaryId = secondaryComp?.id ?? primaryComp.id;

    const leagueEntries: Array<{
      league: CompetitionRule;
      standings: ReadonlyArray<LeagueStandingRow>;
    }> = [];
    const qualifiersByLeagueId = new Map<string, ContinentalQualificationResult>();
    const clubsInTopLeagues = new Set<string>();

    for (const lg of topDivLeagues) {
      const lgStandings = effectiveStandings.get(lg.id) ?? [];
      for (const cid of lg.clubIds) {
        clubsInTopLeagues.add(cid);
      }
      leagueEntries.push({ league: lg, standings: lgStandings });
      if (hasPreviousStandings && lgStandings.length > 0) {
        const cupChampId = lg.countryId
          ? options?.cupChampionByCountryId?.get(lg.countryId)
          : undefined;
        const q = resolveContinentalQualifiers(
          lgStandings,
          lg,
          cupChampId,
          defendingPrimaryId && regionClubIdsSet.has(defendingPrimaryId)
            ? defendingPrimaryId
            : undefined,
          primaryId,
          secondaryId,
        );
        qualifiersByLeagueId.set(lg.id, q);
      }
    }

    const nonLeagueRegionClubs = regionClubs
      .filter((c) => !clubsInTopLeagues.has(c.id))
      .map((c) => c.id);
    const primaryParticipants = new Set<string>();

    for (const comp of orderedComps) {
      const isSecondary = isSecondaryContinentalId(comp.id);
      const excludedClubIds = isSecondary ? primaryParticipants : undefined;
      const availableCount = isSecondary
        ? regionClubs.filter((c) => !excludedClubIds?.has(c.id)).length
        : regionClubs.length;

      const targetSlots = computeDynamicContinentalTargetSize(
        availableCount,
        Math.max(2, comp.minClubsRequired),
        Boolean(secondaryComp && secondaryComp.id !== primaryComp.id),
        isSecondary,
        primaryParticipants.size,
      );
      if (targetSlots < 2) continue;

      let pool: string[];
      if (!hasPreviousStandings && comp.clubIds.length > 0) {
        // Temporada inicial: prioriza participantes definidos no pack (respeitando continente e exclusoes)
        const curated = comp.clubIds.filter(
          (cid) => regionClubIdsSet.has(cid) && !excludedClubIds?.has(cid),
        );
        const proportionalExtra = buildProportionalContinentalPool({
          competitionId: comp.id,
          targetSlots,
          leagueEntries,
          fallbackClubIds: nonLeagueRegionClubs,
          excludedClubIds,
          allowedClubIds: regionClubIdsSet,
        });
        pool = selectDynamicCupParticipants([...curated, ...proportionalExtra], targetSlots);
      } else {
        pool = buildProportionalContinentalPool({
          competitionId: comp.id,
          targetSlots,
          leagueEntries,
          qualifiersByLeagueId,
          fallbackClubIds: nonLeagueRegionClubs,
          explicitSeedClubIds: comp.clubIds,
          defendingChampionId: !isSecondary ? options?.defendingChampions?.[comp.id] : undefined,
          excludedClubIds,
          allowedClubIds: regionClubIdsSet,
        });
      }

      if (pool.length < 2) continue;

      if (!isSecondary) {
        for (const cid of pool) {
          primaryParticipants.add(cid);
        }
      }

      if (pool.length >= 8) {
        const groups: string[][] = [];
        for (let g = 0; g < pool.length; g += 4) {
          groups.push(pool.slice(g, g + 4));
        }
        const koQualifiersCount = groups.length * 2;
        const koRoundsNeeded = Math.round(Math.log2(koQualifiersCount));
        const alignedStages = alignCupStagesToRoundCount(comp.cupStages, koRoundsNeeded);
        const stageWeeks = computeKnockoutStageWeeks(alignedStages, 35, 49);

        fixtures.push(
          ...generateContinentalGroupFixtures(comp.id, year, groups, DEFAULT_GROUP_WEEKS),
        );

        tournaments[comp.id] = {
          competitionId: comp.id,
          kind: 'continental',
          phase: 'groups',
          participants: pool,
          groups,
          alignedStages,
          currentStageIndex: 0,
          stageWeeks,
          roundOffset: DEFAULT_GROUP_WEEKS.length,
          roundLosersHistory: [],
          droppedDownByTarget: {},
        };
      } else {
        const roundsNeeded = Math.round(Math.log2(pool.length));
        const alignedStages = alignCupStagesToRoundCount(comp.cupStages, roundsNeeded);
        const stageWeeks = computeKnockoutStageWeeks(alignedStages, 30, 49);

        fixtures.push(
          ...generateKnockoutStageFixtures(
            comp.id,
            year,
            alignedStages[0]!,
            0,
            1,
            stageWeeks[0]!,
            pool,
            alignedStages.length === 1,
          ),
        );

        tournaments[comp.id] = {
          competitionId: comp.id,
          kind: 'continental',
          phase: 'knockout',
          participants: pool,
          groups: [],
          alignedStages,
          currentStageIndex: 0,
          stageWeeks,
          roundOffset: 0,
          roundLosersHistory: [],
          droppedDownByTarget: {},
        };
      }
    }
  }

  return { fixtures, tournaments };
}

/**
 * Informa se uma partida eliminatoria agendada pode ter disputa de penaltis ao final dos 90 minutos.
 */
export function resolveFixtureAllowPenalties(
  save: SaveGame,
  fixture: CalendarFixture,
): boolean {
  if (!fixture.isKnockout) {
    return false;
  }
  const declarativeDecision = resolveDeclarativeFixtureAllowPenalties(save, fixture);
  if (declarativeDecision !== undefined) {
    return declarativeDecision;
  }
  if (fixture.tieId) {
    const tieFixtures = save.season.fixtures.filter((f) => f.tieId === fixture.tieId);
    if (tieFixtures.length > 1) {
      return false;
    }
  }
  const tournament = save.season.tournaments[fixture.competitionId];
  if (tournament) {
    const stageIdx = fixture.round - 1 - tournament.roundOffset;
    const stageRule = tournament.alignedStages[stageIdx];
    if (stageRule) {
      return stageRule.tieResolution !== 'awayAdvances';
    }
  }
  return true;
}

function resolveGroupKnockoutBracket(groupTables: ReadonlyArray<ReadonlyArray<LeagueStandingRow>>): string[] {
  const qualified: string[] = [];
  for (let i = 0; i < groupTables.length; i += 2) {
    const gA = groupTables[i];
    const gB = groupTables[i + 1];
    if (gA && gB && gA.length >= 2 && gB.length >= 2) {
      qualified.push(gA[0]!.clubId, gB[1]!.clubId, gB[0]!.clubId, gA[1]!.clubId);
    } else if (gA && gA.length >= 2) {
      qualified.push(gA[0]!.clubId, gA[1]!.clubId);
    }
  }
  return qualified;
}

function decideDeterministicPenaltyWinner(
  clubA: string,
  clubB: string,
  rng: SeededRng,
): string {
  return rng.next() < 0.5 ? clubA : clubB;
}

/**
 * Avanca fases completas dos torneios vivos (grupos -> mata-mata -> proxima fase -> campeao).
 */
export function progressLiveTournaments(save: SaveGame, rng: SeededRng): void {
  const tournaments = save.season.tournaments;
  if (!tournaments) return;

  for (const tournament of Object.values(tournaments)) {
    if (tournament.phase === 'finished') {
      continue;
    }

    if (tournament.phase === 'groups') {
      const groupFixtures = save.season.fixtures.filter(
        (f) => f.competitionId === tournament.competitionId && f.groupIndex !== undefined,
      );
      if (groupFixtures.length === 0 || groupFixtures.some((f) => !f.played)) {
        continue;
      }

      const groupTables: LeagueStandingRow[][] = [];
      const thirdPlacedIds: string[] = [];

      tournament.groups.forEach((groupClubs, gIdx) => {
        const gFixtures = groupFixtures.filter((f) => f.groupIndex === gIdx + 1);
        const syntheticRule: CompetitionRule = {
          id: tournament.competitionId,
          name: `Grupo ${gIdx + 1}`,
          shortName: `G${gIdx + 1}`,
          countryId: null,
          type: 'continental',
          minClubsRequired: 2,
          roundRobinTurns: 2,
          tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
          matchWeight: 2,
          clubIds: groupClubs,
          qualificationZones: [],
          cupStages: [],
          stages: [],
          usePromedioRelegation: false,
        };
        const table = computeLeagueStandings(syntheticRule, gFixtures, {
          pointsSystem: save.database.manifest.eraRules.pointsSystem,
        });
        groupTables.push(table);
        if (table[2]) {
          thirdPlacedIds.push(table[2].clubId);
        }
      });

      const dropTarget = tournament.alignedStages.find(
        (s) => Boolean(s.dropDownToCompetitionId),
      )?.dropDownToCompetitionId;
      if (dropTarget && thirdPlacedIds.length > 0) {
        const existing = tournament.droppedDownByTarget[dropTarget] ?? [];
        tournament.droppedDownByTarget[dropTarget] = Array.from(
          new Set([...existing, ...thirdPlacedIds]),
        );
      }

      const qualified = resolveGroupKnockoutBracket(groupTables);
      if (qualified.length < 2 || tournament.alignedStages.length === 0) {
        tournament.phase = 'finished';
        tournament.championClubId = qualified[0];
        tournament.runnerUpClubId = qualified[1] ?? qualified[0];
        continue;
      }

      tournament.phase = 'knockout';
      tournament.currentStageIndex = 0;
      const firstKoStage = tournament.alignedStages[0]!;
      const startWeek = Math.max(
        Math.min(50, save.season.currentWeek + 1),
        tournament.stageWeeks[0] ?? 35,
      );
      const koFixtures = generateKnockoutStageFixtures(
        tournament.competitionId,
        save.season.year,
        firstKoStage,
        0,
        tournament.roundOffset + 1,
        startWeek,
        qualified,
        tournament.alignedStages.length === 1,
      );
      save.season.fixtures.push(...koFixtures);
      continue;
    }

    // phase === 'knockout'
    const currentRound = tournament.roundOffset + tournament.currentStageIndex + 1;
    const stageRule = tournament.alignedStages[tournament.currentStageIndex];
    if (!stageRule) {
      tournament.phase = 'finished';
      continue;
    }

    const stageFixtures = save.season.fixtures.filter(
      (f) => f.competitionId === tournament.competitionId && f.round === currentRound,
    );
    if (stageFixtures.length === 0 || stageFixtures.some((f) => !f.played)) {
      continue;
    }

    // Agrupa confrontos pela chave `tieId` preservando a ordem da tabela
    const tiesOrder: string[] = [];
    const tiesMap = new Map<string, CalendarFixture[]>();
    for (const f of stageFixtures) {
      const key = f.tieId ?? f.id;
      let list = tiesMap.get(key);
      if (!list) {
        list = [];
        tiesMap.set(key, list);
        tiesOrder.push(key);
      }
      list.push(f);
    }

    const winners: string[] = [];
    const losers: string[] = [];

    for (const key of tiesOrder) {
      const legs = tiesMap.get(key)!.sort((a, b) => (a.leg ?? 1) - (b.leg ?? 1));
      const leg1 = legs[0]!;
      const leg2 = legs[1];
      let winnerClubId: string;

      if (!leg2) {
        const hg = leg1.homeGoals ?? 0;
        const ag = leg1.awayGoals ?? 0;
        if (hg > ag) {
          winnerClubId = leg1.homeClubId;
        } else if (ag > hg) {
          winnerClubId = leg1.awayClubId;
        } else if (stageRule.tieResolution === 'awayAdvances') {
          winnerClubId = leg1.awayClubId;
        } else {
          winnerClubId =
            leg1.penaltyWinnerClubId ??
            decideDeterministicPenaltyWinner(leg1.homeClubId, leg1.awayClubId, rng);
          leg1.penaltyWinnerClubId = winnerClubId;
        }
        winners.push(winnerClubId);
        losers.push(winnerClubId === leg1.homeClubId ? leg1.awayClubId : leg1.homeClubId);
      } else {
        const teamA = leg1.homeClubId;
        const teamB = leg1.awayClubId;
        const teamAGoals = (leg1.homeGoals ?? 0) + (leg2.awayGoals ?? 0);
        const teamBGoals = (leg1.awayGoals ?? 0) + (leg2.homeGoals ?? 0);
        if (teamAGoals > teamBGoals) {
          winnerClubId = teamA;
        } else if (teamBGoals > teamAGoals) {
          winnerClubId = teamB;
        } else if (
          save.database.manifest.eraRules.awayGoalsRule &&
          (leg1.awayGoals ?? 0) !== (leg2.awayGoals ?? 0)
        ) {
          winnerClubId =
            (leg1.awayGoals ?? 0) > (leg2.awayGoals ?? 0) ? teamB : teamA;
        } else {
          winnerClubId =
            leg2.penaltyWinnerClubId ??
            decideDeterministicPenaltyWinner(teamB, teamA, rng);
          leg2.penaltyWinnerClubId = winnerClubId;
        }
        winners.push(winnerClubId);
        losers.push(winnerClubId === teamA ? teamB : teamA);
      }
    }

    tournament.roundLosersHistory.push(losers);
    if (stageRule.dropDownToCompetitionId) {
      const existing = tournament.droppedDownByTarget[stageRule.dropDownToCompetitionId] ?? [];
      tournament.droppedDownByTarget[stageRule.dropDownToCompetitionId] = Array.from(
        new Set([...existing, ...losers]),
      );
    }

    if (winners.length === 1 || tournament.currentStageIndex + 1 >= tournament.alignedStages.length) {
      tournament.phase = 'finished';
      tournament.championClubId = winners[0];
      tournament.runnerUpClubId = losers[0];
    } else {
      tournament.currentStageIndex++;
      const nextIdx = tournament.currentStageIndex;
      const nextStageRule = tournament.alignedStages[nextIdx]!;
      const nextStartWeek = Math.max(
        Math.min(50, save.season.currentWeek + 1),
        tournament.stageWeeks[nextIdx] ?? Math.min(50, save.season.currentWeek + 2),
      );
      const nextFixtures = generateKnockoutStageFixtures(
        tournament.competitionId,
        save.season.year,
        nextStageRule,
        nextIdx,
        tournament.roundOffset + nextIdx + 1,
        nextStartWeek,
        winners,
        nextIdx === tournament.alignedStages.length - 1,
      );
      save.season.fixtures.push(...nextFixtures);
    }
  }
}
