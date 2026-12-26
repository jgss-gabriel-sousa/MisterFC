import {
  SCHEMA_VERSION,
  simulateMatch,
  type MatchResult,
  type SeededRng,
  type TeamSheet,
} from '@misterfc/engine';
import { getManagerPlacementBonus } from '../../history/rankings.js';
import type {
  Continent,
  Country,
  NationalTeamOffer,
  NationalTeamRankingEntry,
  NationalTeamStandingRow,
  NationalTeamTournamentKind,
  NationalTeamTournamentSummary,
  PointsSystem,
  SaveGame,
} from '../../schemas/index.js';
import {
  CONTINENTAL_CUP_META,
  NATIONAL_SQUAD_MAX_SIZE,
  NATIONS_LEAGUE_LABELS,
  WORLD_CUP_QUOTA_PRESETS,
  sanitizeIdPart,
} from './constants.js';
import {
  initializeNationalTeamRanking,
  initializeNationsLeagueDivisions,
  sortNationalTeamRanking,
  updateRankingAfterMatch,
} from './ranking.js';
import { buildNationalTeamSheet } from './squads.js';

interface InternalGoalTracker {
  goalsByPlayerId: Map<string, { name: string; goals: number }>;
}

function recordMatchGoals(
  tracker: InternalGoalTracker,
  result: MatchResult,
  playerNameById: ReadonlyMap<string, string>,
): void {
  for (const stat of result.playerStats) {
    if (stat.goals > 0 && !stat.playerId.startsWith('nt_fill_')) {
      const existing = tracker.goalsByPlayerId.get(stat.playerId);
      if (existing) {
        existing.goals += stat.goals;
      } else {
        tracker.goalsByPlayerId.set(stat.playerId, {
          name: playerNameById.get(stat.playerId) ?? stat.playerId,
          goals: stat.goals,
        });
      }
    }
  }
}

function getTopScorer(tracker: InternalGoalTracker): {
  topScorerPlayerId?: string;
  topScorerName?: string;
  topScorerGoals: number;
} {
  let bestId: string | undefined;
  let bestName: string | undefined;
  let bestGoals = 0;

  for (const [id, info] of tracker.goalsByPlayerId.entries()) {
    if (info.goals > bestGoals) {
      bestGoals = info.goals;
      bestId = id;
      bestName = info.name;
    }
  }

  return {
    topScorerPlayerId: bestId,
    topScorerName: bestName,
    topScorerGoals: bestGoals,
  };
}

function ensureStandingRow(
  map: Map<string, NationalTeamStandingRow>,
  countryId: string,
  division?: 'A' | 'B' | 'C',
): NationalTeamStandingRow {
  let row = map.get(countryId);
  if (!row) {
    row = {
      countryId,
      position: 1,
      points: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      ...(division ? { division } : {}),
    };
    map.set(countryId, row);
  }
  return row;
}

function applyMatchToStandings(
  map: Map<string, NationalTeamStandingRow>,
  homeId: string,
  awayId: string,
  homeGoals: number,
  awayGoals: number,
  pointsSystem: PointsSystem,
  division?: 'A' | 'B' | 'C',
): void {
  const h = ensureStandingRow(map, homeId, division);
  const a = ensureStandingRow(map, awayId, division);
  h.played++;
  a.played++;
  h.goalsFor += homeGoals;
  h.goalsAgainst += awayGoals;
  a.goalsFor += awayGoals;
  a.goalsAgainst += homeGoals;
  if (homeGoals > awayGoals) {
    h.wins++;
    h.points += pointsSystem.win;
    a.losses++;
    a.points += pointsSystem.loss;
  } else if (awayGoals > homeGoals) {
    a.wins++;
    a.points += pointsSystem.win;
    h.losses++;
    h.points += pointsSystem.loss;
  } else {
    h.draws++;
    a.draws++;
    h.points += pointsSystem.draw;
    a.points += pointsSystem.draw;
  }
}

function finalizeStandingRows(
  rows: Iterable<NationalTeamStandingRow>,
): NationalTeamStandingRow[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.countryId.localeCompare(b.countryId);
  });
  return sorted.map((r, idx) => ({ ...r, position: idx + 1 }));
}

