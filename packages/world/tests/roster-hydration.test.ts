import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ERA_RULES } from '../src/index.js';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '@misterfc/engine';
import {
  assembleDatabasePack,
  calculatePlayerAbility,
  createSaveGame,
  estimatePlayerAbilityRange,
  simulateFullSeason,
  validateDatabase,
  type Club,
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

describe('habilidade ponderada por posicao e hidratacao hibrida de elenco', () => {
  it('calcula habilidade ponderada sem penalizar atacantes por defesa ou zagueiros por finalizacao', () => {
    const strikerAbility = calculatePlayerAbility({
      position: 'ATA',
      isGoalkeeper: false,
      attributes: {
        finalizacao: 92,
        velocidade: 90,
        drible: 88,
        fisico: 80,
        passe: 76,
        visaoJogo: 74,
        defesa: 12,
      },
    });
    expect(strikerAbility).toBeGreaterThanOrEqual(85);

    const defenderAbility = calculatePlayerAbility({
      position: 'ZAG',
      isGoalkeeper: false,
      attributes: {
        defesa: 90,
        fisico: 88,
        passe: 78,
        velocidade: 76,
        visaoJogo: 72,
        drible: 55,
        finalizacao: 10,
      },
    });
    expect(defenderAbility).toBeGreaterThanOrEqual(82);

    const gkAbility = calculatePlayerAbility({
      position: 'GOL',
      isGoalkeeper: true,
      attributes: {
        reflexos: 90,
        posicionamento: 88,
        jogoAereo: 85,
        agilidade: 84,
        fisico: 75,
        saidaComPes: 50,
        defesaPenaltis: 78,
      },
    });
    expect(gkAbility).toBeGreaterThanOrEqual(82);

    // Faixa de incerteza deterministica e estreitando de nivel 0 para 5
    const r0 = estimatePlayerAbilityRange(75, 0, 'test_player');
    const r5 = estimatePlayerAbilityRange(75, 5, 'test_player');
    expect(r0.min).toBeLessThan(r0.max);
    expect(r5.min).toBeLessThan(r5.max);
    expect(r5.max - r5.min).toBeLessThan(r0.max - r0.min);
    expect(estimatePlayerAbilityRange(75, 0, 'test_player')).toEqual(r0);
  });

  it('hidrata deterministicamente o pacote hibrido preservando principais e respeitando reputacao e titularidade', () => {
    const pack = loadDefaultPack();
    expect(pack.players.length).toBeLessThan(400);
    expect(pack.clubs.every((c) => (c.roster?.length ?? 0) === 16)).toBe(true);

    const keyPlayerSnapshot = pack.players[0]!;
    const saveA = createSaveGame(pack, {
      saveId: 'save_hyd_a',
      seed: 202612,
      humanManagerIds: ['mgr_flamengo'],
    });
    const saveB = createSaveGame(pack, {
      saveId: 'save_hyd_b',
      seed: 202612,
      humanManagerIds: ['mgr_flamengo'],
    });
    const saveC = createSaveGame(pack, {
      saveId: 'save_hyd_c',
      seed: 999999,
      humanManagerIds: ['mgr_flamengo'],
    });

    expect(saveA.database.players).toHaveLength(1888);
    expect(validateDatabase(saveA.database).valid).toBe(true);

    // Jogador principal preservado exatamente igual em qualquer seed
    const keyInA = saveA.database.players.find((p) => p.id === keyPlayerSnapshot.id)!;
    const keyInC = saveC.database.players.find((p) => p.id === keyPlayerSnapshot.id)!;
    expect(keyInA.attributes).toEqual(keyPlayerSnapshot.attributes);
    expect(keyInC.attributes).toEqual(keyPlayerSnapshot.attributes);

    // Mesma seed gera exatamente os mesmos atributos procedurais
    const procId = saveA.database.players.find(
      (p) => !pack.players.some((kp) => kp.id === p.id),
    )!.id;
    const procA = saveA.database.players.find((p) => p.id === procId)!;
    const procB = saveB.database.players.find((p) => p.id === procId)!;
    expect(procA.attributes).toEqual(procB.attributes);
    expect(procA.currentAbility).toBe(calculatePlayerAbility(procA));

    // Em clube sem principais cadastrados (ex.: ABC), titulares > reservas
    const smallClub = saveA.database.clubs.find((c) => c.id === 'club_abc')!;
    const smallPlayers = saveA.database.players.filter((p) => p.clubId === smallClub.id);
    const smallStarters = smallPlayers.filter((p) => p.isStarter);
    const smallReserves = smallPlayers.filter((p) => !p.isStarter);
    expect(smallStarters).toHaveLength(11);
    expect(smallReserves).toHaveLength(5);

    const avg = (list: typeof smallPlayers) =>
      list.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / list.length;
    expect(avg(smallStarters)).toBeGreaterThan(avg(smallReserves));

    // Clube de alta reputacao (Real Madrid) supera clube de baixa reputacao (ABC)
    const bigClubPlayers = saveA.database.players.filter(
      (p) => p.clubId === 'club_real_madrid' && p.isStarter,
    );
    expect(avg(bigClubPlayers)).toBeGreaterThan(avg(smallStarters) + 15);
  });

  it('suporta clubes 100% vazios (sem players e sem roster) gerando elenco completo no inicio do save', () => {
    const baseClub = (
      id: string,
      name: string,
      shortName: string,
      countryId: string,
      reputation: number,
    ): Club => ({
      id,
      name,
      shortName,
      countryId,
      primaryColor: '#111111',
      secondaryColor: '#ffffff',
      stadiumId: `stad_${id}`,
      stadiumUsage: {
        leaseModel: 'fixoMensal',
        leaseValue: 0,
        ticketShare: 1,
        startYear: 2026,
        endYear: 2125,
        isLongConcession: false,
        namingRightsShare: 1,
      },
      reputation,
      fanTrust: 75,
      finances: {
        balance: 5_000_000,
        monthlyPayroll: 0,
        ticketPrice: 40,
      },
      sponsorships: [
        {
          id: `spon_${id}`,
          slot: 'master',
          sponsorName: 'Master',
          annualValue: 3_000_000,
          bonuses: { leagueTitle: 0, continentalSpot: 0, cupTitle: 0 },
          startYear: 2026,
          endYear: 2028,
          terminationPenalty: 500_000,
        },
      ],
      delegation: { financas: false, estadio: false, patrocinios: false, directorId: null },
      infrastructure: { estadio: 3, base: 3, dm: 3, olheiros: 2 },
      monthlyTrainingFocus: 'entrosamento',
      individualYouthFocusIds: [],
      defaultTactics: {
        formation: '4-4-2',
        postura: 'equilibrado',
        estiloPasse: 'misto',
        linhaDefensiva: 'media',
        intensidadeMarcacao: 'media',
        roleBySlot: {},
      },
      youthAcademyPlayerIds: [],
      hallOfFame: [],
    });

    const pack: DatabasePack = {
      manifest: {
        schemaVersion: SCHEMA_VERSION,
        packId: 'empty_clubs_test',
        packName: 'Empty Clubs Test',
        author: 'MisterFC',
        startYear: 2026,
        isOfficialBase: false,
        badgeFormat: 'auto',
        eraRules: DEFAULT_ERA_RULES,
        countries: [
          { id: 'country_eng', name: 'Inglaterra', code: 'ENG', continent: 'europa' },
          { id: 'country_bra', name: 'Brasil', code: 'BRA', continent: 'americaSul' },
        ],
      },
      competitions: [
        {
          id: 'comp_test_league',
          name: 'Liga Teste',
          shortName: 'LT',
          countryId: 'country_bra',
          type: 'league',
          divisionLevel: 1,
          minClubsRequired: 2,
          roundRobinTurns: 1,
          tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
          matchWeight: 1,
          clubIds: ['club_empty_eng', 'club_empty_bra'],
          qualificationZones: [],
          cupStages: [],
          stages: [],
          usePromedioRelegation: false,
        },
      ],
      clubs: [
        baseClub('club_empty_eng', 'Empty England FC', 'EEF', 'country_eng', 86),
        baseClub('club_empty_bra', 'Empty Brasil FC', 'EBF', 'country_bra', 64),
      ],
      stadiums: [
        {
          id: 'stad_club_empty_eng',
          name: 'Estadio EEF',
          countryId: 'country_eng',
          city: 'ENG',
          capacity: 25000,
          pitchCondition: 'muitoBom',
          structureQuality: 60,
          hasRoof: false,
          ownership: 'proprio',
          ownerClubId: 'club_empty_eng',
        },
        {
          id: 'stad_club_empty_bra',
          name: 'Estadio EBF',
          countryId: 'country_bra',
          city: 'BRA',
          capacity: 25000,
          pitchCondition: 'muitoBom',
          structureQuality: 60,
          hasRoof: false,
          ownership: 'proprio',
          ownerClubId: 'club_empty_bra',
        },
      ],
      sponsors: [],
      players: [],
      managers: [
        {
          id: 'mgr_empty_eng',
          name: 'Coach ENG',
          nationality: 'country_eng',
          age: 42,
          isHuman: true,
          clubId: 'club_empty_eng',
          nationalTeamId: null,
          rankingPoints: 50,
          titlesCount: 0,
          isFormerPlayer: false,
          careerHistory: [],
          matchesAtCurrentClub: 0,
          unemployedWeeks: 0,
          boardWarningActive: false,
        },
      ],
      rivalries: [],
    };

    const validation = validateDatabase(pack);
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);

    const saveA = createSaveGame(pack, {
      saveId: 'save_empty_a',
      seed: 4242,
      humanManagerIds: ['mgr_empty_eng'],
    });
    const saveB = createSaveGame(pack, {
      saveId: 'save_empty_b',
      seed: 4242,
      humanManagerIds: ['mgr_empty_eng'],
    });

    expect(saveA.database.players).toHaveLength(32);
    expect(saveA.database.players).toEqual(saveB.database.players);
    expect(validateDatabase(saveA.database).valid).toBe(true);

    const engClub = saveA.database.clubs.find((c) => c.id === 'club_empty_eng')!;
    const engPlayers = saveA.database.players.filter((p) => p.clubId === 'club_empty_eng');
    const braPlayers = saveA.database.players.filter((p) => p.clubId === 'club_empty_bra');

    expect(engClub.finances.monthlyPayroll).toBeGreaterThan(0);
    expect(engPlayers.filter((p) => p.isGoalkeeper).length).toBeGreaterThanOrEqual(2);
    expect(engPlayers.filter((p) => !p.isGoalkeeper).length).toBeGreaterThanOrEqual(14);
    expect(engPlayers.filter((p) => p.isStarter)).toHaveLength(11);
    expect(engPlayers.filter((p) => !p.isStarter)).toHaveLength(5);
    expect(new Set(engPlayers.map((p) => p.name)).size).toBe(16);

    const avg = (list: typeof engPlayers) =>
      list.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / list.length;

    expect(avg(engPlayers.filter((p) => p.isStarter))).toBeGreaterThan(
      avg(engPlayers.filter((p) => !p.isStarter)),
    );
    expect(avg(engPlayers)).toBeGreaterThan(avg(braPlayers) + 10);

    const afterSeason = simulateFullSeason(saveA);
    expect(afterSeason.season.year).toBe(2027);
  });

  it('completa elenco parcial quando autoGenerateRoster esta ativo preservando principais', () => {
    const basePack = loadDefaultPack();
    const clubSource = basePack.clubs.find((c) => c.id === 'club_flamengo')!;
    const starPlayer = basePack.players.find((p) => p.clubId === 'club_flamengo' && !p.isGoalkeeper)!;

    const partialPack: DatabasePack = {
      ...basePack,
      clubs: basePack.clubs.map((c) =>
        c.id === clubSource.id
          ? { ...c, roster: undefined, autoGenerateRoster: true }
          : c,
      ),
      players: basePack.players.filter(
        (p) => p.clubId !== clubSource.id || p.id === starPlayer.id,
      ),
    };

    const validation = validateDatabase(partialPack);
    expect(validation.valid).toBe(true);
    expect(validation.invalidClubIds).not.toContain(clubSource.id);

    const save = createSaveGame(partialPack, {
      saveId: 'save_partial_auto',
      seed: 7777,
      humanManagerIds: ['mgr_flamengo'],
    });

    const flaPlayers = save.database.players.filter((p) => p.clubId === clubSource.id);
    expect(flaPlayers).toHaveLength(16);
    expect(flaPlayers.filter((p) => p.isGoalkeeper).length).toBeGreaterThanOrEqual(2);
    expect(flaPlayers.filter((p) => p.isStarter)).toHaveLength(11);

    const preserved = flaPlayers.find((p) => p.id === starPlayer.id)!;
    expect(preserved.attributes).toEqual(starPlayer.attributes);
    expect(validateDatabase(save.database).valid).toBe(true);
  });

  it('mantem elencos reais 2026 nos 30 clubes brasileiros com 16 atletas unicos e titulares validos', () => {
    const pack = loadDefaultPack();
    const brazilClubs = pack.clubs.filter((c) => c.countryId === 'country_bra');
    expect(brazilClubs).toHaveLength(30);

    for (const club of brazilClubs) {
      const roster = club.roster ?? [];
      expect(roster, `roster size ${club.id}`).toHaveLength(16);
      expect(roster.filter((r) => r.isStarter), `starters ${club.id}`).toHaveLength(11);
      expect(roster.filter((r) => !r.isStarter), `reserves ${club.id}`).toHaveLength(5);
      expect(roster.filter((r) => r.position === 'GOL').length, `gks ${club.id}`).toBeGreaterThanOrEqual(2);
      expect(new Set(roster.map((r) => r.name)).size, `unique names ${club.id}`).toBe(16);
    }

    const rosterNames = (clubId: string) =>
      new Set((brazilClubs.find((c) => c.id === clubId)?.roster ?? []).map((r) => r.name));

    for (const name of ['Agustín Rossi', 'Giorgian de Arrascaeta', 'Pedro', 'Lucas Paquetá']) {
      expect(rosterNames('club_flamengo').has(name), `flamengo: ${name}`).toBe(true);
    }
    for (const name of ['Vitor Roque', 'Gustavo Gómez', 'Paulinho']) {
      expect(rosterNames('club_palmeiras').has(name), `palmeiras: ${name}`).toBe(true);
    }
    for (const name of ['Memphis Depay', 'Rodrigo Garro', 'Hugo Souza']) {
      expect(rosterNames('club_corinthians').has(name), `corinthians: ${name}`).toBe(true);
    }
    for (const name of ['Neymar Jr.', 'Gabigol']) {
      expect(rosterNames('club_santos').has(name), `santos: ${name}`).toBe(true);
    }
    for (const name of ['Wallyson', 'Camacho']) {
      expect(rosterNames('club_abc').has(name), `abc: ${name}`).toBe(true);
    }

    const braClubIds = new Set(brazilClubs.map((c) => c.id));
    const braKeyPlayers = pack.players.filter((p) => braClubIds.has(p.clubId ?? ''));
    expect(braKeyPlayers).toHaveLength(39);

    const save = createSaveGame(pack, {
      saveId: 'save_bra_real_2026',
      seed: 202604,
      humanManagerIds: ['mgr_flamengo'],
    });
    expect(validateDatabase(save.database).valid).toBe(true);

    for (const kp of braKeyPlayers) {
      const hydrated = save.database.players.find((p) => p.id === kp.id);
      expect(hydrated, `hydrated ${kp.id}`).toBeDefined();
      expect(hydrated!.attributes).toEqual(kp.attributes);
    }

    const expectedNationalities: ReadonlyArray<[string, string, string]> = [
      ['club_flamengo', 'Jorginho', 'country_ita'],
      ['club_botafogo', 'Nahuel Ferraresi', 'country_ven'],
      ['club_sao_paulo', 'Rafael Tolói', 'country_ita'],
      ['club_corinthians', 'André Carrillo', 'country_per'],
      ['club_corinthians', 'Memphis Depay', 'country_ned'],
      ['club_gremio', 'Filip Krovinović', 'country_cro'],
      ['club_gremio', 'Martin Braithwaite', 'country_den'],
      ['club_gremio', 'Francis Amuzu', 'country_bel'],
      ['club_fluminense', 'Jefferson Savarino', 'country_ven'],
      ['club_vasco', 'Nuno Moreira', 'country_por'],
      ['club_ceara', 'Rafael Ramos', 'country_por'],
      ['club_coritiba', 'Josué', 'country_por'],
    ];

    for (const [clubId, playerName, expectedNat] of expectedNationalities) {
      const rosterEntry = brazilClubs
        .find((c) => c.id === clubId)
        ?.roster?.find((r) => r.name === playerName);
      expect(rosterEntry?.nationality, `roster ${clubId} ${playerName}`).toBe(expectedNat);

      const packKeyPlayer = pack.players.find(
        (p) => p.clubId === clubId && p.name === playerName,
      );
      if (packKeyPlayer) {
        expect(packKeyPlayer.nationality, `pack key ${clubId} ${playerName}`).toBe(expectedNat);
      }

      const hydratedPlayer = save.database.players.find(
        (p) => p.clubId === clubId && p.name === playerName,
      );
      expect(hydratedPlayer?.nationality, `hydrated ${clubId} ${playerName}`).toBe(expectedNat);
    }
  });
});
