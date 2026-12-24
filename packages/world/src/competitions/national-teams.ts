import {
  SCHEMA_VERSION,
  simulateMatch,
  type MatchResult,
  type PlayerMatchState,
  type PlayerRole,
  type PrimaryPosition,
  type SeededRng,
  type TeamSheet,
} from '@misterfc/engine';
import { getManagerPlacementBonus } from '../history/rankings.js';
import { calculatePlayerAbility } from '../management/ability.js';
import type {
  Continent,
  Country,
  NationalTeamCallUp,
  NationalTeamOffer,
  NationalTeamRankingEntry,
  NationalTeamStandingRow,
  NationalTeamTournamentKind,
  NationalTeamTournamentSummary,
  NationsLeagueState,
  Player,
  SaveGame,
} from '../schemas/index.js';
import { toPlayerMatchState } from '../simulation/team-sheet-builder.js';

export const NATIONAL_SQUAD_MAX_SIZE = 23;
export const WORLD_CUP_TARGET_TEAMS = 48;

const SQUAD_POSITION_QUOTAS: Readonly<Record<PrimaryPosition, number>> = {
  GOL: 3,
  ZAG: 4,
  LAT: 4,
  MEI: 7,
  ATA: 5,
};

const BASELINE_COUNTRY_STRENGTH: Readonly<Record<string, number>> = {
  country_bra: 84,
  country_arg: 85,
  country_fra: 85,
  country_esp: 84,
  country_eng: 83,
  country_ger: 82,
  country_por: 82,
  country_ned: 80,
  country_ita: 80,
  country_bel: 79,
  country_uru: 79,
  country_cro: 78,
  country_col: 79,
  country_sui: 76,
  country_den: 76,
  country_mar: 77,
  country_sen: 76,
  country_jpn: 76,
  country_kor: 75,
  country_mex: 76,
  country_usa: 76,
  country_ecu: 75,
  country_chi: 74,
  country_par: 74,
  country_per: 72,
  country_ven: 72,
  country_bol: 69,
  country_aut: 75,
  country_pol: 75,
  country_swe: 74,
  country_nor: 76,
  country_srb: 75,
  country_ukr: 75,
  country_tur: 76,
  country_sco: 73,
  country_cze: 74,
  country_can: 74,
  country_crc: 71,
  country_jam: 70,
  country_nga: 75,
  country_civ: 75,
  country_cmr: 74,
  country_egy: 75,
  country_gha: 73,
  country_ang: 70,
  country_aus: 73,
  country_irn: 74,
  country_ksa: 71,
  country_nzl: 69,
};

const CONTINENTAL_CUP_META: Readonly<
  Partial<Record<Continent, { name: string; slug: string }>>
> = {
  americaSul: { name: 'Copa América', slug: 'copa_america' },
  europa: { name: 'Eurocopa', slug: 'eurocopa' },
  americaNorte: { name: 'Copa Ouro', slug: 'copa_ouro' },
  africa: { name: 'Copa Africana de Nações', slug: 'copa_africa' },
  asia: { name: 'Copa da Ásia', slug: 'copa_asia' },
};

const NATIONS_LEAGUE_LABELS: Readonly<Partial<Record<Continent, string>>> = {
  europa: 'Liga das Nações da Europa',
  americaSul: 'Liga das Nações Sul-Americana',
  americaNorte: 'Liga das Nações Concacaf',
  africa: 'Liga das Nações Africana',
  asia: 'Liga das Nações da Ásia',
};

const CONTINENT_WORLD_CUP_QUOTAS: Readonly<Partial<Record<Continent, number>>> = {
  europa: 16,
  africa: 9,
  asia: 8,
  americaSul: 7,
  americaNorte: 6,
  oceania: 2,
};