function simulateNationalRoundRobin(
  countryIds: ReadonlyArray<string>,
  countriesById: ReadonlyMap<string, Country>,
  sheetByCountryId: ReadonlyMap<string, TeamSheet>,
  playerNameById: ReadonlyMap<string, string>,
  save: SaveGame,
  kind: NationalTeamTournamentKind,
  goalTracker: InternalGoalTracker,
  rng: SeededRng,
  division?: 'A' | 'B' | 'C',
  seedBase = 1,
): NationalTeamStandingRow[] {
  const table = new Map<string, NationalTeamStandingRow>();
  for (const id of countryIds) {
    ensureStandingRow(table, id, division);
  }

  let matchIdx = 0;
  for (let i = 0; i < countryIds.length; i++) {
    for (let j = i + 1; j < countryIds.length; j++) {
      const homeId = countryIds[i]!;
      const awayId = countryIds[j]!;
      const home = countriesById.get(homeId);
      const away = countriesById.get(awayId);
      const homeSheet = sheetByCountryId.get(homeId);
      const awaySheet = sheetByCountryId.get(awayId);
      if (!home || !away || !homeSheet || !awaySheet) continue;

      const res = simulateMatch(
        {
          schemaVersion: SCHEMA_VERSION,
          homeTeam: homeSheet,
          awayTeam: awaySheet,
          config: {
            seed: save.seed + save.season.year * 1000 + seedBase + ++matchIdx,
            neutralVenue: kind !== 'qualifiers',
            isFinal: false,
            isKnockout: false,
            allowPenalties: false,
            matchWeight: kind === 'worldCup' ? 3 : kind === 'continentalCup' ? 2.5 : 2,
            stadiumCapacity: 55_000,
            pitchCondition: 'excelente',
            mode: 'fast',
          },
        },
        rng,
      );

      applyMatchToStandings(
        table,
        homeId,
        awayId,
        res.homeGoals,
        res.awayGoals,
        save.database.manifest.eraRules.pointsSystem,
        division,
      );
      updateRankingAfterMatch(
        save.nationalTeamRanking,
        home,
        away,
        res.homeGoals,
        res.awayGoals,
        kind,
      );
      recordMatchGoals(goalTracker, res, playerNameById);
    }
  }

  return finalizeStandingRows(table.values());
}

function simulateNationalKnockoutMatch(
  homeId: string,
  awayId: string,
  countriesById: ReadonlyMap<string, Country>,
  sheetByCountryId: ReadonlyMap<string, TeamSheet>,
  playerNameById: ReadonlyMap<string, string>,
  save: SaveGame,
  kind: NationalTeamTournamentKind,
  goalTracker: InternalGoalTracker,
  rng: SeededRng,
  isFinal: boolean,
  seedVal: number,
): { winnerId: string; loserId: string } {
  const home = countriesById.get(homeId);
  const away = countriesById.get(awayId);
  const homeSheet = sheetByCountryId.get(homeId);
  const awaySheet = sheetByCountryId.get(awayId);
  if (!home || !away || !homeSheet || !awaySheet) {
    return { winnerId: homeId, loserId: awayId };
  }

  const res = simulateMatch(
    {
      schemaVersion: SCHEMA_VERSION,
      homeTeam: homeSheet,
      awayTeam: awaySheet,
      config: {
        seed: seedVal,
        neutralVenue: true,
        isFinal,
        isKnockout: true,
        allowPenalties: true,
        matchWeight: kind === 'worldCup' ? (isFinal ? 4 : 3.2) : isFinal ? 3.2 : 2.6,
        stadiumCapacity: 75_000,
        pitchCondition: 'excelente',
        mode: 'fast',
      },
    },
    rng,
  );

  updateRankingAfterMatch(
    save.nationalTeamRanking,
    home,
    away,
    res.homeGoals,
    res.awayGoals,
    kind,
  );
  recordMatchGoals(goalTracker, res, playerNameById);

  const winnerId =
    res.homeGoals > res.awayGoals
      ? homeId
      : res.awayGoals > res.homeGoals
        ? awayId
        : (res.penaltyShootout?.winnerTeamId ?? homeId);
  return {
    winnerId,
    loserId: winnerId === homeId ? awayId : homeId,
  };
}

function largestPow2(n: number): number {
  let p = 1;
  while (p * 2 <= n) {
    p *= 2;
  }
  return p;
}

