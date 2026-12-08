import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_VERSION } from '@misterfc/engine';
import type {
  Club,
  CompetitionRule,
  DatabaseManifest,
  Manager,
  Player,
  Rivalry,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/default');

const CLUB_DEFS = [
  { id: 'club_flamengo', name: 'Flamengo', shortName: 'FLA', stateCode: 'RJ', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Maracana', stadiumCapacity: 78838, reputation: 88, fanTrust: 78, tier: 84, managerName: 'Filipe Luis' },
  { id: 'club_palmeiras', name: 'Palmeiras', shortName: 'PAL', stateCode: 'SP', primaryColor: '#006437', secondaryColor: '#ffffff', stadiumName: 'Allianz Parque', stadiumCapacity: 43713, reputation: 87, fanTrust: 82, tier: 84, managerName: 'Abel Ferreira' },
  { id: 'club_botafogo', name: 'Botafogo', shortName: 'BOT', stateCode: 'RJ', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Nilton Santos', stadiumCapacity: 44661, reputation: 83, fanTrust: 80, tier: 81, managerName: 'Artur Jorge' },
  { id: 'club_atletico_mg', name: 'Atletico Mineiro', shortName: 'CAM', stateCode: 'MG', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Arena MRV', stadiumCapacity: 44892, reputation: 82, fanTrust: 74, tier: 80, managerName: 'Gabriel Milito' },
  { id: 'club_sao_paulo', name: 'Sao Paulo', shortName: 'SAO', stateCode: 'SP', primaryColor: '#d90f19', secondaryColor: '#111111', stadiumName: 'Morumbis', stadiumCapacity: 66795, reputation: 83, fanTrust: 75, tier: 79, managerName: 'Luis Zubeldia' },
  { id: 'club_internacional', name: 'Internacional', shortName: 'INT', stateCode: 'RS', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Beira-Rio', stadiumCapacity: 50842, reputation: 82, fanTrust: 76, tier: 79, managerName: 'Roger Machado' },
  { id: 'club_corinthians', name: 'Corinthians', shortName: 'COR', stateCode: 'SP', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Neo Quimica Arena', stadiumCapacity: 47605, reputation: 82, fanTrust: 72, tier: 78, managerName: 'Ramon Diaz' },
  { id: 'club_cruzeiro', name: 'Cruzeiro', shortName: 'CRU', stateCode: 'MG', primaryColor: '#003da5', secondaryColor: '#ffffff', stadiumName: 'Mineirao', stadiumCapacity: 61927, reputation: 80, fanTrust: 74, tier: 77, managerName: 'Fernando Diniz' },
  { id: 'club_bahia', name: 'Bahia', shortName: 'BAH', stateCode: 'BA', primaryColor: '#0057b8', secondaryColor: '#e4002b', stadiumName: 'Fonte Nova', stadiumCapacity: 47907, reputation: 77, fanTrust: 79, tier: 76, managerName: 'Rogerio Ceni' },
  { id: 'club_fortaleza', name: 'Fortaleza', shortName: 'FOR', stateCode: 'CE', primaryColor: '#0033a0', secondaryColor: '#d21034', stadiumName: 'Castelao', stadiumCapacity: 63903, reputation: 78, fanTrust: 85, tier: 77, managerName: 'Juan Vojvoda' },
  { id: 'club_gremio', name: 'Gremio', shortName: 'GRE', stateCode: 'RS', primaryColor: '#0d80bf', secondaryColor: '#111111', stadiumName: 'Arena do Gremio', stadiumCapacity: 55662, reputation: 80, fanTrust: 71, tier: 76, managerName: 'Renato Gaucho' },
  { id: 'club_fluminense', name: 'Fluminense', shortName: 'FLU', stateCode: 'RJ', primaryColor: '#7a1c28', secondaryColor: '#006233', stadiumName: 'Maracana', stadiumCapacity: 78838, reputation: 79, fanTrust: 70, tier: 75, managerName: 'Mano Menezes' },
  { id: 'club_vasco', name: 'Vasco da Gama', shortName: 'VAS', stateCode: 'RJ', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Sao Januario', stadiumCapacity: 21880, reputation: 77, fanTrust: 73, tier: 74, managerName: 'Rafael Paiva' },
  { id: 'club_bragantino', name: 'RB Bragantino', shortName: 'RBB', stateCode: 'SP', primaryColor: '#ffffff', secondaryColor: '#d20a11', stadiumName: 'Nabi Abi Chedid', stadiumCapacity: 15010, reputation: 74, fanTrust: 70, tier: 74, managerName: 'Fernando Seabra' },
  { id: 'club_athletico_pr', name: 'Athletico Paranaense', shortName: 'CAP', stateCode: 'PR', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Ligga Arena', stadiumCapacity: 42372, reputation: 76, fanTrust: 68, tier: 74, managerName: 'Lucho Gonzalez' },
  { id: 'club_vitoria', name: 'Vitoria', shortName: 'VIT', stateCode: 'BA', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Barradao', stadiumCapacity: 30793, reputation: 70, fanTrust: 74, tier: 71, managerName: 'Thiago Carpini' },
  { id: 'club_juventude', name: 'Juventude', shortName: 'JUV', stateCode: 'RS', primaryColor: '#00843d', secondaryColor: '#ffffff', stadiumName: 'Alfredo Jaconi', stadiumCapacity: 19924, reputation: 68, fanTrust: 75, tier: 70, managerName: 'Fabio Matias' },
  { id: 'club_ceara', name: 'Ceara', shortName: 'CEA', stateCode: 'CE', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Castelao', stadiumCapacity: 63903, reputation: 71, fanTrust: 76, tier: 71, managerName: 'Leo Conde' },
  { id: 'club_sport', name: 'Sport Recife', shortName: 'SPO', stateCode: 'PE', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Ilha do Retiro', stadiumCapacity: 26418, reputation: 72, fanTrust: 77, tier: 71, managerName: 'Pepa Silva' },
  { id: 'club_santos', name: 'Santos', shortName: 'SAN', stateCode: 'SP', primaryColor: '#ffffff', secondaryColor: '#111111', stadiumName: 'Vila Belmiro', stadiumCapacity: 16068, reputation: 80, fanTrust: 74, tier: 75, managerName: 'Pedro Caixinha' },
] as const;

const FIRST_NAMES = [
  'Lucas', 'Gabriel', 'Matheus', 'Rafael', 'Pedro', 'Bruno', 'Gustavo', 'Thiago',
  'Leonardo', 'Felipe', 'Igor', 'Caio', 'Vitor', 'Danilo', 'Rodrigo', 'Eduardo',
];

const LAST_NAMES = [
  'Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Almeida', 'Ferreira',
  'Ribeiro', 'Carvalho', 'Gomes', 'Martins', 'Rocha', 'Barbosa', 'Mendes', 'Teixeira',
];

function clampAttr(value: number): number {
  return Math.max(1, Math.min(100, Math.round(value)));
}

const manifest: DatabaseManifest = {
  schemaVersion: SCHEMA_VERSION,
  packId: 'default_br',
  packName: 'Brasil Serie A Basico',
  author: 'MisterFC',
  countries: [
    {
      id: 'country_bra',
      name: 'Brasil',
      code: 'BRA',
      continent: 'americaSul',
    },
  ],
};

const clubs: Club[] = [];
const players: Player[] = [];
const managers: Manager[] = [];

const SQUAD_TEMPLATE: Array<{
  position: 'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'ATA';
  role: Club['defaultTactics']['roleBySlot'][string];
  side: 'direito' | 'esquerdo' | 'centro' | 'ambos';
  ageOffset: number;
  abilityOffset: number;
}> = [
  { position: 'GOL', role: 'goleiro', side: 'centro', ageOffset: 5, abilityOffset: 2 },
  { position: 'GOL', role: 'goleiro', side: 'centro', ageOffset: -3, abilityOffset: -6 },
  { position: 'LAT', role: 'defensivo', side: 'direito', ageOffset: 2, abilityOffset: 0 },
  { position: 'ZAG', role: 'rebatedor', side: 'centro', ageOffset: 4, abilityOffset: 2 },
  { position: 'ZAG', role: 'construtor', side: 'centro', ageOffset: 1, abilityOffset: 1 },
  { position: 'LAT', role: 'alaOfensivo', side: 'esquerdo', ageOffset: 0, abilityOffset: 0 },
  { position: 'ZAG', role: 'rebatedor', side: 'centro', ageOffset: -4, abilityOffset: -5 },
  { position: 'MEI', role: 'volanteMarcador', side: 'centro', ageOffset: 3, abilityOffset: 1 },
  { position: 'MEI', role: 'boxToBox', side: 'centro', ageOffset: 0, abilityOffset: 2 },
  { position: 'MEI', role: 'armador', side: 'ambos', ageOffset: 2, abilityOffset: 3 },
  { position: 'MEI', role: 'boxToBox', side: 'direito', ageOffset: -2, abilityOffset: -3 },
  { position: 'MEI', role: 'armador', side: 'esquerdo', ageOffset: -5, abilityOffset: -6 },
  { position: 'ATA', role: 'atacanteProfundidade', side: 'direito', ageOffset: -1, abilityOffset: 2 },
  { position: 'ATA', role: 'pivo', side: 'centro', ageOffset: 3, abilityOffset: 3 },
  { position: 'ATA', role: 'falso9', side: 'esquerdo', ageOffset: 0, abilityOffset: 1 },
  { position: 'ATA', role: 'atacanteProfundidade', side: 'ambos', ageOffset: -6, abilityOffset: -5 },
];

const TRAIT_POOL = ['decisivo', 'lider', 'inconsistente', 'vidro', 'racudo'] as const;

for (let cIdx = 0; cIdx < CLUB_DEFS.length; cIdx++) {
  const def = CLUB_DEFS[cIdx]!;
  const tier = def.tier;

  const clubPlayers: Player[] = SQUAD_TEMPLATE.map((slot, pIdx) => {
    const id = `ply_${def.id.replace('club_', '')}_${String(pIdx + 1).padStart(2, '0')}`;
    const first = FIRST_NAMES[(cIdx + pIdx) % FIRST_NAMES.length]!;
    const last = LAST_NAMES[(cIdx * 3 + pIdx) % LAST_NAMES.length]!;
    const ability = clampAttr(tier + slot.abilityOffset);
    const potential = clampAttr(Math.max(ability, ability + (slot.ageOffset < 0 ? 10 : 3)));
    const age = Math.max(17, Math.min(35, 24 + slot.ageOffset));
    const wage = Math.round(15000 + ability * 1800);
    const marketValue = Math.round(ability * ability * 900);
    const trait = TRAIT_POOL[(cIdx + pIdx) % TRAIT_POOL.length]!;

    const common = {
      id,
      name: `${first} ${last}`,
      nationality: 'country_bra',
      age,
      clubId: def.id,
      position: slot.position,
      secondaryPositions: [],
      preferredFoot: slot.side === 'esquerdo' ? ('esquerdo' as const) : ('direito' as const),
      preferredSide: slot.side,
      traits: [trait],
      currentAbility: ability,
      hiddenPotential: potential,
      marketValue,
      moral: 75,
      energy: 100,
      status: 'disponivel' as const,
      injuryDaysRemaining: 0,
      suspensionGamesRemaining: 0,
      isYouth: false,
      starTier: ability >= 85 ? ('estrela' as const) : ('nenhuma' as const),
      contract: {
        clubId: def.id,
        monthlyWage: wage,
        monthsRemaining: 12 + ((pIdx % 3) * 6),
        durationMonths: 24 as const,
        releaseClause: marketValue * 2,
        sellOnPercentage: 0,
        isOnLoan: false,
      },
      careerHistory: [],
    };

    if (slot.position === 'GOL') {
      return {
        ...common,
        isGoalkeeper: true as const,
        attributes: {
          reflexos: clampAttr(ability + 2),
          jogoAereo: clampAttr(ability - 1),
          saidaComPes: clampAttr(ability - 6),
          agilidade: clampAttr(ability),
          fisico: clampAttr(ability - 2),
          posicionamento: clampAttr(ability + 3),
          defesaPenaltis: clampAttr(ability + 1),
        },
      };
    }

    const isDef = slot.position === 'ZAG' || slot.position === 'LAT';
    const isMid = slot.position === 'MEI';
    const isAtk = slot.position === 'ATA';

    return {
      ...common,
      isGoalkeeper: false as const,
      attributes: {
        finalizacao: clampAttr(ability + (isAtk ? 5 : isMid ? -4 : -18)),
        passe: clampAttr(ability + (isMid ? 5 : isDef ? -2 : -3)),
        drible: clampAttr(ability + (isAtk ? 3 : isMid ? 2 : -10)),
        defesa: clampAttr(ability + (isDef ? 6 : isMid ? -2 : -22)),
        velocidade: clampAttr(ability + (slot.position === 'LAT' || isAtk ? 4 : -4)),
        fisico: clampAttr(ability + (isDef ? 4 : 0)),
        visaoJogo: clampAttr(ability + (isMid ? 5 : -3)),
      },
    };
  });

  players.push(...clubPlayers);

  const payroll = clubPlayers.reduce((acc, p) => acc + p.contract.monthlyWage, 0);

  clubs.push({
    id: def.id,
    name: def.name,
    shortName: def.shortName,
    countryId: 'country_bra',
    stateCode: def.stateCode,
    primaryColor: def.primaryColor,
    secondaryColor: def.secondaryColor,
    badgeFile: `${def.id}.png`,
    stadiumName: def.stadiumName,
    stadiumCapacity: def.stadiumCapacity,
    pitchCondition: tier >= 80 ? 'excelente' : 'muitoBom',
    reputation: def.reputation,
    fanTrust: def.fanTrust,
    finances: {
      balance: Math.round(tier * 250000),
      monthlyPayroll: payroll,
      annualSponsorship: Math.round(def.reputation * 350000),
      ticketPrice: Math.round(40 + (def.reputation - 65) * 2),
    },
    infrastructure: {
      estadio: tier >= 82 ? 4 : 3,
      base: tier >= 82 ? 4 : 3,
      dm: 3,
      olheiros: tier >= 80 ? 3 : 2,
    },
    monthlyTrainingFocus: 'entrosamento',
    individualYouthFocusIds: [],
    defaultTactics: {
      formation: '4-3-3',
      postura: tier >= 80 ? 'ofensivo' : 'equilibrado',
      estiloPasse: 'misto',
      linhaDefensiva: tier >= 80 ? 'alta' : 'media',
      intensidadeMarcacao: 'media',
      roleBySlot: {
        slot_1: 'goleiro',
        slot_2: 'defensivo',
        slot_3: 'rebatedor',
        slot_4: 'construtor',
        slot_5: 'alaOfensivo',
        slot_6: 'volanteMarcador',
        slot_7: 'boxToBox',
        slot_8: 'armador',
        slot_9: 'atacanteProfundidade',
        slot_10: 'pivo',
        slot_11: 'falso9',
      },
    },
    youthAcademyPlayerIds: [],
    hallOfFame: [],
  });

  managers.push({
    id: `mgr_${def.id.replace('club_', '')}`,
    name: def.managerName,
    nationality: 'country_bra',
    age: 38 + (cIdx % 18),
    isHuman: false,
    clubId: def.id,
    nationalTeamId: null,
    rankingPoints: Math.round(def.reputation * 2),
    titlesCount: tier >= 82 ? 3 : 1,
    isFormerPlayer: cIdx % 2 === 0,
  });
}

const allClubIds = clubs.map((c) => c.id);

const competitions: CompetitionRule[] = [
  {
    id: 'comp_brasileirao_a',
    name: 'Campeonato Brasileiro Serie A',
    shortName: 'Serie A',
    countryId: 'country_bra',
    type: 'league',
    divisionLevel: 1,
    minClubsRequired: 20,
    roundRobinTurns: 2,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.5,
    clubIds: allClubIds,
    qualificationZones: [
      {
        fromRank: 1,
        toRank: 4,
        targetCompetitionId: 'comp_libertadores',
        stage: 'group',
        colorCode: 'blue',
      },
      {
        fromRank: 5,
        toRank: 6,
        targetCompetitionId: 'comp_libertadores',
        stage: 'preliminary',
        colorCode: 'lightBlue',
      },
      {
        fromRank: 7,
        toRank: 12,
        targetCompetitionId: 'comp_sul_americana',
        stage: 'group',
        colorCode: 'yellow',
      },
    ],
    relegation: {
      directRelegationSlots: 4,
      playoffRelegationSlots: 0,
      playoffLegs: 2,
      promotionPlayoffTeams: 0,
      promotionPlayoffSpots: 0,
    },
    cupStages: [],
  },
  {
    id: 'comp_copa_brasil',
    name: 'Copa do Brasil',
    shortName: 'Copa BR',
    countryId: 'country_bra',
    type: 'cup',
    minClubsRequired: 16,
    tiebreakers: ['points', 'goalDiff', 'goalsFor'],
    matchWeight: 2,
    clubIds: allClubIds.slice(0, 16),
    qualificationZones: [
      {
        fromRank: 1,
        toRank: 1,
        targetCompetitionId: 'comp_libertadores',
        stage: 'group',
        colorCode: 'blue',
      },
    ],
    cupStages: [
      {
        stageNumber: 1,
        name: 'Primeira Fase',
        legs: 1,
        tieResolution: 'awayAdvances',
        splitGateRevenue: true,
        neutralVenue: false,
      },
      {
        stageNumber: 2,
        name: 'Oitavas de Final',
        legs: 1,
        tieResolution: 'penalties',
        splitGateRevenue: true,
        neutralVenue: false,
      },
      {
        stageNumber: 3,
        name: 'Quartas de Final',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: true,
        neutralVenue: false,
      },
      {
        stageNumber: 4,
        name: 'Semifinal',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: true,
        neutralVenue: false,
      },
      {
        stageNumber: 5,
        name: 'Final',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: true,
        neutralVenue: false,
      },
    ],
  },
  {
    id: 'comp_libertadores',
    name: 'Copa Libertadores da America',
    shortName: 'Libertadores',
    countryId: null,
    type: 'continental',
    minClubsRequired: 8,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 2.5,
    clubIds: allClubIds.slice(0, 8),
    qualificationZones: [],
    cupStages: [
      {
        stageNumber: 1,
        name: 'Preliminar',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: false,
        neutralVenue: false,
        dropDownToCompetitionId: 'comp_sul_americana',
      },
      {
        stageNumber: 2,
        name: 'Final',
        legs: 1,
        tieResolution: 'penalties',
        splitGateRevenue: true,
        neutralVenue: true,
      },
    ],
  },
  {
    id: 'comp_sul_americana',
    name: 'Copa Sul-Americana',
    shortName: 'Sul-Americana',
    countryId: null,
    type: 'continental',
    minClubsRequired: 8,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.8,
    clubIds: allClubIds.slice(6, 14),
    qualificationZones: [],
    cupStages: [
      {
        stageNumber: 1,
        name: 'Final',
        legs: 1,
        tieResolution: 'penalties',
        splitGateRevenue: true,
        neutralVenue: true,
      },
    ],
  },
];

const rivalries: Rivalry[] = [
  { id: 'riv_fla_flu', clubIds: ['club_flamengo', 'club_fluminense'], level: 'historica', name: 'Fla-Flu' },
  { id: 'riv_fla_vas', clubIds: ['club_flamengo', 'club_vasco'], level: 'historica', name: 'Classico dos Milhoes' },
  { id: 'riv_fla_bot', clubIds: ['club_flamengo', 'club_botafogo'], level: 'historica', name: 'Classico da Rivalidade' },
  { id: 'riv_pal_cor', clubIds: ['club_palmeiras', 'club_corinthians'], level: 'historica', name: 'Derby Paulista' },
  { id: 'riv_pal_sao', clubIds: ['club_palmeiras', 'club_sao_paulo'], level: 'historica', name: 'Choque-Rei' },
  { id: 'riv_cor_sao', clubIds: ['club_corinthians', 'club_sao_paulo'], level: 'historica', name: 'Majestoso' },
  { id: 'riv_san_pal', clubIds: ['club_santos', 'club_palmeiras'], level: 'historica', name: 'Classico da Saudade' },
  { id: 'riv_gre_int', clubIds: ['club_gremio', 'club_internacional'], level: 'historica', name: 'Gre-Nal' },
  { id: 'riv_cam_cru', clubIds: ['club_atletico_mg', 'club_cruzeiro'], level: 'historica', name: 'Classico Mineiro' },
  { id: 'riv_bah_vit', clubIds: ['club_bahia', 'club_vitoria'], level: 'historica', name: 'Ba-Vi' },
  { id: 'riv_for_cea', clubIds: ['club_fortaleza', 'club_ceara'], level: 'historica', name: 'Clássico-Rei' },
];

mkdirSync(resolve(dataDir, 'escudos'), { recursive: true });
writeFileSync(resolve(dataDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'competitions.json'), JSON.stringify(competitions, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'clubs.json'), JSON.stringify(clubs, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'players.json'), JSON.stringify(players, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'managers.json'), JSON.stringify(managers, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'rivalries.json'), JSON.stringify(rivalries, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'escudos/.gitkeep'), '', 'utf-8');

console.log(`Gerados arquivos iniciais em ${dataDir}`);