const DEFAULT_NATIONAL_TACTICS = {
  formation: '4-3-3',
  postura: 'equilibrado' as const,
  estiloPasse: 'misto' as const,
  linhaDefensiva: 'media' as const,
  intensidadeMarcacao: 'media' as const,
  roleBySlot: {
    slot_1: 'goleiro' as PlayerRole,
    slot_2: 'defensivo' as PlayerRole,
    slot_3: 'rebatedor' as PlayerRole,
    slot_4: 'construtor' as PlayerRole,
    slot_5: 'alaOfensivo' as PlayerRole,
    slot_6: 'volanteMarcador' as PlayerRole,
    slot_7: 'boxToBox' as PlayerRole,
    slot_8: 'armador' as PlayerRole,
    slot_9: 'atacanteProfundidade' as PlayerRole,
    slot_10: 'pivo' as PlayerRole,
    slot_11: 'falso9' as PlayerRole,
  },
};

const FILL_IN_TEMPLATE: ReadonlyArray<PrimaryPosition> = [
  'GOL',
  'GOL',
  'LAT',
  'ZAG',
  'ZAG',
  'LAT',
  'ZAG',
  'MEI',
  'MEI',
  'MEI',
  'MEI',
  'MEI',
  'ATA',
  'ATA',
  'ATA',
  'ATA',
];

export interface NationalSquadSelection {
  country: Country;
  players: Player[];
  starterIds: string[];
  realPlayerCount: number;
  averageAbility: number;
  isCustom: boolean;
}

function getCountryBaseRating(countryId: string): number {
  return BASELINE_COUNTRY_STRENGTH[countryId] ?? 70;
}

function defaultRoleForPos(pos: PrimaryPosition): PlayerRole {
  switch (pos) {
    case 'GOL':
      return 'goleiro';
    case 'ZAG':
      return 'rebatedor';
    case 'LAT':
      return 'defensivo';
    case 'MEI':
      return 'boxToBox';
    case 'ATA':
      return 'pivo';
  }
}

function sanitizeIdPart(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_]/g, '_');
}

function buildTempFillInMatchPlayer(
  country: Country,
  idx: number,
  position: PrimaryPosition,
  rating: number,
): PlayerMatchState {
  const safeVal = Math.max(40, Math.min(92, Math.round(rating)));
  const id = `nt_fill_${sanitizeIdPart(country.id)}_${idx}`;
  const isGk = position === 'GOL';
  const base = {
    id,
    name: `${country.code} ${position} ${idx + 1}`,
    position,
    secondaryPositions: [],
    preferredFoot: 'direito' as const,
    preferredSide: position === 'LAT' ? (idx % 2 === 0 ? ('direito' as const) : ('esquerdo' as const)) : ('centro' as const),
    assignedPosition: position,
    assignedSide: position === 'LAT' ? (idx % 2 === 0 ? ('direito' as const) : ('esquerdo' as const)) : ('centro' as const),
    role: defaultRoleForPos(position),
    traits: ['racudo' as const],
    energy: 95,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
  };

  if (isGk) {
    return {
      ...base,
      isGoalkeeper: true,
      attributes: {
        reflexos: safeVal,
        jogoAereo: safeVal,
        saidaComPes: Math.max(40, safeVal - 4),
        agilidade: safeVal,
        fisico: safeVal,
        posicionamento: safeVal,
        defesaPenaltis: safeVal,
      },
    };
  }

  return {
    ...base,
    isGoalkeeper: false,
    attributes: {
      finalizacao: position === 'ATA' ? Math.min(95, safeVal + 3) : Math.max(40, safeVal - 5),
      passe: position === 'MEI' ? Math.min(95, safeVal + 3) : safeVal,
      drible: position === 'ATA' || position === 'MEI' ? safeVal : Math.max(40, safeVal - 4),
      defesa: position === 'ZAG' || position === 'LAT' ? Math.min(95, safeVal + 3) : Math.max(40, safeVal - 8),
      velocidade: position === 'LAT' || position === 'ATA' ? Math.min(95, safeVal + 2) : safeVal,
      fisico: safeVal,
      visaoJogo: position === 'MEI' ? Math.min(95, safeVal + 2) : Math.max(40, safeVal - 3),
    },
  };
}