function simulateGroupAndKnockoutTournament(
  participants: ReadonlyArray<string>,
  countriesById: ReadonlyMap<string, Country>,
  sheetByCountryId: ReadonlyMap<string, TeamSheet>,
  playerNameById: ReadonlyMap<string, string>,
  save: SaveGame,
  kind: 'worldCup' | 'continentalCup',
  goalTracker: InternalGoalTracker,
  rng: SeededRng,
  seedBase: number,
): {
  championCountryId: string;
  runnerUpCountryId: string;
  thirdPlaceCountryId?: string;
  fourthPlaceCountryId?: string;
  standings: NationalTeamStandingRow[];
} {
  const ranked = [...participants].sort(
    (a, b) =>
      (save.nationalTeamRanking[b]?.points ?? 1000) -
      (save.nationalTeamRanking[a]?.points ?? 1000),
  );
  const groupCount =
    ranked.length >= 48
      ? 12
      : ranked.length >= 32
        ? 8
        : ranked.length >= 24
          ? 6
          : Math.max(1, Math.floor(ranked.length / 4));
  const groups: string[][] = Array.from({ length: groupCount }, () => []);
  ranked.forEach((cid, idx) => {
    const pot = Math.floor(idx / groupCount);
    const slot = pot % 2 === 0 ? idx % groupCount : groupCount - 1 - (idx % groupCount);
    groups[slot]!.push(cid);
  });

  const allStandings: NationalTeamStandingRow[] = [];
  const qualifiers: string[] = [];
  const thirdPlaced: NationalTeamStandingRow[] = [];

  groups.forEach((group, gIdx) => {
    if (group.length < 2) {
      qualifiers.push(...group);
      return;
    }
    const table = simulateNationalRoundRobin(
      group,
      countriesById,
      sheetByCountryId,
      playerNameById,
      save,
      kind,
      goalTracker,
      rng,
      undefined,
      seedBase + gIdx * 100,
    );
    allStandings.push(...table);
    if (groupCount === 1) {
      qualifiers.push(...table.slice(0, Math.min(4, table.length)).map((r) => r.countryId));
    } else {
      qualifiers.push(...table.slice(0, 2).map((r) => r.countryId));
      if (table[2]) {
        thirdPlaced.push(table[2]);
      }
    }
  });

  let bracket: string[] = [...qualifiers];
  const targetBracketSize =
    bracket.length >= 24 && thirdPlaced.length >= 8
      ? 32
      : bracket.length >= 12 && groupCount === 6 && thirdPlaced.length >= 4
        ? 16
        : largestPow2(bracket.length);

  if (bracket.length < targetBracketSize && thirdPlaced.length > 0) {
    const bestThird = finalizeStandingRows(thirdPlaced)
      .slice(0, targetBracketSize - bracket.length)
      .map((r) => r.countryId);
    bracket.push(...bestThird);
  }
  bracket = bracket.slice(0, largestPow2(bracket.length));

  if (bracket.length < 2) {
    const fallbackChamp = ranked[0] ?? '';
    return {
      championCountryId: fallbackChamp,
      runnerUpCountryId: ranked[1] ?? fallbackChamp,
      standings: allStandings,
    };
  }

  let matchCounter = 0;
  let lastSemiLosers: [string, string] | null = null;

  while (bracket.length > 2) {
    const nextRound: string[] = [];
    const losers: string[] = [];
    const half = Math.floor(bracket.length / 2);
    for (let i = 0; i < half; i++) {
      const a = bracket[i]!;
      const b = bracket[bracket.length - 1 - i]!;
      const out = simulateNationalKnockoutMatch(
        a,
        b,
        countriesById,
        sheetByCountryId,
        playerNameById,
        save,
        kind,
        goalTracker,
        rng,
        false,
        save.seed + save.season.year * 5000 + seedBase + ++matchCounter,
      );
      nextRound.push(out.winnerId);
      losers.push(out.loserId);
    }
    if (bracket.length === 4 && losers.length === 2) {
      lastSemiLosers = [losers[0]!, losers[1]!];
    }
    bracket = nextRound;
  }

  const finalOut = simulateNationalKnockoutMatch(
    bracket[0]!,
    bracket[1]!,
    countriesById,
    sheetByCountryId,
    playerNameById,
    save,
    kind,
    goalTracker,
    rng,
    true,
    save.seed + save.season.year * 5000 + seedBase + 999,
  );

  let thirdPlaceCountryId: string | undefined;
  let fourthPlaceCountryId: string | undefined;
  if (lastSemiLosers) {
    const thirdOut = simulateNationalKnockoutMatch(
      lastSemiLosers[0],
      lastSemiLosers[1],
      countriesById,
      sheetByCountryId,
      playerNameById,
      save,
      kind,
      goalTracker,
      rng,
      false,
      save.seed + save.season.year * 5000 + seedBase + 998,
    );
    thirdPlaceCountryId = thirdOut.winnerId;
    fourthPlaceCountryId = thirdOut.loserId;
  }

  return {
    championCountryId: finalOut.winnerId,
    runnerUpCountryId: finalOut.loserId,
    thirdPlaceCountryId,
    fourthPlaceCountryId,
    standings: allStandings,
  };
}

