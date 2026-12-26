import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_VERSION, createSeededRng } from '@misterfc/engine';
import {
  DEFAULT_ERA_RULES,
  assembleDatabasePack,
  validateDatabase,
  type Club,
  type CompetitionRule,
  type DatabaseManifest,
  type Manager,
  type Rivalry,
  type SponsorCatalogEntry,
  type Stadium,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const realDir = resolve(__dirname, '../../../data/real-2026');
const baseDir = resolve(__dirname, '../../../data/base');
const escudosDir = resolve(baseDir, 'escudos');

interface FictionalClubOverride {
  name: string;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
}

/**
 * Mapeamento explicito dos 118 clubes reais para identidades 100% ficticias.
 * A sigla (`shortName`) e preservada do clube real correspondente para os escudos SVG.
 */
const FICTIONAL_BY_REAL_ID: Readonly<Record<string, FictionalClubOverride>> = {
  // Brasil (30)
  club_flamengo: { name: 'Rubro-Negro Carioca', primaryColor: '#b91c1c', secondaryColor: '#18181b', stadiumName: 'Arena da Guanabara' },
  club_palmeiras: { name: 'Alviverde Paulista', primaryColor: '#15803d', secondaryColor: '#f8fafc', stadiumName: 'Estadio do Parque Verde' },
  club_botafogo: { name: 'Estrela Solitaria FC', primaryColor: '#0f172a', secondaryColor: '#f1f5f9', stadiumName: 'Arena do Engenho' },
  club_atletico_mg: { name: 'Atletico da Montanha', primaryColor: '#18181b', secondaryColor: '#e2e8f0', stadiumName: 'Arena das Alterosas' },
  club_sao_paulo: { name: 'Tricolor do Planalto', primaryColor: '#dc2626', secondaryColor: '#0f172a', stadiumName: 'Estadio Imperial' },
  club_internacional: { name: 'Colorado dos Pampas', primaryColor: '#be123c', secondaryColor: '#f8fafc', stadiumName: 'Estadio Beira do Lago' },
  club_corinthians: { name: 'Uniao Operaria SP', primaryColor: '#111827', secondaryColor: '#f8fafc', stadiumName: 'Arena da Zona Leste' },
  club_cruzeiro: { name: 'Celeste das Gerais', primaryColor: '#1d4ed8', secondaryColor: '#f8fafc', stadiumName: 'Estadio do Cruzeiro Azul' },
  club_bahia: { name: 'Esquadrao do Reconcavo', primaryColor: '#0284c7', secondaryColor: '#dc2626', stadiumName: 'Arena da Baia' },
  club_fortaleza: { name: 'Leao da Costa Norte', primaryColor: '#1e3a8a', secondaryColor: '#dc2626', stadiumName: 'Estadio do Litoral' },
  club_gremio: { name: 'Imortal do Sul', primaryColor: '#0ea5e9', secondaryColor: '#0f172a', stadiumName: 'Arena dos Ventos' },
  club_fluminense: { name: 'Tricolor das Laranjeiras', primaryColor: '#881337', secondaryColor: '#065f46', stadiumName: 'Estadio das Quintas' },
  club_vasco: { name: 'Gigante da Colina', primaryColor: '#111827', secondaryColor: '#f8fafc', stadiumName: 'Estadio da Cruz Alta' },
  club_bragantino: { name: 'Atletico do Interior', primaryColor: '#f8fafc', secondaryColor: '#b91c1c', stadiumName: 'Arena da Serra SP' },
  club_athletico_pr: { name: 'Furacao das Araucarias', primaryColor: '#b91c1c', secondaryColor: '#0f172a', stadiumName: 'Arena do Planalto Sul' },
  club_vitoria: { name: 'Leao da Barra Baiana', primaryColor: '#dc2626', secondaryColor: '#111827', stadiumName: 'Estadio do Morro Alto' },
  club_juventude: { name: 'Verdura da Serra', primaryColor: '#166534', secondaryColor: '#f8fafc', stadiumName: 'Estadio da Neblina' },
  club_ceara: { name: 'Alvinegro do Nordeste', primaryColor: '#0f172a', secondaryColor: '#f8fafc', stadiumName: 'Estadio do Sertao' },
  club_sport: { name: 'Leao de Pernambuco', primaryColor: '#991b1b', secondaryColor: '#111827', stadiumName: 'Arena da Ilha Grande' },
  club_santos: { name: 'Alvinegro Praiano', primaryColor: '#f8fafc', secondaryColor: '#0f172a', stadiumName: 'Estadio da Vila Nova' },
  club_america_mg: { name: 'Coelho de Minas', primaryColor: '#047857', secondaryColor: '#0f172a', stadiumName: 'Estadio Independencia Sul' },
  club_coritiba: { name: 'Alviverde Paranaense', primaryColor: '#15803d', secondaryColor: '#f8fafc', stadiumName: 'Estadio do Alto Verde' },
  club_guarani: { name: 'Verde do的内 Interior', primaryColor: '#166534', secondaryColor: '#f8fafc', stadiumName: 'Estadio Brinco de Ouro Sul' },
  club_ponte_preta: { name: 'Macaca Campineira', primaryColor: '#18181b', secondaryColor: '#f8fafc', stadiumName: 'Estadio da Ponte Velha' },
  club_portuguesa: { name: 'Lusa da Capital', primaryColor: '#dc2626', secondaryColor: '#14532d', stadiumName: 'Estadio do Campo Novo' },
  club_volta_redonda: { name: 'Esquadrao do Aco', primaryColor: '#eab308', secondaryColor: '#18181b', stadiumName: 'Estadio da Siderurgica' },
  club_nova_iguacu: { name: 'Laranja da Baixada', primaryColor: '#ea580c', secondaryColor: '#111827', stadiumName: 'Estadio da Baixada Nova' },
  club_nautico: { name: 'Alvirrubro do Capibaribe', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Estadio dos Aflitos Sul' },
  club_crb: { name: 'Galo de Alagoas', primaryColor: '#b91c1c', secondaryColor: '#f8fafc', stadiumName: 'Estadio da Pajucara' },
  club_abc: { name: 'Alvinegro Potiguar', primaryColor: '#18181b', secondaryColor: '#f8fafc', stadiumName: 'Estadio das Dunas Norte' },

  // Argentina (8)
  club_river_plate: { name: 'Banda Roja del Plata', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Estadio Monumental Sur' },
  club_boca_juniors: { name: 'Azul y Oro Porteno', primaryColor: '#1e3a8a', secondaryColor: '#eab308', stadiumName: 'Estadio del Puerto' },
  club_racing_arg: { name: 'Academia del Sur', primaryColor: '#38bdf8', secondaryColor: '#f8fafc', stadiumName: 'Cilindro Celeste' },
  club_independiente: { name: 'Rojo de Avellaneda', primaryColor: '#b91c1c', secondaryColor: '#f8fafc', stadiumName: 'Caldera Roja' },
  club_san_lorenzo: { name: 'Ciclon de Boedo', primaryColor: '#1e3a8a', secondaryColor: '#dc2626', stadiumName: 'Estadio del Barrio' },
  club_estudiantes: { name: 'Pincha Platense', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Estadio Uno Sur' },
  club_velez_sarsfield: { name: 'Fortin de Liniers', primaryColor: '#1d4ed8', secondaryColor: '#f8fafc', stadiumName: 'Estadio del Oeste' },
  club_talleres: { name: 'Albiceleste Cordobes', primaryColor: '#1e3a8a', secondaryColor: '#f8fafc', stadiumName: 'Arena de Cordoba' },

  // Uruguai (8)
  club_penarol: { name: 'Aurinegro Oriental', primaryColor: '#eab308', secondaryColor: '#18181b', stadiumName: 'Estadio del Siglo Sur' },
  club_nacional_uru: { name: 'Bolso Montevideano', primaryColor: '#1d4ed8', secondaryColor: '#dc2626', stadiumName: 'Parque Central Oriental' },
  club_defensor_sporting: { name: 'Violeta del Parque', primaryColor: '#6d28d9', secondaryColor: '#f8fafc', stadiumName: 'Estadio Franzini Sur' },
  club_danubio: { name: 'Franja Negra UY', primaryColor: '#18181b', secondaryColor: '#f8fafc', stadiumName: 'Jardines del Este' },
  club_liverpool_uru: { name: 'Negriazul de Belvedere', primaryColor: '#1d4ed8', secondaryColor: '#18181b', stadiumName: 'Estadio Belvedere Sur' },
  club_montevideo_wanderers: { name: 'Bohemio del Prado', primaryColor: '#18181b', secondaryColor: '#f8fafc', stadiumName: 'Parque del Prado' },
  club_boston_river: { name: 'Sastre del Rio', primaryColor: '#dc2626', secondaryColor: '#15803d', stadiumName: 'Estadio Oriental Sur' },
  club_cerro_largo: { name: 'Arachan del Norte', primaryColor: '#0284c7', secondaryColor: '#f8fafc', stadiumName: 'Estadio de Melo' },

  // Paraguai (8)
  club_olimpia: { name: 'Decano Guarani', primaryColor: '#f8fafc', secondaryColor: '#111827', stadiumName: 'Estadio del Bosque PY' },
  club_cerro_porteno: { name: 'Ciclon de Asuncion', primaryColor: '#dc2626', secondaryColor: '#1e3a8a', stadiumName: 'Nueva Olla Sur' },
  club_libertad: { name: 'Repollero Capitalino', primaryColor: '#18181b', secondaryColor: '#f8fafc', stadiumName: 'Estadio Tuyucua' },
  club_guarani_par: { name: 'Aborigen de Dos Bocas', primaryColor: '#eab308', secondaryColor: '#18181b', stadiumName: 'Estadio Dos Bocas' },
  club_nacional_par: { name: 'Academia Asuncena', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Estadio Arsenio Sur' },
  club_sportivo_luqueno: { name: 'Auriazul de Luque', primaryColor: '#1d4ed8', secondaryColor: '#eab308', stadiumName: 'Estadio de Luque' },
  club_sol_de_america: { name: 'Danzarin Azul', primaryColor: '#0284c7', secondaryColor: '#f8fafc', stadiumName: 'Estadio Villa Elisa' },
  club_sportivo_ameliano: { name: 'V Azulada Capital', primaryColor: '#f8fafc', secondaryColor: '#1d4ed8', stadiumName: 'Estadio Barrio Jara' },

  // Colombia (8)
  club_atletico_nacional: { name: 'Verdolaga Paisa', primaryColor: '#15803d', secondaryColor: '#f8fafc', stadiumName: 'Arena del Valle CO' },
  club_america_cali: { name: 'Escarlata del Valle', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Estadio Pascual Sur' },
  club_millonarios: { name: 'Embajador Capitalino', primaryColor: '#1d4ed8', secondaryColor: '#f8fafc', stadiumName: 'Estadio del Campin Sur' },
  club_santa_fe: { name: 'Cardenal de Bogota', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Estadio de la Sabana' },
  club_junior_barranquilla: { name: 'Tiburon del Caribe', primaryColor: '#dc2626', secondaryColor: '#1d4ed8', stadiumName: 'Arena Metropolitana CO' },
  club_indep_medellin: { name: 'Poderoso de la Montana', primaryColor: '#dc2626', secondaryColor: '#1e3a8a', stadiumName: 'Estadio de Antioquia' },
  club_deportivo_cali: { name: 'Azucarero del Sur', primaryColor: '#166534', secondaryColor: '#f8fafc', stadiumName: 'Estadio de Palmira' },
  club_deportes_tolima: { name: 'Pijao de Ibague', primaryColor: '#7f1d1d', secondaryColor: '#eab308', stadiumName: 'Estadio Manuel Toro' },

  // Chile (8)
  club_colo_colo: { name: 'Albo Mapuche', primaryColor: '#f8fafc', secondaryColor: '#111827', stadiumName: 'Arena Monumental CL' },
  club_u_chile: { name: 'Romantico Viajero', primaryColor: '#1d4ed8', secondaryColor: '#dc2626', stadiumName: 'Estadio Nacional CL' },
  club_u_catolica_chi: { name: 'Cruzado de la Franja', primaryColor: '#0284c7', secondaryColor: '#f8fafc', stadiumName: 'Estadio San Carlos CL' },
  club_union_espanola: { name: 'Hispano de Independencia', primaryColor: '#dc2626', secondaryColor: '#eab308', stadiumName: 'Estadio Santa Laura CL' },
  club_huachipato: { name: 'Acerero del Biobio', primaryColor: '#1e3a8a', secondaryColor: '#18181b', stadiumName: 'Estadio del Acero CL' },
  club_palestino: { name: 'Arabe de La Cisterna', primaryColor: '#15803d', secondaryColor: '#dc2626', stadiumName: 'Estadio Municipal CL' },
  club_everton_chi: { name: 'Ruletero de Vina', primaryColor: '#1e3a8a', secondaryColor: '#eab308', stadiumName: 'Estadio Sausalito CL' },
  club_audax_italiano: { name: 'Italo de La Florida', primaryColor: '#15803d', secondaryColor: '#f8fafc', stadiumName: 'Estadio Bicentenario CL' },

  // Equador (8)
  club_ldu_quito: { name: 'Albo de la Altura', primaryColor: '#f8fafc', secondaryColor: '#dc2626', stadiumName: 'Estadio Casa Blanca Sur' },
  club_ind_del_valle: { name: 'Negriazul del Valle EC', primaryColor: '#18181b', secondaryColor: '#ec4899', stadiumName: 'Estadio de Sangolqui' },
  club_barcelona_ecu: { name: 'Torero de Guayaquil', primaryColor: '#eab308', secondaryColor: '#18181b', stadiumName: 'Arena del Pacifico EC' },
  club_emelec: { name: 'Electrico del Astillero', primaryColor: '#1d4ed8', secondaryColor: '#94a3b8', stadiumName: 'Estadio Capwell Sur' },
  club_el_nacional_ecu: { name: 'Rojo de Quito', primaryColor: '#dc2626', secondaryColor: '#1d4ed8', stadiumName: 'Estadio Olimpico EC' },
  club_aucas: { name: 'Oriental de Quito', primaryColor: '#eab308', secondaryColor: '#dc2626', stadiumName: 'Estadio del Sur EC' },
  club_u_catolica_ecu: { name: 'Camarata Celeste', primaryColor: '#0284c7', secondaryColor: '#f8fafc', stadiumName: 'Estadio Atahualpa EC' },
  club_deportivo_cuenca: { name: 'Expreso Austral', primaryColor: '#dc2626', secondaryColor: '#18181b', stadiumName: 'Estadio Alejandro EC' },

  // Inglaterra (8)
  club_manchester_city: { name: 'Eastland Sky FC', primaryColor: '#38bdf8', secondaryColor: '#f8fafc', stadiumName: 'Eastland Arena' },
  club_arsenal: { name: 'North London Gunners', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Highbury New Park' },
  club_liverpool: { name: 'Mersey Red Athletic', primaryColor: '#b91c1c', secondaryColor: '#f8fafc', stadiumName: 'Mersey Dock Stadium' },
  club_chelsea: { name: 'Westbridge Blue FC', primaryColor: '#1d4ed8', secondaryColor: '#f8fafc', stadiumName: 'Bridge Gate Arena' },
  club_tottenham: { name: 'Northgate Hotspur', primaryColor: '#f8fafc', secondaryColor: '#1e3a8a', stadiumName: 'White Lane Stadium' },
  club_aston_villa: { name: 'Midlands Claret FC', primaryColor: '#881337', secondaryColor: '#38bdf8', stadiumName: 'Trinity Park' },
  club_newcastle: { name: 'Tyne Magpies United', primaryColor: '#18181b', secondaryColor: '#f8fafc', stadiumName: 'Tyneside Arena' },
  club_brighton: { name: 'South Coast Seagulls', primaryColor: '#0284c7', secondaryColor: '#f8fafc', stadiumName: 'Sussex Bay Stadium' },

  // Espanha (8)
  club_real_madrid: { name: 'Castilla Blanco CF', primaryColor: '#f8fafc', secondaryColor: '#eab308', stadiumName: 'Estadio de la Castellana' },
  club_barcelona: { name: 'Catalunya Blaugrana', primaryColor: '#9f1239', secondaryColor: '#1d4ed8', stadiumName: 'Estadio del Mediterraneo' },
  club_atletico_madrid: { name: 'Rojiblanco del Manzanares', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Arena del Sur ES' },
  club_athletic_bilbao: { name: 'Leones de Vizcaya', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Estadio de la Ria' },
  club_real_sociedad: { name: 'Txuri-Urdin de Gipuzkoa', primaryColor: '#0284c7', secondaryColor: '#f8fafc', stadiumName: 'Estadio de la Concha' },
  club_villarreal: { name: 'Submarino Amarillo CF', primaryColor: '#eab308', secondaryColor: '#1d4ed8', stadiumName: 'Estadio de la Plana' },
  club_real_betis: { name: 'Verdiblanco de Triana', primaryColor: '#15803d', secondaryColor: '#f8fafc', stadiumName: 'Estadio del Guadalquivir' },
  club_sevilla: { name: 'Nervion Rojiblanco', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Estadio de Nervion' },

  // Italia (8)
  club_inter_milan: { name: 'Nerazzurro Lombardo', primaryColor: '#1e3a8a', secondaryColor: '#111827', stadiumName: 'Arena della Madonnina' },
  club_ac_milan: { name: 'Rossonero di Milano', primaryColor: '#dc2626', secondaryColor: '#111827', stadiumName: 'Stadio dei Diavoli' },
  club_juventus: { name: 'Bianconero Piemontese', primaryColor: '#18181b', secondaryColor: '#f8fafc', stadiumName: 'Arena delle Alpi' },
  club_napoli: { name: 'Azzurro del Vesuvio', primaryColor: '#0ea5e9', secondaryColor: '#f8fafc', stadiumName: 'Stadio del Golfo' },
  club_atalanta: { name: 'Orobico Nerazzurro', primaryColor: '#1d4ed8', secondaryColor: '#111827', stadiumName: 'Stadio di Bergamo Alto' },
  club_as_roma: { name: 'Giallorosso Capitolino', primaryColor: '#881337', secondaryColor: '#f59e0b', stadiumName: 'Stadio del Tevere' },
  club_lazio: { name: 'Biancoceleste di Roma', primaryColor: '#38bdf8', secondaryColor: '#f8fafc', stadiumName: 'Stadio Aquila' },
  club_fiorentina: { name: 'Viola di Toscana', primaryColor: '#6d28d9', secondaryColor: '#f8fafc', stadiumName: 'Stadio dell Arno' },

  // Alemanha (8)
  club_bayern_munich: { name: 'Bavaria Rot SV', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Isar Arena' },
  club_borussia_dortmund: { name: 'Westfalen Schwarz-Gelb', primaryColor: '#eab308', secondaryColor: '#18181b', stadiumName: 'Ruhr Stadion' },
  club_bayer_leverkusen: { name: 'Rheinland Werkself', primaryColor: '#dc2626', secondaryColor: '#18181b', stadiumName: 'Rhein Arena' },
  club_rb_leipzig: { name: 'Sachsen Rot-Weiss', primaryColor: '#e11d48', secondaryColor: '#f8fafc', stadiumName: 'Pleisse Arena' },
  club_monchengladbach: { name: 'Niederrhein Fohlen', primaryColor: '#18181b', secondaryColor: '#f8fafc', stadiumName: 'Borussia Park Nord' },
  club_freiburg: { name: 'Schwarzwald SC', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Breisgau Stadion' },
  club_wolfsburg: { name: 'Niedersachsen Grun', primaryColor: '#16a34a', secondaryColor: '#f8fafc', stadiumName: 'Aller Stadion' },
  club_werder_bremen: { name: 'Weser Grun-Weiss', primaryColor: '#15803d', secondaryColor: '#f8fafc', stadiumName: 'Weser Arena' },

  // Franca (8)
  club_psg: { name: 'Capitale Bleu-Rouge', primaryColor: '#1e3a8a', secondaryColor: '#dc2626', stadiumName: 'Parc de la Seine' },
  club_marseille: { name: 'Phocéen Olympique', primaryColor: '#0ea5e9', secondaryColor: '#f8fafc', stadiumName: 'Stade du Vieux Port' },
  club_monaco: { name: 'Principaute Rouge', primaryColor: '#dc2626', secondaryColor: '#f8fafc', stadiumName: 'Stade de la Cote' },
  club_lyon: { name: 'Rhone Olympique', primaryColor: '#1d4ed8', secondaryColor: '#dc2626', stadiumName: 'Arena des Lumieres' },
  club_lille: { name: 'Flandre Dogues FC', primaryColor: '#dc2626', secondaryColor: '#1e3a8a', stadiumName: 'Stade du Nord FR' },
  club_nice: { name: 'Riviera Aiglons', primaryColor: '#dc2626', secondaryColor: '#18181b', stadiumName: 'Arena d Azur' },
  club_lens: { name: 'Artois Sang et Or', primaryColor: '#eab308', secondaryColor: '#dc2626', stadiumName: 'Stade des Mines' },
  club_rennes: { name: 'Bretagne Rouge-Noir', primaryColor: '#dc2626', secondaryColor: '#18181b', stadiumName: 'Stade de Vilaine' },
};

// Corrige nome sem caractere estranho
const FIXED_GUARANI_NAME = 'Bugre do Interior';

const COMPETITION_NAMES_BASE: Readonly<Record<string, { name: string; shortName: string }>> = {
  comp_paulistao: { name: 'Estadual Paulista Ficticio', shortName: 'Est. SP' },
  comp_carioca: { name: 'Estadual Carioca Ficticio', shortName: 'Est. RJ' },
  comp_copa_nordeste: { name: 'Copa Regional Nordeste', shortName: 'Nordeste' },
  comp_copa_sul_minas: { name: 'Copa Regional Sul-Minas', shortName: 'Sul-Minas' },
  comp_brasileirao_a: { name: 'Liga Nacional Serie A', shortName: 'Serie A' },
  comp_brasileirao_b: { name: 'Liga Nacional Serie B', shortName: 'Serie B' },
  comp_copa_brasil: { name: 'Copa Nacional', shortName: 'Copa Nac' },
  comp_liga_argentina: { name: 'Liga Platina A', shortName: 'Liga ARG' },
  comp_liga_uruguai: { name: 'Liga Oriental A', shortName: 'Liga URU' },
  comp_liga_paraguai: { name: 'Liga Guarani A', shortName: 'Liga PAR' },
  comp_liga_colombia: { name: 'Liga Andina Norte', shortName: 'Liga COL' },
  comp_liga_chile: { name: 'Liga do Pacifico Sul', shortName: 'Liga CHI' },
  comp_liga_equador: { name: 'Liga Equatorial A', shortName: 'Liga ECU' },
  comp_premier_league: { name: 'Liga Inglesa A', shortName: 'ENG A' },
  comp_la_liga: { name: 'Liga Iberica A', shortName: 'ESP A' },
  comp_serie_a_ita: { name: 'Liga Italiana A', shortName: 'ITA A' },
  comp_bundesliga: { name: 'Liga Alema A', shortName: 'GER A' },
  comp_ligue_1: { name: 'Liga Francesa A', shortName: 'FRA A' },
  comp_fa_cup: { name: 'Copa da Inglaterra', shortName: 'Copa ENG' },
  comp_copa_del_rey: { name: 'Copa da Espanha', shortName: 'Copa ESP' },
  comp_coppa_italia: { name: 'Copa da Italia', shortName: 'Copa ITA' },
  comp_dfb_pokal: { name: 'Copa da Alemanha', shortName: 'Copa GER' },
  comp_coupe_de_france: { name: 'Copa da Franca', shortName: 'Copa FRA' },
  comp_libertadores: { name: 'Copa das Americas', shortName: 'Americas' },
  comp_sul_americana: { name: 'Copa Sul Continental', shortName: 'Sul Cont' },
  comp_champions_league: { name: 'Liga dos Campeoes Europeus', shortName: 'Euro Chp' },
  comp_europa_league: { name: 'Copa da Europa', shortName: 'Euro Cup' },
};

const MANAGER_FIRST = [
  'Ricardo', 'Marcos', 'Paulo', 'Eduardo', 'Henrique', 'Sergio', 'Roberto', 'Fernando',
  'Carlos', 'Antonio', 'Claudio', 'Marcelo', 'Gustavo', 'Andre', 'Rafael', 'Daniel',
];
const MANAGER_LAST = [
  'Nunes', 'Moura', 'Castro', 'Duarte', 'Almeida', 'Cardoso', 'Borges', 'Vieira',
  'Pinto', 'Ramos', 'Lopes', 'Campos', 'Tavares', 'Freitas', 'Mendes', 'Soares',
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0f172a' : '#f8fafc';
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Gera escudo SVG heraldico deterministico (5 silhuetas x 5 padroes) exibindo as iniciais (`shortName`).
 */
export function buildHeraldicBadgeSvg(
  id: string,
  shortName: string,
  primaryColor: string,
  secondaryColor: string,
): string {
  const hash = hashString(id);
  const shapeIdx = hash % 5;
  const patternIdx = Math.floor(hash / 7) % 5;
  const clipId = `clip_${id.replace(/[^a-z0-9_]/g, '')}`;

  const shapes = [
    // Classico
    'M 16 14 L 104 14 L 104 62 Q 104 94 60 110 Q 16 94 16 62 Z',
    // Moderno pontudo
    'M 60 10 L 106 24 L 96 76 Q 82 98 60 110 Q 38 98 24 76 L 14 24 Z',
    // Suico
    'M 18 16 Q 60 6 102 16 L 102 68 Q 92 98 60 110 Q 28 98 18 68 Z',
    // Crest angular
    'M 22 12 L 98 12 L 108 38 L 92 84 L 60 110 L 28 84 L 12 38 Z',
    // Circular (em path para reaproveitar clipPath)
    'M 60 10 A 50 50 0 1 0 60 110 A 50 50 0 1 0 60 10 Z',
  ];
  const d = shapes[shapeIdx]!;

  let patternSvg = '';
  if (patternIdx === 0) {
    // Listras verticais
    patternSvg = `
      <rect x="0" y="0" width="120" height="120" fill="${primaryColor}" />
      <rect x="26" y="0" width="14" height="120" fill="${secondaryColor}" opacity="0.92" />
      <rect x="53" y="0" width="14" height="120" fill="${secondaryColor}" opacity="0.92" />
      <rect x="80" y="0" width="14" height="120" fill="${secondaryColor}" opacity="0.92" />
    `;
  } else if (patternIdx === 1) {
    // Faixas horizontais
    patternSvg = `
      <rect x="0" y="0" width="120" height="120" fill="${primaryColor}" />
      <rect x="0" y="24" width="120" height="18" fill="${secondaryColor}" opacity="0.92" />
      <rect x="0" y="68" width="120" height="18" fill="${secondaryColor}" opacity="0.92" />
    `;
  } else if (patternIdx === 2) {
    // Dividido vertical
    patternSvg = `
      <rect x="0" y="0" width="60" height="120" fill="${primaryColor}" />
      <rect x="60" y="0" width="60" height="120" fill="${secondaryColor}" />
    `;
  } else if (patternIdx === 3) {
    // Faixa diagonal
    patternSvg = `
      <rect x="0" y="0" width="120" height="120" fill="${primaryColor}" />
      <polygon points="0,95 95,0 120,0 120,25 25,120 0,120" fill="${secondaryColor}" opacity="0.92" />
    `;
  } else {
    // Solido com borda dupla interna
    patternSvg = `
      <rect x="0" y="0" width="120" height="120" fill="${primaryColor}" />
      <path d="${d}" fill="none" stroke="${secondaryColor}" stroke-width="14" opacity="0.32" />
    `;
  }

  const label = shortName.toUpperCase();
  const fontSize = label.length >= 4 ? 22 : label.length === 3 ? 27 : 31;
  const bannerBg = primaryColor.toLowerCase() === '#f8fafc' ? '#0f172a' : primaryColor;
  const bannerText = getContrastTextColor(bannerBg);
  const strokeColor =
    secondaryColor.toLowerCase() === primaryColor.toLowerCase() ? '#e2e8f0' : secondaryColor;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="${escapeXml(label)}">
  <defs>
    <clipPath id="${clipId}">
      <path d="${d}" />
    </clipPath>
  </defs>
  <g clip-path="url(#${clipId})">
    ${patternSvg}
    <rect x="10" y="42" width="100" height="34" rx="6" fill="${bannerBg}" stroke="${strokeColor}" stroke-width="3" opacity="0.96" />
  </g>
  <path d="${d}" fill="none" stroke="${strokeColor}" stroke-width="5" stroke-linejoin="round" />
  <text x="60" y="67" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="900" font-size="${fontSize}" letter-spacing="1" fill="${bannerText}">${escapeXml(label)}</text>
</svg>
`;
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
}

function main() {
  const realManifest = readJson<DatabaseManifest>(resolve(realDir, 'manifest.json'));
  const realClubs = readJson<Club[]>(resolve(realDir, 'clubs.json'));
  const realStadiums = readJson<Stadium[]>(resolve(realDir, 'stadiums.json'));
  const realSponsors = readJson<SponsorCatalogEntry[]>(resolve(realDir, 'sponsors.json'));
  const realCompetitions = readJson<CompetitionRule[]>(resolve(realDir, 'competitions.json'));
  const realRivalries = readJson<Rivalry[]>(resolve(realDir, 'rivalries.json'));

  const idMap = new Map<string, string>();
  const usedBaseIds = new Set<string>();
  const baseClubs: Club[] = [];
  const baseStadiums: Stadium[] = [];
  const usedStadiumIds = new Set<string>();

  const realStadiumById = new Map(realStadiums.map((s) => [s.id, s]));

  rmSync(escudosDir, { recursive: true, force: true });
  mkdirSync(escudosDir, { recursive: true });

  const rng = createSeededRng(12002026);
  const baseManagers: Manager[] = [];
  const usedMgrNames = new Set<string>();

  for (const rc of realClubs) {
    const ov = FICTIONAL_BY_REAL_ID[rc.id];
    if (!ov) {
      throw new Error(`Clube real sem mapeamento ficticio: '${rc.id}'`);
    }

    const shortSlug = rc.shortName.toLowerCase().replace(/[^a-z0-9]/g, '');
    let baseId = `club_base_${shortSlug}`;
    if (usedBaseIds.has(baseId)) {
      let suffix = 2;
      while (usedBaseIds.has(`${baseId}_${suffix}`)) suffix++;
      baseId = `${baseId}_${suffix}`;
    }
    usedBaseIds.add(baseId);
    idMap.set(rc.id, baseId);

    const realStad = realStadiumById.get(rc.stadiumId);
    const stadId = `stad_base_${baseId.replace(/^club_base_/, '')}`;
    if (!usedStadiumIds.has(stadId)) {
      usedStadiumIds.add(stadId);
      baseStadiums.push({
        id: stadId,
        name: ov.stadiumName,
        countryId: rc.countryId,
        city: realStad?.city ?? rc.countryId,
        capacity: realStad?.capacity ?? 30_000,
        pitchCondition: realStad?.pitchCondition ?? 'muitoBom',
        structureQuality: realStad?.structureQuality ?? 65,
        hasRoof: realStad?.hasRoof ?? true,
        ownership: 'proprio',
        ownerClubId: baseId,
        ownerEntity: undefined,
        namingRights: null,
        stadiumSponsor: null,
        activeWork: null,
      });
    }

    const clubName = rc.id === 'club_guarani' ? FIXED_GUARANI_NAME : ov.name;
    const badgeFile = `${baseId}.svg`;

    baseClubs.push({
      id: baseId,
      name: clubName,
      shortName: rc.shortName,
      countryId: rc.countryId,
      ...(rc.stateCode ? { stateCode: rc.stateCode } : {}),
      primaryColor: ov.primaryColor,
      secondaryColor: ov.secondaryColor,
      badgeFile,
      stadiumId: stadId,
      stadiumUsage: {
        leaseModel: 'fixoMensal',
        leaseValue: 0,
        ticketShare: 1,
        startYear: 2026,
        endYear: 2125,
        isLongConcession: false,
        namingRightsShare: 1,
      },
      stadiumProject: null,
      reputation: rc.reputation,
      fanTrust: rc.fanTrust,
      finances: {
        balance: rc.finances.balance,
        monthlyPayroll: rc.finances.monthlyPayroll,
        ticketPrice: rc.finances.ticketPrice,
      },
      sponsorships: [],
      delegation: {
        financas: false,
        estadio: false,
        patrocinios: false,
        directorId: null,
      },
      infrastructure: { ...rc.infrastructure },
      ...(rc.infrastructureQuality ? { infrastructureQuality: { ...rc.infrastructureQuality } } : {}),
      ...(rc.infrastructureInvestment ? { infrastructureInvestment: { ...rc.infrastructureInvestment } } : {}),
      monthlyTrainingFocus: rc.monthlyTrainingFocus,
      individualYouthFocusIds: [],
      defaultTactics: structuredClone(rc.defaultTactics),
      autoGenerateRoster: true,
      youthAcademyPlayerIds: [],
      hallOfFame: [],
    });

    writeFileSync(
      resolve(escudosDir, badgeFile),
      buildHeraldicBadgeSvg(baseId, rc.shortName, ov.primaryColor, ov.secondaryColor),
      'utf-8',
    );

    let mgrName = '';
    for (let attempt = 0; attempt < 30; attempt++) {
      const f = MANAGER_FIRST[rng.nextInt(0, MANAGER_FIRST.length - 1)]!;
      const l = MANAGER_LAST[rng.nextInt(0, MANAGER_LAST.length - 1)]!;
      const cand = `${f} ${l}`;
      if (!usedMgrNames.has(cand)) {
        mgrName = cand;
        usedMgrNames.add(cand);
        break;
      }
    }
    if (!mgrName) {
      mgrName = `Tecnico ${baseId}`;
    }

    baseManagers.push({
      id: `mgr_${baseId.replace(/^club_/, '')}`,
      name: mgrName,
      nationality: rc.countryId,
      age: rng.nextInt(36, 62),
      isHuman: false,
      clubId: baseId,
      nationalTeamId: null,
      rankingPoints: Math.max(40, rc.reputation * 2 - rng.nextInt(0, 20)),
      titlesCount: rng.nextInt(0, 3),
      isFormerPlayer: rng.next() < 0.35,
      careerHistory: [],
      matchesAtCurrentClub: 0,
      unemployedWeeks: 0,
      boardWarningActive: false,
    });
  }

  const baseCompetitions: CompetitionRule[] = realCompetitions.map((comp) => {
    const label = COMPETITION_NAMES_BASE[comp.id] ?? { name: comp.name, shortName: comp.shortName };
    return {
      ...comp,
      name: label.name,
      shortName: label.shortName,
      clubIds: comp.clubIds.map((cid) => idMap.get(cid) ?? cid),
      stages: [],
      usePromedioRelegation: false,
    };
  });

  const baseRivalries: Rivalry[] = realRivalries.map((r, idx) => ({
    id: `riv_base_${idx + 1}`,
    clubIds: [
      idMap.get(r.clubIds[0]) ?? r.clubIds[0],
      idMap.get(r.clubIds[1]) ?? r.clubIds[1],
    ],
    level: r.level,
    name: r.level === 'historica' ? `Classico Historico ${idx + 1}` : `Duelo Regional ${idx + 1}`,
  }));

  const baseManifest: DatabaseManifest = {
    schemaVersion: SCHEMA_VERSION,
    packId: 'base',
    packName: 'MisterFC Base (Fictício)',
    author: 'MisterFC',
    description:
      'Pacote oficial 100% fictício com escudos SVG, iniciais preservadas e elencos gerados deterministicamente.',
    isOfficialBase: true,
    startYear: 2026,
    badgeFormat: 'svg',
    eraRules: structuredClone(DEFAULT_ERA_RULES),
    countries: realManifest.countries,
  };

  const assembled = assembleDatabasePack({
    manifest: baseManifest,
    competitions: baseCompetitions,
    clubs: baseClubs,
    stadiums: baseStadiums,
    sponsors: realSponsors,
    players: [],
    managers: baseManagers,
    rivalries: baseRivalries,
  });

  const validation = validateDatabase(assembled);
  if (!validation.valid || !validation.data) {
    console.error('Erro ao validar pacote base gerado:');
    for (const err of validation.errors) {
      console.error(`- [${err.code}] ${err.path ? `(${err.path}) ` : ''}${err.message}`);
    }
    process.exit(1);
  }

  writeFileSync(resolve(baseDir, 'manifest.json'), JSON.stringify(baseManifest, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(baseDir, 'competitions.json'), JSON.stringify(baseCompetitions, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(baseDir, 'clubs.json'), JSON.stringify(baseClubs, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(baseDir, 'stadiums.json'), JSON.stringify(baseStadiums, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(baseDir, 'sponsors.json'), JSON.stringify(realSponsors, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(baseDir, 'players.json'), '[]\n', 'utf-8');
  writeFileSync(resolve(baseDir, 'managers.json'), JSON.stringify(baseManagers, null, 2) + '\n', 'utf-8');
  writeFileSync(resolve(baseDir, 'rivalries.json'), JSON.stringify(baseRivalries, null, 2) + '\n', 'utf-8');

  console.log(
    `Pacote 'base' gerado em data/base/: ${baseClubs.length} clubes ficticios, ${baseClubs.length} escudos SVG, 0 jogadores em players.json (autoGenerateRoster: true).`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  main();
}