function compareNationalCandidates(a: Player, b: Player): number {
  const abDiff = calculatePlayerAbility(b) - calculatePlayerAbility(a);
  if (abDiff !== 0) return abDiff;
  if (b.currentAbility !== a.currentAbility) return b.currentAbility - a.currentAbility;
  if (b.moral !== a.moral) return b.moral - a.moral;
  return a.name.localeCompare(b.name);
}

/**
 * Seleciona dinamicamente os melhores jogadores de um pais presentes no banco global (sem cadastro separado).
 * Se houver convocacao manual valida, prioriza os atletas indicados e completa o restante automaticamente.
 */
export function selectBestNationalSquad(
  country: Country,
  allPlayers: ReadonlyArray<Player>,
  options?: { maxSize?: number; customPlayerIds?: ReadonlyArray<string> },
): Player[] {
  const maxSize = Math.max(11, Math.min(26, options?.maxSize ?? NATIONAL_SQUAD_MAX_SIZE));
  const compatriots = allPlayers.filter((p) => p.nationality === country.id);
  if (compatriots.length === 0) return [];

  // Prioriza profissionais disponiveis, mas inclui base/lesionados se faltar opcao no pais
  const ordered = [...compatriots].sort((a, b) => {
    const tier = (p: Player): number => {
      if (!p.isYouth && p.status === 'disponivel' && p.injuryDaysRemaining === 0) return 0;
      if (!p.isYouth) return 1;
      return 2;
    };
    const tierDiff = tier(a) - tier(b);
    if (tierDiff !== 0) return tierDiff;
    return compareNationalCandidates(a, b);
  });

  const byId = new Map(ordered.map((p) => [p.id, p]));
  const chosen: Player[] = [];
  const chosenIds = new Set<string>();

  if (options?.customPlayerIds && options.customPlayerIds.length > 0) {
    for (const id of options.customPlayerIds) {
      if (chosen.length >= maxSize) break;
      const candidate = byId.get(id);
      if (candidate && !chosenIds.has(candidate.id)) {
        chosen.push(candidate);
        chosenIds.add(candidate.id);
      }
    }
  }

  // Cotas equilibradas por posicao para garantir elenco realista
  const positions: ReadonlyArray<PrimaryPosition> = ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];
  for (const pos of positions) {
    const quota = SQUAD_POSITION_QUOTAS[pos];
    let current = chosen.filter((p) => p.position === pos).length;
    for (const candidate of ordered) {
      if (current >= quota || chosen.length >= maxSize) break;
      if (!chosenIds.has(candidate.id) && candidate.position === pos) {
        chosen.push(candidate);
        chosenIds.add(candidate.id);
        current++;
      }
    }
  }

  // Completa vagas restantes com os melhores jogadores remanescentes do pais
  for (const candidate of ordered) {
    if (chosen.length >= maxSize) break;
    if (!chosenIds.has(candidate.id)) {
      chosen.push(candidate);
      chosenIds.add(candidate.id);
    }
  }

  return chosen.sort(compareNationalCandidates);
}

function pickStartingEleven(squad: ReadonlyArray<Player>): Player[] {
  const chosen: Player[] = [];
  const usedIds = new Set<string>();

  const gk = squad.find((p) => p.isGoalkeeper);
  if (gk) {
    chosen.push(gk);
    usedIds.add(gk.id);
  }

  const pick = (positions: ReadonlyArray<PrimaryPosition>, target: number) => {
    let count = chosen.filter((p) => positions.includes(p.position)).length;
    for (const p of squad) {
      if (count >= target || chosen.length >= 11) break;
      if (!usedIds.has(p.id) && !p.isGoalkeeper && positions.includes(p.position)) {
        chosen.push(p);
        usedIds.add(p.id);
        count++;
      }
    }
  };

  pick(['ZAG'], 2);
  pick(['LAT'], 2);
  pick(['MEI'], 3);
  pick(['ATA'], 3);

  for (const p of squad) {
    if (chosen.length >= 11) break;
    if (!usedIds.has(p.id)) {
      chosen.push(p);
      usedIds.add(p.id);
    }
  }

  return chosen;
}