function awardNationalManagerBonuses(
  save: SaveGame,
  championCountryId: string,
  runnerUpCountryId: string,
  thirdPlaceCountryId?: string,
  fourthPlaceCountryId?: string,
): void {
  const champEntry = save.nationalTeamRanking[championCountryId];
  if (champEntry) {
    champEntry.titles++;
  }

  for (const mgr of save.database.managers) {
    if (!mgr.nationalTeamId) continue;
    if (mgr.nationalTeamId === championCountryId) {
      mgr.rankingPoints += getManagerPlacementBonus('nationalTeam', 1, 1);
      mgr.titlesCount++;
    } else if (mgr.nationalTeamId === runnerUpCountryId) {
      mgr.rankingPoints += getManagerPlacementBonus('nationalTeam', 1, 2);
    } else if (thirdPlaceCountryId && mgr.nationalTeamId === thirdPlaceCountryId) {
      mgr.rankingPoints += getManagerPlacementBonus('nationalTeam', 1, 3);
    } else if (fourthPlaceCountryId && mgr.nationalTeamId === fourthPlaceCountryId) {
      mgr.rankingPoints += getManagerPlacementBonus('nationalTeam', 1, 4);
    }
  }
}

/**
 * Processa o ciclo anual de selecoes no encerramento de temporada usando regras declarativas
 * de `database.manifest.eraRules.nationalTeams`:
 * - Liga das Nacoes (opcional via `nationsLeagueEnabled`)
 * - Copas Continentais (periodicidade e ano-base configuraveis)
 * - Eliminatorias para a Copa do Mundo (`qualifiersOffsetYears` antes da Copa)
 * - Copa do Mundo (16, 24, 32 ou 48 selecoes, periodicidade e ano-base configuraveis)
 */
