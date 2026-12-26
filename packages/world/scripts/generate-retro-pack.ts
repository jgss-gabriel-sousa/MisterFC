import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_VERSION, createSeededRng } from '@misterfc/engine';
import {
  assembleDatabasePack,
  validateDatabase,
  type Club,
  type CompetitionRule,
  type DatabaseManifest,
  type Manager,
  type SponsorCatalogEntry,
  type Stadium,
} from '../src/index.js';
import { buildHeraldicBadgeSvg } from './generate-base-pack.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const realDir = resolve(__dirname, '../../../data/real-2026');
const retroDir = resolve(__dirname, '../../../data/retro-1994');
const escudosDir = resolve(retroDir, 'escudos');

const RETRO_BRAZIL_CLUBS: ReadonlyArray<{
  short: string;
  name: string;
  primary: string;
  secondary: string;
  rep: number;
}> = [
  { short: 'FLA', name: 'Rubro-Negro 94', primary: '#b91c1c', secondary: '#18181b', rep: 82 },
  { short: 'PAL', name: 'Alviverde 94', primary: '#15803d', secondary: '#f8fafc', rep: 86 },
  { short: 'SAO', name: 'Tricolor Paulista 94', primary: '#dc2626', secondary: '#0f172a', rep: 85 },
  { short: 'COR', name: 'Alvinegro do Parque 94', primary: '#111827', secondary: '#f8fafc', rep: 83 },
  { short: 'BOT', name: 'Estrela Solitaria 94', primary: '#0f172a', secondary: '#f8fafc', rep: 80 },
  { short: 'VAS', name: 'Colina Gigante 94', primary: '#111827', secondary: '#f8fafc', rep: 81 },
  { short: 'FLU', name: 'Tricolor Carioca 94', primary: '#881337', secondary: '#065f46', rep: 78 },
  { short: 'SAN', name: 'Alvinegro da Vila 94', primary: '#f8fafc', secondary: '#0f172a', rep: 79 },
  { short: 'CAM', name: 'Galo da Montanha 94', primary: '#18181b', secondary: '#e2e8f0', rep: 79 },
  { short: 'CRU', name: 'Celeste Mineiro 94', primary: '#1d4ed8', secondary: '#f8fafc', rep: 81 },
  { short: 'GRE', name: 'Imortal Gaucho 94', primary: '#0ea5e9', secondary: '#0f172a', rep: 82 },
  { short: 'INT', name: 'Colorado Gaucho 94', primary: '#be123c', secondary: '#f8fafc', rep: 79 },
  { short: 'BAH', name: 'Tricolor da Baia 94', primary: '#0284c7', secondary: '#dc2626', rep: 74 },
  { short: 'VIT', name: 'Leao da Barra 94', primary: '#dc2626', secondary: '#111827', rep: 73 },
  { short: 'SPO', name: 'Leao do Norte 94', primary: '#991b1b', secondary: '#111827', rep: 73 },
  { short: 'CAP', name: 'Furacao do Sul 94', primary: '#b91c1c', secondary: '#0f172a', rep: 72 },
  { short: 'CFC', name: 'Alviverde do Sul 94', primary: '#15803d', secondary: '#f8fafc', rep: 72 },
  { short: 'GUA', name: 'Bugre Paulista 94', primary: '#166534', secondary: '#f8fafc', rep: 77 },
  { short: 'LUS', name: 'Rubro-Verde 94', primary: '#dc2626', secondary: '#14532d', rep: 75 },
  { short: 'PON', name: 'Alvinegro Campineiro 94', primary: '#18181b', secondary: '#f8fafc', rep: 71 },
];

const RETRO_ARG_CLUBS: ReadonlyArray<{
  short: string;
  name: string;
  primary: string;
  secondary: string;
  rep: number;
}> = [
  { short: 'RIV', name: 'Banda Roja 94', primary: '#dc2626', secondary: '#f8fafc', rep: 84 },
  { short: 'BOC', name: 'Azul y Oro 94', primary: '#1e3a8a', secondary: '#eab308', rep: 83 },
  { short: 'VEL', name: 'Fortin 94', primary: '#1d4ed8', secondary: '#f8fafc', rep: 84 },
  { short: 'IND', name: 'Rojo del Sur 94', primary: '#b91c1c', secondary: '#f8fafc', rep: 81 },
  { short: 'RAC', name: 'Academia 94', primary: '#38bdf8', secondary: '#f8fafc', rep: 77 },
  { short: 'SLO', name: 'Ciclon 94', primary: '#1e3a8a', secondary: '#dc2626', rep: 78 },
  { short: 'EST', name: 'Pincha 94', primary: '#dc2626', secondary: '#f8fafc', rep: 74 },
  { short: 'TAL', name: 'Cordobes 94', primary: '#1e3a8a', secondary: '#f8fafc', rep: 72 },
];