/**
 * Retorna a convocacao completa de uma selecao (automatica por padrao ou customizada se houver).
 */
export function getNationalTeamSquad(
  country: Country,
  allPlayers: ReadonlyArray<Player>,
  customCallUp?: NationalTeamCallUp,
): NationalSquadSelection {
  const isCustom = Boolean(customCallUp?.isCustom && customCallUp.playerIds.length > 0);
  const players = selectBestNationalSquad(country, allPlayers, {
    customPlayerIds: isCustom ? customCallUp?.playerIds : undefined,
  });
  const starters = pickStartingEleven(players);
  const baseRating = getCountryBaseRating(country.id);
  const averageAbility =
    players.length > 0
      ? Math.round(players.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / players.length)
      : baseRating;

  return {
    country,
    players,
    starterIds: starters.map((p) => p.id),
    realPlayerCount: players.length,
    averageAbility,
    isCustom,
  };
}

/**
 * Monta um TeamSheet valido para a Match Engine usando os melhores atletas reais do pais.
 * Completa temporariamente apenas se o pais tiver menos de 16 atletas (ou 0 goleiros) no banco,
 * sem adicionar jogadores sinteticos ao save.database.players.
 */
export function buildNationalTeamSheet(
  country: Country,
  allPlayers: ReadonlyArray<Player>,
  options?: { customCallUp?: NationalTeamCallUp; rankingPoints?: number },
): TeamSheet {
  const squad = getNationalTeamSquad(country, allPlayers, options?.customCallUp);
  const baseRating = getCountryBaseRating(country.id);

  const realStarters = pickStartingEleven(squad.players);
  const realStarterIds = new Set(realStarters.map((p) => p.id));
  const realBench = squad.players.filter((p) => !realStarterIds.has(p.id)).slice(0, 7);

  const starters: PlayerMatchState[] = realStarters.map((p, idx) => {
    const slotKey = `slot_${idx + 1}`;
    const role = DEFAULT_NATIONAL_TACTICS.roleBySlot[slotKey as keyof typeof DEFAULT_NATIONAL_TACTICS.roleBySlot];
    return toPlayerMatchState(p, role);
  });
  const bench: PlayerMatchState[] = realBench.map((p) => toPlayerMatchState(p));

  let fillIdx = 0;
  if (!starters.some((s) => s.isGoalkeeper)) {
    const tempGk = buildTempFillInMatchPlayer(country, fillIdx++, 'GOL', baseRating);
    if (starters.length >= 11) {
      starters[0] = tempGk;
    } else {
      starters.unshift(tempGk);
    }
  }

  while (starters.length < 11) {
    const templatePos = FILL_IN_TEMPLATE[fillIdx % FILL_IN_TEMPLATE.length] ?? 'MEI';
    const pos = templatePos === 'GOL' ? 'MEI' : templatePos;
    const jitter = (fillIdx % 5) - 2;
    starters.push(buildTempFillInMatchPlayer(country, fillIdx++, pos, baseRating + jitter));
  }

  while (bench.length < 5) {
    const templatePos = FILL_IN_TEMPLATE[(starters.length + bench.length) % FILL_IN_TEMPLATE.length] ?? 'MEI';
    const jitter = -3 - (bench.length % 3);
    bench.push(buildTempFillInMatchPlayer(country, fillIdx++, templatePos, baseRating + jitter));
  }

  const strengthRep = Math.max(45, Math.min(96, Math.round((squad.averageAbility + baseRating) / 2)));

  return {
    clubId: `nt_${sanitizeIdPart(country.id)}`,
    name: country.name,
    starters: starters.slice(0, 11),
    bench: bench.slice(0, 7),
    tactics: {
      ...DEFAULT_NATIONAL_TACTICS,
      roleBySlot: { ...DEFAULT_NATIONAL_TACTICS.roleBySlot },
    },
    reputation: strengthRep,
    fanTrust: 75,
  };
}