export function processSeasonNationalTeams(
  save: SaveGame,
  rng: SeededRng,
): NationalTeamTournamentSummary[] {
  const countries = save.database.manifest.countries;
  if (countries.length < 4) {
    return [];
  }

  const ntConfig = save.database.manifest.eraRules.nationalTeams;
  const worldCupTargetTeams = ntConfig.worldCupTeams;
  const worldCupInterval = ntConfig.worldCupIntervalYears;
  const worldCupMod = ((ntConfig.worldCupBaseYear % worldCupInterval) + worldCupInterval) % worldCupInterval;
  const qualifiersMod =
    (((ntConfig.worldCupBaseYear - ntConfig.qualifiersOffsetYears) % worldCupInterval) +
      worldCupInterval) %
    worldCupInterval;
  const continentalInterval = ntConfig.continentalCupIntervalYears;
  const continentalMod =
    ((ntConfig.continentalCupBaseYear % continentalInterval) + continentalInterval) %
    continentalInterval;
  const activeQuotas =
    ntConfig.continentQuotas ?? WORLD_CUP_QUOTA_PRESETS[worldCupTargetTeams];

  const year = save.season.year;
  if (Object.keys(save.nationalTeamRanking).length < countries.length) {
    const seeded = initializeNationalTeamRanking(countries, save.database.players);
    for (const [cid, entry] of Object.entries(seeded)) {
      if (!save.nationalTeamRanking[cid]) {
        save.nationalTeamRanking[cid] = entry;
      }
    }
  }

  if (ntConfig.nationsLeagueEnabled && Object.keys(save.nationsLeagueDivisions).length === 0) {
    save.nationsLeagueDivisions = initializeNationsLeagueDivisions(
      countries,
      save.nationalTeamRanking,
    );
  }

  const countriesById = new Map(countries.map((c) => [c.id, c]));
  const playerNameById = new Map(save.database.players.map((p) => [p.id, p.name]));
  const sheetByCountryId = new Map<string, TeamSheet>();
  for (const country of countries) {
    sheetByCountryId.set(
      country.id,
      buildNationalTeamSheet(country, save.database.players, {
        customCallUp: save.nationalTeamCallUps[country.id],
        rankingPoints: save.nationalTeamRanking[country.id]?.points,
      }),
    );
  }

  const createdSummaries: NationalTeamTournamentSummary[] = [];

  if (ntConfig.nationsLeagueEnabled) {
    for (const [continentKey, divs] of Object.entries(save.nationsLeagueDivisions)) {
      const continent = continentKey as Continent;
      const goalTracker: InternalGoalTracker = { goalsByPlayerId: new Map() };
      const divAStandings =
        divs.divisionA.length >= 2
          ? simulateNationalRoundRobin(
              divs.divisionA,
              countriesById,
              sheetByCountryId,
              playerNameById,
              save,
              'nationsLeague',
              goalTracker,
              rng,
              'A',
              100 + continentKey.length * 17,
            )
          : [];
      const divBStandings =
        divs.divisionB.length >= 2
          ? simulateNationalRoundRobin(
              divs.divisionB,
              countriesById,
              sheetByCountryId,
              playerNameById,
              save,
              'nationsLeague',
              goalTracker,
              rng,
              'B',
              200 + continentKey.length * 17,
            )
          : [];
      const divCStandings =
        divs.divisionC.length >= 2
          ? simulateNationalRoundRobin(
              divs.divisionC,
              countriesById,
              sheetByCountryId,
              playerNameById,
              save,
              'nationsLeague',
              goalTracker,
              rng,
              'C',
              300 + continentKey.length * 17,
            )
          : [];

      if (divAStandings.length >= 2 && divBStandings.length >= 2) {
        const relegatedA = divAStandings[divAStandings.length - 1]!.countryId;
        const promotedB = divBStandings[0]!.countryId;
        divs.divisionA = [...divs.divisionA.filter((id) => id !== relegatedA), promotedB];
        divs.divisionB = [...divs.divisionB.filter((id) => id !== promotedB), relegatedA];
      }
      if (divBStandings.length >= 2 && divCStandings.length >= 2) {
        const relegatedB = divBStandings[divBStandings.length - 1]!.countryId;
        const promotedC = divCStandings[0]!.countryId;
        divs.divisionB = [...divs.divisionB.filter((id) => id !== relegatedB), promotedC];
        divs.divisionC = [...divs.divisionC.filter((id) => id !== promotedC), relegatedB];
      }

      const championId = divAStandings[0]?.countryId;
      const runnerUpId = divAStandings[1]?.countryId;
      if (championId && runnerUpId) {
        awardNationalManagerBonuses(save, championId, runnerUpId);
      }

      createdSummaries.push({
        id: `nt_nations_${sanitizeIdPart(continent)}_${year}`,
        year,
        kind: 'nationsLeague',
        name: NATIONS_LEAGUE_LABELS[continent] ?? `Liga das Nações (${continent})`,
        continent,
        championCountryId: championId,
        runnerUpCountryId: runnerUpId,
        qualifiedCountryIds: [],
        standings: [...divAStandings, ...divBStandings, ...divCStandings],
        ...getTopScorer(goalTracker),
      });
    }
  }

  if (year % continentalInterval === continentalMod) {
    const byContinent = new Map<Continent, Country[]>();
    for (const c of countries) {
      const arr = byContinent.get(c.continent) ?? [];
      arr.push(c);
      byContinent.set(c.continent, arr);
    }

    for (const [continent, list] of byContinent.entries()) {
      if (list.length < 4) continue;
      const meta = CONTINENTAL_CUP_META[continent] ?? {
        name: `Copa Continental (${continent})`,
        slug: `cont_${sanitizeIdPart(continent)}`,
      };
      const goalTracker: InternalGoalTracker = { goalsByPlayerId: new Map() };
      const outcome = simulateGroupAndKnockoutTournament(
        list.map((c) => c.id),
        countriesById,
        sheetByCountryId,
        playerNameById,
        save,
        'continentalCup',
        goalTracker,
        rng,
        1000 + continent.length * 31,
      );
      awardNationalManagerBonuses(
        save,
        outcome.championCountryId,
        outcome.runnerUpCountryId,
        outcome.thirdPlaceCountryId,
        outcome.fourthPlaceCountryId,
      );

      createdSummaries.push({
        id: `nt_${meta.slug}_${year}`,
        year,
        kind: 'continentalCup',
        name: meta.name,
        continent,
        championCountryId: outcome.championCountryId,
        runnerUpCountryId: outcome.runnerUpCountryId,
        thirdPlaceCountryId: outcome.thirdPlaceCountryId,
        fourthPlaceCountryId: outcome.fourthPlaceCountryId,
        qualifiedCountryIds: [],
        standings: outcome.standings,
        ...getTopScorer(goalTracker),
      });
    }
  }

  if (year % worldCupInterval === qualifiersMod) {
    const byContinent = new Map<Continent, Country[]>();
    for (const c of countries) {
      const arr = byContinent.get(c.continent) ?? [];
      arr.push(c);
      byContinent.set(c.continent, arr);
    }

    const qualifiedPool: string[] = [];
    for (const [continent, list] of byContinent.entries()) {
      const quota = Math.min(list.length, activeQuotas[continent] ?? list.length);
      if (list.length <= quota) {
        qualifiedPool.push(...list.map((c) => c.id));
        continue;
      }

      const goalTracker: InternalGoalTracker = { goalsByPlayerId: new Map() };
      const table = simulateNationalRoundRobin(
        list.map((c) => c.id),
        countriesById,
        sheetByCountryId,
        playerNameById,
        save,
        'qualifiers',
        goalTracker,
        rng,
        undefined,
        2500 + continent.length * 23,
      );
      const qualified = table.slice(0, quota).map((r) => r.countryId);
      qualifiedPool.push(...qualified);

      createdSummaries.push({
        id: `nt_qual_${sanitizeIdPart(continent)}_${year}`,
        year,
        kind: 'qualifiers',
        name: `Eliminatórias da Copa (${continent})`,
        continent,
        qualifiedCountryIds: qualified,
        standings: table,
        ...getTopScorer(goalTracker),
      });
    }

    save.worldCupQualifiersPool = Array.from(new Set(qualifiedPool)).slice(
      0,
      worldCupTargetTeams,
    );
  }

  if (year % worldCupInterval === worldCupMod) {
    const rankedAll = sortNationalTeamRanking(Object.values(save.nationalTeamRanking));
    const basePool =
      save.worldCupQualifiersPool.length >= Math.min(worldCupTargetTeams, countries.length)
        ? [...save.worldCupQualifiersPool]
        : rankedAll.map((e) => e.countryId);

    const uniquePool = Array.from(new Set(basePool)).filter((id) => countriesById.has(id));
    for (const entry of rankedAll) {
      if (uniquePool.length >= worldCupTargetTeams) break;
      if (!uniquePool.includes(entry.countryId)) {
        uniquePool.push(entry.countryId);
      }
    }

    const wcCount = Math.min(worldCupTargetTeams, uniquePool.length);
    const participants = uniquePool.slice(
      0,
      wcCount >= 4 ? Math.floor(wcCount / 4) * 4 : wcCount,
    );
    if (participants.length >= 4) {
      const goalTracker: InternalGoalTracker = { goalsByPlayerId: new Map() };
      const outcome = simulateGroupAndKnockoutTournament(
        participants,
        countriesById,
        sheetByCountryId,
        playerNameById,
        save,
        'worldCup',
        goalTracker,
        rng,
        4000,
      );
      awardNationalManagerBonuses(
        save,
        outcome.championCountryId,
        outcome.runnerUpCountryId,
        outcome.thirdPlaceCountryId,
        outcome.fourthPlaceCountryId,
      );

      createdSummaries.push({
        id: `nt_world_cup_${year}`,
        year,
        kind: 'worldCup',
        name: `Copa do Mundo ${year}`,
        continent: null,
        championCountryId: outcome.championCountryId,
        runnerUpCountryId: outcome.runnerUpCountryId,
        thirdPlaceCountryId: outcome.thirdPlaceCountryId,
        fourthPlaceCountryId: outcome.fourthPlaceCountryId,
        qualifiedCountryIds: participants,
        standings: outcome.standings,
        ...getTopScorer(goalTracker),
      });
    }
  }

  save.nationalTeamHistory = [...save.nationalTeamHistory, ...createdSummaries].map((entry) =>
    year - entry.year > 8 && entry.standings.length > 0 ? { ...entry, standings: [] } : entry,
  );

  return createdSummaries;
}

