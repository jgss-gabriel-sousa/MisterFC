import type { PersonalityTrait, PrimaryPosition } from '@misterfc/engine';

export type SupportedCountryId =
  | 'country_bra'
  | 'country_arg'
  | 'country_uru'
  | 'country_par'
  | 'country_col'
  | 'country_chi'
  | 'country_ecu'
  | 'country_per'
  | 'country_ven'
  | 'country_bol'
  | 'country_eng'
  | 'country_esp'
  | 'country_ita'
  | 'country_ger'
  | 'country_fra'
  | 'country_por'
  | 'country_ned'
  | 'country_bel'
  | 'country_cro'
  | 'country_den'
  | 'country_sui'
  | 'country_aut'
  | 'country_pol'
  | 'country_swe'
  | 'country_nor'
  | 'country_srb'
  | 'country_ukr'
  | 'country_tur'
  | 'country_sco'
  | 'country_cze'
  | 'country_mex'
  | 'country_usa'
  | 'country_can'
  | 'country_crc'
  | 'country_jam'
  | 'country_mar'
  | 'country_sen'
  | 'country_nga'
  | 'country_civ'
  | 'country_cmr'
  | 'country_egy'
  | 'country_gha'
  | 'country_ang'
  | 'country_jpn'
  | 'country_kor'
  | 'country_aus'
  | 'country_irn'
  | 'country_ksa'
  | 'country_nzl';

export interface RealRosterPlayerDef {
  name: string;
  position: PrimaryPosition;
  isStarter: boolean;
  nationality?: SupportedCountryId;
  age?: number;
  isKeyPlayer?: boolean;
  abilityOffset?: number;
  trait?: PersonalityTrait;
}

/**
 * Elencos reais atuais (temporada 2026) dos 30 clubes brasileiros da base principal.
 * Cada clube segue exatamente a ordem de posicoes e titularidade de SQUAD_TEMPLATE:
 *  0 GOL*, 1 GOL,
 *  2 LAT*, 3 ZAG*, 4 ZAG*, 5 LAT*, 6 ZAG,
 *  7 MEI*, 8 MEI*, 9 MEI*, 10 MEI, 11 MEI,
 * 12 ATA*, 13 ATA*, 14 ATA*, 15 ATA.
 *
 * Nacionalidades omitidas assumem 'country_bra'.
 */
