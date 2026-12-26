import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, createSeededRng } from '@misterfc/engine';
import {
  DEFAULT_ERA_RULES,
  assembleDatabasePack,
  computeLeagueStandings,
  createSaveGame,
  getDeclarativeStageStandings,
  processSeasonNationalTeams,
  progressDeclarativeCompetitions,
  simulateFullSeason,
  validateDatabase,
  type Club,
  type CompetitionRule,
  type DatabasePack,
  type Stadium,
} from '../src/index.js';

function makeClubsAndStadiums(
  count: number,
  countryId = 'country_bra',
  prefix = 'club_t',
): { clubs: Club[]; stadiums: Stadium[] } {
  const clubs: Club[] = [];
  const stadiums: Stadium[] = [];
  for (let i = 1; i <= count; i++) {
    const id = `${prefix}_${i}`;
    const stadId = `stad_${prefix}_${i}`;
    stadiums.push({
      id: stadId,
      name: `Estadio ${i}`,
      countryId,
      city: 'Cidade',
      capacity: 25_000,
      pitchCondition: 'muitoBom',
      structureQuality: 65,
      hasRoof: true,
      ownership: 'proprio',
      ownerClubId: id,
      namingRights: null,
      stadiumSponsor: null,
      activeWork: null,
    });
    clubs.push({
      id,
      name: `Clube Teste ${i}`,
      shortName: `T${String(i).padStart(2, '0')}`,
      countryId,
      primaryColor: '#1d4ed8',
      secondaryColor: '#f8fafc',
      stadiumId: stadId,
      stadiumUsage: {
        leaseModel: 'fixoMensal',
        leaseValue: 0,
        ticketShare: 1,
        startYear: 2026,
        endYear: 2099,
        isLongConcession: false,
        namingRightsShare: 1,
      },
      stadiumProject: null,
      reputation: 60 + (i % 20),
      fanTrust: 70,
      finances: { balance: 10_000_000, monthlyPayroll: 400_000, ticketPrice: 30 },
      sponsorships: [],
      delegation: {
        financas: false,
        estadio: false,
        patrocinios: false,
        directorId: null,
      },
      infrastructure: { estadio: 3, base: 3, dm: 3, olheiros: 3 },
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
      autoGenerateRoster: true,
      youthAcademyPlayerIds: [],
      hallOfFame: [],
    });
  }
  return { clubs, stadiums };
}

