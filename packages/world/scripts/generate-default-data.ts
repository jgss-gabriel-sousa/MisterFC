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

interface ClubSeedDef {
  id: string;
  name: string;
  shortName: string;
  countryId: string;
  stateCode?: string;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  stadiumCapacity: number;
  reputation: number;
  fanTrust: number;
  tier: number;
  managerName: string;
}

const BRA_CLUB_DEFS: ReadonlyArray<ClubSeedDef> = [
  // Serie A (20 clubes)
  { id: 'club_flamengo', name: 'Flamengo', shortName: 'FLA', countryId: 'country_bra', stateCode: 'RJ', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Maracana', stadiumCapacity: 78838, reputation: 88, fanTrust: 78, tier: 84, managerName: 'Filipe Luis' },
  { id: 'club_palmeiras', name: 'Palmeiras', shortName: 'PAL', countryId: 'country_bra', stateCode: 'SP', primaryColor: '#006437', secondaryColor: '#ffffff', stadiumName: 'Allianz Parque', stadiumCapacity: 43713, reputation: 87, fanTrust: 82, tier: 84, managerName: 'Abel Ferreira' },
  { id: 'club_botafogo', name: 'Botafogo', shortName: 'BOT', countryId: 'country_bra', stateCode: 'RJ', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Nilton Santos', stadiumCapacity: 44661, reputation: 83, fanTrust: 80, tier: 81, managerName: 'Artur Jorge' },
  { id: 'club_atletico_mg', name: 'Atletico Mineiro', shortName: 'CAM', countryId: 'country_bra', stateCode: 'MG', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Arena MRV', stadiumCapacity: 44892, reputation: 82, fanTrust: 74, tier: 80, managerName: 'Gabriel Milito' },
  { id: 'club_sao_paulo', name: 'Sao Paulo', shortName: 'SAO', countryId: 'country_bra', stateCode: 'SP', primaryColor: '#d90f19', secondaryColor: '#111111', stadiumName: 'Morumbis', stadiumCapacity: 66795, reputation: 83, fanTrust: 75, tier: 79, managerName: 'Luis Zubeldia' },
  { id: 'club_internacional', name: 'Internacional', shortName: 'INT', countryId: 'country_bra', stateCode: 'RS', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Beira-Rio', stadiumCapacity: 50842, reputation: 82, fanTrust: 76, tier: 79, managerName: 'Roger Machado' },
  { id: 'club_corinthians', name: 'Corinthians', shortName: 'COR', countryId: 'country_bra', stateCode: 'SP', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Neo Quimica Arena', stadiumCapacity: 47605, reputation: 82, fanTrust: 72, tier: 78, managerName: 'Ramon Diaz' },
  { id: 'club_cruzeiro', name: 'Cruzeiro', shortName: 'CRU', countryId: 'country_bra', stateCode: 'MG', primaryColor: '#003da5', secondaryColor: '#ffffff', stadiumName: 'Mineirao', stadiumCapacity: 61927, reputation: 80, fanTrust: 74, tier: 77, managerName: 'Fernando Diniz' },
  { id: 'club_bahia', name: 'Bahia', shortName: 'BAH', countryId: 'country_bra', stateCode: 'BA', primaryColor: '#0057b8', secondaryColor: '#e4002b', stadiumName: 'Fonte Nova', stadiumCapacity: 47907, reputation: 77, fanTrust: 79, tier: 76, managerName: 'Rogerio Ceni' },
  { id: 'club_fortaleza', name: 'Fortaleza', shortName: 'FOR', countryId: 'country_bra', stateCode: 'CE', primaryColor: '#0033a0', secondaryColor: '#d21034', stadiumName: 'Castelao', stadiumCapacity: 63903, reputation: 78, fanTrust: 85, tier: 77, managerName: 'Juan Vojvoda' },
  { id: 'club_gremio', name: 'Gremio', shortName: 'GRE', countryId: 'country_bra', stateCode: 'RS', primaryColor: '#0d80bf', secondaryColor: '#111111', stadiumName: 'Arena do Gremio', stadiumCapacity: 55662, reputation: 80, fanTrust: 71, tier: 76, managerName: 'Renato Gaucho' },
  { id: 'club_fluminense', name: 'Fluminense', shortName: 'FLU', countryId: 'country_bra', stateCode: 'RJ', primaryColor: '#7a1c28', secondaryColor: '#006233', stadiumName: 'Maracana', stadiumCapacity: 78838, reputation: 79, fanTrust: 70, tier: 75, managerName: 'Mano Menezes' },
  { id: 'club_vasco', name: 'Vasco da Gama', shortName: 'VAS', countryId: 'country_bra', stateCode: 'RJ', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Sao Januario', stadiumCapacity: 21880, reputation: 77, fanTrust: 73, tier: 74, managerName: 'Rafael Paiva' },
  { id: 'club_bragantino', name: 'RB Bragantino', shortName: 'RBB', countryId: 'country_bra', stateCode: 'SP', primaryColor: '#ffffff', secondaryColor: '#d20a11', stadiumName: 'Nabi Abi Chedid', stadiumCapacity: 15010, reputation: 74, fanTrust: 70, tier: 74, managerName: 'Fernando Seabra' },
  { id: 'club_athletico_pr', name: 'Athletico Paranaense', shortName: 'CAP', countryId: 'country_bra', stateCode: 'PR', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Ligga Arena', stadiumCapacity: 42372, reputation: 76, fanTrust: 68, tier: 74, managerName: 'Lucho Gonzalez' },
  { id: 'club_vitoria', name: 'Vitoria', shortName: 'VIT', countryId: 'country_bra', stateCode: 'BA', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Barradao', stadiumCapacity: 30793, reputation: 70, fanTrust: 74, tier: 71, managerName: 'Thiago Carpini' },
  { id: 'club_juventude', name: 'Juventude', shortName: 'JUV', countryId: 'country_bra', stateCode: 'RS', primaryColor: '#00843d', secondaryColor: '#ffffff', stadiumName: 'Alfredo Jaconi', stadiumCapacity: 19924, reputation: 68, fanTrust: 75, tier: 70, managerName: 'Fabio Matias' },
  { id: 'club_ceara', name: 'Ceara', shortName: 'CEA', countryId: 'country_bra', stateCode: 'CE', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Castelao', stadiumCapacity: 63903, reputation: 71, fanTrust: 76, tier: 71, managerName: 'Leo Conde' },
  { id: 'club_sport', name: 'Sport Recife', shortName: 'SPO', countryId: 'country_bra', stateCode: 'PE', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Ilha do Retiro', stadiumCapacity: 26418, reputation: 72, fanTrust: 77, tier: 71, managerName: 'Pepa Silva' },
  { id: 'club_santos', name: 'Santos', shortName: 'SAN', countryId: 'country_bra', stateCode: 'SP', primaryColor: '#ffffff', secondaryColor: '#111111', stadiumName: 'Vila Belmiro', stadiumCapacity: 16068, reputation: 80, fanTrust: 74, tier: 75, managerName: 'Pedro Caixinha' },
  // Serie B + Estaduais + Regionais (10 clubes)
  { id: 'club_america_mg', name: 'America Mineiro', shortName: 'AME', countryId: 'country_bra', stateCode: 'MG', primaryColor: '#006837', secondaryColor: '#111111', stadiumName: 'Independencia', stadiumCapacity: 23018, reputation: 70, fanTrust: 72, tier: 69, managerName: 'Lisca Doido' },
  { id: 'club_coritiba', name: 'Coritiba', shortName: 'CFC', countryId: 'country_bra', stateCode: 'PR', primaryColor: '#006837', secondaryColor: '#ffffff', stadiumName: 'Couto Pereira', stadiumCapacity: 40502, reputation: 73, fanTrust: 71, tier: 70, managerName: 'Mozart Santos' },
  { id: 'club_guarani', name: 'Guarani', shortName: 'GUA', countryId: 'country_bra', stateCode: 'SP', primaryColor: '#007a3d', secondaryColor: '#ffffff', stadiumName: 'Brinco de Ouro', stadiumCapacity: 29130, reputation: 66, fanTrust: 70, tier: 66, managerName: 'Mauricio Souza' },
  { id: 'club_ponte_preta', name: 'Ponte Preta', shortName: 'PON', countryId: 'country_bra', stateCode: 'SP', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Moises Lucarelli', stadiumCapacity: 17728, reputation: 67, fanTrust: 71, tier: 67, managerName: 'Alberto Valentim' },
  { id: 'club_portuguesa', name: 'Portuguesa', shortName: 'LUS', countryId: 'country_bra', stateCode: 'SP', primaryColor: '#c8102e', secondaryColor: '#006437', stadiumName: 'Caninde', stadiumCapacity: 21004, reputation: 64, fanTrust: 73, tier: 65, managerName: 'Cauan de Almeida' },
  { id: 'club_volta_redonda', name: 'Volta Redonda', shortName: 'VRE', countryId: 'country_bra', stateCode: 'RJ', primaryColor: '#f5c400', secondaryColor: '#111111', stadiumName: 'Raulino de Oliveira', stadiumCapacity: 20255, reputation: 65, fanTrust: 76, tier: 66, managerName: 'Rodrigo Santana' },
  { id: 'club_nova_iguacu', name: 'Nova Iguacu', shortName: 'NIG', countryId: 'country_bra', stateCode: 'RJ', primaryColor: '#ff6600', secondaryColor: '#111111', stadiumName: 'Laranjão', stadiumCapacity: 1810, reputation: 61, fanTrust: 77, tier: 64, managerName: 'Carlos Vitor' },
  { id: 'club_nautico', name: 'Nautico', shortName: 'NAU', countryId: 'country_bra', stateCode: 'PE', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Aflitos', stadiumCapacity: 20856, reputation: 67, fanTrust: 72, tier: 66, managerName: 'Marquinhos Santos' },
  { id: 'club_crb', name: 'CRB', shortName: 'CRB', countryId: 'country_bra', stateCode: 'AL', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Rei Pele', stadiumCapacity: 17126, reputation: 66, fanTrust: 74, tier: 67, managerName: 'Umberto Louzer' },
  { id: 'club_abc', name: 'ABC', shortName: 'ABC', countryId: 'country_bra', stateCode: 'RN', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Frasqueirao', stadiumCapacity: 15640, reputation: 62, fanTrust: 74, tier: 64, managerName: 'Ney Franco' },
];

const SOUTH_AMERICAN_CLUB_DEFS: ReadonlyArray<ClubSeedDef> = [
  // Argentina (6)
  { id: 'club_river_plate', name: 'River Plate', shortName: 'RIV', countryId: 'country_arg', primaryColor: '#d50032', secondaryColor: '#ffffff', stadiumName: 'Mas Monumental', stadiumCapacity: 84567, reputation: 87, fanTrust: 82, tier: 83, managerName: 'Marcelo Gallardo' },
  { id: 'club_boca_juniors', name: 'Boca Juniors', shortName: 'BOC', countryId: 'country_arg', primaryColor: '#003da5', secondaryColor: '#f5c400', stadiumName: 'La Bombonera', stadiumCapacity: 54000, reputation: 86, fanTrust: 79, tier: 81, managerName: 'Fernando Gago' },
  { id: 'club_racing_arg', name: 'Racing Club', shortName: 'RAC', countryId: 'country_arg', primaryColor: '#4fa3e3', secondaryColor: '#ffffff', stadiumName: 'El Cilindro', stadiumCapacity: 51000, reputation: 81, fanTrust: 83, tier: 80, managerName: 'Gustavo Costas' },
  { id: 'club_independiente', name: 'Independiente', shortName: 'IND', countryId: 'country_arg', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Libertadores de America', stadiumCapacity: 42069, reputation: 79, fanTrust: 74, tier: 76, managerName: 'Julio Vaccari' },
  { id: 'club_san_lorenzo', name: 'San Lorenzo', shortName: 'SLO', countryId: 'country_arg', primaryColor: '#00205b', secondaryColor: '#c8102e', stadiumName: 'Nuevo Gasometro', stadiumCapacity: 47964, reputation: 77, fanTrust: 71, tier: 75, managerName: 'Miguel Russo' },
  { id: 'club_estudiantes', name: 'Estudiantes LP', shortName: 'EST', countryId: 'country_arg', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Jorge Luis Hirschi', stadiumCapacity: 32530, reputation: 78, fanTrust: 78, tier: 77, managerName: 'Eduardo Dominguez' },
  // Uruguai (2)
  { id: 'club_penarol', name: 'Penarol', shortName: 'PEN', countryId: 'country_uru', primaryColor: '#f5c400', secondaryColor: '#111111', stadiumName: 'Campeon del Siglo', stadiumCapacity: 40700, reputation: 81, fanTrust: 82, tier: 78, managerName: 'Diego Aguirre' },
  { id: 'club_nacional_uru', name: 'Nacional URU', shortName: 'NAC', countryId: 'country_uru', primaryColor: '#0033a0', secondaryColor: '#c8102e', stadiumName: 'Gran Parque Central', stadiumCapacity: 34000, reputation: 80, fanTrust: 78, tier: 77, managerName: 'Martin Lasarte' },
  // Colombia (2)
  { id: 'club_atletico_nacional', name: 'Atletico Nacional', shortName: 'ATN', countryId: 'country_col', primaryColor: '#006837', secondaryColor: '#ffffff', stadiumName: 'Atanasio Girardot', stadiumCapacity: 44826, reputation: 80, fanTrust: 80, tier: 77, managerName: 'Efrain Juarez' },
  { id: 'club_america_cali', name: 'America de Cali', shortName: 'AMC', countryId: 'country_col', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Pascual Guerrero', stadiumCapacity: 37899, reputation: 76, fanTrust: 75, tier: 74, managerName: 'Jorge Da Silva' },
  // Chile (2)
  { id: 'club_colo_colo', name: 'Colo-Colo', shortName: 'COL', countryId: 'country_chi', primaryColor: '#ffffff', secondaryColor: '#111111', stadiumName: 'Monumental David Arellano', stadiumCapacity: 43667, reputation: 79, fanTrust: 81, tier: 76, managerName: 'Jorge Almiron' },
  { id: 'club_u_chile', name: 'Universidad de Chile', shortName: 'UCH', countryId: 'country_chi', primaryColor: '#003da5', secondaryColor: '#c8102e', stadiumName: 'Estadio Nacional', stadiumCapacity: 48665, reputation: 77, fanTrust: 78, tier: 75, managerName: 'Gustavo Alvarez' },
  // Paraguai (2)
  { id: 'club_olimpia', name: 'Olimpia', shortName: 'OLI', countryId: 'country_par', primaryColor: '#ffffff', secondaryColor: '#111111', stadiumName: 'Defensores del Chaco', stadiumCapacity: 42354, reputation: 79, fanTrust: 80, tier: 76, managerName: 'Martin Palermo' },
  { id: 'club_cerro_porteno', name: 'Cerro Porteno', shortName: 'CER', countryId: 'country_par', primaryColor: '#c8102e', secondaryColor: '#0033a0', stadiumName: 'La Nueva Olla', stadiumCapacity: 45000, reputation: 77, fanTrust: 76, tier: 75, managerName: 'Manolo Jimenez' },
  // Equador (2)
  { id: 'club_ldu_quito', name: 'LDU Quito', shortName: 'LDU', countryId: 'country_ecu', primaryColor: '#ffffff', secondaryColor: '#d21034', stadiumName: 'Rodrigo Paz Delgado', stadiumCapacity: 41575, reputation: 80, fanTrust: 79, tier: 78, managerName: 'Pablo Sanchez' },
  { id: 'club_ind_del_valle', name: 'Independiente del Valle', shortName: 'IDV', countryId: 'country_ecu', primaryColor: '#111111', secondaryColor: '#e91e8c', stadiumName: 'Banco Guayaquil', stadiumCapacity: 12000, reputation: 81, fanTrust: 81, tier: 79, managerName: 'Javier Gandolfi' },
];

const ALL_CLUB_DEFS: ReadonlyArray<ClubSeedDef> = [...BRA_CLUB_DEFS, ...SOUTH_AMERICAN_CLUB_DEFS];

const BRA_FIRST_NAMES = [
  'Lucas', 'Gabriel', 'Matheus', 'Rafael', 'Pedro', 'Bruno', 'Gustavo', 'Thiago',
  'Leonardo', 'Felipe', 'Igor', 'Caio', 'Vitor', 'Danilo', 'Rodrigo', 'Eduardo',
];

const BRA_LAST_NAMES = [
  'Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Almeida', 'Ferreira',
  'Ribeiro', 'Carvalho', 'Gomes', 'Martins', 'Rocha', 'Barbosa', 'Mendes', 'Teixeira',
];

const LATAM_FIRST_NAMES = [
  'Santiago', 'Mateo', 'Facundo', 'Lautaro', 'Julian', 'Agustin', 'Franco', 'Joaquin',
  'Nicolas', 'Emiliano', 'Maximiliano', 'Ignacio', 'Sebastian', 'Tomas', 'Rodrigo', 'Diego',
];

const LATAM_LAST_NAMES = [
  'Gomez', 'Rodriguez', 'Fernandez', 'Lopez', 'Martinez', 'Diaz', 'Perez', 'Sanchez',
  'Romero', 'Sosa', 'Torres', 'Alvarez', 'Benitez', 'Acosta', 'Morales', 'Medina',
];

const FOREIGN_NATIONALITIES = [
  'country_arg',
  'country_uru',
  'country_col',
  'country_chi',
  'country_par',
  'country_ecu',
] as const;

function clampAttr(value: number): number {
  return Math.max(1, Math.min(100, Math.round(value)));
}

const manifest: DatabaseManifest = {
  schemaVersion: SCHEMA_VERSION,
  packId: 'default_br',
  packName: 'Brasil & America do Sul Completo',
  author: 'MisterFC',
  countries: [
    { id: 'country_bra', name: 'Brasil', code: 'BRA', continent: 'americaSul' },
    { id: 'country_arg', name: 'Argentina', code: 'ARG', continent: 'americaSul' },
    { id: 'country_uru', name: 'Uruguai', code: 'URU', continent: 'americaSul' },
    { id: 'country_col', name: 'Colombia', code: 'COL', continent: 'americaSul' },
    { id: 'country_chi', name: 'Chile', code: 'CHI', continent: 'americaSul' },
    { id: 'country_par', name: 'Paraguai', code: 'PAR', continent: 'americaSul' },
    { id: 'country_ecu', name: 'Equador', code: 'ECU', continent: 'americaSul' },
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

for (let cIdx = 0; cIdx < ALL_CLUB_DEFS.length; cIdx++) {
  const def = ALL_CLUB_DEFS[cIdx]!;
  const tier = def.tier;
  const isBrazil = def.countryId === 'country_bra';
  const isBraSerieA = isBrazil && cIdx < 20;

  const clubPlayers: Player[] = SQUAD_TEMPLATE.map((slot, pIdx) => {
    const id = `ply_${def.id.replace('club_', '')}_${String(pIdx + 1).padStart(2, '0')}`;
    // Clubes brasileiros da Serie A contam com 2 estrangeiros sul-americanos cada (slots 9 e 13)
    const isBraForeigner = isBraSerieA && (pIdx === 9 || pIdx === 13);
    const nationality = !isBrazil
      ? def.countryId
      : isBraForeigner
        ? FOREIGN_NATIONALITIES[(cIdx + pIdx) % FOREIGN_NATIONALITIES.length]!
        : 'country_bra';

    const useHispanicName = nationality !== 'country_bra';
    const first = useHispanicName
      ? LATAM_FIRST_NAMES[(cIdx + pIdx) % LATAM_FIRST_NAMES.length]!
      : BRA_FIRST_NAMES[(cIdx + pIdx) % BRA_FIRST_NAMES.length]!;
    const last = useHispanicName
      ? LATAM_LAST_NAMES[(cIdx * 3 + pIdx) % LATAM_LAST_NAMES.length]!
      : BRA_LAST_NAMES[(cIdx * 3 + pIdx) % BRA_LAST_NAMES.length]!;

    const ability = clampAttr(tier + slot.abilityOffset);
    const potential = clampAttr(Math.max(ability, ability + (slot.ageOffset < 0 ? 10 : 3)));
    const age = Math.max(17, Math.min(35, 24 + slot.ageOffset));
    const wage = Math.round(15000 + ability * 1800);
    const marketValue = Math.round(ability * ability * 900);
    const trait = TRAIT_POOL[(cIdx + pIdx) % TRAIT_POOL.length]!;

    const common = {
      id,
      name: `${first} ${last}`,
      nationality,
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
    countryId: def.countryId,
    ...(def.stateCode ? { stateCode: def.stateCode } : {}),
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
      ticketPrice: Math.round(40 + Math.max(0, def.reputation - 60) * 1.8),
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
    nationality: def.countryId,
    age: 38 + (cIdx % 18),
    isHuman: false,
    clubId: def.id,
    nationalTeamId: null,
    rankingPoints: Math.round(def.reputation * 2),
    titlesCount: tier >= 82 ? 3 : 1,
    isFormerPlayer: cIdx % 2 === 0,
  });
}

const braSerieAClubIds = BRA_CLUB_DEFS.slice(0, 20).map((c) => c.id);
const braSerieBClubIds = BRA_CLUB_DEFS.slice(20, 30).map((c) => c.id);
const argLeagueClubIds = SOUTH_AMERICAN_CLUB_DEFS.filter((c) => c.countryId === 'country_arg').map((c) => c.id);

const paulistaClubIds = BRA_CLUB_DEFS.filter((c) => c.stateCode === 'SP').map((c) => c.id);
const cariocaClubIds = BRA_CLUB_DEFS.filter((c) => c.stateCode === 'RJ').map((c) => c.id);
const nordesteClubIds = BRA_CLUB_DEFS.filter((c) =>
  c.stateCode === 'BA' || c.stateCode === 'CE' || c.stateCode === 'PE' || c.stateCode === 'AL' || c.stateCode === 'RN',
).map((c) => c.id);
const sulMinasClubIds = BRA_CLUB_DEFS.filter((c) =>
  c.stateCode === 'MG' || c.stateCode === 'RS' || c.stateCode === 'PR',
).map((c) => c.id);

const competitions: CompetitionRule[] = [
  // Estaduais (Semanas 1-8)
  {
    id: 'comp_paulistao',
    name: 'Campeonato Paulista',
    shortName: 'Paulistão',
    countryId: 'country_bra',
    type: 'state',
    stateCode: 'SP',
    minClubsRequired: 6,
    roundRobinTurns: 1,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.2,
    clubIds: paulistaClubIds,
    qualificationZones: [],
    cupStages: [],
  },
  {
    id: 'comp_carioca',
    name: 'Campeonato Carioca',
    shortName: 'Carioca',
    countryId: 'country_bra',
    type: 'state',
    stateCode: 'RJ',
    minClubsRequired: 6,
    roundRobinTurns: 1,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.2,
    clubIds: cariocaClubIds,
    qualificationZones: [],
    cupStages: [],
  },
  // Regionais (Semanas 1-8)
  {
    id: 'comp_copa_nordeste',
    name: 'Copa do Nordeste',
    shortName: 'Lampions',
    countryId: 'country_bra',
    type: 'regional',
    minClubsRequired: 6,
    roundRobinTurns: 1,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.3,
    clubIds: nordesteClubIds,
    qualificationZones: [],
    cupStages: [],
  },
  {
    id: 'comp_copa_sul_minas',
    name: 'Copa Sul-Minas',
    shortName: 'Sul-Minas',
    countryId: 'country_bra',
    type: 'regional',
    minClubsRequired: 6,
    roundRobinTurns: 1,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.3,
    clubIds: sulMinasClubIds,
    qualificationZones: [],
    cupStages: [],
  },
  // Ligas Nacionais (Semanas 10-51)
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
    clubIds: braSerieAClubIds,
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
      relegationTargetCompetitionId: 'comp_brasileirao_b',
    },
    cupStages: [],
  },
  {
    id: 'comp_brasileirao_b',
    name: 'Campeonato Brasileiro Serie B',
    shortName: 'Serie B',
    countryId: 'country_bra',
    type: 'league',
    divisionLevel: 2,
    minClubsRequired: 10,
    roundRobinTurns: 2,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.2,
    clubIds: braSerieBClubIds,
    qualificationZones: [
      {
        fromRank: 1,
        toRank: 4,
        targetCompetitionId: 'comp_brasileirao_a',
        stage: 'group',
        colorCode: 'blue',
      },
    ],
    cupStages: [],
  },
  {
    id: 'comp_liga_argentina',
    name: 'Liga Profesional Argentina',
    shortName: 'Liga ARG',
    countryId: 'country_arg',
    type: 'league',
    divisionLevel: 1,
    minClubsRequired: 6,
    roundRobinTurns: 2,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.5,
    clubIds: argLeagueClubIds,
    qualificationZones: [
      {
        fromRank: 1,
        toRank: 2,
        targetCompetitionId: 'comp_libertadores',
        stage: 'group',
        colorCode: 'blue',
      },
      {
        fromRank: 3,
        toRank: 3,
        targetCompetitionId: 'comp_libertadores',
        stage: 'preliminary',
        colorCode: 'lightBlue',
      },
      {
        fromRank: 4,
        toRank: 6,
        targetCompetitionId: 'comp_sul_americana',
        stage: 'group',
        colorCode: 'yellow',
      },
    ],
    cupStages: [],
  },
  // Copa Nacional
  {
    id: 'comp_copa_brasil',
    name: 'Copa do Brasil',
    shortName: 'Copa BR',
    countryId: 'country_bra',
    type: 'cup',
    minClubsRequired: 16,
    tiebreakers: ['points', 'goalDiff', 'goalsFor'],
    matchWeight: 2,
    clubIds: [...braSerieAClubIds.slice(0, 12), ...braSerieBClubIds.slice(0, 4)],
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
  // Continentais Multinacionais (16 clubes de 7 paises sul-americanos)
  {
    id: 'comp_libertadores',
    name: 'Copa Libertadores da America',
    shortName: 'Libertadores',
    countryId: null,
    type: 'continental',
    minClubsRequired: 16,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 2.5,
    clubIds: [
      'club_flamengo',
      'club_palmeiras',
      'club_botafogo',
      'club_atletico_mg',
      'club_sao_paulo',
      'club_internacional',
      'club_river_plate',
      'club_boca_juniors',
      'club_racing_arg',
      'club_penarol',
      'club_nacional_uru',
      'club_atletico_nacional',
      'club_colo_colo',
      'club_olimpia',
      'club_ldu_quito',
      'club_ind_del_valle',
    ],
    qualificationZones: [],
    cupStages: [
      {
        stageNumber: 1,
        name: 'Oitavas de Final',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: false,
        neutralVenue: false,
        dropDownToCompetitionId: 'comp_sul_americana',
      },
      {
        stageNumber: 2,
        name: 'Quartas de Final',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: false,
        neutralVenue: false,
      },
      {
        stageNumber: 3,
        name: 'Semifinal',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: false,
        neutralVenue: false,
      },
      {
        stageNumber: 4,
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
    minClubsRequired: 16,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.8,
    clubIds: [
      'club_corinthians',
      'club_cruzeiro',
      'club_bahia',
      'club_fortaleza',
      'club_gremio',
      'club_fluminense',
      'club_independiente',
      'club_san_lorenzo',
      'club_estudiantes',
      'club_america_cali',
      'club_u_chile',
      'club_cerro_porteno',
      'club_vasco',
      'club_bragantino',
      'club_athletico_pr',
      'club_santos',
    ],
    qualificationZones: [],
    cupStages: [
      {
        stageNumber: 1,
        name: 'Oitavas de Final',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: false,
        neutralVenue: false,
      },
      {
        stageNumber: 2,
        name: 'Quartas de Final',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: false,
        neutralVenue: false,
      },
      {
        stageNumber: 3,
        name: 'Semifinal',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: false,
        neutralVenue: false,
      },
      {
        stageNumber: 4,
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
  { id: 'riv_for_cea', clubIds: ['club_fortaleza', 'club_ceara'], level: 'historica', name: 'Classico-Rei' },
  { id: 'riv_gua_pon', clubIds: ['club_guarani', 'club_ponte_preta'], level: 'historica', name: 'Derby Campineiro' },
  { id: 'riv_cap_cfc', clubIds: ['club_athletico_pr', 'club_coritiba'], level: 'historica', name: 'Atletiba' },
  { id: 'riv_spo_nau', clubIds: ['club_sport', 'club_nautico'], level: 'historica', name: 'Classico dos Classicos' },
  { id: 'riv_riv_boc', clubIds: ['club_river_plate', 'club_boca_juniors'], level: 'historica', name: 'Superclasico' },
  { id: 'riv_rac_ind', clubIds: ['club_racing_arg', 'club_independiente'], level: 'historica', name: 'Clasico de Avellaneda' },
  { id: 'riv_pen_nac', clubIds: ['club_penarol', 'club_nacional_uru'], level: 'historica', name: 'Superclasico Uruguayo' },
  { id: 'riv_oli_cer', clubIds: ['club_olimpia', 'club_cerro_porteno'], level: 'historica', name: 'Superclasico Paraguayo' },
  { id: 'riv_col_uch', clubIds: ['club_colo_colo', 'club_u_chile'], level: 'historica', name: 'Superclasico Chileno' },
];

mkdirSync(resolve(dataDir, 'escudos'), { recursive: true });
writeFileSync(resolve(dataDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'competitions.json'), JSON.stringify(competitions, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'clubs.json'), JSON.stringify(clubs, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'players.json'), JSON.stringify(players, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'managers.json'), JSON.stringify(managers, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'rivalries.json'), JSON.stringify(rivalries, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'escudos/.gitkeep'), '', 'utf-8');

console.log(
  `Gerados arquivos em ${dataDir}: ${clubs.length} clubes, ${players.length} jogadores, ${competitions.length} competicoes, ${rivalries.length} rivalidades`,
);
