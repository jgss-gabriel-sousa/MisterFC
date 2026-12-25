import { calculatePlayerAbility } from '../../management/ability.js';
import type {
  Continent,
  Country,
  NationalTeamRankingEntry,
  NationalTeamTournamentKind,
  NationsLeagueState,
  Player,
} from '../../schemas/index.js';
import { getCountryBaseRating } from './constants.js';
import { compareNationalCandidates } from './squads.js';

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

export function updateRankingAfterMatch(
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