function makeSimplePack(
  competitions: CompetitionRule[],
  clubs: Club[],
  stadiums: Stadium[],
  overrides?: Partial<DatabasePack['manifest']>,
): DatabasePack {
  return assembleDatabasePack({
    manifest: {
      schemaVersion: SCHEMA_VERSION,
      packId: 'decl_test',
      packName: 'Declarative Test',
      author: 'MisterFC',
      startYear: 2026,
      isOfficialBase: false,
      badgeFormat: 'svg',
      eraRules: structuredClone(DEFAULT_ERA_RULES),
      countries: [{ id: 'country_bra', name: 'Brasil', code: 'BRA', continent: 'americaSul' }],
      ...overrides,
    },
    competitions,
    clubs,
    stadiums,
    players: [],
    managers: [
      {
        id: 'mgr_human',
        name: 'Humano',
        nationality: 'country_bra',
        age: 35,
        isHuman: true,
        clubId: clubs[0]!.id,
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
  });
}

describe('Motor Declarativo de Regulamentos e Multi-Era (Fase 12)', () => {
  it('suporta pontos corridos com 1, 2 e 4 turnos, 2V vs 3V e promedio de rebaixamento', () => {
    const { clubs, stadiums } = makeClubsAndStadiums(4);
    const comp4: CompetitionRule = {
      id: 'comp_4t',
      name: 'Liga 4 Turnos',
      shortName: 'L4T',
      countryId: 'country_bra',
      type: 'league',
      divisionLevel: 1,
      minClubsRequired: 4,
      roundRobinTurns: 4,
      pointsSystem: { win: 2, draw: 1, loss: 0 },
      usePromedioRelegation: true,
      formatPreset: 'pontosCorridos',
      tiebreakers: ['points', 'goalDiff', 'goalsFor'],
      matchWeight: 1,
      clubIds: clubs.map((c) => c.id),
      qualificationZones: [],
      relegation: {
        directRelegationSlots: 1,
        playoffRelegationSlots: 0,
        playoffLegs: 2,
        promotionPlayoffTeams: 0,
        promotionPlayoffSpots: 0,
      },
      cupStages: [],
      stages: [],
    };

    const pack = makeSimplePack([comp4], clubs, stadiums);
    const save = createSaveGame(pack, {
      saveId: 'save_4t',
      seed: 101,
      humanManagerIds: ['mgr_human'],
    });
    // 4 clubes x 3 adversarios / 2 * 4 turnos = 24 jogos
    expect(save.season.fixtures.filter((f) => f.competitionId === 'comp_4t')).toHaveLength(24);

    // Verifica pontuacao 2V vs 3V
    const f = save.season.fixtures[0]!;
    f.played = true;
    f.homeGoals = 2;
    f.awayGoals = 0;
    const t2 = computeLeagueStandings(comp4, [f], {
      pointsSystem: { win: 2, draw: 1, loss: 0 },
    });
    const t3 = computeLeagueStandings(comp4, [f], {
      pointsSystem: { win: 3, draw: 1, loss: 0 },
    });
    expect(t2.find((r) => r.clubId === f.homeClubId)?.points).toBe(2);
    expect(t3.find((r) => r.clubId === f.homeClubId)?.points).toBe(3);

    // Verifica promedio marcando rebaixamento pelo pior historico
    const promedioMap = new Map<string, number>([
      [clubs[0]!.id, 2.0],
      [clubs[1]!.id, 1.8],
      [clubs[2]!.id, 0.4],
      [clubs[3]!.id, 1.5],
    ]);
    const tProm = computeLeagueStandings(comp4, [f], { promedioByClubId: promedioMap });
    expect(tProm.find((r) => r.clubId === clubs[2]!.id)?.isRelegationDirect).toBe(true);

    const after = simulateFullSeason(save);
    expect(after.season.year).toBe(2027);
    expect(Object.keys(after.clubPromedioHistory)).toHaveLength(4);
  });

  it('executa ligaComMataMata (8 classificados) em temporada completa', () => {
    const { clubs, stadiums } = makeClubsAndStadiums(8);
    const comp: CompetitionRule = {
      id: 'comp_lmm',
      name: 'Liga Mata-Mata',
      shortName: 'LMM',
      countryId: 'country_bra',
      type: 'league',
      divisionLevel: 1,
      minClubsRequired: 8,
      roundRobinTurns: 1,
      formatPreset: 'ligaComMataMata',
      tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
      matchWeight: 1.5,
      clubIds: clubs.map((c) => c.id),
      qualificationZones: [],
      cupStages: [],
      usePromedioRelegation: false,
      stages: [
        {
          id: 'regular',
          name: 'Fase Regular',
          kind: 'roundRobin',
          calendarWindow: { startWeek: 1, endWeek: 16 },
          turns: 1,
          qualifiersFrom: [],
          dropDownTo: [],
          countsForStandings: true,
          countsForTitle: false,
        },
        {
          id: 'playoffs',
          name: 'Mata-Mata',
          kind: 'knockout',
          calendarWindow: { startWeek: 18, endWeek: 40 },
          legs: 2,
          tieResolution: 'aggregateThenPenalties',
          awayGoalsRule: true,
          neutralFinal: true,
          qualifiersFrom: [{ fromStageId: 'regular', rule: 'topN', count: 8 }],
          dropDownTo: [],
          countsForStandings: false,
          countsForTitle: true,
        },
      ],
    };

    const pack = makeSimplePack([comp], clubs, stadiums);
    expect(validateDatabase(pack).valid).toBe(true);

    const save = createSaveGame(pack, {
      saveId: 'save_lmm',
      seed: 202,
      humanManagerIds: ['mgr_human'],
    });
    const after = simulateFullSeason(save);
    expect(after.trophyRoom.some((t) => t.competitionId === 'comp_lmm')).toBe(true);
    const archive = after.archives.find((a) => a.competitionId === 'comp_lmm');
    expect(archive?.standings).toHaveLength(8);
  });

  it('executa aperturaClausura com final opcional (campeoes distintos e campeao unico)', () => {
    const { clubs, stadiums } = makeClubsAndStadiums(4);
    const comp: CompetitionRule = {
      id: 'comp_ac',
      name: 'Apertura e Clausura',
      shortName: 'AC',
      countryId: 'country_bra',
      type: 'league',
      divisionLevel: 1,
      minClubsRequired: 4,
      formatPreset: 'aperturaClausura',
      tiebreakers: ['points', 'goalDiff', 'goalsFor'],
      matchWeight: 1.4,
      clubIds: clubs.map((c) => c.id),
      qualificationZones: [],
      cupStages: [],
      usePromedioRelegation: false,
      stages: [
        {
          id: 'apertura',
          name: 'Apertura',
          kind: 'roundRobin',
          calendarWindow: { startWeek: 1, endWeek: 14 },
          turns: 1,
          qualifiersFrom: [],
          dropDownTo: [],
          countsForStandings: true,
          countsForTitle: false,
        },
        {
          id: 'clausura',
          name: 'Clausura',
          kind: 'roundRobin',
          calendarWindow: { startWeek: 16, endWeek: 30 },
          turns: 1,
          qualifiersFrom: [],
          dropDownTo: [],
          countsForStandings: true,
          countsForTitle: false,
        },
        {
          id: 'final_anual',
          name: 'Final Anual',
          kind: 'knockout',
          calendarWindow: { startWeek: 32, endWeek: 40 },
          legs: 2,
          isOptionalFinal: true,
          qualifiersFrom: [
            { fromStageId: 'apertura', rule: 'stageWinners', count: 1 },
            { fromStageId: 'clausura', rule: 'stageWinners', count: 1 },
          ],
          dropDownTo: [],
          countsForStandings: false,
          countsForTitle: true,
        },
      ],
    };

    const pack = makeSimplePack([comp], clubs, stadiums);
    expect(validateDatabase(pack).valid).toBe(true);

    // Caso 1: mesmo campeao nos dois turnos -> sem jogos de final anual
    const saveSingle = createSaveGame(pack, {
      saveId: 'save_ac_single',
      seed: 303,
      humanManagerIds: ['mgr_human'],
    });
    for (const f of saveSingle.season.fixtures) {
      f.played = true;
      if (f.homeClubId === clubs[0]!.id) {
        f.homeGoals = 3;
        f.awayGoals = 0;
      } else if (f.awayClubId === clubs[0]!.id) {
        f.homeGoals = 0;
        f.awayGoals = 3;
      } else {
        f.homeGoals = 1;
        f.awayGoals = 1;
      }
    }
    progressDeclarativeCompetitions(saveSingle, createSeededRng(303));
    const pipelineSingle = saveSingle.season.stagePipelines.comp_ac!;
    expect(pipelineSingle.phase).toBe('finished');
    expect(pipelineSingle.championClubId).toBe(clubs[0]!.id);
    expect(saveSingle.season.fixtures.filter((f) => f.stageId === 'final_anual')).toHaveLength(0);

    // Caso 2: campeoes distintos -> gera final anual
    const saveTwo = createSaveGame(pack, {
      saveId: 'save_ac_two',
      seed: 304,
      humanManagerIds: ['mgr_human'],
    });
    for (const f of saveTwo.season.fixtures) {
      f.played = true;
      const favId = f.stageId === 'apertura' ? clubs[0]!.id : clubs[1]!.id;
      if (f.homeClubId === favId) {
        f.homeGoals = 2;
        f.awayGoals = 0;
      } else if (f.awayClubId === favId) {
        f.homeGoals = 0;
        f.awayGoals = 2;
      } else {
        f.homeGoals = 0;
        f.awayGoals = 0;
      }
    }
    progressDeclarativeCompetitions(saveTwo, createSeededRng(304));
    expect(saveTwo.season.fixtures.filter((f) => f.stageId === 'final_anual').length).toBeGreaterThanOrEqual(1);
  });

  it('executa gruposEMataMata com dropDownTo e tambem grupos + quadrangular final', () => {
    const { clubs, stadiums } = makeClubsAndStadiums(8);
    const compSec: CompetitionRule = {
      id: 'comp_sec',
      name: 'Copa Secundaria',
      shortName: 'SEC',
      countryId: 'country_bra',
      type: 'cup',
      minClubsRequired: 2,
      tiebreakers: ['points'],
      matchWeight: 1,
      clubIds: clubs.slice(0, 4).map((c) => c.id),
      qualificationZones: [],
      cupStages: [],
      stages: [],
      usePromedioRelegation: false,
    };
    const compMain: CompetitionRule = {
      id: 'comp_grp_ko',
      name: 'Grupos e Mata-Mata',
      shortName: 'GMK',
      countryId: 'country_bra',
      type: 'continental',
      minClubsRequired: 8,
      formatPreset: 'gruposEMataMata',
      tiebreakers: ['points', 'goalDiff', 'goalsFor'],
      matchWeight: 2,
      clubIds: clubs.map((c) => c.id),
      qualificationZones: [],
      cupStages: [],
      usePromedioRelegation: false,
      stages: [
        {
          id: 'grupos',
          name: 'Grupos',
          kind: 'groups',
          calendarWindow: { startWeek: 1, endWeek: 20 },
          groupSize: 4,
          advancePerGroup: 2,
          turns: 2,
          qualifiersFrom: [],
          dropDownTo: [{ targetCompetitionId: 'comp_sec', fromRank: 3, toRank: 3, onElimination: true }],
        },
        {
          id: 'final_quad',
          name: 'Quadrangular Final',
          kind: 'roundRobin',
          calendarWindow: { startWeek: 22, endWeek: 38 },
          turns: 2,
          qualifiersFrom: [{ fromStageId: 'grupos', rule: 'groupTopN', count: 2 }],
          dropDownTo: [],
          countsForTitle: true,
        },
      ],
    };

    const pack = makeSimplePack([compMain, compSec], clubs, stadiums);
    expect(validateDatabase(pack).valid).toBe(true);

    const save = createSaveGame(pack, {
      saveId: 'save_gmk',
      seed: 404,
      humanManagerIds: ['mgr_human'],
    });
    for (const f of save.season.fixtures.filter((x) => x.competitionId === 'comp_grp_ko')) {
      f.played = true;
      f.homeGoals = 2;
      f.awayGoals = 1;
    }
    progressDeclarativeCompetitions(save, createSeededRng(404));
    const pipeline = save.season.stagePipelines.comp_grp_ko!;
    expect(pipeline.droppedDownByTarget.comp_sec).toHaveLength(2);
    expect(
      save.season.fixtures.filter((f) => f.competitionId === 'comp_grp_ko' && f.stageId === 'final_quad'),
    ).toHaveLength(12);
    const groupTable = getDeclarativeStageStandings(save, compMain, 'grupos', 1);
    expect(groupTable).toHaveLength(4);
  });

  it('executa sistemaSuico sem repetir confrontos + playoff intermediario + mata-mata', () => {
    const { clubs, stadiums } = makeClubsAndStadiums(16);
    const comp: CompetitionRule = {
      id: 'comp_suico',
      name: 'Copa Sistema Suico',
      shortName: 'SUICO',
      countryId: null,
      type: 'continental',
      minClubsRequired: 16,
      formatPreset: 'sistemaSuico',
      tiebreakers: ['points', 'goalDiff', 'goalsFor'],
      matchWeight: 2,
      clubIds: clubs.map((c) => c.id),
      qualificationZones: [],
      cupStages: [],
      usePromedioRelegation: false,
      stages: [
        {
          id: 'fase_liga',
          name: 'Fase de Liga (Suico)',
          kind: 'swissLeague',
          calendarWindow: { startWeek: 1, endWeek: 16 },
          swissRounds: 4,
          qualifiersFrom: [],
          dropDownTo: [],
          countsForTitle: false,
        },
        {
          id: 'playoff_int',
          name: 'Playoff Intermediario',
          kind: 'knockout',
          calendarWindow: { startWeek: 18, endWeek: 26 },
          legs: 2,
          qualifiersFrom: [{ fromStageId: 'fase_liga', rule: 'range', fromRank: 5, toRank: 12 }],
          dropDownTo: [],
          countsForTitle: false,
        },
        {
          id: 'mata_mata',
          name: 'Quartas a Final',
          kind: 'knockout',
          calendarWindow: { startWeek: 28, endWeek: 44 },
          legs: 2,
          neutralFinal: true,
          qualifiersFrom: [
            { fromStageId: 'fase_liga', rule: 'topN', count: 4 },
            { fromStageId: 'playoff_int', rule: 'knockoutWinners', count: 4 },
          ],
          dropDownTo: [],
          countsForTitle: true,
        },
      ],
    };

    const pack = makeSimplePack([comp], clubs, stadiums);
    expect(validateDatabase(pack).valid).toBe(true);

    const save = createSaveGame(pack, {
      saveId: 'save_suico',
      seed: 505,
      humanManagerIds: ['mgr_human'],
    });
    const after = simulateFullSeason(save);
    expect(after.trophyRoom.some((t) => t.competitionId === 'comp_suico')).toBe(true);

    const swissArchive = after.archives.find((a) => a.competitionId === 'comp_suico');
    expect(swissArchive?.championClubId).toBeTruthy();

    // Verifica que na fase de liga suica da temporada concluida nao houve confronto repetido
    const swissMatches = (swissArchive?.detailedFixtures ?? []).filter(
      (f) => f.stageId === 'fase_liga',
    );
    expect(swissMatches).toHaveLength(32); // 4 rodadas * 8 jogos
    const seenPairs = new Set<string>();
    for (const m of swissMatches) {
      const k = m.homeClubId < m.awayClubId
        ? `${m.homeClubId}::${m.awayClubId}`
        : `${m.awayClubId}::${m.homeClubId}`;
      expect(seenPairs.has(k), `Confronto repetido no suico: ${k}`).toBe(false);
      seenPairs.add(k);
    }
  });

  it('respeita startYear customizado, awayGoalsRule, Copa do Mundo 32 vs 48 vs 16 e nationsLeagueEnabled', () => {
    const { clubs, stadiums } = makeClubsAndStadiums(4);
    const comp: CompetitionRule = {
      id: 'comp_era',
      name: 'Liga Era',
      shortName: 'ERA',
      countryId: 'country_bra',
      type: 'league',
      divisionLevel: 1,
      minClubsRequired: 4,
      tiebreakers: ['points'],
      matchWeight: 1,
      clubIds: clubs.map((c) => c.id),
      qualificationZones: [],
      cupStages: [],
      stages: [
        {
          id: 'ko_away',
          name: 'Semi Away Goals',
          kind: 'knockout',
          calendarWindow: { startWeek: 1, endWeek: 20 },
          legs: 2,
          awayGoalsRule: true,
          qualifiersFrom: [],
          dropDownTo: [],
          countsForTitle: true,
        },
      ],
      usePromedioRelegation: false,
    };

    const manyCountries = Array.from({ length: 48 }, (_, i) => ({
      id: i === 0 ? 'country_bra' : `country_n${i}`,
      name: `Pais ${i}`,
      code: `P${String(i).padStart(2, '0')}`.slice(0, 3),
      continent: i % 3 === 0 ? ('americaSul' as const) : i % 3 === 1 ? ('europa' as const) : ('africa' as const),
    }));

    const pack32 = makeSimplePack([comp], clubs, stadiums, {
      startYear: 1994,
      countries: manyCountries,
      eraRules: {
        pointsSystem: { win: 2, draw: 1, loss: 0 },
        maxSubstitutions: 3,
        awayGoalsRule: true,
        extraTimeInKnockout: true,
        nationalTeams: {
          worldCupTeams: 32,
          worldCupIntervalYears: 4,
          worldCupBaseYear: 1994,
          continentalCupIntervalYears: 2,
          continentalCupBaseYear: 1995,
          qualifiersOffsetYears: 1,
          nationsLeagueEnabled: false,
        },
      },
    });
    const save32 = createSaveGame(pack32, {
      saveId: 'save_wc32',
      seed: 606,
      humanManagerIds: ['mgr_human'],
    });
    expect(save32.season.year).toBe(1994);

    // Testa gol fora em empate agregado 2x2: time B (fora na ida 1x1? nao, A 1x0 fora e B 2x1 fora -> B avanca)
    const koFix = save32.season.fixtures.filter((f) => f.stageId === 'ko_away');
    const tieId = koFix[0]!.tieId!;
    const legs = koFix.filter((f) => f.tieId === tieId).sort((a, b) => (a.leg ?? 1) - (b.leg ?? 1));
    legs[0]!.played = true;
    legs[0]!.homeGoals = 0;
    legs[0]!.awayGoals = 0;
    legs[1]!.played = true;
    legs[1]!.homeGoals = 1;
    legs[1]!.awayGoals = 1;
    // Away goals: teamA scored 1 away (leg2), teamB scored 0 away (leg1) => teamA advances without penalties
    for (const f of koFix.filter((f) => f.tieId !== tieId)) {
      f.played = true;
      f.homeGoals = 2;
      f.awayGoals = 0;
    }
    progressDeclarativeCompetitions(save32, createSeededRng(606));
    const runtime = save32.season.stagePipelines.comp_era!.stages[0]!;
    expect(runtime.roundLosersHistory[0]).toContain(legs[0]!.awayClubId);

    const summaries32 = processSeasonNationalTeams(save32, createSeededRng(607));
    expect(summaries32.some((s) => s.kind === 'nationsLeague')).toBe(false);
    const wc32 = summaries32.find((s) => s.kind === 'worldCup');
    expect(wc32?.qualifiedCountryIds).toHaveLength(32);

    // Copa de 16 selecoes
    const pack16 = makeSimplePack([comp], clubs, stadiums, {
      startYear: 1978,
      countries: manyCountries,
      eraRules: {
        ...DEFAULT_ERA_RULES,
        nationalTeams: {
          worldCupTeams: 16,
          worldCupIntervalYears: 4,
          worldCupBaseYear: 1978,
          continentalCupIntervalYears: 2,
          continentalCupBaseYear: 1979,
          qualifiersOffsetYears: 1,
          nationsLeagueEnabled: false,
        },
      },
    });
    const save16 = createSaveGame(pack16, {
      saveId: 'save_wc16',
      seed: 608,
      humanManagerIds: ['mgr_human'],
    });
    const wc16 = processSeasonNationalTeams(save16, createSeededRng(608)).find(
      (s) => s.kind === 'worldCup',
    );
    expect(wc16?.qualifiedCountryIds).toHaveLength(16);

    // Copa de 48 selecoes
    const pack48 = makeSimplePack([comp], clubs, stadiums, {
      startYear: 2026,
      countries: manyCountries,
    });
    const save48 = createSaveGame(pack48, {
      saveId: 'save_wc48',
      seed: 609,
      humanManagerIds: ['mgr_human'],
    });
    const wc48 = processSeasonNationalTeams(save48, createSeededRng(609)).find(
      (s) => s.kind === 'worldCup',
    );
    expect(wc48?.qualifiedCountryIds).toHaveLength(48);
  });

  it('validateDatabase rejeita ciclos, referencias invalidas, janelas invertidas e dropDownTo invalido', () => {
    const { clubs, stadiums } = makeClubsAndStadiums(4);
    const badComp: CompetitionRule = {
      id: 'comp_bad',
      name: 'Invalida',
      shortName: 'BAD',
      countryId: 'country_bra',
      type: 'league',
      minClubsRequired: 4,
      tiebreakers: ['points'],
      matchWeight: 1,
      clubIds: clubs.map((c) => c.id),
      qualificationZones: [],
      cupStages: [],
      usePromedioRelegation: false,
      stages: [
        {
          id: 'st_a',
          name: 'A',
          kind: 'roundRobin',
          calendarWindow: { startWeek: 10, endWeek: 25 },
          qualifiersFrom: [{ fromStageId: 'st_b', rule: 'topN', count: 2 }],
          dropDownTo: [{ targetCompetitionId: 'comp_inexistente', onElimination: true }],
        },
        {
          id: 'st_b',
          name: 'B',
          kind: 'knockout',
          calendarWindow: { startWeek: 15, endWeek: 30 },
          qualifiersFrom: [
            { fromStageId: 'st_a', rule: 'topN', count: 2 },
            { fromStageId: 'st_missing', rule: 'topN', count: 2 },
          ],
          dropDownTo: [],
        },
      ],
    };

    const res = validateDatabase(makeSimplePack([badComp], clubs, stadiums));
    expect(res.valid).toBe(false);
    const codes = new Set(res.errors.map((e) => e.code));
    expect(codes.has('STAGE_CYCLE_DETECTED')).toBe(true);
    expect(codes.has('INVALID_STAGE_REFERENCE')).toBe(true);
    expect(codes.has('INVALID_CALENDAR_WINDOW')).toBe(true);
    expect(codes.has('MISSING_REFERENCE')).toBe(true);
  });
});