export function initializeNationalTeamRanking(
  countries: ReadonlyArray<Country>,
  allPlayers: ReadonlyArray<Player>,
): Record<string, NationalTeamRankingEntry> {
  const byCountry = new Map<string, Player[]>();
  for (const p of allPlayers) {
    const list = byCountry.get(p.nationality);
    if (list) list.push(p);
    else byCountry.set(p.nationality, [p]);
  }

  const ranking: Record<string, NationalTeamRankingEntry> = {};
  for (const country of countries) {
    const base = getCountryBaseRating(country.id);
    const locals = byCountry.get(country.id) ?? [];
    const topPlayers = [...locals].sort(compareNationalCandidates).slice(0, 11);
    const squadAvg =
      topPlayers.length > 0
        ? topPlayers.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / topPlayers.length
        : base;
    const blended = base * 0.65 + squadAvg * 0.35;
    const initialPoints = Math.max(800, Math.round(blended * 22 - 400));

    ranking[country.id] = {
      countryId: country.id,
      continent: country.continent,
      points: initialPoints,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      titles: 0,
    };
  }

  return ranking;
}

export function sortNationalTeamRanking(
  entries: ReadonlyArray<NationalTeamRankingEntry>,
  continent?: Continent | 'all',
): NationalTeamRankingEntry[] {
  return [...entries]
    .filter((e) => !continent || continent === 'all' || e.continent === continent)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.titles !== a.titles) return b.titles - a.titles;
      if (b.wins !== a.wins) return b.wins - a.wins;
      const gdA = a.goalsFor - a.goalsAgainst;
      const gdB = b.goalsFor - b.goalsAgainst;
      if (gdB !== gdA) return gdB - gdA;
      return a.countryId.localeCompare(b.countryId);
    });
}

export function initializeNationsLeagueDivisions(
  countries: ReadonlyArray<Country>,
  ranking: Readonly<Record<string, NationalTeamRankingEntry>>,
): NationsLeagueState {
  const byContinent = new Map<Continent, Country[]>();
  for (const country of countries) {
    const list = byContinent.get(country.continent) ?? [];
    list.push(country);
    byContinent.set(country.continent, list);
  }

  const state: NationsLeagueState = {};
  for (const [continent, list] of byContinent.entries()) {
    if (list.length < 4) continue;
    const sorted = [...list].sort(
      (a, b) => (ranking[b.id]?.points ?? 1000) - (ranking[a.id]?.points ?? 1000),
    );
    const total = sorted.length;
    const sizeA = Math.min(8, Math.max(4, Math.ceil(total / 3)));
    const remainingAfterA = total - sizeA;
    const sizeB = remainingAfterA >= 4 ? Math.ceil(remainingAfterA / 2) : remainingAfterA;

    state[continent] = {
      divisionA: sorted.slice(0, sizeA).map((c) => c.id),
      divisionB: sorted.slice(sizeA, sizeA + sizeB).map((c) => c.id),
      divisionC: sorted.slice(sizeA + sizeB).map((c) => c.id),
    };
  }

  return state;
}

export function getSeasonNationalEventsLabel(year: number): string[] {
  const events: string[] = ['Liga das Nações'];
  if (year % 2 === 1) {
    events.push('Copas Continentais (Copa América, Eurocopa, Copa Ouro, CAN, Ásia)');
  }
  if (year % 4 === 1) {
    events.push('Eliminatórias para a Copa do Mundo');
  }
  if (year % 4 === 2) {
    events.push('Copa do Mundo (48 Seleções)');
  }
  return events;
}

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