/**
 * Gera ate 3 convites de selecoes para cada tecnico humano conforme seu rankingPoints.
 */
export function evaluateNationalTeamOffers(save: SaveGame): NationalTeamOffer[] {
  const ranked = sortNationalTeamRanking(Object.values(save.nationalTeamRanking));
  if (ranked.length === 0) {
    save.nationalTeamOffers = [];
    return [];
  }

  const offers: NationalTeamOffer[] = [];
  for (const humanId of save.humanManagerIds) {
    const mgr = save.database.managers.find((m) => m.id === humanId);
    if (!mgr || mgr.nationalTeamId) continue;

    const minRankIndex =
      mgr.rankingPoints >= 150
        ? 0
        : mgr.rankingPoints >= 90
          ? Math.floor(ranked.length * 0.15)
          : Math.floor(ranked.length * 0.35);

    const pool = ranked.slice(minRankIndex, Math.min(ranked.length, minRankIndex + 16));
    const chosen: NationalTeamRankingEntry[] = [];

    const sameNationality = ranked.find((e) => e.countryId === mgr.nationality);
    if (
      sameNationality &&
      (mgr.rankingPoints >= 80 || pool.some((p) => p.countryId === sameNationality.countryId))
    ) {
      chosen.push(sameNationality);
    }

    for (const candidate of pool) {
      if (chosen.length >= 3) break;
      if (!chosen.some((c) => c.countryId === candidate.countryId)) {
        chosen.push(candidate);
      }
    }

    for (const entry of chosen) {
      offers.push({
        id: `nt_offer_${save.season.year}_${sanitizeIdPart(entry.countryId)}_${sanitizeIdPart(mgr.id)}`,
        countryId: entry.countryId,
        managerId: mgr.id,
        countryRankingPoints: entry.points,
      });
    }
  }

  save.nationalTeamOffers = offers;
  return offers;
}

