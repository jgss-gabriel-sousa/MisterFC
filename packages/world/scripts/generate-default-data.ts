import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_VERSION } from '@misterfc/engine';
import { DEFAULT_ERA_RULES, calculatePlayerAbility } from '../src/index.js';
import { BRAZIL_REAL_ROSTERS } from './brazil-real-rosters.js';
import type {
  Club,
  ClubRosterEntry,
  CompetitionRule,
  DatabaseManifest,
  Manager,
  Player,
  Rivalry,
  Stadium,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/real-2026');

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
  // Argentina (8)
  { id: 'club_river_plate', name: 'River Plate', shortName: 'RIV', countryId: 'country_arg', primaryColor: '#d50032', secondaryColor: '#ffffff', stadiumName: 'Mas Monumental', stadiumCapacity: 84567, reputation: 87, fanTrust: 82, tier: 83, managerName: 'Marcelo Gallardo' },
  { id: 'club_boca_juniors', name: 'Boca Juniors', shortName: 'BOC', countryId: 'country_arg', primaryColor: '#003da5', secondaryColor: '#f5c400', stadiumName: 'La Bombonera', stadiumCapacity: 54000, reputation: 86, fanTrust: 79, tier: 81, managerName: 'Fernando Gago' },
  { id: 'club_racing_arg', name: 'Racing Club', shortName: 'RAC', countryId: 'country_arg', primaryColor: '#4fa3e3', secondaryColor: '#ffffff', stadiumName: 'El Cilindro', stadiumCapacity: 51000, reputation: 81, fanTrust: 83, tier: 80, managerName: 'Gustavo Costas' },
  { id: 'club_independiente', name: 'Independiente', shortName: 'IND', countryId: 'country_arg', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Libertadores de America', stadiumCapacity: 42069, reputation: 79, fanTrust: 74, tier: 76, managerName: 'Julio Vaccari' },
  { id: 'club_san_lorenzo', name: 'San Lorenzo', shortName: 'SLO', countryId: 'country_arg', primaryColor: '#00205b', secondaryColor: '#c8102e', stadiumName: 'Nuevo Gasometro', stadiumCapacity: 47964, reputation: 77, fanTrust: 71, tier: 75, managerName: 'Miguel Russo' },
  { id: 'club_estudiantes', name: 'Estudiantes LP', shortName: 'EST', countryId: 'country_arg', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Jorge Luis Hirschi', stadiumCapacity: 32530, reputation: 78, fanTrust: 78, tier: 77, managerName: 'Eduardo Dominguez' },
  { id: 'club_velez_sarsfield', name: 'Velez Sarsfield', shortName: 'VEL', countryId: 'country_arg', primaryColor: '#004b93', secondaryColor: '#ffffff', stadiumName: 'Jose Amalfitani', stadiumCapacity: 49540, reputation: 79, fanTrust: 80, tier: 78, managerName: 'Gustavo Quinteros' },
  { id: 'club_talleres', name: 'Talleres', shortName: 'TAL', countryId: 'country_arg', primaryColor: '#00205b', secondaryColor: '#ffffff', stadiumName: 'Mario Alberto Kempes', stadiumCapacity: 57000, reputation: 77, fanTrust: 78, tier: 76, managerName: 'Alexander Medina' },
  // Uruguai (8)
  { id: 'club_penarol', name: 'Penarol', shortName: 'PEN', countryId: 'country_uru', primaryColor: '#f5c400', secondaryColor: '#111111', stadiumName: 'Campeon del Siglo', stadiumCapacity: 40700, reputation: 81, fanTrust: 82, tier: 78, managerName: 'Diego Aguirre' },
  { id: 'club_nacional_uru', name: 'Nacional URU', shortName: 'NAC', countryId: 'country_uru', primaryColor: '#0033a0', secondaryColor: '#c8102e', stadiumName: 'Gran Parque Central', stadiumCapacity: 34000, reputation: 80, fanTrust: 78, tier: 77, managerName: 'Martin Lasarte' },
  { id: 'club_defensor_sporting', name: 'Defensor Sporting', shortName: 'DEF', countryId: 'country_uru', primaryColor: '#5b2d86', secondaryColor: '#ffffff', stadiumName: 'Luis Franzini', stadiumCapacity: 16000, reputation: 72, fanTrust: 75, tier: 71, managerName: 'Alvaro Navarro' },
  { id: 'club_danubio', name: 'Danubio', shortName: 'DAN', countryId: 'country_uru', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Jardines del Hipodromo', stadiumCapacity: 18000, reputation: 71, fanTrust: 74, tier: 70, managerName: 'Alejandro Apud' },
  { id: 'club_liverpool_uru', name: 'Liverpool URU', shortName: 'LIVU', countryId: 'country_uru', primaryColor: '#003da5', secondaryColor: '#111111', stadiumName: 'Belvedere', stadiumCapacity: 8500, reputation: 73, fanTrust: 76, tier: 72, managerName: 'Joaquin Papa' },
  { id: 'club_montevideo_wanderers', name: 'Wanderers URU', shortName: 'WAN', countryId: 'country_uru', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Parque Viera', stadiumCapacity: 15000, reputation: 69, fanTrust: 73, tier: 69, managerName: 'Antonio Pacheco' },
  { id: 'club_boston_river', name: 'Boston River', shortName: 'BOS', countryId: 'country_uru', primaryColor: '#c8102e', secondaryColor: '#007a3d', stadiumName: 'Campeones Olimpicos', stadiumCapacity: 5124, reputation: 69, fanTrust: 75, tier: 69, managerName: 'Jadson Viera' },
  { id: 'club_cerro_largo', name: 'Cerro Largo', shortName: 'CLG', countryId: 'country_uru', primaryColor: '#004b93', secondaryColor: '#ffffff', stadiumName: 'Antonio Ubilla', stadiumCapacity: 9000, reputation: 67, fanTrust: 74, tier: 68, managerName: 'Danielo Nunez' },
  // Paraguai (8)
  { id: 'club_olimpia', name: 'Olimpia', shortName: 'OLI', countryId: 'country_par', primaryColor: '#ffffff', secondaryColor: '#111111', stadiumName: 'Defensores del Chaco', stadiumCapacity: 42354, reputation: 79, fanTrust: 80, tier: 76, managerName: 'Martin Palermo' },
  { id: 'club_cerro_porteno', name: 'Cerro Porteno', shortName: 'CER', countryId: 'country_par', primaryColor: '#c8102e', secondaryColor: '#0033a0', stadiumName: 'La Nueva Olla', stadiumCapacity: 45000, reputation: 77, fanTrust: 76, tier: 75, managerName: 'Manolo Jimenez' },
  { id: 'club_libertad', name: 'Libertad', shortName: 'LIB', countryId: 'country_par', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'La Huerta', stadiumCapacity: 10100, reputation: 77, fanTrust: 77, tier: 75, managerName: 'Sergio Aquino' },
  { id: 'club_guarani_par', name: 'Guarani PAR', shortName: 'GUAP', countryId: 'country_par', primaryColor: '#f5c400', secondaryColor: '#111111', stadiumName: 'Rogelio Livieres', stadiumCapacity: 8000, reputation: 73, fanTrust: 74, tier: 72, managerName: 'Francisco Arce' },
  { id: 'club_nacional_par', name: 'Nacional PAR', shortName: 'NACP', countryId: 'country_par', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Arsenio Erico', stadiumCapacity: 7000, reputation: 71, fanTrust: 73, tier: 70, managerName: 'Victor Bernay' },
  { id: 'club_sportivo_luqueno', name: 'Sportivo Luqueno', shortName: 'LUQ', countryId: 'country_par', primaryColor: '#003da5', secondaryColor: '#f5c400', stadiumName: 'Feliciano Caceres', stadiumCapacity: 26974, reputation: 70, fanTrust: 75, tier: 70, managerName: 'Juan Pablo Pumpido' },
  { id: 'club_sol_de_america', name: 'Sol de America', shortName: 'SOL', countryId: 'country_par', primaryColor: '#0057b8', secondaryColor: '#ffffff', stadiumName: 'Luis Alfonso Giagni', stadiumCapacity: 11000, reputation: 68, fanTrust: 71, tier: 68, managerName: 'Roberto Torres' },
  { id: 'club_sportivo_ameliano', name: 'Sportivo Ameliano', shortName: 'AMEP', countryId: 'country_par', primaryColor: '#ffffff', secondaryColor: '#003da5', stadiumName: 'Jose Tomas Silva', stadiumCapacity: 5000, reputation: 69, fanTrust: 75, tier: 69, managerName: 'Aldo Bobadilla' },
  // Colombia (8)
  { id: 'club_atletico_nacional', name: 'Atletico Nacional', shortName: 'ATN', countryId: 'country_col', primaryColor: '#006837', secondaryColor: '#ffffff', stadiumName: 'Atanasio Girardot', stadiumCapacity: 44826, reputation: 80, fanTrust: 80, tier: 77, managerName: 'Efrain Juarez' },
  { id: 'club_america_cali', name: 'America de Cali', shortName: 'AMC', countryId: 'country_col', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Pascual Guerrero', stadiumCapacity: 37899, reputation: 76, fanTrust: 75, tier: 74, managerName: 'Jorge Da Silva' },
  { id: 'club_millonarios', name: 'Millonarios', shortName: 'MILC', countryId: 'country_col', primaryColor: '#003da5', secondaryColor: '#ffffff', stadiumName: 'El Campin', stadiumCapacity: 36343, reputation: 79, fanTrust: 78, tier: 76, managerName: 'Alberto Gamero' },
  { id: 'club_santa_fe', name: 'Independiente Santa Fe', shortName: 'SFE', countryId: 'country_col', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'El Campin', stadiumCapacity: 36343, reputation: 77, fanTrust: 77, tier: 75, managerName: 'Pablo Peirano' },
  { id: 'club_junior_barranquilla', name: 'Junior Barranquilla', shortName: 'JUN', countryId: 'country_col', primaryColor: '#c8102e', secondaryColor: '#003da5', stadiumName: 'Metropolitano', stadiumCapacity: 46692, reputation: 77, fanTrust: 76, tier: 75, managerName: 'Cesar Farias' },
  { id: 'club_indep_medellin', name: 'Indep Medellin', shortName: 'DIM', countryId: 'country_col', primaryColor: '#c8102e', secondaryColor: '#0033a0', stadiumName: 'Atanasio Girardot', stadiumCapacity: 44826, reputation: 76, fanTrust: 76, tier: 74, managerName: 'Alejandro Restrepo' },
  { id: 'club_deportivo_cali', name: 'Deportivo Cali', shortName: 'CAL', countryId: 'country_col', primaryColor: '#006837', secondaryColor: '#ffffff', stadiumName: 'Palmaseca', stadiumCapacity: 42000, reputation: 74, fanTrust: 71, tier: 72, managerName: 'Sergio Herrera' },
  { id: 'club_deportes_tolima', name: 'Deportes Tolima', shortName: 'TOL', countryId: 'country_col', primaryColor: '#7a1c28', secondaryColor: '#f5c400', stadiumName: 'Manuel Murillo Toro', stadiumCapacity: 28100, reputation: 75, fanTrust: 77, tier: 74, managerName: 'David Gonzalez' },
  // Chile (8)
  { id: 'club_colo_colo', name: 'Colo-Colo', shortName: 'COL', countryId: 'country_chi', primaryColor: '#ffffff', secondaryColor: '#111111', stadiumName: 'Monumental David Arellano', stadiumCapacity: 43667, reputation: 79, fanTrust: 81, tier: 76, managerName: 'Jorge Almiron' },
  { id: 'club_u_chile', name: 'Universidad de Chile', shortName: 'UCH', countryId: 'country_chi', primaryColor: '#003da5', secondaryColor: '#c8102e', stadiumName: 'Estadio Nacional', stadiumCapacity: 48665, reputation: 77, fanTrust: 78, tier: 75, managerName: 'Gustavo Alvarez' },
  { id: 'club_u_catolica_chi', name: 'Universidad Catolica', shortName: 'UCAT', countryId: 'country_chi', primaryColor: '#004b93', secondaryColor: '#ffffff', stadiumName: 'Santa Laura', stadiumCapacity: 19887, reputation: 76, fanTrust: 75, tier: 74, managerName: 'Tiago Nunes' },
  { id: 'club_union_espanola', name: 'Union Espanola', shortName: 'UES', countryId: 'country_chi', primaryColor: '#c8102e', secondaryColor: '#f5c400', stadiumName: 'Santa Laura', stadiumCapacity: 19887, reputation: 72, fanTrust: 74, tier: 71, managerName: 'Jose Luis Sierra' },
  { id: 'club_huachipato', name: 'Huachipato', shortName: 'HUA', countryId: 'country_chi', primaryColor: '#0033a0', secondaryColor: '#111111', stadiumName: 'CAP Acero', stadiumCapacity: 10500, reputation: 72, fanTrust: 74, tier: 71, managerName: 'Igor Oca' },
  { id: 'club_palestino', name: 'Palestino', shortName: 'PALE', countryId: 'country_chi', primaryColor: '#006837', secondaryColor: '#c8102e', stadiumName: 'La Cisterna', stadiumCapacity: 12000, reputation: 73, fanTrust: 76, tier: 72, managerName: 'Lucas Bovaglio' },
  { id: 'club_everton_chi', name: 'Everton CHI', shortName: 'EVEC', countryId: 'country_chi', primaryColor: '#00205b', secondaryColor: '#f5c400', stadiumName: 'Sausalito', stadiumCapacity: 22360, reputation: 71, fanTrust: 73, tier: 70, managerName: 'Esteban Solari' },
  { id: 'club_audax_italiano', name: 'Audax Italiano', shortName: 'AUD', countryId: 'country_chi', primaryColor: '#007a3d', secondaryColor: '#ffffff', stadiumName: 'Bicentenario La Florida', stadiumCapacity: 12000, reputation: 69, fanTrust: 72, tier: 69, managerName: 'Juan Jose Ribera' },
  // Equador (8)
  { id: 'club_ldu_quito', name: 'LDU Quito', shortName: 'LDU', countryId: 'country_ecu', primaryColor: '#ffffff', secondaryColor: '#d21034', stadiumName: 'Rodrigo Paz Delgado', stadiumCapacity: 41575, reputation: 80, fanTrust: 79, tier: 78, managerName: 'Pablo Sanchez' },
  { id: 'club_ind_del_valle', name: 'Independiente del Valle', shortName: 'IDV', countryId: 'country_ecu', primaryColor: '#111111', secondaryColor: '#e91e8c', stadiumName: 'Banco Guayaquil', stadiumCapacity: 12000, reputation: 81, fanTrust: 81, tier: 79, managerName: 'Javier Gandolfi' },
  { id: 'club_barcelona_ecu', name: 'Barcelona SC', shortName: 'BSC', countryId: 'country_ecu', primaryColor: '#f5c400', secondaryColor: '#111111', stadiumName: 'Monumental Banco Pichincha', stadiumCapacity: 59283, reputation: 79, fanTrust: 78, tier: 76, managerName: 'Segundo Castillo' },
  { id: 'club_emelec', name: 'Emelec', shortName: 'EME', countryId: 'country_ecu', primaryColor: '#004b93', secondaryColor: '#ffffff', stadiumName: 'George Capwell', stadiumCapacity: 40020, reputation: 75, fanTrust: 73, tier: 73, managerName: 'Leonel Alvarez' },
  { id: 'club_el_nacional_ecu', name: 'El Nacional ECU', shortName: 'ELN', countryId: 'country_ecu', primaryColor: '#c8102e', secondaryColor: '#003da5', stadiumName: 'Olimpico Atahualpa', stadiumCapacity: 35742, reputation: 73, fanTrust: 75, tier: 72, managerName: 'Marcelo Zuleta' },
  { id: 'club_aucas', name: 'Aucas', shortName: 'AUC', countryId: 'country_ecu', primaryColor: '#f5c400', secondaryColor: '#c8102e', stadiumName: 'Gonzalo Pozo Ripalda', stadiumCapacity: 21689, reputation: 73, fanTrust: 74, tier: 72, managerName: 'Gabriel Pereyra' },
  { id: 'club_u_catolica_ecu', name: 'Universidad Catolica ECU', shortName: 'UCE', countryId: 'country_ecu', primaryColor: '#0057b8', secondaryColor: '#ffffff', stadiumName: 'Olimpico Atahualpa', stadiumCapacity: 35742, reputation: 73, fanTrust: 75, tier: 72, managerName: 'Jorge Celico' },
  { id: 'club_deportivo_cuenca', name: 'Deportivo Cuenca', shortName: 'CUE', countryId: 'country_ecu', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Alejandro Serrano', stadiumCapacity: 18549, reputation: 70, fanTrust: 73, tier: 70, managerName: 'Norberto Araujo' },
];

const EUROPEAN_CLUB_DEFS: ReadonlyArray<ClubSeedDef> = [
  // Inglaterra (8)
  { id: 'club_manchester_city', name: 'Manchester City', shortName: 'MCI', countryId: 'country_eng', primaryColor: '#6cabdd', secondaryColor: '#ffffff', stadiumName: 'Etihad Stadium', stadiumCapacity: 53400, reputation: 93, fanTrust: 86, tier: 89, managerName: 'Pep Guardiola' },
  { id: 'club_arsenal', name: 'Arsenal', shortName: 'ARS', countryId: 'country_eng', primaryColor: '#ef0107', secondaryColor: '#ffffff', stadiumName: 'Emirates Stadium', stadiumCapacity: 60704, reputation: 90, fanTrust: 85, tier: 87, managerName: 'Mikel Arteta' },
  { id: 'club_liverpool', name: 'Liverpool', shortName: 'LIV', countryId: 'country_eng', primaryColor: '#c8102e', secondaryColor: '#ffffff', stadiumName: 'Anfield', stadiumCapacity: 61276, reputation: 91, fanTrust: 87, tier: 88, managerName: 'Arne Slot' },
  { id: 'club_chelsea', name: 'Chelsea', shortName: 'CHE', countryId: 'country_eng', primaryColor: '#034694', secondaryColor: '#ffffff', stadiumName: 'Stamford Bridge', stadiumCapacity: 40343, reputation: 87, fanTrust: 79, tier: 84, managerName: 'Enzo Maresca' },
  { id: 'club_tottenham', name: 'Tottenham Hotspur', shortName: 'TOT', countryId: 'country_eng', primaryColor: '#ffffff', secondaryColor: '#132257', stadiumName: 'Tottenham Stadium', stadiumCapacity: 62850, reputation: 85, fanTrust: 76, tier: 82, managerName: 'Ange Postecoglou' },
  { id: 'club_aston_villa', name: 'Aston Villa', shortName: 'AVL', countryId: 'country_eng', primaryColor: '#670e36', secondaryColor: '#95bfe5', stadiumName: 'Villa Park', stadiumCapacity: 42657, reputation: 83, fanTrust: 82, tier: 81, managerName: 'Unai Emery' },
  { id: 'club_newcastle', name: 'Newcastle United', shortName: 'NEW', countryId: 'country_eng', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'St James Park', stadiumCapacity: 52305, reputation: 83, fanTrust: 81, tier: 81, managerName: 'Eddie Howe' },
  { id: 'club_brighton', name: 'Brighton', shortName: 'BHA', countryId: 'country_eng', primaryColor: '#0057b8', secondaryColor: '#ffffff', stadiumName: 'Amex Stadium', stadiumCapacity: 31876, reputation: 79, fanTrust: 80, tier: 79, managerName: 'Fabian Hurzeler' },
  // Espanha (8)
  { id: 'club_real_madrid', name: 'Real Madrid', shortName: 'RMA', countryId: 'country_esp', primaryColor: '#ffffff', secondaryColor: '#febe10', stadiumName: 'Santiago Bernabeu', stadiumCapacity: 81044, reputation: 95, fanTrust: 88, tier: 90, managerName: 'Carlo Ancelotti' },
  { id: 'club_barcelona', name: 'Barcelona', shortName: 'BAR', countryId: 'country_esp', primaryColor: '#a50044', secondaryColor: '#004d98', stadiumName: 'Camp Nou', stadiumCapacity: 99354, reputation: 93, fanTrust: 86, tier: 88, managerName: 'Hansi Flick' },
  { id: 'club_atletico_madrid', name: 'Atletico de Madrid', shortName: 'ATM', countryId: 'country_esp', primaryColor: '#cb3524', secondaryColor: '#ffffff', stadiumName: 'Metropolitano', stadiumCapacity: 70460, reputation: 88, fanTrust: 83, tier: 85, managerName: 'Diego Simeone' },
  { id: 'club_athletic_bilbao', name: 'Athletic Bilbao', shortName: 'ATH', countryId: 'country_esp', primaryColor: '#ee2523', secondaryColor: '#ffffff', stadiumName: 'San Mames', stadiumCapacity: 53289, reputation: 82, fanTrust: 84, tier: 81, managerName: 'Ernesto Valverde' },
  { id: 'club_real_sociedad', name: 'Real Sociedad', shortName: 'RSO', countryId: 'country_esp', primaryColor: '#0067b1', secondaryColor: '#ffffff', stadiumName: 'Reale Arena', stadiumCapacity: 39313, reputation: 81, fanTrust: 79, tier: 80, managerName: 'Imanol Alguacil' },
  { id: 'club_villarreal', name: 'Villarreal', shortName: 'VIL', countryId: 'country_esp', primaryColor: '#ffe667', secondaryColor: '#005187', stadiumName: 'La Ceramica', stadiumCapacity: 23008, reputation: 81, fanTrust: 78, tier: 80, managerName: 'Marcelino Garcia' },
  { id: 'club_real_betis', name: 'Real Betis', shortName: 'BET', countryId: 'country_esp', primaryColor: '#00954c', secondaryColor: '#ffffff', stadiumName: 'Benito Villamarin', stadiumCapacity: 60721, reputation: 80, fanTrust: 81, tier: 79, managerName: 'Manuel Pellegrini' },
  { id: 'club_sevilla', name: 'Sevilla', shortName: 'SEV', countryId: 'country_esp', primaryColor: '#d4001a', secondaryColor: '#ffffff', stadiumName: 'Ramon Sanchez-Pizjuan', stadiumCapacity: 43883, reputation: 82, fanTrust: 74, tier: 79, managerName: 'Garcia Pimienta' },
  // Italia (8)
  { id: 'club_inter_milan', name: 'Inter de Milao', shortName: 'INTM', countryId: 'country_ita', primaryColor: '#010e80', secondaryColor: '#111111', stadiumName: 'Giuseppe Meazza', stadiumCapacity: 75817, reputation: 90, fanTrust: 86, tier: 87, managerName: 'Simone Inzaghi' },
  { id: 'club_ac_milan', name: 'AC Milan', shortName: 'MIL', countryId: 'country_ita', primaryColor: '#fb090b', secondaryColor: '#111111', stadiumName: 'San Siro', stadiumCapacity: 75817, reputation: 87, fanTrust: 80, tier: 84, managerName: 'Paulo Fonseca' },
  { id: 'club_juventus', name: 'Juventus', shortName: 'JUVT', countryId: 'country_ita', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Allianz Stadium', stadiumCapacity: 41507, reputation: 88, fanTrust: 81, tier: 84, managerName: 'Thiago Motta' },
  { id: 'club_napoli', name: 'Napoli', shortName: 'NAP', countryId: 'country_ita', primaryColor: '#12a0d7', secondaryColor: '#ffffff', stadiumName: 'Diego Maradona', stadiumCapacity: 54726, reputation: 85, fanTrust: 84, tier: 83, managerName: 'Antonio Conte' },
  { id: 'club_atalanta', name: 'Atalanta', shortName: 'ATA', countryId: 'country_ita', primaryColor: '#1e71b8', secondaryColor: '#111111', stadiumName: 'Gewiss Stadium', stadiumCapacity: 24950, reputation: 84, fanTrust: 85, tier: 83, managerName: 'Gian Piero Gasperini' },
  { id: 'club_as_roma', name: 'AS Roma', shortName: 'ROM', countryId: 'country_ita', primaryColor: '#8e1f2f', secondaryColor: '#f0bc42', stadiumName: 'Olimpico', stadiumCapacity: 70634, reputation: 83, fanTrust: 78, tier: 81, managerName: 'Claudio Ranieri' },
  { id: 'club_lazio', name: 'Lazio', shortName: 'LAZ', countryId: 'country_ita', primaryColor: '#87d8f7', secondaryColor: '#ffffff', stadiumName: 'Olimpico', stadiumCapacity: 70634, reputation: 82, fanTrust: 79, tier: 80, managerName: 'Marco Baroni' },
  { id: 'club_fiorentina', name: 'Fiorentina', shortName: 'FIO', countryId: 'country_ita', primaryColor: '#482e92', secondaryColor: '#ffffff', stadiumName: 'Artemio Franchi', stadiumCapacity: 43147, reputation: 80, fanTrust: 80, tier: 79, managerName: 'Raffaele Palladino' },
  // Alemanha (8)
  { id: 'club_bayern_munich', name: 'Bayern de Munique', shortName: 'BAY', countryId: 'country_ger', primaryColor: '#dc052d', secondaryColor: '#ffffff', stadiumName: 'Allianz Arena', stadiumCapacity: 75024, reputation: 93, fanTrust: 86, tier: 89, managerName: 'Vincent Kompany' },
  { id: 'club_borussia_dortmund', name: 'Borussia Dortmund', shortName: 'BVB', countryId: 'country_ger', primaryColor: '#fde100', secondaryColor: '#111111', stadiumName: 'Signal Iduna Park', stadiumCapacity: 81365, reputation: 87, fanTrust: 83, tier: 84, managerName: 'Nuri Sahin' },
  { id: 'club_bayer_leverkusen', name: 'Bayer Leverkusen', shortName: 'LEV', countryId: 'country_ger', primaryColor: '#e32221', secondaryColor: '#111111', stadiumName: 'BayArena', stadiumCapacity: 30210, reputation: 87, fanTrust: 87, tier: 85, managerName: 'Xabi Alonso' },
  { id: 'club_rb_leipzig', name: 'RB Leipzig', shortName: 'RBL', countryId: 'country_ger', primaryColor: '#dd0741', secondaryColor: '#ffffff', stadiumName: 'Red Bull Arena', stadiumCapacity: 47069, reputation: 84, fanTrust: 79, tier: 82, managerName: 'Marco Rose' },
  { id: 'club_monchengladbach', name: 'B Monchengladbach', shortName: 'BMG', countryId: 'country_ger', primaryColor: '#111111', secondaryColor: '#ffffff', stadiumName: 'Borussia-Park', stadiumCapacity: 54042, reputation: 79, fanTrust: 76, tier: 78, managerName: 'Gerardo Seoane' },
  { id: 'club_freiburg', name: 'SC Freiburg', shortName: 'SCF', countryId: 'country_ger', primaryColor: '#cc0000', secondaryColor: '#ffffff', stadiumName: 'Europa-Park Stadion', stadiumCapacity: 34700, reputation: 78, fanTrust: 81, tier: 78, managerName: 'Julian Schuster' },
  { id: 'club_wolfsburg', name: 'VfL Wolfsburg', shortName: 'WOB', countryId: 'country_ger', primaryColor: '#65b32e', secondaryColor: '#ffffff', stadiumName: 'Volkswagen Arena', stadiumCapacity: 28917, reputation: 78, fanTrust: 75, tier: 78, managerName: 'Ralph Hasenhuttl' },
  { id: 'club_werder_bremen', name: 'Werder Bremen', shortName: 'SVW', countryId: 'country_ger', primaryColor: '#1d9053', secondaryColor: '#ffffff', stadiumName: 'Weserstadion', stadiumCapacity: 42100, reputation: 78, fanTrust: 79, tier: 77, managerName: 'Ole Werner' },
  // Franca (8)
  { id: 'club_psg', name: 'Paris Saint-Germain', shortName: 'PSG', countryId: 'country_fra', primaryColor: '#004170', secondaryColor: '#da291c', stadiumName: 'Parc des Princes', stadiumCapacity: 47929, reputation: 91, fanTrust: 83, tier: 87, managerName: 'Luis Enrique' },
  { id: 'club_marseille', name: 'Olympique Marseille', shortName: 'OM', countryId: 'country_fra', primaryColor: '#009fe3', secondaryColor: '#ffffff', stadiumName: 'Orange Velodrome', stadiumCapacity: 67394, reputation: 84, fanTrust: 81, tier: 82, managerName: 'Roberto De Zerbi' },
  { id: 'club_monaco', name: 'AS Monaco', shortName: 'MON', countryId: 'country_fra', primaryColor: '#e51937', secondaryColor: '#ffffff', stadiumName: 'Stade Louis II', stadiumCapacity: 18523, reputation: 83, fanTrust: 82, tier: 82, managerName: 'Adi Hutter' },
  { id: 'club_lyon', name: 'Olympique Lyonnais', shortName: 'OL', countryId: 'country_fra', primaryColor: '#004696', secondaryColor: '#da291c', stadiumName: 'Groupama Stadium', stadiumCapacity: 59186, reputation: 82, fanTrust: 78, tier: 81, managerName: 'Pierre Sage' },
  { id: 'club_lille', name: 'Lille LOSC', shortName: 'LIL', countryId: 'country_fra', primaryColor: '#e01e13', secondaryColor: '#1b2442', stadiumName: 'Pierre-Mauroy', stadiumCapacity: 50186, reputation: 82, fanTrust: 81, tier: 81, managerName: 'Bruno Genesio' },
  { id: 'club_nice', name: 'OGC Nice', shortName: 'NIC', countryId: 'country_fra', primaryColor: '#cc0000', secondaryColor: '#111111', stadiumName: 'Allianz Riviera', stadiumCapacity: 36178, reputation: 79, fanTrust: 78, tier: 79, managerName: 'Franck Haise' },
  { id: 'club_lens', name: 'RC Lens', shortName: 'RCL', countryId: 'country_fra', primaryColor: '#f5c400', secondaryColor: '#c8102e', stadiumName: 'Bollaert-Delelis', stadiumCapacity: 38223, reputation: 79, fanTrust: 82, tier: 79, managerName: 'Will Still' },
  { id: 'club_rennes', name: 'Stade Rennais', shortName: 'REN', countryId: 'country_fra', primaryColor: '#c8102e', secondaryColor: '#111111', stadiumName: 'Roazhon Park', stadiumCapacity: 29778, reputation: 79, fanTrust: 77, tier: 78, managerName: 'Jorge Sampaoli' },
];

const ALL_CLUB_DEFS: ReadonlyArray<ClubSeedDef> = [
  ...BRA_CLUB_DEFS,
  ...SOUTH_AMERICAN_CLUB_DEFS,
  ...EUROPEAN_CLUB_DEFS,
];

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

const EUROPEAN_NATIONALITIES = [
  'country_eng',
  'country_esp',
  'country_ita',
  'country_ger',
  'country_fra',
] as const;

const NAME_POOLS: Record<string, { first: ReadonlyArray<string>; last: ReadonlyArray<string> }> = {
  country_bra: { first: BRA_FIRST_NAMES, last: BRA_LAST_NAMES },
  country_eng: {
    first: ['Harry', 'Jude', 'Bukayo', 'Phil', 'Declan', 'Cole', 'Jack', 'Trent', 'Mason', 'Marcus', 'Callum', 'Ollie', 'Luke', 'Reece', 'Jordan', 'Lewis'],
    last: ['Kane', 'Bellingham', 'Walker', 'Stones', 'Rice', 'Foden', 'Palmer', 'Bowen', 'Watkins', 'Grealish', 'Trippier', 'Ward', 'Clarke', 'Taylor', 'Bennett', 'Hughes'],
  },
  country_esp: {
    first: ['Rodri', 'Pedri', 'Gavi', 'Lamine', 'Alvaro', 'Dani', 'Mikel', 'Ferran', 'Nico', 'Marc', 'Iago', 'Pablo', 'Carlos', 'Unai', 'Sergio', 'Aleix'],
    last: ['Hernandez', 'Morata', 'Olmo', 'Merino', 'Oyarzabal', 'Torres', 'Williams', 'Ruiz', 'Simon', 'Laporte', 'Navas', 'Grimaldo', 'Cubarsi', 'Baena', 'Soler', 'Gaya'],
  },
  country_ita: {
    first: ['Nicolo', 'Federico', 'Alessandro', 'Gianluigi', 'Lorenzo', 'Matteo', 'Davide', 'Andrea', 'Giacomo', 'Marco', 'Riccardo', 'Samuele', 'Francesco', 'Luca', 'Stefano', 'Pietro'],
    last: ['Barella', 'Bastoni', 'Chiesa', 'Donnarumma', 'Pellegrini', 'Dimarco', 'Frattesi', 'Raspadori', 'Scamacca', 'Calafiori', 'Tonali', 'Ricci', 'Bellanova', 'Locatelli', 'Acerbi', 'Mancini'],
  },
  country_ger: {
    first: ['Jamal', 'Florian', 'Joshua', 'Kai', 'Ilkay', 'Antonio', 'Leroy', 'Serge', 'Leon', 'Nico', 'Julian', 'Robert', 'Jonathan', 'David', 'Pascal', 'Maximilian'],
    last: ['Musiala', 'Wirtz', 'Kimmich', 'Havertz', 'Gundogan', 'Rudiger', 'Sane', 'Gnabry', 'Goretzka', 'Schlotterbeck', 'Brandt', 'Andrich', 'Tah', 'Raum', 'Gross', 'Beier'],
  },
  country_fra: {
    first: ['Kylian', 'Antoine', 'Ousmane', 'Aurelien', 'Eduardo', 'William', 'Jules', 'Theo', 'Olivier', 'Marcus', 'Randal', 'Bradley', 'Adrien', 'Ibrahima', 'Benjamin', 'Lucas'],
    last: ['Mbappe', 'Griezmann', 'Dembele', 'Tchouameni', 'Camavinga', 'Saliba', 'Kounde', 'Hernandez', 'Giroud', 'Thuram', 'Barcola', 'Rabiot', 'Konate', 'Pavard', 'Maignan', 'Fofana'],
  },
};

function clampAttr(value: number): number {
  return Math.max(1, Math.min(100, Math.round(value)));
}

const manifest: DatabaseManifest = {
  schemaVersion: SCHEMA_VERSION,
  packId: 'real_2026',
  packName: 'Mundo Real 2026',
  author: 'MisterFC',
  description: 'Database externa com 118 clubes reais, elencos reais 2026 e escudos PNG.',
  startYear: 2026,
  isOfficialBase: false,
  badgeFormat: 'png',
  eraRules: DEFAULT_ERA_RULES,
  countries: [
    // America do Sul (10 - CONMEBOL)
    { id: 'country_bra', name: 'Brasil', code: 'BRA', continent: 'americaSul' },
    { id: 'country_arg', name: 'Argentina', code: 'ARG', continent: 'americaSul' },
    { id: 'country_uru', name: 'Uruguai', code: 'URU', continent: 'americaSul' },
    { id: 'country_par', name: 'Paraguai', code: 'PAR', continent: 'americaSul' },
    { id: 'country_col', name: 'Colombia', code: 'COL', continent: 'americaSul' },
    { id: 'country_chi', name: 'Chile', code: 'CHI', continent: 'americaSul' },
    { id: 'country_ecu', name: 'Equador', code: 'ECU', continent: 'americaSul' },
    // Europa (20 - UEFA)
    { id: 'country_eng', name: 'Inglaterra', code: 'ENG', continent: 'europa' },
    { id: 'country_esp', name: 'Espanha', code: 'ESP', continent: 'europa' },
    { id: 'country_ita', name: 'Italia', code: 'ITA', continent: 'europa' },
    { id: 'country_ger', name: 'Alemanha', code: 'GER', continent: 'europa' },
    { id: 'country_fra', name: 'Franca', code: 'FRA', continent: 'europa' },
    // Restante America do Sul (CONMEBOL)
    { id: 'country_per', name: 'Peru', code: 'PER', continent: 'americaSul' },
    { id: 'country_ven', name: 'Venezuela', code: 'VEN', continent: 'americaSul' },
    { id: 'country_bol', name: 'Bolivia', code: 'BOL', continent: 'americaSul' },
    // Restante Europa (UEFA)
    { id: 'country_por', name: 'Portugal', code: 'POR', continent: 'europa' },
    { id: 'country_ned', name: 'Paises Baixos', code: 'NED', continent: 'europa' },
    { id: 'country_bel', name: 'Belgica', code: 'BEL', continent: 'europa' },
    { id: 'country_cro', name: 'Croacia', code: 'CRO', continent: 'europa' },
    { id: 'country_den', name: 'Dinamarca', code: 'DEN', continent: 'europa' },
    { id: 'country_sui', name: 'Suica', code: 'SUI', continent: 'europa' },
    { id: 'country_aut', name: 'Austria', code: 'AUT', continent: 'europa' },
    { id: 'country_pol', name: 'Polonia', code: 'POL', continent: 'europa' },
    { id: 'country_swe', name: 'Suecia', code: 'SWE', continent: 'europa' },
    { id: 'country_nor', name: 'Noruega', code: 'NOR', continent: 'europa' },
    { id: 'country_srb', name: 'Servia', code: 'SRB', continent: 'europa' },
    { id: 'country_ukr', name: 'Ucrania', code: 'UKR', continent: 'europa' },
    { id: 'country_tur', name: 'Turquia', code: 'TUR', continent: 'europa' },
    { id: 'country_sco', name: 'Escocia', code: 'SCO', continent: 'europa' },
    { id: 'country_cze', name: 'Tchequia', code: 'CZE', continent: 'europa' },
    // America do Norte e Central (5 - CONCACAF)
    { id: 'country_mex', name: 'Mexico', code: 'MEX', continent: 'americaNorte' },
    { id: 'country_usa', name: 'Estados Unidos', code: 'USA', continent: 'americaNorte' },
    { id: 'country_can', name: 'Canada', code: 'CAN', continent: 'americaNorte' },
    { id: 'country_crc', name: 'Costa Rica', code: 'CRC', continent: 'americaNorte' },
    { id: 'country_jam', name: 'Jamaica', code: 'JAM', continent: 'americaNorte' },
    // Africa (8 - CAF)
    { id: 'country_mar', name: 'Marrocos', code: 'MAR', continent: 'africa' },
    { id: 'country_sen', name: 'Senegal', code: 'SEN', continent: 'africa' },
    { id: 'country_nga', name: 'Nigeria', code: 'NGA', continent: 'africa' },
    { id: 'country_civ', name: 'Costa do Marfim', code: 'CIV', continent: 'africa' },
    { id: 'country_cmr', name: 'Camaroes', code: 'CMR', continent: 'africa' },
    { id: 'country_egy', name: 'Egito', code: 'EGY', continent: 'africa' },
    { id: 'country_gha', name: 'Gana', code: 'GHA', continent: 'africa' },
    { id: 'country_ang', name: 'Angola', code: 'ANG', continent: 'africa' },
    // Asia (5 - AFC)
    { id: 'country_jpn', name: 'Japao', code: 'JPN', continent: 'asia' },
    { id: 'country_kor', name: 'Coreia do Sul', code: 'KOR', continent: 'asia' },
    { id: 'country_aus', name: 'Australia', code: 'AUS', continent: 'asia' },
    { id: 'country_irn', name: 'Ira', code: 'IRN', continent: 'asia' },
    { id: 'country_ksa', name: 'Arabia Saudita', code: 'KSA', continent: 'asia' },
    // Oceania (1 - OFC)
    { id: 'country_nzl', name: 'Nova Zelandia', code: 'NZL', continent: 'oceania' },
  ],
};

const clubs: Club[] = [];
const stadiums: Stadium[] = [];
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

const STARTER_SLOT_INDICES = new Set([0, 2, 3, 4, 5, 7, 8, 9, 12, 13, 14]);
const KEY_PLAYER_PRIORITY_SLOTS = [13, 9, 0, 3, 12] as const;

function getKeyPlayerSlotSet(reputation: number): Set<number> {
  const count =
    reputation >= 88
      ? 5
      : reputation >= 84
        ? 4
        : reputation >= 80
          ? 3
          : reputation >= 74
            ? 1
            : 0;
  return new Set(KEY_PLAYER_PRIORITY_SLOTS.slice(0, count));
}

for (let cIdx = 0; cIdx < ALL_CLUB_DEFS.length; cIdx++) {
  const def = ALL_CLUB_DEFS[cIdx]!;
  const tier = def.tier;
  const isBrazil = def.countryId === 'country_bra';
  const isBraSerieA = isBrazil && cIdx < 20;
  const isEuropean = EUROPEAN_NATIONALITIES.includes(
    def.countryId as (typeof EUROPEAN_NATIONALITIES)[number],
  );
  const keySlots = getKeyPlayerSlotSet(def.reputation);
  const realRoster = BRAZIL_REAL_ROSTERS[def.id];
  if (realRoster && realRoster.length !== SQUAD_TEMPLATE.length) {
    throw new Error(
      `Elenco real invalido para ${def.id}: esperado ${SQUAD_TEMPLATE.length} jogadores, recebido ${realRoster.length}.`,
    );
  }

  const clubRoster: ClubRosterEntry[] = [];
  const clubKeyPlayers: Player[] = [];
  let estimatedPayroll = 0;

  SQUAD_TEMPLATE.forEach((slot, pIdx) => {
    const id = `ply_${def.id.replace('club_', '')}_${String(pIdx + 1).padStart(2, '0')}`;
    const realDef = realRoster?.[pIdx];

    let position = slot.position;
    let isStarter = STARTER_SLOT_INDICES.has(pIdx);
    let isKeyPlayer = keySlots.has(pIdx);
    let nationality: string;
    let fullName: string;
    let ability: number;
    let age: number;
    let trait: (typeof TRAIT_POOL)[number];

    if (realDef) {
      position = realDef.position;
      isStarter = realDef.isStarter;
      isKeyPlayer = Boolean(realDef.isKeyPlayer);
      nationality = realDef.nationality ?? def.countryId;
      fullName = realDef.name;
      ability = clampAttr(tier + (realDef.abilityOffset ?? slot.abilityOffset));
      age = realDef.age ?? Math.max(17, Math.min(35, 24 + slot.ageOffset));
      trait = realDef.trait ?? TRAIT_POOL[(cIdx + pIdx) % TRAIT_POOL.length]!;
    } else {
      // Clubes brasileiros da Serie A contam com 2 estrangeiros sul-americanos e grandes europeus com 2 internacionais
      const isBraForeigner = isBraSerieA && (pIdx === 9 || pIdx === 13);
      const isEuroForeigner = isEuropean && (pIdx === 10 || pIdx === 14);
      nationality = isEuroForeigner
        ? FOREIGN_NATIONALITIES[(cIdx + pIdx) % FOREIGN_NATIONALITIES.length]!
        : !isBrazil
          ? def.countryId
          : isBraForeigner
            ? FOREIGN_NATIONALITIES[(cIdx + pIdx) % FOREIGN_NATIONALITIES.length]!
            : 'country_bra';

      const pool = NAME_POOLS[nationality] ?? { first: LATAM_FIRST_NAMES, last: LATAM_LAST_NAMES };
      const first = pool.first[(cIdx + pIdx) % pool.first.length]!;
      const last = pool.last[(cIdx * 3 + pIdx) % pool.last.length]!;
      fullName = `${first} ${last}`;
      ability = clampAttr(tier + slot.abilityOffset);
      age = Math.max(17, Math.min(35, 24 + slot.ageOffset));
      trait = TRAIT_POOL[(cIdx + pIdx) % TRAIT_POOL.length]!;
    }

    const wage = Math.round((12000 + ability * 1650) * (isStarter ? 1.15 : 0.85));
    estimatedPayroll += wage;

    const rosterEntry: ClubRosterEntry = {
      name: fullName,
      position,
      isStarter,
      ...(isKeyPlayer ? { playerId: id } : {}),
      ...(nationality !== def.countryId ? { nationality } : {}),
      ...(realDef?.age !== undefined ? { age: Math.min(42, Math.max(16, realDef.age)) } : {}),
    };
    clubRoster.push(rosterEntry);

    if (!isKeyPlayer) {
      return;
    }

    const marketValue = Math.round(ability * ability * 900);

    const common = {
      id,
      name: fullName,
      nationality,
      age,
      clubId: def.id,
      position,
      secondaryPositions: [],
      preferredFoot: slot.side === 'esquerdo' ? ('esquerdo' as const) : ('direito' as const),
      preferredSide: slot.side,
      traits: [trait],
      currentAbility: ability,
      hiddenPotential: clampAttr(Math.max(ability, ability + (slot.ageOffset < 0 ? 10 : 3))),
      marketValue,
      moral: 78,
      energy: 100,
      status: 'disponivel' as const,
      injuryDaysRemaining: 0,
      suspensionGamesRemaining: 0,
      isYouth: false,
      isStarter,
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

    let createdPlayer: Player;
    if (position === 'GOL') {
      createdPlayer = {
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
    } else {
      const isDef = position === 'ZAG' || position === 'LAT';
      const isMid = position === 'MEI';
      const isAtk = position === 'ATA';

      createdPlayer = {
        ...common,
        isGoalkeeper: false as const,
        attributes: {
          finalizacao: clampAttr(ability + (isAtk ? 5 : isMid ? -4 : -18)),
          passe: clampAttr(ability + (isMid ? 5 : isDef ? -2 : -3)),
          drible: clampAttr(ability + (isAtk ? 3 : isMid ? 2 : -10)),
          defesa: clampAttr(ability + (isDef ? 6 : isMid ? -2 : -22)),
          velocidade: clampAttr(ability + (position === 'LAT' || isAtk ? 4 : -4)),
          fisico: clampAttr(ability + (isDef ? 4 : 0)),
          visaoJogo: clampAttr(ability + (isMid ? 5 : -3)),
        },
      };
    }

    createdPlayer.currentAbility = calculatePlayerAbility(createdPlayer);
    createdPlayer.hiddenPotential = clampAttr(
      Math.max(createdPlayer.currentAbility, createdPlayer.hiddenPotential),
    );
    createdPlayer.marketValue = Math.round(
      createdPlayer.currentAbility * createdPlayer.currentAbility * 900,
    );
    createdPlayer.contract.releaseClause = createdPlayer.marketValue * 2;
    clubKeyPlayers.push(createdPlayer);
  });

  players.push(...clubKeyPlayers);

  const payroll = Math.round(estimatedPayroll);
  const annualSponsorshipTotal = Math.round(def.reputation * 350000);
  const stadiumId = `stad_${def.id}`;
  stadiums.push({
    id: stadiumId,
    name: def.stadiumName,
    countryId: def.countryId,
    city: def.stateCode ?? def.countryId.replace('country_', '').toUpperCase(),
    capacity: def.stadiumCapacity,
    pitchCondition: tier >= 80 ? 'excelente' : 'muitoBom',
    structureQuality: (tier >= 82 ? 4 : 3) * 20,
    hasRoof: tier >= 82,
    ownership: 'proprio',
    ownerClubId: def.id,
    namingRights: null,
    stadiumSponsor: null,
    activeWork: null,
  });

  clubs.push({
    id: def.id,
    name: def.name,
    shortName: def.shortName,
    countryId: def.countryId,
    ...(def.stateCode ? { stateCode: def.stateCode } : {}),
    primaryColor: def.primaryColor,
    secondaryColor: def.secondaryColor,
    badgeFile: `${def.id}.png`,
    stadiumId,
    stadiumUsage: {
      leaseModel: 'fixoMensal',
      leaseValue: 0,
      ticketShare: 1,
      startYear: 2026,
      endYear: 2125,
      isLongConcession: false,
      namingRightsShare: 1,
    },
    reputation: def.reputation,
    fanTrust: def.fanTrust,
    finances: {
      balance: Math.round(tier * 250000),
      monthlyPayroll: payroll,
      ticketPrice: Math.round(40 + Math.max(0, def.reputation - 60) * 1.8),
    },
    sponsorships: [
      {
        id: `spon_${def.id}_master`,
        slot: 'master',
        sponsorName: 'Banco Horizonte',
        annualValue: Math.round(annualSponsorshipTotal * 0.48),
        bonuses: {
          leagueTitle: Math.round(annualSponsorshipTotal * 0.06),
          continentalSpot: Math.round(annualSponsorshipTotal * 0.03),
          cupTitle: Math.round(annualSponsorshipTotal * 0.04),
        },
        startYear: 2025,
        endYear: 2027,
        terminationPenalty: Math.round(annualSponsorshipTotal * 0.12),
      },
    ],
    delegation: {
      financas: false,
      estadio: false,
      patrocinios: false,
      directorId: null,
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
    roster: clubRoster,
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
    careerHistory: [],
    matchesAtCurrentClub: 0,
    unemployedWeeks: 0,
    boardWarningActive: false,
  });
}

const braSerieAClubIds = BRA_CLUB_DEFS.slice(0, 20).map((c) => c.id);
const braSerieBClubIds = BRA_CLUB_DEFS.slice(20, 30).map((c) => c.id);
const clubsByCountry = (countryId: string): string[] =>
  ALL_CLUB_DEFS.filter((c) => c.countryId === countryId).map((c) => c.id);

const argLeagueClubIds = clubsByCountry('country_arg');
const uruLeagueClubIds = clubsByCountry('country_uru');
const parLeagueClubIds = clubsByCountry('country_par');
const colLeagueClubIds = clubsByCountry('country_col');
const chiLeagueClubIds = clubsByCountry('country_chi');
const ecuLeagueClubIds = clubsByCountry('country_ecu');

const engLeagueClubIds = clubsByCountry('country_eng');
const espLeagueClubIds = clubsByCountry('country_esp');
const itaLeagueClubIds = clubsByCountry('country_ita');
const gerLeagueClubIds = clubsByCountry('country_ger');
const fraLeagueClubIds = clubsByCountry('country_fra');

const SA_LEAGUE_CONFIGS = [
  { id: 'comp_liga_argentina', name: 'Liga Profesional Argentina', shortName: 'Liga ARG', countryId: 'country_arg', clubIds: argLeagueClubIds },
  { id: 'comp_liga_uruguai', name: 'Campeonato Uruguayo', shortName: 'Liga URU', countryId: 'country_uru', clubIds: uruLeagueClubIds },
  { id: 'comp_liga_paraguai', name: 'Primera Division Paraguaya', shortName: 'Liga PAR', countryId: 'country_par', clubIds: parLeagueClubIds },
  { id: 'comp_liga_colombia', name: 'Categoria Primera A', shortName: 'Liga COL', countryId: 'country_col', clubIds: colLeagueClubIds },
  { id: 'comp_liga_chile', name: 'Campeonato Chileno', shortName: 'Liga CHI', countryId: 'country_chi', clubIds: chiLeagueClubIds },
  { id: 'comp_liga_equador', name: 'LigaPro Ecuador', shortName: 'Liga ECU', countryId: 'country_ecu', clubIds: ecuLeagueClubIds },
] as const;

const EU_LEAGUE_CONFIGS = [
  { id: 'comp_premier_league', name: 'Premier League', shortName: 'EPL', countryId: 'country_eng', clubIds: engLeagueClubIds, cupId: 'comp_fa_cup', cupName: 'FA Cup', cupShort: 'FAC' },
  { id: 'comp_la_liga', name: 'La Liga', shortName: 'LAL', countryId: 'country_esp', clubIds: espLeagueClubIds, cupId: 'comp_copa_del_rey', cupName: 'Copa del Rey', cupShort: 'CDR' },
  { id: 'comp_serie_a_ita', name: 'Serie A Italiana', shortName: 'ITA', countryId: 'country_ita', clubIds: itaLeagueClubIds, cupId: 'comp_coppa_italia', cupName: 'Coppa Italia', cupShort: 'COI' },
  { id: 'comp_bundesliga', name: 'Bundesliga', shortName: 'BUN', countryId: 'country_ger', clubIds: gerLeagueClubIds, cupId: 'comp_dfb_pokal', cupName: 'DFB-Pokal', cupShort: 'DFB' },
  { id: 'comp_ligue_1', name: 'Ligue 1', shortName: 'L1', countryId: 'country_fra', clubIds: fraLeagueClubIds, cupId: 'comp_coupe_de_france', cupName: 'Coupe de France', cupShort: 'CDF' },
] as const;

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
    stages: [],
  usePromedioRelegation: false,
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
    stages: [],
  usePromedioRelegation: false,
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
    stages: [],
  usePromedioRelegation: false,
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
    stages: [],
  usePromedioRelegation: false,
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
    stages: [],
  usePromedioRelegation: false,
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
    stages: [],
  usePromedioRelegation: false,
  cupStages: [],
  },
  ...SA_LEAGUE_CONFIGS.map((lg): CompetitionRule => ({
    id: lg.id,
    name: lg.name,
    shortName: lg.shortName,
    countryId: lg.countryId,
    type: 'league',
    divisionLevel: 1,
    minClubsRequired: 8,
    roundRobinTurns: 2,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.5,
    clubIds: lg.clubIds,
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
        toRank: 5,
        targetCompetitionId: 'comp_sul_americana',
        stage: 'group',
        colorCode: 'yellow',
      },
    ],
    stages: [],
  usePromedioRelegation: false,
  cupStages: [],
  })),
  ...EU_LEAGUE_CONFIGS.map((lg): CompetitionRule => ({
    id: lg.id,
    name: lg.name,
    shortName: lg.shortName,
    countryId: lg.countryId,
    type: 'league',
    divisionLevel: 1,
    minClubsRequired: 8,
    roundRobinTurns: 2,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.6,
    clubIds: lg.clubIds,
    qualificationZones: [
      {
        fromRank: 1,
        toRank: 3,
        targetCompetitionId: 'comp_champions_league',
        stage: 'group',
        colorCode: 'blue',
      },
      {
        fromRank: 4,
        toRank: 4,
        targetCompetitionId: 'comp_champions_league',
        stage: 'preliminary',
        colorCode: 'lightBlue',
      },
      {
        fromRank: 5,
        toRank: 6,
        targetCompetitionId: 'comp_europa_league',
        stage: 'group',
        colorCode: 'yellow',
      },
    ],
    stages: [],
  usePromedioRelegation: false,
  cupStages: [],
  })),
  // Copas Nacionais Europeias (Dinamicas 8 clubes -> Quartas / Semifinal / Final)
  ...EU_LEAGUE_CONFIGS.map((lg): CompetitionRule => ({
    id: lg.cupId,
    name: lg.cupName,
    shortName: lg.cupShort,
    countryId: lg.countryId,
    type: 'cup',
    minClubsRequired: 8,
    tiebreakers: ['points', 'goalDiff', 'goalsFor'],
    matchWeight: 1.8,
    clubIds: lg.clubIds,
    qualificationZones: [
      {
        fromRank: 1,
        toRank: 1,
        targetCompetitionId: 'comp_europa_league',
        stage: 'group',
        colorCode: 'yellow',
      },
    ],
    stages: [],
  usePromedioRelegation: false,
  cupStages: [
      {
        stageNumber: 1,
        name: 'Quartas de Final',
        legs: 1,
        tieResolution: 'penalties',
        splitGateRevenue: true,
        neutralVenue: false,
      },
      {
        stageNumber: 2,
        name: 'Semifinal',
        legs: 1,
        tieResolution: 'penalties',
        splitGateRevenue: true,
        neutralVenue: false,
      },
      {
        stageNumber: 3,
        name: 'Final',
        legs: 1,
        tieResolution: 'penalties',
        splitGateRevenue: true,
        neutralVenue: true,
      },
    ],
  })),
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
    stages: [],
  usePromedioRelegation: false,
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
  // Continentais Sul-Americanos (16 clubes de 7 paises) e Europeus (16 clubes de 5 paises)
  {
    id: 'comp_libertadores',
    name: 'Copa Libertadores da America',
    shortName: 'Libertadores',
    countryId: null,
    continent: 'americaSul',
    type: 'continental',
    minClubsRequired: 16,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 2.5,
    clubIds: [
      'club_flamengo',
      'club_palmeiras',
      'club_botafogo',
      'club_atletico_mg',
      'club_river_plate',
      'club_boca_juniors',
      'club_racing_arg',
      'club_penarol',
      'club_nacional_uru',
      'club_olimpia',
      'club_cerro_porteno',
      'club_atletico_nacional',
      'club_millonarios',
      'club_colo_colo',
      'club_ldu_quito',
      'club_ind_del_valle',
    ],
    qualificationZones: [],
    stages: [],
  usePromedioRelegation: false,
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
    continent: 'americaSul',
    type: 'continental',
    minClubsRequired: 16,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 1.8,
    clubIds: [
      'club_sao_paulo',
      'club_internacional',
      'club_corinthians',
      'club_cruzeiro',
      'club_velez_sarsfield',
      'club_estudiantes',
      'club_defensor_sporting',
      'club_liverpool_uru',
      'club_libertad',
      'club_guarani_par',
      'club_santa_fe',
      'club_america_cali',
      'club_u_chile',
      'club_u_catolica_chi',
      'club_barcelona_ecu',
      'club_emelec',
    ],
    qualificationZones: [],
    stages: [],
  usePromedioRelegation: false,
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
  {
    id: 'comp_champions_league',
    name: 'UEFA Champions League',
    shortName: 'Champions',
    countryId: null,
    continent: 'europa',
    type: 'continental',
    minClubsRequired: 16,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 2.8,
    clubIds: [
      'club_manchester_city',
      'club_arsenal',
      'club_liverpool',
      'club_real_madrid',
      'club_barcelona',
      'club_atletico_madrid',
      'club_inter_milan',
      'club_ac_milan',
      'club_juventus',
      'club_bayern_munich',
      'club_bayer_leverkusen',
      'club_borussia_dortmund',
      'club_psg',
      'club_monaco',
      'club_lille',
      'club_atalanta',
    ],
    qualificationZones: [],
    stages: [],
  usePromedioRelegation: false,
  cupStages: [
      {
        stageNumber: 1,
        name: 'Oitavas de Final',
        legs: 2,
        tieResolution: 'aggregateThenPenalties',
        splitGateRevenue: false,
        neutralVenue: false,
        dropDownToCompetitionId: 'comp_europa_league',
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
    id: 'comp_europa_league',
    name: 'UEFA Europa League',
    shortName: 'Europa Lge',
    countryId: null,
    continent: 'europa',
    type: 'continental',
    minClubsRequired: 16,
    tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
    matchWeight: 2.0,
    clubIds: [
      'club_chelsea',
      'club_tottenham',
      'club_aston_villa',
      'club_newcastle',
      'club_athletic_bilbao',
      'club_real_sociedad',
      'club_villarreal',
      'club_napoli',
      'club_as_roma',
      'club_lazio',
      'club_rb_leipzig',
      'club_monchengladbach',
      'club_freiburg',
      'club_marseille',
      'club_lyon',
      'club_nice',
    ],
    qualificationZones: [],
    stages: [],
  usePromedioRelegation: false,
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
  { id: 'riv_bar_eme', clubIds: ['club_barcelona_ecu', 'club_emelec'], level: 'historica', name: 'Clasico del Astillero' },
  { id: 'riv_mil_sfe', clubIds: ['club_millonarios', 'club_santa_fe'], level: 'historica', name: 'Clasico Bogotano' },
  { id: 'riv_rma_bar', clubIds: ['club_real_madrid', 'club_barcelona'], level: 'historica', name: 'El Clasico' },
  { id: 'riv_rma_atm', clubIds: ['club_real_madrid', 'club_atletico_madrid'], level: 'historica', name: 'Derbi Madrileno' },
  { id: 'riv_mci_liv', clubIds: ['club_manchester_city', 'club_liverpool'], level: 'historica', name: 'Classico da Premier League' },
  { id: 'riv_ars_tot', clubIds: ['club_arsenal', 'club_tottenham'], level: 'historica', name: 'North London Derby' },
  { id: 'riv_int_mil', clubIds: ['club_inter_milan', 'club_ac_milan'], level: 'historica', name: 'Derby della Madonnina' },
  { id: 'riv_rom_laz', clubIds: ['club_as_roma', 'club_lazio'], level: 'historica', name: 'Derby della Capitale' },
  { id: 'riv_bay_bvb', clubIds: ['club_bayern_munich', 'club_borussia_dortmund'], level: 'historica', name: 'Der Klassiker' },
  { id: 'riv_psg_om', clubIds: ['club_psg', 'club_marseille'], level: 'historica', name: 'Le Classique' },
];

mkdirSync(resolve(dataDir, 'escudos'), { recursive: true });
writeFileSync(resolve(dataDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'competitions.json'), JSON.stringify(competitions, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'clubs.json'), JSON.stringify(clubs, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'stadiums.json'), JSON.stringify(stadiums, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'players.json'), JSON.stringify(players, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'managers.json'), JSON.stringify(managers, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'rivalries.json'), JSON.stringify(rivalries, null, 2) + '\n', 'utf-8');
writeFileSync(resolve(dataDir, 'escudos/.gitkeep'), '', 'utf-8');

const totalRosterEntries = clubs.reduce((acc, c) => acc + (c.roster?.length ?? 0), 0);
console.log(
  `Gerados arquivos em ${dataDir}: ${clubs.length} clubes, ${totalRosterEntries} entradas de elenco (roster), ${players.length} jogadores principais, ${competitions.length} competicoes, ${rivalries.length} rivalidades`,
);
