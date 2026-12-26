import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  TransferOfferSchema,
  assembleDatabasePack,
  createSaveGame,
  simulateFullSeason,
  validateDatabase,
  type DatabasePack,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/real-2026');

function loadDefaultPack(): DatabasePack {
  const read = <T>(name: string): T =>
    JSON.parse(readFileSync(resolve(dataDir, name), 'utf-8')) as T;

  return assembleDatabasePack({
    manifest: read('manifest.json'),
    competitions: read('competitions.json'),
    clubs: read('clubs.json'),
    stadiums: read('stadiums.json'),
    sponsors: read('sponsors.json'),
    players: read('players.json'),
    managers: read('managers.json'),
    rivalries: read('rivalries.json'),
  });
}

describe('validador de banco aberto e schemas do mundo', () => {
  it('aprova integralmente o pacote data/default/', () => {
    const pack = loadDefaultPack();
    const result = validateDatabase(pack);

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.invalidClubIds).toEqual([]);
    expect(result.data?.clubs).toHaveLength(118);
    expect(result.data?.players.length).toBeGreaterThan(150);
    expect(result.data?.players.length).toBeLessThan(400);
    expect(result.data?.clubs.every((c) => (c.roster?.length ?? 0) === 16)).toBe(true);
    expect(result.data?.manifest.countries).toHaveLength(49);
    const continents = new Set(result.data?.manifest.countries.map((c) => c.continent));
    expect(continents).toEqual(
      new Set(['americaSul', 'europa', 'americaNorte', 'africa', 'asia', 'oceania']),
    );
    const countryIds = new Set(result.data?.manifest.countries.map((c) => c.id));
    for (const expectedCountryId of [
      'country_ned',
      'country_den',
      'country_ven',
      'country_per',
      'country_por',
      'country_cro',
      'country_bel',
      'country_bol',
      'country_mex',
      'country_mar',
      'country_jpn',
      'country_nzl',
    ]) {
      expect(countryIds.has(expectedCountryId), `country ${expectedCountryId}`).toBe(true);
    }
    expect(result.data?.competitions).toHaveLength(27);

    const hydrated = createSaveGame(pack, {
      saveId: 'save_check_hydrated',
      seed: 2026,
      startYear: 2026,
      humanManagerIds: ['mgr_flamengo'],
    });
    expect(hydrated.database.players).toHaveLength(1888);
    const foreignPlayers = hydrated.database.players.filter(
      (p) => p.nationality !== 'country_bra',
    );
    expect(foreignPlayers.length).toBeGreaterThanOrEqual(1000);
  });

  it('simula uma temporada completa do pacote padrao com ligas europeias, sul-americanas, copas e continentais', () => {
    const pack = loadDefaultPack();
    const save = createSaveGame(pack, {
      saveId: 'save_default_full',
      seed: 2026,
      startYear: 2026,
      humanManagerIds: ['mgr_flamengo'],
    });

    const after = simulateFullSeason(save);
    expect(after.season.year).toBe(2027);

    const compIdsWithTrophy = new Set(after.trophyRoom.map((t) => t.competitionId));
    for (const expectedId of [
      'comp_paulistao',
      'comp_carioca',
      'comp_copa_nordeste',
      'comp_copa_sul_minas',
      'comp_brasileirao_a',
      'comp_brasileirao_b',
      'comp_liga_argentina',
      'comp_liga_uruguai',
      'comp_liga_paraguai',
      'comp_liga_colombia',
      'comp_liga_chile',
      'comp_liga_equador',
      'comp_premier_league',
      'comp_la_liga',
      'comp_serie_a_ita',
      'comp_bundesliga',
      'comp_ligue_1',
      'comp_copa_brasil',
      'comp_fa_cup',
      'comp_copa_del_rey',
      'comp_coppa_italia',
      'comp_dfb_pokal',
      'comp_coupe_de_france',
      'comp_libertadores',
      'comp_sul_americana',
      'comp_champions_league',
      'comp_europa_league',
    ]) {
      expect(compIdsWithTrophy.has(expectedId)).toBe(true);
    }

    const clubsById = new Map(after.database.clubs.map((c) => [c.id, c]));
    const countriesById = new Map(after.database.manifest.countries.map((c) => [c.id, c]));
    const getChampContinent = (compId: string) => {
      const trophy = after.trophyRoom.find((t) => t.competitionId === compId)!;
      const club = clubsById.get(trophy.clubId)!;
      return countriesById.get(club.countryId)!.continent;
    };
    expect(getChampContinent('comp_champions_league')).toBe('europa');
    expect(getChampContinent('comp_europa_league')).toBe('europa');
    expect(getChampContinent('comp_libertadores')).toBe('americaSul');
    expect(getChampContinent('comp_sul_americana')).toBe('americaSul');
  }, 15000);

  it('rejeita clube com 0 goleiros profissionais', () => {
    const pack = loadDefaultPack();
    const targetClubId = pack.clubs[0]!.id;
    const withoutGk = {
      ...pack,
      clubs: pack.clubs.map((c) =>
        c.id === targetClubId
          ? { ...c, roster: (c.roster ?? []).filter((r) => r.position !== 'GOL') }
          : c,
      ),
      players: pack.players.filter((p) => !(p.clubId === targetClubId && p.isGoalkeeper)),
    };

    const result = validateDatabase(withoutGk);
    expect(result.valid).toBe(false);
    expect(result.invalidClubIds).toContain(targetClubId);
    expect(
      result.errors.some(
        (e) => e.code === 'CLUB_INSUFFICIENT_GOALKEEPERS' && e.entityId === targetClubId,
      ),
    ).toBe(true);
  });

  it('rejeita clube com menos de 11 jogadores de linha profissionais', () => {
    const pack = loadDefaultPack();
    const targetClubId = pack.clubs[1]!.id;
    const targetClub = pack.clubs[1]!;
    const keptOutfieldRoster = (targetClub.roster ?? [])
      .filter((r) => r.position !== 'GOL')
      .slice(0, 10);
    const keptGkRoster = (targetClub.roster ?? []).filter((r) => r.position === 'GOL');
    const keptRosterNames = new Set([...keptGkRoster, ...keptOutfieldRoster].map((r) => r.name));

    const result = validateDatabase({
      ...pack,
      clubs: pack.clubs.map((c) =>
        c.id === targetClubId
          ? { ...c, roster: [...keptGkRoster, ...keptOutfieldRoster] }
          : c,
      ),
      players: pack.players.filter(
        (p) => p.clubId !== targetClubId || p.isGoalkeeper || keptRosterNames.has(p.name),
      ),
    });
    expect(result.valid).toBe(false);
    expect(result.invalidClubIds).toContain(targetClubId);
    expect(
      result.errors.some(
        (e) => e.code === 'CLUB_INSUFFICIENT_OUTFIELD' && e.entityId === targetClubId,
      ),
    ).toBe(true);
  });

  it('rejeita clubId inexistente, ID duplicado e schemaVersion ausente', () => {
    const pack = loadDefaultPack();

    const missingRefPack = {
      ...pack,
      managers: [
        {
          ...pack.managers[0]!,
          clubId: 'club_inexistente',
        },
        ...pack.managers.slice(1),
      ],
    };
    const missingRefResult = validateDatabase(missingRefPack);
    expect(missingRefResult.valid).toBe(false);
    expect(missingRefResult.errors.some((e) => e.code === 'MISSING_REFERENCE')).toBe(true);

    const duplicateIdPack = {
      ...pack,
      clubs: [pack.clubs[0]!, { ...pack.clubs[1]!, id: pack.clubs[0]!.id }, ...pack.clubs.slice(2)],
    };
    const duplicateResult = validateDatabase(duplicateIdPack);
    expect(duplicateResult.valid).toBe(false);
    expect(duplicateResult.errors.some((e) => e.code === 'DUPLICATE_ID')).toBe(true);

    const { schemaVersion: _omitted, ...badManifest } = pack.manifest;
    const schemaInvalidResult = validateDatabase({
      ...pack,
      manifest: badManifest,
    });
    expect(schemaInvalidResult.valid).toBe(false);
    expect(schemaInvalidResult.errors.some((e) => e.code === 'SCHEMA_INVALID')).toBe(true);
  });

  it('rejeita negociação acima de 2 rodadas (Regra de mercado enxuto)', () => {
    const invalidOffer = TransferOfferSchema.safeParse({
      id: 'offer_01',
      playerId: 'ply_flamengo_01',
      buyerClubId: 'club_palmeiras',
      sellerClubId: 'club_flamengo',
      modality: 'direct',
      round: 3,
      amount: 5000000,
      proposedWage: 120000,
      contractMonths: 24,
      sellOnPercentage: 10,
      status: 'pending',
    });

    expect(invalidOffer.success).toBe(false);
  });

  it('valida data/base/ (players vazio, 118 SVGs com iniciais, hidratacao deterministica)', () => {
    const baseDir = resolve(__dirname, '../../../data/base');
    const readBase = <T>(name: string): T =>
      JSON.parse(readFileSync(resolve(baseDir, name), 'utf-8')) as T;

    const basePlayers = readBase<unknown[]>('players.json');
    expect(basePlayers).toEqual([]);

    const pack = assembleDatabasePack({
      manifest: readBase('manifest.json'),
      competitions: readBase('competitions.json'),
      clubs: readBase('clubs.json'),
      stadiums: readBase('stadiums.json'),
      sponsors: readBase('sponsors.json'),
      players: readBase('players.json'),
      managers: readBase('managers.json'),
      rivalries: readBase('rivalries.json'),
    });

    const validation = validateDatabase(pack);
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);
    expect(validation.data?.manifest.packId).toBe('base');
    expect(validation.data?.manifest.isOfficialBase).toBe(true);
    expect(validation.data?.manifest.badgeFormat).toBe('svg');
    expect(validation.data?.clubs).toHaveLength(118);
    expect(validation.data?.clubs.every((c) => c.autoGenerateRoster === true)).toBe(true);

    // Confere que todos os 118 escudos SVG existem e exibem as iniciais do clube
    for (const club of validation.data!.clubs) {
      expect(club.badgeFile?.endsWith('.svg')).toBe(true);
      const svgPath = resolve(baseDir, 'escudos', club.badgeFile!);
      expect(existsSync(svgPath), `SVG ausente: ${svgPath}`).toBe(true);
      const svgText = readFileSync(svgPath, 'utf-8');
      expect(svgText).toContain(`>${club.shortName.toUpperCase()}<`);
    }

    // Mesma seed gera exatamente os mesmos elencos (1888 atletas validos)
    const saveA = createSaveGame(pack, {
      saveId: 'base_a',
      seed: 20260777,
      humanManagerIds: [pack.managers[0]!.id],
    });
    const saveB = createSaveGame(pack, {
      saveId: 'base_b',
      seed: 20260777,
      humanManagerIds: [pack.managers[0]!.id],
    });
    expect(saveA.database.players).toHaveLength(1888);
    expect(saveA.database.players.map((p) => p.name)).toEqual(
      saveB.database.players.map((p) => p.name),
    );
    for (const club of saveA.database.clubs) {
      const squad = saveA.database.players.filter((p) => p.clubId === club.id && !p.isYouth);
      expect(squad.filter((p) => p.isGoalkeeper).length).toBeGreaterThanOrEqual(1);
      expect(squad.filter((p) => !p.isGoalkeeper).length).toBeGreaterThanOrEqual(11);
    }
  });

  it('valida data/retro-1994/ (2V, 3 subs, Copa 32, formatos declarativos e temporada completa)', () => {
    const retroDir = resolve(__dirname, '../../../data/retro-1994');
    const readRetro = <T>(name: string): T =>
      JSON.parse(readFileSync(resolve(retroDir, name), 'utf-8')) as T;

    const pack = assembleDatabasePack({
      manifest: readRetro('manifest.json'),
      competitions: readRetro('competitions.json'),
      clubs: readRetro('clubs.json'),
      stadiums: readRetro('stadiums.json'),
      sponsors: readRetro('sponsors.json'),
      players: readRetro('players.json'),
      managers: readRetro('managers.json'),
      rivalries: readRetro('rivalries.json'),
    });

    const validation = validateDatabase(pack);
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);
    expect(validation.data?.manifest.startYear).toBe(1994);
    expect(validation.data?.manifest.eraRules.pointsSystem.win).toBe(2);
    expect(validation.data?.manifest.eraRules.maxSubstitutions).toBe(3);
    expect(validation.data?.manifest.eraRules.nationalTeams.worldCupTeams).toBe(32);

    const save = createSaveGame(pack, {
      saveId: 'retro_94',
      seed: 19940101,
      humanManagerIds: [pack.managers[0]!.id],
    });
    expect(save.season.year).toBe(1994);
    const after = simulateFullSeason(save);
    expect(after.season.year).toBe(1995);
    expect(after.trophyRoom.some((t) => t.competitionId === 'comp_nacional_94')).toBe(true);
    expect(after.trophyRoom.some((t) => t.competitionId === 'comp_platino_94')).toBe(true);
    expect(after.nationalTeamHistory.some((h) => h.kind === 'worldCup' && h.qualifiedCountryIds.length === 32)).toBe(true);
  });
});