export function acceptNationalTeamOffer(
  save: SaveGame,
  managerId: string,
  offerId: string,
): boolean {
  const offer = save.nationalTeamOffers.find(
    (o) => o.id === offerId && o.managerId === managerId,
  );
  const mgr = save.database.managers.find((m) => m.id === managerId);
  if (!offer || !mgr) return false;

  mgr.nationalTeamId = offer.countryId;
  save.nationalTeamOffers = save.nationalTeamOffers.filter((o) => o.managerId !== managerId);
  return true;
}

export function resignNationalTeam(save: SaveGame, managerId: string): boolean {
  const mgr = save.database.managers.find((m) => m.id === managerId);
  if (!mgr || !mgr.nationalTeamId) return false;

  mgr.nationalTeamId = null;
  return true;
}

/**
 * Define uma convocacao manual para a selecao (apenas jogadores do pais) ou restaura a selecao automatica (null).
 */
export function setNationalTeamCallUp(
  save: SaveGame,
  countryId: string,
  playerIds: ReadonlyArray<string> | null,
): boolean {
  const countryExists = save.database.manifest.countries.some((c) => c.id === countryId);
  if (!countryExists) return false;

  if (playerIds === null) {
    delete save.nationalTeamCallUps[countryId];
    return true;
  }

  const eligibleIds = new Set(
    save.database.players.filter((p) => p.nationality === countryId).map((p) => p.id),
  );
  const filtered = Array.from(new Set(playerIds))
    .filter((id) => eligibleIds.has(id))
    .slice(0, NATIONAL_SQUAD_MAX_SIZE);

  save.nationalTeamCallUps[countryId] = {
    countryId,
    playerIds: filtered,
    isCustom: true,
  };
  return true;
}