function main() {
  const realManifest = JSON.parse(
    readFileSync(resolve(realDir, 'manifest.json'), 'utf-8'),
  ) as DatabaseManifest;
  const realSponsors = JSON.parse(
    readFileSync(resolve(realDir, 'sponsors.json'), 'utf-8'),
  ) as SponsorCatalogEntry[];

  rmSync(escudosDir, { recursive: true, force: true });
  mkdirSync(escudosDir, { recursive: true });

  const rng = createSeededRng(19940717);
  const clubs: Club[] = [];
  const stadiums: Stadium[] = [];
  const managers: Manager[] = [];

  const registerClub = (
    item: { short: string; name: string; primary: string; secondary: string; rep: number },
    countryId: string,
  ) => {
    const id = `club_r94_${item.short.toLowerCase()}`;
    const stadId = `stad_r94_${item.short.toLowerCase()}`;
    const badgeFile = `${id}.svg`;

    stadiums.push({
      id: stadId,
      name: `Estadio ${item.name}`,
      countryId,
      city: countryId === 'country_bra' ? 'Brasil' : 'Argentina',
      capacity: 25_000 + item.rep * 400,
      pitchCondition: 'muitoBom',
      structureQuality: 65,
      hasRoof: item.rep >= 80,
      ownership: 'proprio',
      ownerClubId: id,
      namingRights: null,
      stadiumSponsor: null,
      activeWork: null,
    });

    clubs.push({
      id,
      name: item.name,
      shortName: item.short,
      countryId,
      primaryColor: item.primary,
      secondaryColor: item.secondary,
      badgeFile,
      stadiumId: stadId,
      stadiumUsage: {
        leaseModel: 'fixoMensal',
        leaseValue: 0,
        ticketShare: 1,
        startYear: 1994,
        endYear: 2094,
        isLongConcession: false,
        namingRightsShare: 1,
      },
      stadiumProject: null,
      reputation: item.rep,
      fanTrust: 70,
      finances: {
        balance: item.rep * 250_000,
        monthlyPayroll: item.rep * 8_000,
        ticketPrice: 28,
      },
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
        roleBySlot: {
          slot_1: 'goleiro',
          slot_2: 'defensivo',
          slot_3: 'rebatedor',
          slot_4: 'rebatedor',
          slot_5: 'defensivo',
          slot_6: 'volanteMarcador',
          slot_7: 'boxToBox',
          slot_8: 'armador',
          slot_9: 'armador',
          slot_10: 'pivo',
          slot_11: 'atacanteProfundidade',
        },
      },
      autoGenerateRoster: true,
      youthAcademyPlayerIds: [],
      hallOfFame: [],
    });

    managers.push({
      id: `mgr_r94_${item.short.toLowerCase()}`,
      name: `Treinador ${item.short} 94`,
      nationality: countryId,
      age: rng.nextInt(38, 60),
      isHuman: false,
      clubId: id,
      nationalTeamId: null,
      rankingPoints: item.rep * 1.8,
      titlesCount: rng.nextInt(0, 2),
      isFormerPlayer: rng.next() < 0.4,
      careerHistory: [],
      matchesAtCurrentClub: 0,
      unemployedWeeks: 0,
      boardWarningActive: false,
    });

    writeFileSync(
      resolve(escudosDir, badgeFile),
      buildHeraldicBadgeSvg(id, item.short, item.primary, item.secondary),
      'utf-8',
    );
  };

  for (const item of RETRO_BRAZIL_CLUBS) {
    registerClub(item, 'country_bra');
  }
  for (const item of RETRO_ARG_CLUBS) {
    registerClub(item, 'country_arg');
  }

  const braClubIds = clubs.filter((c) => c.countryId === 'country_bra').map((c) => c.id);
  const argClubIds = clubs.filter((c) => c.countryId === 'country_arg').map((c) => c.id);

  const competitions: CompetitionRule[] = [
    {
      id: 'comp_nacional_94',
      name: 'Campeonato Nacional 1994',
      shortName: 'NAC 94',
      countryId: 'country_bra',
      type: 'league',
      divisionLevel: 1,
      minClubsRequired: 8,
      roundRobinTurns: 1,
      calendarWindow: { startWeek: 1, endWeek: 48 },
      pointsSystem: { win: 2, draw: 1, loss: 0 },
      usePromedioRelegation: false,
      formatPreset: 'ligaComMataMata',
      tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
      matchWeight: 1.5,
      clubIds: braClubIds,
      qualificationZones: [],
      cupStages: [],
      stages: [
        {
          id: 'fase_classificatoria',
          name: 'Fase Classificatoria',
          kind: 'roundRobin',
          calendarWindow: { startWeek: 1, endWeek: 34 },
          turns: 1,
          qualifiersFrom: [],
          dropDownTo: [],
          countsForStandings: true,
          countsForTitle: false,
        },
        {
          id: 'mata_mata_titulo',
          name: 'Mata-Mata Final',
          kind: 'knockout',
          calendarWindow: { startWeek: 35, endWeek: 48 },
          legs: 2,
          tieResolution: 'aggregateThenPenalties',
          awayGoalsRule: true,
          neutralFinal: true,
          qualifiersFrom: [{ fromStageId: 'fase_classificatoria', rule: 'topN', count: 8 }],
          dropDownTo: [],
          countsForStandings: false,
          countsForTitle: true,
        },
      ],
    },
    {
      id: 'comp_platino_94',
      name: 'Torneio Platino Apertura e Clausura',
      shortName: 'PLAT 94',
      countryId: 'country_arg',
      type: 'league',
      divisionLevel: 1,
      minClubsRequired: 4,
      roundRobinTurns: 1,
      calendarWindow: { startWeek: 1, endWeek: 48 },
      pointsSystem: { win: 2, draw: 1, loss: 0 },
      usePromedioRelegation: false,
      formatPreset: 'aperturaClausura',
      tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
      matchWeight: 1.4,
      clubIds: argClubIds,
      qualificationZones: [],
      cupStages: [],
      stages: [
        {
          id: 'apertura',
          name: 'Apertura',
          kind: 'roundRobin',
          calendarWindow: { startWeek: 1, endWeek: 18 },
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
          calendarWindow: { startWeek: 20, endWeek: 38 },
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
          calendarWindow: { startWeek: 40, endWeek: 48 },
          legs: 2,
          tieResolution: 'aggregateThenPenalties',
          awayGoalsRule: true,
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
    },
    {
      id: 'comp_sul_94',
      name: 'Taca Sul-Americana 1994',
      shortName: 'SUL 94',
      countryId: null,
      continent: 'americaSul',
      type: 'continental',
      minClubsRequired: 8,
      calendarWindow: { startWeek: 10, endWeek: 44 },
      pointsSystem: { win: 2, draw: 1, loss: 0 },
      usePromedioRelegation: false,
      formatPreset: 'gruposEMataMata',
      tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
      matchWeight: 2.0,
      clubIds: [...braClubIds.slice(0, 4), ...argClubIds.slice(0, 4)],
      qualificationZones: [],
      cupStages: [],
      stages: [
        {
          id: 'fase_grupos',
          name: 'Fase de Grupos',
          kind: 'groups',
          calendarWindow: { startWeek: 10, endWeek: 28 },
          groupSize: 4,
          advancePerGroup: 2,
          turns: 2,
          qualifiersFrom: [],
          dropDownTo: [],
          countsForTitle: false,
        },
        {
          id: 'mata_mata_sul',
          name: 'Semifinais e Final',
          kind: 'knockout',
          calendarWindow: { startWeek: 30, endWeek: 44 },
          legs: 2,
          tieResolution: 'aggregateThenPenalties',
          awayGoalsRule: true,
          neutralFinal: true,
          qualifiersFrom: [{ fromStageId: 'fase_grupos', rule: 'groupTopN', count: 2 }],
          dropDownTo: [],
          countsForTitle: true,
        },
      ],
    },
  ];

  const manifest: DatabaseManifest = {
    schemaVersion: SCHEMA_VERSION,
    packId: 'retro_1994',
    packName: 'Classico 1994 (2V + Mata-Mata)',
    author: 'MisterFC',
    description:
      'Template multi-era com vitoria valendo 2 pontos, 3 substituicoes, gol fora, Copa de 32 selecoes e ligas declarativas.',
    isOfficialBase: false,
    startYear: 1994,
    badgeFormat: 'svg',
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
        continentQuotas: {
          europa: 14,
          americaSul: 5,
          africa: 5,
          asia: 4,
          americaNorte: 3,
          oceania: 1,
        },
      },
    },
    countries: realManifest.countries,
  };

  const assembled = assembleDatabasePack({
    manifest,
    competitions,
    clubs,
    stadiums,
    sponsors: realSponsors,
    players: [],
    managers,
    rivalries: [],
  });

  const validation = validateDatabase(assembled);
  if (!validation.valid || !validation.data) {
    console.error('Erro ao validar pacote retro_1994 gerado:');
    for (const err of validation.errors) {
      console.error(`- [${err.code}] ${err.path ? `(${err.path}) ` : ''}${err.message}`);
    }
    process.exit(1);
  }

  writeFileSync(resolve(retroDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(retroDir, 'competitions.json'), JSON.stringify(competitions, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(retroDir, 'clubs.json'), JSON.stringify(clubs, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(retroDir, 'stadiums.json'), JSON.stringify(stadiums, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(retroDir, 'sponsors.json'), JSON.stringify(realSponsors, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(retroDir, 'players.json'), '[]\n', 'utf-8');
  writeFileSync(resolve(retroDir, 'managers.json'), JSON.stringify(managers, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(retroDir, 'rivalries.json'), '[]\n', 'utf-8');

  console.log(
    `Pacote 'retro_1994' gerado em data/retro-1994/: ${clubs.length} clubes, ${competitions.length} competicoes declarativas, ${clubs.length} escudos SVG.`,
  );
}

main();