function updateRankingAfterMatch(
  ranking: Record<string, NationalTeamRankingEntry>,
  home: Country,
  away: Country,
  homeGoals: number,
  awayGoals: number,
  kind: NationalTeamTournamentKind,
): void {
  const ensure = (c: Country): NationalTeamRankingEntry => {
    let entry = ranking[c.id];
    if (!entry) {
      entry = {
        countryId: c.id,
        continent: c.continent,
        points: 1000,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        titles: 0,
      };
      ranking[c.id] = entry;
    }
    return entry;
  };

  const h = ensure(home);
  const a = ensure(away);
  const weight =
    kind === 'worldCup'
      ? 36
      : kind === 'continentalCup'
        ? 26
        : kind === 'qualifiers'
          ? 18
          : 14;

  const expectedHome = 1 / (1 + Math.pow(10, (a.points - h.points) / 400));
  const actualHome = homeGoals > awayGoals ? 1 : homeGoals === awayGoals ? 0.5 : 0;
  const delta = Math.round(weight * (actualHome - expectedHome));

  h.points = Math.max(500, h.points + delta);
  a.points = Math.max(500, a.points - delta);
  h.played++;
  a.played++;
  h.goalsFor += homeGoals;
  h.goalsAgainst += awayGoals;
  a.goalsFor += awayGoals;
  a.goalsAgainst += homeGoals;

  if (homeGoals > awayGoals) {
    h.wins++;
    a.losses++;
  } else if (awayGoals > homeGoals) {
    a.wins++;
    h.losses++;
  } else {
    h.draws++;
    a.draws++;
  }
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
    h.points += 3;
    a.losses++;
  } else if (awayGoals > homeGoals) {
    a.wins++;
    a.points += 3;
    h.losses++;
  } else {
    h.draws++;
    a.draws++;
    h.points += 1;
    a.points += 1;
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

      applyMatchToStandings(table, homeId, awayId, res.homeGoals, res.awayGoals, division);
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
        : res.penaltyShootout?.winnerTeamId ?? homeId;
  return {
    winnerId,
    loserId: winnerId === homeId ? awayId : homeId,
  };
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
  // Ordena em potes por ranking para grupos equilibrados
  const ranked = [...participants].sort(
    (a, b) =>
      (save.nationalTeamRanking[b]?.points ?? 1000) -
      (save.nationalTeamRanking[a]?.points ?? 1000),
  );
  const groupCount =
    ranked.length >= 48 ? 12 : Math.max(1, Math.floor(ranked.length / 4));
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

  // Copa do Mundo 48 selecoes: 12 grupos -> 24 (1o e 2o) + 8 melhores 3os = 32 no mata-mata
  let bracket: string[] = [...qualifiers];
  const targetBracketSize =
    bracket.length >= 24 && thirdPlaced.length >= 8
      ? 32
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

function largestPow2(n: number): number {
  let p = 1;
  while (p * 2 <= n) {
    p *= 2;
  }
  return p;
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
 * Processa o ciclo anual de selecoes no encerramento de temporada:
 * - Liga das Nacoes (anual, com acesso/descenso entre divisoes A/B/C)
 * - Copas Continentais (a cada 2 anos, anos impares: 2027, 2029...)
 * - Eliminatorias para a Copa do Mundo (1 ano antes da Copa: 2029, 2033...)
 * - Copa do Mundo de 48 selecoes (a cada 4 anos: 2026, 2030, 2034...)
 */
export function processSeasonNationalTeams(
  save: SaveGame,
  rng: SeededRng,
): NationalTeamTournamentSummary[] {
  const countries = save.database.manifest.countries;
  if (countries.length < 4) {
    return [];
  }

  const year = save.season.year;
  if (Object.keys(save.nationalTeamRanking).length < countries.length) {
    const seeded = initializeNationalTeamRanking(countries, save.database.players);
    for (const [cid, entry] of Object.entries(seeded)) {
      if (!save.nationalTeamRanking[cid]) {
        save.nationalTeamRanking[cid] = entry;
      }
    }
  }

  if (Object.keys(save.nationsLeagueDivisions).length === 0) {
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

  // 1) Liga das Nacoes (anual) por continente com >= 4 selecoes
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

    // Acesso e descenso entre divisoes A <-> B <-> C
    if (divAStandings.length >= 2 && divBStandings.length >= 2) {
      const relegatedA = divAStandings[divAStandings.length - 1]!.countryId;
      const promotedB = divBStandings[0]!.countryId;
      divs.divisionA = [
        ...divs.divisionA.filter((id) => id !== relegatedA),
        promotedB,
      ];
      divs.divisionB = [
        ...divs.divisionB.filter((id) => id !== promotedB),
        relegatedA,
      ];
    }
    if (divBStandings.length >= 2 && divCStandings.length >= 2) {
      const relegatedB = divBStandings[divBStandings.length - 1]!.countryId;
      const promotedC = divCStandings[0]!.countryId;
      divs.divisionB = [
        ...divs.divisionB.filter((id) => id !== relegatedB),
        promotedC,
      ];
      divs.divisionC = [
        ...divs.divisionC.filter((id) => id !== promotedC),
        relegatedB,
      ];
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

  // 2) Copas Continentais (a cada 2 anos, anos impares)
  if (year % 2 === 1) {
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

  // 3) Eliminatorias Continentais (1 ano antes da Copa: 2029, 2033...)
  if (year % 4 === 1) {
    const byContinent = new Map<Continent, Country[]>();
    for (const c of countries) {
      const arr = byContinent.get(c.continent) ?? [];
      arr.push(c);
      byContinent.set(c.continent, arr);
    }

    const qualifiedPool: string[] = [];
    for (const [continent, list] of byContinent.entries()) {
      const quota = Math.min(list.length, CONTINENT_WORLD_CUP_QUOTAS[continent] ?? list.length);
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

    save.worldCupQualifiersPool = Array.from(new Set(qualifiedPool)).slice(0, WORLD_CUP_TARGET_TEAMS);
  }

  // 4) Copa do Mundo de 48 selecoes (a cada 4 anos: 2026, 2030, 2034...)
  if (year % 4 === 2) {
    const rankedAll = sortNationalTeamRanking(Object.values(save.nationalTeamRanking));
    const basePool =
      save.worldCupQualifiersPool.length >= Math.min(WORLD_CUP_TARGET_TEAMS, countries.length)
        ? [...save.worldCupQualifiersPool]
        : rankedAll.map((e) => e.countryId);

    const uniquePool = Array.from(new Set(basePool)).filter((id) => countriesById.has(id));
    for (const entry of rankedAll) {
      if (uniquePool.length >= WORLD_CUP_TARGET_TEAMS) break;
      if (!uniquePool.includes(entry.countryId)) {
        uniquePool.push(entry.countryId);
      }
    }

    const wcCount = Math.min(WORLD_CUP_TARGET_TEAMS, uniquePool.length);
    const participants = uniquePool.slice(0, wcCount >= 4 ? Math.floor(wcCount / 4) * 4 : wcCount);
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

  // Compacta tabelas antigas (> 8 temporadas) para manter saves longos enxutos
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

    // Quanto maior o rankingPoints do tecnico, melhores selecoes fazem convite
    const minRankIndex =
      mgr.rankingPoints >= 150
        ? 0
        : mgr.rankingPoints >= 90
          ? Math.floor(ranked.length * 0.15)
          : Math.floor(ranked.length * 0.35);

    const pool = ranked.slice(minRankIndex, Math.min(ranked.length, minRankIndex + 16));
    const chosen: NationalTeamRankingEntry[] = [];

    const sameNationality = ranked.find((e) => e.countryId === mgr.nationality);
    if (sameNationality && (mgr.rankingPoints >= 80 || pool.some((p) => p.countryId === sameNationality.countryId))) {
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