export const BRAZIL_REAL_ROSTERS: Readonly<Record<string, ReadonlyArray<RealRosterPlayerDef>>> = {
  // 1. Flamengo (rep 88 -> 5 key players)
  club_flamengo: [
    { name: 'Agustín Rossi', position: 'GOL', isStarter: true, nationality: 'country_arg', age: 30, isKeyPlayer: true, abilityOffset: 3, trait: 'lider' },
    { name: 'Andrew', position: 'GOL', isStarter: false, age: 24 },
    { name: 'Guillermo Varela', position: 'LAT', isStarter: true, nationality: 'country_uru', age: 32 },
    { name: 'Léo Ortiz', position: 'ZAG', isStarter: true, age: 30, isKeyPlayer: true, abilityOffset: 3, trait: 'lider' },
    { name: 'Léo Pereira', position: 'ZAG', isStarter: true, age: 30 },
    { name: 'Alex Sandro', position: 'LAT', isStarter: true, age: 35 },
    { name: 'Danilo', position: 'ZAG', isStarter: false, age: 34 },
    { name: 'Jorginho', position: 'MEI', isStarter: true, nationality: 'country_ita', age: 34 },
    { name: 'Lucas Paquetá', position: 'MEI', isStarter: true, age: 28, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'Giorgian de Arrascaeta', position: 'MEI', isStarter: true, nationality: 'country_uru', age: 31, isKeyPlayer: true, abilityOffset: 5, trait: 'decisivo' },
    { name: 'Erick Pulgar', position: 'MEI', isStarter: false, nationality: 'country_chi', age: 32 },
    { name: 'Nicolás de la Cruz', position: 'MEI', isStarter: false, nationality: 'country_uru', age: 28 },
    { name: 'Samuel Lino', position: 'ATA', isStarter: true, age: 26 },
    { name: 'Pedro', position: 'ATA', isStarter: true, age: 28, isKeyPlayer: true, abilityOffset: 5, trait: 'decisivo' },
    { name: 'Gonzalo Plata', position: 'ATA', isStarter: true, nationality: 'country_ecu', age: 25 },
    { name: 'Bruno Henrique', position: 'ATA', isStarter: false, age: 35 },
  ],

  // 2. Palmeiras (rep 87 -> 4 key players)
  club_palmeiras: [
    { name: 'Carlos Miguel', position: 'GOL', isStarter: true, age: 27 },
    { name: 'Marcelo Lomba', position: 'GOL', isStarter: false, age: 39 },
    { name: 'Agustín Giay', position: 'LAT', isStarter: true, nationality: 'country_arg', age: 22 },
    { name: 'Gustavo Gómez', position: 'ZAG', isStarter: true, nationality: 'country_par', age: 32, isKeyPlayer: true, abilityOffset: 4, trait: 'lider' },
    { name: 'Murilo', position: 'ZAG', isStarter: true, age: 29 },
    { name: 'Joaquín Piquerez', position: 'LAT', isStarter: true, nationality: 'country_uru', age: 27 },
    { name: 'Bruno Fuchs', position: 'ZAG', isStarter: false, age: 26 },
    { name: 'Marlon Freitas', position: 'MEI', isStarter: true, age: 31 },
    { name: 'Emiliano Martínez', position: 'MEI', isStarter: true, nationality: 'country_uru', age: 26 },
    { name: 'Maurício', position: 'MEI', isStarter: true, age: 24, isKeyPlayer: true, abilityOffset: 3, trait: 'decisivo' },
    { name: 'Lucas Evangelista', position: 'MEI', isStarter: false, age: 30 },
    { name: 'Larson', position: 'MEI', isStarter: false, age: 21 },
    { name: 'Paulinho', position: 'ATA', isStarter: true, age: 25, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'Vitor Roque', position: 'ATA', isStarter: true, age: 21, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'Flaco López', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 25 },
    { name: 'Ramón Sosa', position: 'ATA', isStarter: false, nationality: 'country_par', age: 26 },
  ],

  // 3. Botafogo (rep 83 -> 3 key players)
  club_botafogo: [
    { name: 'Gabriel Batista', position: 'GOL', isStarter: true, age: 27 },
    { name: 'Warleson', position: 'GOL', isStarter: false, age: 29 },
    { name: 'Vitinho', position: 'LAT', isStarter: true, age: 26 },
    { name: 'Nahuel Ferraresi', position: 'ZAG', isStarter: true, nationality: 'country_ven', age: 27 },
    { name: 'Arthur Chaves', position: 'ZAG', isStarter: true, age: 25 },
    { name: 'Alex Telles', position: 'LAT', isStarter: true, age: 33, isKeyPlayer: true, abilityOffset: 2, trait: 'lider' },
    { name: 'Kaio Pantaleão', position: 'ZAG', isStarter: false, age: 30 },
    { name: 'Allan', position: 'MEI', isStarter: true, age: 35 },
    { name: 'Danilo', position: 'MEI', isStarter: true, age: 24 },
    { name: 'Cristian Medina', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 23, isKeyPlayer: true, abilityOffset: 3, trait: 'decisivo' },
    { name: 'Álvaro Montoro', position: 'MEI', isStarter: false, nationality: 'country_arg', age: 19 },
    { name: 'Edenilson', position: 'MEI', isStarter: false, age: 36 },
    { name: 'Matheus Martins', position: 'ATA', isStarter: true, age: 22 },
    { name: 'Júnior Santos', position: 'ATA', isStarter: true, age: 31, isKeyPlayer: true, abilityOffset: 3, trait: 'decisivo' },
    { name: 'Tiquinho Soares', position: 'ATA', isStarter: true, age: 35 },
    { name: 'Arthur Cabral', position: 'ATA', isStarter: false, age: 27 },
  ],

  // 4. Atletico Mineiro (rep 82 -> 3 key players)
  club_atletico_mg: [
    { name: 'Éverson', position: 'GOL', isStarter: true, age: 35, isKeyPlayer: true, abilityOffset: 2, trait: 'lider' },
    { name: 'Gabriel Delfim', position: 'GOL', isStarter: false, age: 23 },
    { name: 'Natanael', position: 'LAT', isStarter: true, age: 24 },
    { name: 'Lyanco', position: 'ZAG', isStarter: true, age: 29 },
    { name: 'Ruan Tressoldi', position: 'ZAG', isStarter: true, age: 26 },
    { name: 'Renan Lodi', position: 'LAT', isStarter: true, age: 27 },
    { name: 'Léo Duarte', position: 'ZAG', isStarter: false, age: 29 },
    { name: 'Alan Franco', position: 'MEI', isStarter: true, nationality: 'country_ecu', age: 27 },
    { name: 'Bernard', position: 'MEI', isStarter: true, age: 33 },
    { name: 'Gustavo Scarpa', position: 'MEI', isStarter: true, age: 32, isKeyPlayer: true, abilityOffset: 3, trait: 'decisivo' },
    { name: 'Alexsander', position: 'MEI', isStarter: false, age: 22 },
    { name: 'Igor Gomes', position: 'MEI', isStarter: false, age: 27 },
    { name: 'Tomás Cuello', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 26 },
    { name: 'Mateo Cassierra', position: 'ATA', isStarter: true, nationality: 'country_col', age: 28, isKeyPlayer: true, abilityOffset: 3, trait: 'decisivo' },
    { name: 'Dudu', position: 'ATA', isStarter: true, age: 34 },
    { name: 'Alan Minda', position: 'ATA', isStarter: false, nationality: 'country_ecu', age: 22 },
  ],

  // 5. Sao Paulo (rep 83 -> 3 key players)
  club_sao_paulo: [
    { name: 'Rafael', position: 'GOL', isStarter: true, age: 36, isKeyPlayer: true, abilityOffset: 2, trait: 'lider' },
    { name: 'Carlos Coronel', position: 'GOL', isStarter: false, nationality: 'country_par', age: 29 },
    { name: 'Lucas Ramon', position: 'LAT', isStarter: true, age: 32 },
    { name: 'Robert Arboleda', position: 'ZAG', isStarter: true, nationality: 'country_ecu', age: 34 },
    { name: 'Sabino', position: 'ZAG', isStarter: true, age: 29 },
    { name: 'Wendell', position: 'LAT', isStarter: true, age: 32 },
    { name: 'Rafael Tolói', position: 'ZAG', isStarter: false, nationality: 'country_ita', age: 35 },
    { name: 'Pablo Maia', position: 'MEI', isStarter: true, age: 24 },
    { name: 'Marcos Antônio', position: 'MEI', isStarter: true, age: 25 },
    { name: 'Damián Bobadilla', position: 'MEI', isStarter: true, nationality: 'country_par', age: 24 },
    { name: 'Danielzinho', position: 'MEI', isStarter: false, age: 31 },
    { name: 'Newton', position: 'MEI', isStarter: false, age: 25 },
    { name: 'Lucas Moura', position: 'ATA', isStarter: true, age: 33, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'Jonathan Calleri', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 32, isKeyPlayer: true, abilityOffset: 3, trait: 'racudo' },
    { name: 'Luciano', position: 'ATA', isStarter: true, age: 32 },
    { name: 'Ferreirinha', position: 'ATA', isStarter: false, age: 28 },
  ],

  // 6. Internacional (rep 82 -> 3 key players)
  club_internacional: [
    { name: 'Sergio Rochet', position: 'GOL', isStarter: true, nationality: 'country_uru', age: 33, isKeyPlayer: true, abilityOffset: 2, trait: 'lider' },
    { name: 'Anthoni', position: 'GOL', isStarter: false, age: 24 },
    { name: 'Braian Aguirre', position: 'LAT', isStarter: true, nationality: 'country_arg', age: 25 },
    { name: 'Guillermo Maripán', position: 'ZAG', isStarter: true, nationality: 'country_chi', age: 31 },
    { name: 'Félix Torres', position: 'ZAG', isStarter: true, nationality: 'country_ecu', age: 29 },
    { name: 'Alexandro Bernabei', position: 'LAT', isStarter: true, nationality: 'country_arg', age: 25 },
    { name: 'Gabriel Mercado', position: 'ZAG', isStarter: false, nationality: 'country_arg', age: 39 },
    { name: 'Thiago Maia', position: 'MEI', isStarter: true, age: 29 },
    { name: 'Rodrigo Villagra', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 25 },
    { name: 'Alan Patrick', position: 'MEI', isStarter: true, age: 34, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'Bruno Gomes', position: 'MEI', isStarter: false, age: 24 },
    { name: 'Bruno Tabata', position: 'MEI', isStarter: false, age: 29 },
    { name: 'Johan Carbonero', position: 'ATA', isStarter: true, nationality: 'country_col', age: 26 },
    { name: 'Rafael Borré', position: 'ATA', isStarter: true, nationality: 'country_col', age: 30, isKeyPlayer: true, abilityOffset: 3, trait: 'racudo' },
    { name: 'Vitinho', position: 'ATA', isStarter: true, age: 26 },
    { name: 'Alerrandro', position: 'ATA', isStarter: false, age: 26 },
  ],

  // 7. Corinthians (rep 82 -> 3 key players)
  club_corinthians: [
    { name: 'Hugo Souza', position: 'GOL', isStarter: true, age: 27, isKeyPlayer: true, abilityOffset: 3, trait: 'lider' },
    { name: 'Felipe Longo', position: 'GOL', isStarter: false, age: 21 },
    { name: 'Matheuzinho', position: 'LAT', isStarter: true, age: 25 },
    { name: 'André Ramalho', position: 'ZAG', isStarter: true, age: 34 },
    { name: 'Gustavo Henrique', position: 'ZAG', isStarter: true, age: 33 },
    { name: 'Matheus Bidu', position: 'LAT', isStarter: true, age: 26 },
    { name: 'Gabriel Paulista', position: 'ZAG', isStarter: false, age: 35 },
    { name: 'Raniele', position: 'MEI', isStarter: true, age: 29 },
    { name: 'Breno Bidon', position: 'MEI', isStarter: true, age: 21 },
    { name: 'Rodrigo Garro', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 28, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'André Carrillo', position: 'MEI', isStarter: false, nationality: 'country_per', age: 34 },
    { name: 'Charles', position: 'MEI', isStarter: false, age: 29 },
    { name: 'Yuri Alberto', position: 'ATA', isStarter: true, age: 25 },
    { name: 'Memphis Depay', position: 'ATA', isStarter: true, nationality: 'country_ned', age: 32, isKeyPlayer: true, abilityOffset: 5, trait: 'decisivo' },
    { name: 'Kaio César', position: 'ATA', isStarter: true, age: 22 },
    { name: 'Pedro Raul', position: 'ATA', isStarter: false, age: 29 },
  ],

  // 8. Cruzeiro (rep 80 -> 3 key players)
  club_cruzeiro: [
    { name: 'Cássio', position: 'GOL', isStarter: true, age: 38, isKeyPlayer: true, abilityOffset: 2, trait: 'lider' },
    { name: 'Léo Aragão', position: 'GOL', isStarter: false, age: 23 },
    { name: 'William', position: 'LAT', isStarter: true, age: 30 },
    { name: 'Fabrício Bruno', position: 'ZAG', isStarter: true, age: 30 },
    { name: 'João Marcelo', position: 'ZAG', isStarter: true, age: 25 },
    { name: 'Matías Viña', position: 'LAT', isStarter: true, nationality: 'country_uru', age: 28 },
    { name: 'Jonathan Jesus', position: 'ZAG', isStarter: false, age: 21 },
    { name: 'Lucas Romero', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 31 },
    { name: 'Matheus Henrique', position: 'MEI', isStarter: true, age: 28 },
    { name: 'Matheus Pereira', position: 'MEI', isStarter: true, age: 29, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'Gerson', position: 'MEI', isStarter: false, age: 28 },
    { name: 'Lucas Silva', position: 'MEI', isStarter: false, age: 33 },
    { name: 'Gabriel Pec', position: 'ATA', isStarter: true, age: 25 },
    { name: 'Kaio Jorge', position: 'ATA', isStarter: true, age: 24, isKeyPlayer: true, abilityOffset: 3, trait: 'decisivo' },
    { name: 'Luis Sinisterra', position: 'ATA', isStarter: true, nationality: 'country_col', age: 26 },
    { name: 'Bruno Rodrigues', position: 'ATA', isStarter: false, age: 29 },
  ],

  // 9. Bahia (rep 77 -> 1 key player)
  club_bahia: [
    { name: 'Ronaldo', position: 'GOL', isStarter: true, age: 29 },
    { name: 'Guido Herrera', position: 'GOL', isStarter: false, nationality: 'country_arg', age: 34 },
    { name: 'Román Gómez', position: 'LAT', isStarter: true, nationality: 'country_arg', age: 21 },
    { name: 'Kanu', position: 'ZAG', isStarter: true, age: 29 },
    { name: 'David Duarte', position: 'ZAG', isStarter: true, age: 31 },
    { name: 'Luciano Juba', position: 'LAT', isStarter: true, age: 26 },
    { name: 'Marcos Victor', position: 'ZAG', isStarter: false, age: 24 },
    { name: 'Caio Alexandre', position: 'MEI', isStarter: true, age: 27 },
    { name: 'Jean Lucas', position: 'MEI', isStarter: true, age: 27 },
    { name: 'Éverton Ribeiro', position: 'MEI', isStarter: true, age: 36, isKeyPlayer: true, abilityOffset: 3, trait: 'lider' },
    { name: 'Rodrigo Nestor', position: 'MEI', isStarter: false, age: 25 },
    { name: 'Nicolás Acevedo', position: 'MEI', isStarter: false, nationality: 'country_uru', age: 26 },
    { name: 'Erick Pulga', position: 'ATA', isStarter: true, age: 25 },
    { name: 'Alejo Véliz', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 22 },
    { name: 'Cristian Olivera', position: 'ATA', isStarter: true, nationality: 'country_uru', age: 23 },
    { name: 'Willian José', position: 'ATA', isStarter: false, age: 34 },
  ],

  // 10. Fortaleza (rep 78 -> 1 key player)
  club_fortaleza: [
    { name: 'João Ricardo', position: 'GOL', isStarter: true, age: 37, isKeyPlayer: true, abilityOffset: 3, trait: 'lider' },
    { name: 'Vinícius Silvestre', position: 'GOL', isStarter: false, age: 32 },
    { name: 'Maílton', position: 'LAT', isStarter: true, age: 27 },
    { name: 'Lucas Gazal', position: 'ZAG', isStarter: true, age: 26 },
    { name: 'Tomás Cardona', position: 'ZAG', isStarter: true, nationality: 'country_arg', age: 30 },
    { name: 'Gabriel Fuentes', position: 'LAT', isStarter: true, nationality: 'country_col', age: 29 },
    { name: 'Neris', position: 'ZAG', isStarter: false, age: 33 },
    { name: 'Lucas Sasha', position: 'MEI', isStarter: true, age: 36 },
    { name: 'Ronald', position: 'MEI', isStarter: true, age: 28 },
    { name: 'Lucas Crispim', position: 'MEI', isStarter: true, age: 31 },
    { name: 'Pierre', position: 'MEI', isStarter: false, age: 24 },
    { name: 'Rodrigo Santos', position: 'MEI', isStarter: false, age: 25 },
    { name: 'Pedro Henrique', position: 'ATA', isStarter: true, age: 35 },
    { name: 'Juan Miritello', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 27 },
    { name: 'Luiz Fernando', position: 'ATA', isStarter: true, age: 29 },
    { name: 'Nathan Fogaça', position: 'ATA', isStarter: false, age: 26 },
  ],

  // 11. Gremio (rep 80 -> 3 key players)
  club_gremio: [
    { name: 'Weverton', position: 'GOL', isStarter: true, age: 38, isKeyPlayer: true, abilityOffset: 3, trait: 'lider' },
    { name: 'Gabriel Grando', position: 'GOL', isStarter: false, age: 26 },
    { name: 'Marcos Rocha', position: 'LAT', isStarter: true, age: 37 },
    { name: 'Walter Kannemann', position: 'ZAG', isStarter: true, nationality: 'country_arg', age: 35 },
    { name: 'Fabián Balbuena', position: 'ZAG', isStarter: true, nationality: 'country_par', age: 34 },
    { name: 'Marlon', position: 'LAT', isStarter: true, age: 28 },
    { name: 'Wagner Leonardo', position: 'ZAG', isStarter: false, age: 26 },
    { name: 'Juan Nardoni', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 23 },
    { name: 'Filip Krovinović', position: 'MEI', isStarter: true, nationality: 'country_cro', age: 30 },
    { name: 'Mathías Villasanti', position: 'MEI', isStarter: true, nationality: 'country_par', age: 29, isKeyPlayer: true, abilityOffset: 3, trait: 'racudo' },
    { name: 'Dodi', position: 'MEI', isStarter: false, age: 29 },
    { name: 'Danilo Barbosa', position: 'MEI', isStarter: false, age: 30 },
    { name: 'Cristian Pavón', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 30 },
    { name: 'Martin Braithwaite', position: 'ATA', isStarter: true, nationality: 'country_den', age: 34, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'Tetê', position: 'ATA', isStarter: true, age: 26 },
    { name: 'Francis Amuzu', position: 'ATA', isStarter: false, nationality: 'country_bel', age: 26 },
  ],

  // 12. Fluminense (rep 79 -> 1 key player)
  club_fluminense: [
    { name: 'Fábio', position: 'GOL', isStarter: true, age: 42 },
    { name: 'Vitor Eudes', position: 'GOL', isStarter: false, age: 27 },
    { name: 'Samuel Xavier', position: 'LAT', isStarter: true, age: 35 },
    { name: 'Thiago Silva', position: 'ZAG', isStarter: true, age: 41, isKeyPlayer: true, abilityOffset: 4, trait: 'lider' },
    { name: 'Ignácio', position: 'ZAG', isStarter: true, age: 29 },
    { name: 'Guilherme Arana', position: 'LAT', isStarter: true, age: 28 },
    { name: 'Juan Freytes', position: 'ZAG', isStarter: false, nationality: 'country_arg', age: 26 },
    { name: 'Martinelli', position: 'MEI', isStarter: true, age: 24 },
    { name: 'Hércules', position: 'MEI', isStarter: true, age: 25 },
    { name: 'Lucho Acosta', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 31 },
    { name: 'Paulo Henrique Ganso', position: 'MEI', isStarter: false, age: 36 },
    { name: 'Facundo Bernal', position: 'MEI', isStarter: false, nationality: 'country_uru', age: 22 },
    { name: 'Agustín Canobbio', position: 'ATA', isStarter: true, nationality: 'country_uru', age: 27 },
    { name: 'Germán Cano', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 38 },
    { name: 'Jefferson Savarino', position: 'ATA', isStarter: true, nationality: 'country_ven', age: 29 },
    { name: 'John Kennedy', position: 'ATA', isStarter: false, age: 23 },
  ],

  // 13. Vasco da Gama (rep 77 -> 1 key player)
  club_vasco: [
    { name: 'Léo Jardim', position: 'GOL', isStarter: true, age: 31, isKeyPlayer: true, abilityOffset: 3, trait: 'lider' },
    { name: 'Daniel Fuzato', position: 'GOL', isStarter: false, age: 28 },
    { name: 'Paulo Henrique', position: 'LAT', isStarter: true, age: 29 },
    { name: 'Robert Renan', position: 'ZAG', isStarter: true, age: 22 },
    { name: 'Carlos Cuesta', position: 'ZAG', isStarter: true, nationality: 'country_col', age: 27 },
    { name: 'Lucas Piton', position: 'LAT', isStarter: true, age: 25 },
    { name: 'Alan Saldivia', position: 'ZAG', isStarter: false, nationality: 'country_uru', age: 23 },
    { name: 'Thiago Mendes', position: 'MEI', isStarter: true, age: 34 },
    { name: 'Santiago Sosa', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 26 },
    { name: 'Alan Lescano', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 24 },
    { name: 'Tchê Tchê', position: 'MEI', isStarter: false, age: 33 },
    { name: 'Jair', position: 'MEI', isStarter: false, age: 31 },
    { name: 'Nuno Moreira', position: 'ATA', isStarter: true, nationality: 'country_por', age: 26 },
    { name: 'Facundo Colidio', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 26 },
    { name: 'Andrés Gómez', position: 'ATA', isStarter: true, nationality: 'country_col', age: 23 },
    { name: 'David', position: 'ATA', isStarter: false, age: 30 },
  ],

  // 14. RB Bragantino (rep 74 -> 1 key player)
  club_bragantino: [
    { name: 'Cleiton', position: 'GOL', isStarter: true, age: 28 },
    { name: 'Tiago Volpi', position: 'GOL', isStarter: false, age: 35 },
    { name: "Agustín Sant'Anna", position: 'LAT', isStarter: true, nationality: 'country_uru', age: 28 },
    { name: 'Guzmán Rodríguez', position: 'ZAG', isStarter: true, nationality: 'country_uru', age: 26 },
    { name: 'Gustavo Marques', position: 'ZAG', isStarter: true, age: 24 },
    { name: 'Juninho Capixaba', position: 'LAT', isStarter: true, age: 28 },
    { name: 'Eduardo Santos', position: 'ZAG', isStarter: false, age: 28 },
    { name: 'Eric Ramires', position: 'MEI', isStarter: true, age: 25 },
    { name: 'Matheus Fernandes', position: 'MEI', isStarter: true, age: 27 },
    { name: 'Rodriguinho', position: 'MEI', isStarter: true, age: 22 },
    { name: 'Gabriel Girotto', position: 'MEI', isStarter: false, age: 33 },
    { name: 'Fabinho', position: 'MEI', isStarter: false, age: 23 },
    { name: 'Fernando', position: 'ATA', isStarter: true, age: 27 },
    { name: 'Eduardo Sasha', position: 'ATA', isStarter: true, age: 34, isKeyPlayer: true, abilityOffset: 3, trait: 'decisivo' },
    { name: 'Isidro Pitta', position: 'ATA', isStarter: true, nationality: 'country_par', age: 26 },
    { name: 'Henry Mosquera', position: 'ATA', isStarter: false, nationality: 'country_col', age: 24 },
  ],

  // 15. Athletico Paranaense (rep 76 -> 1 key player)
  club_athletico_pr: [
    { name: 'Mycael', position: 'GOL', isStarter: true, age: 21 },
    { name: 'Santos', position: 'GOL', isStarter: false, age: 36 },
    { name: 'Gilberto', position: 'LAT', isStarter: true, age: 33 },
    { name: 'Arthur Dias', position: 'ZAG', isStarter: true, age: 22 },
    { name: 'Léo Pelé', position: 'ZAG', isStarter: true, age: 30 },
    { name: 'Lucas Esquivel', position: 'LAT', isStarter: true, nationality: 'country_arg', age: 24 },
    { name: 'Carlos Terán', position: 'ZAG', isStarter: false, nationality: 'country_col', age: 25 },
    { name: 'Luiz Gustavo', position: 'MEI', isStarter: true, age: 38 },
    { name: 'Felipinho', position: 'MEI', isStarter: true, age: 24 },
    { name: 'Bruno Zapelli', position: 'MEI', isStarter: true, nationality: 'country_arg', age: 23, isKeyPlayer: true, abilityOffset: 3, trait: 'decisivo' },
    { name: 'João Cruz', position: 'MEI', isStarter: false, age: 20 },
    { name: 'Juan Portilla', position: 'MEI', isStarter: false, nationality: 'country_col', age: 27 },
    { name: 'Stiven Mendoza', position: 'ATA', isStarter: true, nationality: 'country_col', age: 33 },
    { name: 'Kevin Viveros', position: 'ATA', isStarter: true, nationality: 'country_col', age: 25 },
    { name: 'Kerwin Vargas', position: 'ATA', isStarter: true, nationality: 'country_col', age: 24 },
    { name: 'Renan Viana', position: 'ATA', isStarter: false, age: 23 },
  ],

  // 16. Vitoria (rep 70 -> 0 key players)
  club_vitoria: [
    { name: 'Lucas Arcanjo', position: 'GOL', isStarter: true },
    { name: 'Gabriel', position: 'GOL', isStarter: false },
    { name: 'Nathan Mendes', position: 'LAT', isStarter: true },
    { name: 'Camutanga', position: 'ZAG', isStarter: true },
    { name: 'Riccieli', position: 'ZAG', isStarter: true },
    { name: 'Ramon', position: 'LAT', isStarter: true },
    { name: 'Edu', position: 'ZAG', isStarter: false },
    { name: 'Gabriel Baralhas', position: 'MEI', isStarter: true },
    { name: 'Emmanuel Martínez', position: 'MEI', isStarter: true, nationality: 'country_arg' },
    { name: 'Matheuzinho', position: 'MEI', isStarter: true },
    { name: 'Tomás Pochettino', position: 'MEI', isStarter: false, nationality: 'country_arg' },
    { name: 'Caíque Gonçalves', position: 'MEI', isStarter: false },
    { name: 'Marinho', position: 'ATA', isStarter: true },
    { name: 'Renato Kayzer', position: 'ATA', isStarter: true },
    { name: 'Erick', position: 'ATA', isStarter: true },
    { name: 'Osvaldo', position: 'ATA', isStarter: false },
  ],

  // 17. Juventude (rep 68 -> 0 key players)
  club_juventude: [
    { name: 'Jandrei', position: 'GOL', isStarter: true },
    { name: 'Ruan Carneiro', position: 'GOL', isStarter: false },
    { name: 'Aderlan', position: 'LAT', isStarter: true },
    { name: 'Rodrigo Sam', position: 'ZAG', isStarter: true },
    { name: 'Messias', position: 'ZAG', isStarter: true },
    { name: 'Diogo Barbosa', position: 'LAT', isStarter: true },
    { name: 'Titi', position: 'ZAG', isStarter: false },
    { name: 'Lucas Mineiro', position: 'MEI', isStarter: true },
    { name: 'Rezende', position: 'MEI', isStarter: true },
    { name: 'Raí', position: 'MEI', isStarter: true },
    { name: 'Luis Mandaca', position: 'MEI', isStarter: false },
    { name: 'Pablo Roberto', position: 'MEI', isStarter: false },
    { name: 'Manuel Castro', position: 'ATA', isStarter: true, nationality: 'country_uru' },
    { name: 'Alisson Safira', position: 'ATA', isStarter: true },
    { name: 'Alan Kardec', position: 'ATA', isStarter: true },
    { name: 'Luis Amarilla', position: 'ATA', isStarter: false, nationality: 'country_par' },
  ],

  // 18. Ceara (rep 71 -> 0 key players)
  club_ceara: [
    { name: 'Richard', position: 'GOL', isStarter: true },
    { name: 'Luan Polli', position: 'GOL', isStarter: false },
    { name: 'Rafael Ramos', position: 'LAT', isStarter: true, nationality: 'country_por' },
    { name: 'Luiz Otávio', position: 'ZAG', isStarter: true },
    { name: 'Éder', position: 'ZAG', isStarter: true },
    { name: 'Sanchez', position: 'LAT', isStarter: true },
    { name: 'Kaique Rocha', position: 'ZAG', isStarter: false },
    { name: 'Richardson', position: 'MEI', isStarter: true },
    { name: 'Vinicius Zanocelo', position: 'MEI', isStarter: true },
    { name: 'Vina', position: 'MEI', isStarter: true },
    { name: 'Lucas Mugni', position: 'MEI', isStarter: false, nationality: 'country_arg' },
    { name: 'Matheus Araújo', position: 'MEI', isStarter: false },
    { name: 'Lenny Lobato', position: 'ATA', isStarter: true },
    { name: 'Wendel Silva', position: 'ATA', isStarter: true },
    { name: 'Lucca', position: 'ATA', isStarter: true },
    { name: 'Nicolas Careca', position: 'ATA', isStarter: false },
  ],

  // 19. Sport Recife (rep 72 -> 0 key players)
  club_sport: [
    { name: 'Thiago Couto', position: 'GOL', isStarter: true },
    { name: 'Brenno', position: 'GOL', isStarter: false },
    { name: 'Augusto Pucci', position: 'LAT', isStarter: true },
    { name: 'Rafael Thyere', position: 'ZAG', isStarter: true },
    { name: 'Marcelo Ajul', position: 'ZAG', isStarter: true },
    { name: 'Felipinho', position: 'LAT', isStarter: true },
    { name: 'Marcelo Benevenuto', position: 'ZAG', isStarter: false },
    { name: 'José Gabriel', position: 'MEI', isStarter: true },
    { name: 'Fernando Sobral', position: 'MEI', isStarter: true },
    { name: 'Juan Alano', position: 'MEI', isStarter: true },
    { name: 'Patrick de Paula', position: 'MEI', isStarter: false },
    { name: 'Willian Oliveira', position: 'MEI', isStarter: false },
    { name: 'Chrystian Barletta', position: 'ATA', isStarter: true },
    { name: 'Pedro Perotti', position: 'ATA', isStarter: true },
    { name: 'Marlon Douglas', position: 'ATA', isStarter: true },
    { name: 'Clayson', position: 'ATA', isStarter: false },
  ],

  // 20. Santos (rep 80 -> 3 key players)
  club_santos: [
    { name: 'Gabriel Brazão', position: 'GOL', isStarter: true, age: 25 },
    { name: 'João Paulo', position: 'GOL', isStarter: false, age: 30 },
    { name: 'Rodinei', position: 'LAT', isStarter: true, age: 34 },
    { name: 'Lucas Veríssimo', position: 'ZAG', isStarter: true, age: 30, isKeyPlayer: true, abilityOffset: 3, trait: 'lider' },
    { name: 'Luan Peres', position: 'ZAG', isStarter: true, age: 31 },
    { name: 'Gonzalo Escobar', position: 'LAT', isStarter: true, nationality: 'country_arg', age: 29 },
    { name: 'João Ananias', position: 'ZAG', isStarter: false, age: 21 },
    { name: 'Willian Arão', position: 'MEI', isStarter: true, age: 34 },
    { name: 'João Schmidt', position: 'MEI', isStarter: true, age: 32 },
    { name: 'Thaciano', position: 'MEI', isStarter: true, age: 30 },
    { name: 'Benjamín Rollheiser', position: 'MEI', isStarter: false, nationality: 'country_arg', age: 26 },
    { name: 'Gabriel Bontempo', position: 'MEI', isStarter: false, age: 21 },
    { name: 'Gabigol', position: 'ATA', isStarter: true, age: 29, isKeyPlayer: true, abilityOffset: 4, trait: 'decisivo' },
    { name: 'Neymar Jr.', position: 'ATA', isStarter: true, age: 34, isKeyPlayer: true, abilityOffset: 8, trait: 'decisivo' },
    { name: 'Álvaro Barreal', position: 'ATA', isStarter: true, nationality: 'country_arg', age: 25 },
    { name: 'Moisés', position: 'ATA', isStarter: false, age: 29 },
  ],

  // 21. America Mineiro (rep 70 -> 0 key players)
  club_america_mg: [
    { name: 'Gustavo', position: 'GOL', isStarter: true },
    { name: 'Bruno Brígido', position: 'GOL', isStarter: false },
    { name: 'Maguinho', position: 'LAT', isStarter: true },
    { name: 'Ricardo Silva', position: 'ZAG', isStarter: true },
    { name: 'Emerson Santos', position: 'ZAG', isStarter: true },
    { name: 'Tobías Ostchega', position: 'LAT', isStarter: true, nationality: 'country_arg' },
    { name: 'Manoel', position: 'ZAG', isStarter: false },
    { name: 'Felipe Amaral', position: 'MEI', isStarter: true },
    { name: 'Alê', position: 'MEI', isStarter: true },
    { name: 'Fernando Elizari', position: 'MEI', isStarter: true, nationality: 'country_arg' },
    { name: 'Eduardo Person', position: 'MEI', isStarter: false },
    { name: 'Gustavo Barreto', position: 'MEI', isStarter: false },
    { name: 'Matías Segovia', position: 'ATA', isStarter: true, nationality: 'country_par' },
    { name: 'Gonzalo Mastriani', position: 'ATA', isStarter: true, nationality: 'country_uru' },
    { name: 'Willian Bigode', position: 'ATA', isStarter: true },
    { name: 'Guilherme Parede', position: 'ATA', isStarter: false },
  ],

  // 22. Coritiba (rep 73 -> 0 key players)
  club_coritiba: [
    { name: 'Pedro Morisco', position: 'GOL', isStarter: true },
    { name: 'Pedro Rangel', position: 'GOL', isStarter: false },
    { name: 'Fabricio Bustos', position: 'LAT', isStarter: true, nationality: 'country_arg' },
    { name: 'Maicon', position: 'ZAG', isStarter: true },
    { name: 'Rodrigo Moledo', position: 'ZAG', isStarter: true },
    { name: 'Felipe Jonatan', position: 'LAT', isStarter: true },
    { name: 'Tiago Cóser', position: 'ZAG', isStarter: false },
    { name: 'Sebastián Gómez', position: 'MEI', isStarter: true, nationality: 'country_col' },
    { name: 'Nicolás Fonseca', position: 'MEI', isStarter: true, nationality: 'country_uru' },
    { name: 'Josué', position: 'MEI', isStarter: true, nationality: 'country_por' },
    { name: 'Thiago Santos', position: 'MEI', isStarter: false },
    { name: 'Vini Paulista', position: 'MEI', isStarter: false },
    { name: 'Lucas Ronier', position: 'ATA', isStarter: true },
    { name: 'Pedro Rocha', position: 'ATA', isStarter: true },
    { name: 'Breno Lopes', position: 'ATA', isStarter: true },
    { name: 'Keno', position: 'ATA', isStarter: false },
  ],

  // 23. Guarani (rep 66 -> 0 key players)
  club_guarani: [
    { name: 'Caíque França', position: 'GOL', isStarter: true },
    { name: 'Fernando Miguel', position: 'GOL', isStarter: false },
    { name: 'Cicinho', position: 'LAT', isStarter: true },
    { name: 'Jonathan Costa', position: 'ZAG', isStarter: true },
    { name: 'Maurício Antônio', position: 'ZAG', isStarter: true },
    { name: 'Emerson Barbosa', position: 'LAT', isStarter: true },
    { name: 'Rafael Donato', position: 'ZAG', isStarter: false },
    { name: 'Willian Farias', position: 'MEI', isStarter: true },
    { name: 'Igor Pereira', position: 'MEI', isStarter: true },
    { name: 'Diego Torres', position: 'MEI', isStarter: true, nationality: 'country_arg' },
    { name: 'João Paulo', position: 'MEI', isStarter: false },
    { name: 'Nathan Melo', position: 'MEI', isStarter: false },
    { name: 'Guilherme Cachoeira', position: 'ATA', isStarter: true },
    { name: 'Maranhão', position: 'ATA', isStarter: true },
    { name: 'Dentinho', position: 'ATA', isStarter: true },
    { name: 'Mirandinha', position: 'ATA', isStarter: false },
  ],

  // 24. Ponte Preta (rep 67 -> 0 key players)
  club_ponte_preta: [
    { name: 'Thiago Coelho', position: 'GOL', isStarter: true },
    { name: 'Vinicius Ferrari', position: 'GOL', isStarter: false },
    { name: 'Bryan Borges', position: 'LAT', isStarter: true },
    { name: 'David Braz', position: 'ZAG', isStarter: true },
    { name: 'Lucas Cunha', position: 'ZAG', isStarter: true },
    { name: 'Lucas Justen', position: 'LAT', isStarter: true },
    { name: 'Walisson Maia', position: 'ZAG', isStarter: false },
    { name: 'Pedro Martins', position: 'MEI', isStarter: true },
    { name: 'Gustavo Telles', position: 'MEI', isStarter: true },
    { name: 'Elvis', position: 'MEI', isStarter: true },
    { name: 'Cristiano', position: 'MEI', isStarter: false },
    { name: 'Ryan Andrade', position: 'MEI', isStarter: false },
    { name: 'Vitor Pernambucano', position: 'ATA', isStarter: true },
    { name: 'Herbert', position: 'ATA', isStarter: true },
    { name: 'Vitor Ribeiro', position: 'ATA', isStarter: true },
    { name: 'Léo Passos', position: 'ATA', isStarter: false },
  ],

  // 25. Portuguesa (rep 64 -> 0 key players)
  club_portuguesa: [
    { name: 'Bruno Bertinato', position: 'GOL', isStarter: true },
    { name: 'Eduardo', position: 'GOL', isStarter: false },
    { name: 'Gustavo Sciência', position: 'LAT', isStarter: true },
    { name: 'Eric Botteghin', position: 'ZAG', isStarter: true },
    { name: 'Eduardo Biazus', position: 'ZAG', isStarter: true },
    { name: 'Caio Roque', position: 'LAT', isStarter: true },
    { name: 'Carlos Lima', position: 'ZAG', isStarter: false },
    { name: 'Hudson', position: 'MEI', isStarter: true },
    { name: 'Gabriel Pires', position: 'MEI', isStarter: true },
    { name: 'Cesinha', position: 'MEI', isStarter: true },
    { name: 'Marcelo Freitas', position: 'MEI', isStarter: false },
    { name: 'Wesley Dias', position: 'MEI', isStarter: false },
    { name: 'Igor Torres', position: 'ATA', isStarter: true },
    { name: 'Matheus Cadorini', position: 'ATA', isStarter: true },
    { name: 'Cauari', position: 'ATA', isStarter: true },
    { name: 'Lohan', position: 'ATA', isStarter: false },
  ],

  // 26. Volta Redonda (rep 65 -> 0 key players)
  club_volta_redonda: [
    { name: 'Felipe Avelino', position: 'GOL', isStarter: true },
    { name: 'Deivity', position: 'GOL', isStarter: false },
    { name: 'Wellington Silva', position: 'LAT', isStarter: true },
    { name: 'Lucas Adell', position: 'ZAG', isStarter: true },
    { name: 'Alan Ferreira', position: 'ZAG', isStarter: true },
    { name: 'Jean Victor', position: 'LAT', isStarter: true },
    { name: 'Rafael Augusto', position: 'ZAG', isStarter: false },
    { name: 'Bruno Barra', position: 'MEI', isStarter: true },
    { name: 'Wagninho', position: 'MEI', isStarter: true },
    { name: 'Luciano Naninho', position: 'MEI', isStarter: true },
    { name: 'Dener', position: 'MEI', isStarter: false },
    { name: 'Du Fernandes', position: 'MEI', isStarter: false },
    { name: 'Matheus Régis', position: 'ATA', isStarter: true },
    { name: 'Rafael Furtado', position: 'ATA', isStarter: true },
    { name: 'Romarinho', position: 'ATA', isStarter: true },
    { name: 'Yamilo Zúñiga', position: 'ATA', isStarter: false, nationality: 'country_col' },
  ],

  // 27. Nova Iguacu (rep 61 -> 0 key players)
  club_nova_iguacu: [
    { name: 'Willis Mota', position: 'GOL', isStarter: true },
    { name: 'Matheus Miranda', position: 'GOL', isStarter: false },
    { name: 'Augusto', position: 'LAT', isStarter: true },
    { name: 'Davi Alves', position: 'ZAG', isStarter: true },
    { name: 'Zé Gabriel', position: 'ZAG', isStarter: true },
    { name: 'Wender', position: 'LAT', isStarter: true },
    { name: 'Daniel Zavoli', position: 'ZAG', isStarter: false },
    { name: 'Iago Lacerda', position: 'MEI', isStarter: true },
    { name: 'Sidney', position: 'MEI', isStarter: true },
    { name: 'Pedro Thomaz', position: 'MEI', isStarter: true },
    { name: 'Jorge Pedra', position: 'MEI', isStarter: false },
    { name: 'Rickelme Lopes', position: 'MEI', isStarter: false },
    { name: 'Lucas Cruz', position: 'ATA', isStarter: true },
    { name: 'Luan Capanni', position: 'ATA', isStarter: true },
    { name: 'Bill', position: 'ATA', isStarter: true },
    { name: 'Xandinho', position: 'ATA', isStarter: false },
  ],

  // 28. Nautico (rep 67 -> 0 key players)
  club_nautico: [
    { name: 'Muriel', position: 'GOL', isStarter: true },
    { name: 'Gastón Guruceaga', position: 'GOL', isStarter: false, nationality: 'country_uru' },
    { name: 'Arnaldo', position: 'LAT', isStarter: true },
    { name: 'Betão', position: 'ZAG', isStarter: true },
    { name: 'Mateus Silva', position: 'ZAG', isStarter: true },
    { name: 'Igor Fernandes', position: 'LAT', isStarter: true },
    { name: 'Wanderson', position: 'ZAG', isStarter: false },
    { name: 'Auremir', position: 'MEI', isStarter: true },
    { name: 'Wenderson', position: 'MEI', isStarter: true },
    { name: 'Jean Carlos', position: 'MEI', isStarter: true },
    { name: 'Patricio Núñez', position: 'MEI', isStarter: false, nationality: 'country_par' },
    { name: 'Ramon Carvalho', position: 'MEI', isStarter: false },
    { name: 'Vinícius', position: 'ATA', isStarter: true },
    { name: 'Paulo Sérgio', position: 'ATA', isStarter: true },
    { name: 'Júnior Todinho', position: 'ATA', isStarter: true },
    { name: 'Benjamín Borasi', position: 'ATA', isStarter: false, nationality: 'country_arg' },
  ],

  // 29. CRB (rep 66 -> 0 key players)
  club_crb: [
    { name: 'Matheus Albino', position: 'GOL', isStarter: true },
    { name: 'Vitor Caetano', position: 'GOL', isStarter: false },
    { name: 'Hereda', position: 'LAT', isStarter: true },
    { name: 'Bressan', position: 'ZAG', isStarter: true },
    { name: 'Fábio Alemão', position: 'ZAG', isStarter: true },
    { name: 'Lucas Lovat', position: 'LAT', isStarter: true },
    { name: 'Henri', position: 'ZAG', isStarter: false },
    { name: 'Crystopher', position: 'MEI', isStarter: true },
    { name: 'Geovane', position: 'MEI', isStarter: true },
    { name: 'Daniel Sampaio', position: 'MEI', isStarter: true },
    { name: 'Pedro Castro', position: 'MEI', isStarter: false },
    { name: 'Patrick de Lucca', position: 'MEI', isStarter: false },
    { name: 'Dadá Belmonte', position: 'ATA', isStarter: true },
    { name: 'Mikael', position: 'ATA', isStarter: true },
    { name: 'Douglas Baggio', position: 'ATA', isStarter: true },
    { name: 'Guilherme Pato', position: 'ATA', isStarter: false },
  ],

  // 30. ABC (rep 62 -> 0 key players)
  club_abc: [
    { name: 'Matheus Alves', position: 'GOL', isStarter: true },
    { name: 'Rodolfo Castro', position: 'GOL', isStarter: false },
    { name: 'Cayo Tenório', position: 'LAT', isStarter: true },
    { name: 'Wellington Carvalho', position: 'ZAG', isStarter: true },
    { name: 'Fabão', position: 'ZAG', isStarter: true },
    { name: 'Dudu Mandai', position: 'LAT', isStarter: true },
    { name: 'Darlan Santos', position: 'ZAG', isStarter: false },
    { name: 'Camacho', position: 'MEI', isStarter: true },
    { name: 'Wellington Reis', position: 'MEI', isStarter: true },
    { name: 'Ramires', position: 'MEI', isStarter: true },
    { name: 'Jhosefer', position: 'MEI', isStarter: false },
    { name: 'Jonathan Barbosa', position: 'MEI', isStarter: false },
    { name: 'Wallyson', position: 'ATA', isStarter: true },
    { name: 'Igor Bahia', position: 'ATA', isStarter: true },
    { name: 'Brunão', position: 'ATA', isStarter: true },
    { name: 'Esquerdinha', position: 'ATA', isStarter: false },
  ],
};
