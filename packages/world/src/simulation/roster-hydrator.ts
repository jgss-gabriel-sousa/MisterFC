import type { PrimaryPosition, SeededRng } from '@misterfc/engine';
import { calculatePlayerAbility } from '../management/ability.js';
import { recalculateClubMonthlyPayroll } from '../management/finances.js';
import type { Club, ClubRosterEntry, DatabasePack, Player } from '../schemas/index.js';

const TRAIT_POOL = ['decisivo', 'lider', 'inconsistente', 'vidro', 'racudo'] as const;

interface NamePool {
  first: ReadonlyArray<string>;
  last: ReadonlyArray<string>;
}

const BRASIL_NAME_POOL: NamePool = {
  first: [
    'Lucas', 'Gabriel', 'Matheus', 'Rafael', 'Pedro', 'Bruno', 'Gustavo', 'Thiago',
    'Leonardo', 'Felipe', 'Igor', 'Caio', 'Vitor', 'Danilo', 'Rodrigo', 'Eduardo',
    'Henrique', 'Breno', 'Renato', 'Fabio',
  ],
  last: [
    'Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Almeida', 'Ferreira',
    'Ribeiro', 'Carvalho', 'Gomes', 'Martins', 'Rocha', 'Barbosa', 'Mendes', 'Teixeira',
    'Nunes', 'Moura', 'Castro', 'Duarte',
  ],
};

const RIOPLATENSE_NAME_POOL: NamePool = {
  first: [
    'Santiago', 'Mateo', 'Facundo', 'Lautaro', 'Julian', 'Agustin', 'Franco', 'Joaquin',
    'Nicolas', 'Emiliano', 'Maximiliano', 'Ignacio', 'Sebastian', 'Tomas', 'Rodrigo', 'Diego',
  ],
  last: [
    'Gomez', 'Rodriguez', 'Fernandez', 'Lopez', 'Martinez', 'Diaz', 'Perez', 'Sanchez',
    'Romero', 'Sosa', 'Torres', 'Alvarez', 'Benitez', 'Acosta', 'Morales', 'Medina',
  ],
};

const ANDINO_NAME_POOL: NamePool = {
  first: [
    'Andres', 'Camilo', 'Brayan', 'Jhon', 'Cristian', 'Esteban', 'Oscar', 'Fabian',
    'Nelson', 'Willy', 'Edwin', 'Mauricio', 'Renzo', 'Alvaro', 'Darwin', 'Hector',
  ],
  last: [
    'Rojas', 'Vargas', 'Castillo', 'Herrera', 'Quintero', 'Salazar', 'Paredes', 'Reyes',
    'Ramirez', 'Cardenas', 'Mendoza', 'Guerrero', 'Aguilar', 'Ortega', 'Valdez', 'Chavez',
  ],
};

const MEXICO_CARIBE_NAME_POOL: NamePool = {
  first: [
    'Erick', 'Luis', 'Jorge', 'Javier', 'Jesus', 'Cesar', 'Hector', 'Angel',
    'Omar', 'Raul', 'Alan', 'Diego', 'Ivan', 'Marco', 'Kevin', 'Bryan',
  ],
  last: [
    'Hernandez', 'Garcia', 'Jimenez', 'Vega', 'Delgado', 'Campos', 'Cruz', 'Ramos',
    'Fuentes', 'Escobar', 'Montoya', 'Pacheco', 'Nunez', 'Salgado', 'Rivas', 'Bustos',
  ],
};

const BRITISH_NAME_POOL: NamePool = {
  first: [
    'Callum', 'Oliver', 'Mason', 'Lewis', 'Connor', 'Nathan', 'Owen', 'Ben',
    'Liam', 'Sam', 'Charlie', 'Ryan', 'George', 'Dylan', 'Alex', 'Toby',
  ],
  last: [
    'Clarke', 'Taylor', 'Bennett', 'Hughes', 'Morgan', 'Foster', 'Ward', 'Carter',
    'Turner', 'Cooper', 'Baker', 'Brooks', 'Hayes', 'Mitchell', 'Parker', 'Grant',
  ],
};

const ANGLO_NORTH_OCEANIA_POOL: NamePool = {
  first: [
    'Tyler', 'Caleb', 'Jordan', 'Ethan', 'Noah', 'Gavin', 'Logan', 'Hunter',
    'Cole', 'Blake', 'Austin', 'Devon', 'Mitch', 'Cameron', 'Lachlan', 'Hamish',
  ],
  last: [
    'Reynolds', 'Brooks', 'Sanders', 'Price', 'Russell', 'Griffin', 'Reed', 'Bailey',
    'Coleman', 'Powell', 'Henderson', 'Watson', 'Campbell', 'Stewart', 'Fraser', 'Kelly',
  ],
};

const HISPANIC_NAME_POOL: NamePool = {
  first: [
    'Alejandro', 'Pablo', 'Carlos', 'Sergio', 'Iker', 'Adrian', 'Ruben', 'Mario',
    'Javier', 'Victor', 'Hugo', 'Daniel', 'Raul', 'Marcos', 'Aitor', 'Unai',
  ],
  last: [
    'Navarro', 'Romero', 'Serrano', 'Molina', 'Suarez', 'Blanco', 'Ortega', 'Dominguez',
    'Rubio', 'Nunez', 'Garrido', 'Calvo', 'Iglesias', 'Gil', 'Prieto', 'Pascual',
  ],
};

const PORTUGAL_NAME_POOL: NamePool = {
  first: [
    'Diogo', 'Tiago', 'Rui', 'Nuno', 'Andre', 'Goncalo', 'Miguel', 'Ricardo',
    'Joao', 'Duarte', 'Afonso', 'Vasco', 'Martim', 'Tomas', 'Bernardo', 'Francisco',
  ],
  last: [
    'Monteiro', 'Moreira', 'Pinto', 'Correia', 'Sousa', 'Marques', 'Lopes', 'Neves',
    'Nogueira', 'Machado', 'Azevedo', 'Fonseca', 'Coelho', 'Tavares', 'Cunha', 'Borges',
  ],
};

const ITALY_NAME_POOL: NamePool = {
  first: [
    'Nicolo', 'Federico', 'Alessandro', 'Lorenzo', 'Matteo', 'Davide', 'Andrea', 'Giacomo',
    'Marco', 'Riccardo', 'Samuele', 'Francesco', 'Luca', 'Stefano', 'Pietro', 'Simone',
  ],
  last: [
    'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci',
    'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Rizzo', 'Lombardi',
  ],
};

const GERMAN_NAME_POOL: NamePool = {
  first: [
    'Lukas', 'Maximilian', 'Tobias', 'Stefan', 'Jonas', 'Philipp', 'Fabian', 'Niklas',
    'Jan', 'Timo', 'Felix', 'Simon', 'Marvin', 'Patrick', 'Sebastian', 'Moritz',
  ],
  last: [
    'Mueller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker',
    'Schulz', 'Hoffmann', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Neumann',
  ],
};

const FRENCH_NAME_POOL: NamePool = {
  first: [
    'Julien', 'Romain', 'Clement', 'Maxime', 'Baptiste', 'Thomas', 'Florian', 'Damien',
    'Quentin', 'Kevin', 'Vincent', 'Mathieu', 'Loic', 'Benoit', 'Cedric', 'Sebastien',
  ],
  last: [
    'Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand',
    'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Roux', 'Girard',
  ],
};

const DUTCH_NAME_POOL: NamePool = {
  first: [
    'Daan', 'Bram', 'Sem', 'Thijs', 'Stijn', 'Sander', 'Jeroen', 'Wouter',
    'Bas', 'Ruben', 'Martijn', 'Niels', 'Rick', 'Jordi', 'Sven', 'Kevin',
  ],
  last: [
    'De Jong', 'Jansen', 'De Vries', 'Van Dijk', 'Bakker', 'Visser', 'Smit', 'Meijer',
    'De Boer', 'Mulder', 'De Groot', 'Bos', 'Vos', 'Peters', 'Hendriks', 'Koster',
  ],
};

const NORDIC_NAME_POOL: NamePool = {
  first: [
    'Mikkel', 'Anders', 'Kasper', 'Erik', 'Oskar', 'Viktor', 'Filip', 'Henrik',
    'Jonas', 'Martin', 'Sander', 'Tobias', 'Emil', 'Lukas', 'Niklas', 'Rasmus',
  ],
  last: [
    'Hansen', 'Nielsen', 'Jensen', 'Larsson', 'Andersson', 'Johansson', 'Olsson', 'Berg',
    'Solberg', 'Bakke', 'Lindqvist', 'Svensson', 'Holm', 'Dahl', 'Nyman', 'Strand',
  ],
};

const SLAVIC_EAST_NAME_POOL: NamePool = {
  first: [
    'Luka', 'Marko', 'Ivan', 'Nikola', 'Stefan', 'Filip', 'Tomas', 'Jakub',
    'Piotr', 'Marek', 'Andrij', 'Oleh', 'Davor', 'Goran', 'Milan', 'Matej',
  ],
  last: [
    'Kovacic', 'Novak', 'Horvat', 'Babic', 'Petrovic', 'Kowalski', 'Nowak', 'Wisniewski',
    'Dvorak', 'Svoboda', 'Kolar', 'Shevchenko', 'Kovalenko', 'Bondarenko', 'Popovic', 'Jovanovic',
  ],
};

const TURKISH_NAME_POOL: NamePool = {
  first: [
    'Emre', 'Kerem', 'Burak', 'Ozan', 'Mert', 'Kaan', 'Yusuf', 'Can',
    'Deniz', 'Arda', 'Eren', 'Furkan', 'Tolga', 'Serkan', 'Umut', 'Berke',
  ],
  last: [
    'Yilmaz', 'Kaya', 'Demir', 'Celik', 'Sahin', 'Yildiz', 'Ozturk', 'Aydin',
    'Ozdemir', 'Arslan', 'Dogan', 'Kilic', 'Aslan', 'Cetin', 'Kara', 'Koc',
  ],
};

const ARABIC_NAME_POOL: NamePool = {
  first: [
    'Youssef', 'Karim', 'Mehdi', 'Hakim', 'Tarik', 'Nabil', 'Samir', 'Omar',
    'Amine', 'Rami', 'Walid', 'Faisal', 'Salman', 'Khalid', 'Nasser', 'Majed',
  ],
  last: [
    'Benali', 'Mansour', 'Haddad', 'Farah', 'Nassar', 'Al-Harbi', 'Al-Qahtani', 'Al-Dawsari',
    'Sabry', 'El-Sayed', 'Hassan', 'Ibrahim', 'Tazi', 'Berrada', 'Khalfan', 'Zaki',
  ],
};

const IRAN_NAME_POOL: NamePool = {
  first: [
    'Ali', 'Reza', 'Amir', 'Hossein', 'Saeed', 'Milad', 'Omid', 'Vahid',
    'Ehsan', 'Majid', 'Pouya', 'Armin', 'Navid', 'Farhad', 'Kaveh', 'Saman',
  ],
  last: [
    'Mohammadi', 'Hosseini', 'Ahmadi', 'Karimi', 'Rezaei', 'Moradi', 'Rahimi', 'Jafari',
    'Sadeghi', 'Kiani', 'Gholami', 'Teymourian', 'Azizi', 'Bagheri', 'Hosseinpour', 'Nouri',
  ],
};

const AFRICA_SUB_NAME_POOL: NamePool = {
  first: [
    'Kofi', 'Kwame', 'Samuel', 'Emmanuel', 'Moussa', 'Ibrahima', 'Cheikh', 'Pape',
    'Sadio', 'Didier', 'Yaya', 'Franck', 'Eric', 'Andre', 'Wilfried', 'Chidi',
  ],
  last: [
    'Diallo', 'Traore', 'Diop', 'Ndiaye', 'Mensah', 'Boateng', 'Appiah', 'Okafor',
    'Nwosu', 'Eze', 'Koulibaly', 'Cisse', 'Bamba', 'Kone', 'Kamara', 'Balde',
  ],
};

const ANGOLA_NAME_POOL: NamePool = {
  first: [
    'Wilson', 'Gelson', 'Zito', 'Ary', 'Fredy', 'Bastos', 'Kialonda', 'Domingos',
    'Manuel', 'Antonio', 'Carlos', 'Helder', 'Paulo', 'Nuno', 'Toto', 'Benvindo',
  ],
  last: [
    'Gaspar', 'Quissanga', 'Cabamba', 'Kanga', 'Mabululu', 'Nteka', 'Show', 'Dala',
    'Pedro', 'Costa', 'Fernandes', 'Baptista', 'Mateus', 'Carneiro', 'Gomes', 'Santos',
  ],
};

const JAPAN_NAME_POOL: NamePool = {
  first: [
    'Haruto', 'Sota', 'Ren', 'Yuto', 'Riku', 'Takumi', 'Kaito', 'Shota',
    'Daiki', 'Kenta', 'Ryo', 'Yuji', 'Kazuki', 'Naoki', 'Taro', 'Hayato',
  ],
  last: [
    'Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura',
    'Kobayashi', 'Kato', 'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue',
  ],
};

const KOREA_NAME_POOL: NamePool = {
  first: [
    'Min-jun', 'Seo-jun', 'Do-yun', 'Ji-hoon', 'Hyun-woo', 'Jun-seo', 'Seung-min', 'Tae-hyun',
    'Dong-hyun', 'Sung-min', 'Jae-sung', 'Woo-young', 'Sang-ho', 'Kang-in', 'Hyeon-u', 'Ki-sung',
  ],
  last: [
    'Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon',
    'Jang', 'Lim', 'Han', 'Oh', 'Seo', 'Shin', 'Kwon', 'Hwang',
  ],
};

const DEFAULT_LATAM_NAME_POOL: NamePool = RIOPLATENSE_NAME_POOL;

const NAME_POOLS_BY_COUNTRY: Readonly<Record<string, NamePool>> = {
  country_bra: BRASIL_NAME_POOL,
  country_arg: RIOPLATENSE_NAME_POOL,
  country_uru: RIOPLATENSE_NAME_POOL,
  country_par: RIOPLATENSE_NAME_POOL,
  country_col: ANDINO_NAME_POOL,
  country_chi: ANDINO_NAME_POOL,
  country_ecu: ANDINO_NAME_POOL,
  country_per: ANDINO_NAME_POOL,
  country_ven: ANDINO_NAME_POOL,
  country_bol: ANDINO_NAME_POOL,
  country_eng: BRITISH_NAME_POOL,
  country_sco: BRITISH_NAME_POOL,
  country_esp: HISPANIC_NAME_POOL,
  country_por: PORTUGAL_NAME_POOL,
  country_ita: ITALY_NAME_POOL,
  country_ger: GERMAN_NAME_POOL,
  country_aut: GERMAN_NAME_POOL,
  country_sui: GERMAN_NAME_POOL,
  country_fra: FRENCH_NAME_POOL,
  country_bel: FRENCH_NAME_POOL,
  country_ned: DUTCH_NAME_POOL,
  country_den: NORDIC_NAME_POOL,
  country_swe: NORDIC_NAME_POOL,
  country_nor: NORDIC_NAME_POOL,
  country_cro: SLAVIC_EAST_NAME_POOL,
  country_srb: SLAVIC_EAST_NAME_POOL,
  country_pol: SLAVIC_EAST_NAME_POOL,
  country_ukr: SLAVIC_EAST_NAME_POOL,
  country_cze: SLAVIC_EAST_NAME_POOL,
  country_tur: TURKISH_NAME_POOL,
  country_mex: MEXICO_CARIBE_NAME_POOL,
  country_crc: MEXICO_CARIBE_NAME_POOL,
  country_jam: MEXICO_CARIBE_NAME_POOL,
  country_usa: ANGLO_NORTH_OCEANIA_POOL,
  country_can: ANGLO_NORTH_OCEANIA_POOL,
  country_aus: ANGLO_NORTH_OCEANIA_POOL,
  country_nzl: ANGLO_NORTH_OCEANIA_POOL,
  country_mar: ARABIC_NAME_POOL,
  country_egy: ARABIC_NAME_POOL,
  country_ksa: ARABIC_NAME_POOL,
  country_irn: IRAN_NAME_POOL,
  country_sen: AFRICA_SUB_NAME_POOL,
  country_nga: AFRICA_SUB_NAME_POOL,
  country_civ: AFRICA_SUB_NAME_POOL,
  country_cmr: AFRICA_SUB_NAME_POOL,
  country_gha: AFRICA_SUB_NAME_POOL,
  country_ang: ANGOLA_NAME_POOL,
  country_jpn: JAPAN_NAME_POOL,
  country_kor: KOREA_NAME_POOL,
};

const AUTO_SQUAD_TEMPLATE: ReadonlyArray<{ position: PrimaryPosition; isStarter: boolean }> = [
  { position: 'GOL', isStarter: true },
  { position: 'GOL', isStarter: false },
  { position: 'LAT', isStarter: true },
  { position: 'ZAG', isStarter: true },
  { position: 'ZAG', isStarter: true },
  { position: 'LAT', isStarter: true },
  { position: 'ZAG', isStarter: false },
  { position: 'MEI', isStarter: true },
  { position: 'MEI', isStarter: true },
  { position: 'MEI', isStarter: true },
  { position: 'MEI', isStarter: false },
  { position: 'MEI', isStarter: false },
  { position: 'ATA', isStarter: true },
  { position: 'ATA', isStarter: true },
  { position: 'ATA', isStarter: true },
  { position: 'ATA', isStarter: false },
];

function pickUniqueCountryName(
  countryId: string,
  usedNames: Set<string>,
  rng: SeededRng,
): string {
  const pool = NAME_POOLS_BY_COUNTRY[countryId] ?? DEFAULT_LATAM_NAME_POOL;
  for (let attempt = 0; attempt < 64; attempt++) {
    const first = pool.first[rng.nextInt(0, pool.first.length - 1)]!;
    const last = pool.last[rng.nextInt(0, pool.last.length - 1)]!;
    const candidate = `${first} ${last}`;
    const normalized = normalizePlayerName(candidate);
    if (!usedNames.has(normalized)) {
      usedNames.add(normalized);
      return candidate;
    }
  }
  let suffix = 2;
  const fallbackBase = `${pool.first[0]!} ${pool.last[0]!}`;
  while (usedNames.has(normalizePlayerName(`${fallbackBase} ${suffix}`))) {
    suffix++;
  }
  const fallback = `${fallbackBase} ${suffix}`;
  usedNames.add(normalizePlayerName(fallback));
  return fallback;
}

function planMissingAutoSlots(
  existingPros: ReadonlyArray<Player>,
): Array<{ position: PrimaryPosition; isStarter: boolean }> {
  const unmatchedByPos: Record<PrimaryPosition, number> = {
    GOL: 0,
    ZAG: 0,
    LAT: 0,
    MEI: 0,
    ATA: 0,
  };
  let existingStarters = 0;
  for (const p of existingPros) {
    unmatchedByPos[p.position]++;
    if (p.isStarter) {
      existingStarters++;
    }
  }

  const slotsToGenerate: Array<{ position: PrimaryPosition; isStarter: boolean }> = [];
  for (const tpl of AUTO_SQUAD_TEMPLATE) {
    if (unmatchedByPos[tpl.position] > 0) {
      unmatchedByPos[tpl.position]--;
      continue;
    }
    slotsToGenerate.push({ position: tpl.position, isStarter: tpl.isStarter });
  }

  // Garante minimo de 2 goleiros e 16 profissionais no total
  const gkPlanned =
    existingPros.filter((p) => p.position === 'GOL').length +
    slotsToGenerate.filter((s) => s.position === 'GOL').length;
  for (let i = gkPlanned; i < 2; i++) {
    slotsToGenerate.push({ position: 'GOL', isStarter: i === 0 && existingStarters < 11 });
  }

  const fillerPositions: ReadonlyArray<PrimaryPosition> = ['MEI', 'ZAG', 'ATA', 'LAT'];
  let fillerIdx = 0;
  while (existingPros.length + slotsToGenerate.length < AUTO_SQUAD_TEMPLATE.length) {
    slotsToGenerate.push({
      position: fillerPositions[fillerIdx % fillerPositions.length]!,
      isStarter: false,
    });
    fillerIdx++;
  }

  // Ajusta marcadores de titularidade para totalizar exatamente 11 titulares quando possivel
  let totalStarters = existingStarters + slotsToGenerate.filter((s) => s.isStarter).length;
  if (totalStarters > 11) {
    for (let i = slotsToGenerate.length - 1; i >= 0 && totalStarters > 11; i--) {
      if (slotsToGenerate[i]!.isStarter && slotsToGenerate[i]!.position !== 'GOL') {
        slotsToGenerate[i]!.isStarter = false;
        totalStarters--;
      }
    }
    for (let i = slotsToGenerate.length - 1; i >= 0 && totalStarters > 11; i--) {
      if (slotsToGenerate[i]!.isStarter) {
        slotsToGenerate[i]!.isStarter = false;
        totalStarters--;
      }
    }
  } else if (totalStarters < 11) {
    for (let i = 0; i < slotsToGenerate.length && totalStarters < 11; i++) {
      if (!slotsToGenerate[i]!.isStarter && slotsToGenerate[i]!.position !== 'GOL') {
        slotsToGenerate[i]!.isStarter = true;
        totalStarters++;
      }
    }
    for (let i = 0; i < slotsToGenerate.length && totalStarters < 11; i++) {
      if (!slotsToGenerate[i]!.isStarter) {
        slotsToGenerate[i]!.isStarter = true;
        totalStarters++;
      }
    }
  }

  return slotsToGenerate;
}

export function normalizePlayerName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function clampAttr(value: number): number {
  return Math.max(1, Math.min(100, Math.round(value)));
}

function buildGeneratedPlayerId(
  clubId: string,
  index: number,
  usedIds: Set<string>,
): string {
  const clubSlug = clubId.replace(/^club_/, '').replace(/[^a-z0-9_]/g, '_');
  const baseId = `ply_${clubSlug}_${String(index + 1).padStart(2, '0')}`;
  if (!usedIds.has(baseId)) {
    usedIds.add(baseId);
    return baseId;
  }
  let suffix = 2;
  while (usedIds.has(`${baseId}_${suffix}`)) {
    suffix++;
  }
  const uniqueId = `${baseId}_${suffix}`;
  usedIds.add(uniqueId);
  return uniqueId;
}

function generatePositionalAttributes(
  position: PrimaryPosition,
  targetAbility: number,
  rng: SeededRng,
) {
  if (position === 'GOL') {
    return {
      isGoalkeeper: true as const,
      attributes: {
        reflexos: clampAttr(targetAbility + rng.nextInt(-2, 3)),
        jogoAereo: clampAttr(targetAbility + rng.nextInt(-3, 2)),
        saidaComPes: clampAttr(targetAbility + rng.nextInt(-7, 2)),
        agilidade: clampAttr(targetAbility + rng.nextInt(-2, 2)),
        fisico: clampAttr(targetAbility + rng.nextInt(-4, 2)),
        posicionamento: clampAttr(targetAbility + rng.nextInt(-2, 3)),
        defesaPenaltis: clampAttr(targetAbility + rng.nextInt(-4, 4)),
      },
    };
  }

  switch (position) {
    case 'ZAG':
      return {
        isGoalkeeper: false as const,
        attributes: {
          finalizacao: clampAttr(targetAbility + rng.nextInt(-24, -14)),
          passe: clampAttr(targetAbility + rng.nextInt(-4, 2)),
          drible: clampAttr(targetAbility + rng.nextInt(-10, -2)),
          defesa: clampAttr(targetAbility + rng.nextInt(1, 5)),
          velocidade: clampAttr(targetAbility + rng.nextInt(-6, 1)),
          fisico: clampAttr(targetAbility + rng.nextInt(0, 4)),
          visaoJogo: clampAttr(targetAbility + rng.nextInt(-6, 1)),
        },
      };
    case 'LAT':
      return {
        isGoalkeeper: false as const,
        attributes: {
          finalizacao: clampAttr(targetAbility + rng.nextInt(-20, -10)),
          passe: clampAttr(targetAbility + rng.nextInt(-3, 3)),
          drible: clampAttr(targetAbility + rng.nextInt(-4, 2)),
          defesa: clampAttr(targetAbility + rng.nextInt(-1, 4)),
          velocidade: clampAttr(targetAbility + rng.nextInt(1, 5)),
          fisico: clampAttr(targetAbility + rng.nextInt(-2, 3)),
          visaoJogo: clampAttr(targetAbility + rng.nextInt(-5, 2)),
        },
      };
    case 'MEI':
      return {
        isGoalkeeper: false as const,
        attributes: {
          finalizacao: clampAttr(targetAbility + rng.nextInt(-8, 2)),
          passe: clampAttr(targetAbility + rng.nextInt(1, 5)),
          drible: clampAttr(targetAbility + rng.nextInt(-2, 4)),
          defesa: clampAttr(targetAbility + rng.nextInt(-8, 4)),
          velocidade: clampAttr(targetAbility + rng.nextInt(-5, 2)),
          fisico: clampAttr(targetAbility + rng.nextInt(-4, 3)),
          visaoJogo: clampAttr(targetAbility + rng.nextInt(0, 5)),
        },
      };
    case 'ATA':
      return {
        isGoalkeeper: false as const,
        attributes: {
          finalizacao: clampAttr(targetAbility + rng.nextInt(1, 5)),
          passe: clampAttr(targetAbility + rng.nextInt(-6, 1)),
          drible: clampAttr(targetAbility + rng.nextInt(-1, 4)),
          defesa: clampAttr(targetAbility + rng.nextInt(-28, -16)),
          velocidade: clampAttr(targetAbility + rng.nextInt(0, 4)),
          fisico: clampAttr(targetAbility + rng.nextInt(-3, 3)),
          visaoJogo: clampAttr(targetAbility + rng.nextInt(-6, 1)),
        },
      };
  }
}

function buildProceduralPlayer(
  club: Club,
  entry: ClubRosterEntry,
  index: number,
  usedIds: Set<string>,
  rng: SeededRng,
): Player {
  const repBase = Math.max(45, Math.min(92, Math.round(club.reputation * 0.94)));
  const targetAbility = entry.isStarter
    ? Math.max(48, Math.min(94, repBase + rng.nextInt(-2, 3)))
    : Math.max(42, Math.min(86, repBase - rng.nextInt(5, 10)));

  const age = entry.age ?? (entry.isStarter ? rng.nextInt(22, 31) : rng.nextInt(18, 32));
  const posData = generatePositionalAttributes(entry.position, targetAbility, rng);
  const currentAbility = calculatePlayerAbility({
    position: entry.position,
    isGoalkeeper: posData.isGoalkeeper,
    attributes: posData.attributes,
  });

  const potentialBoost = age <= 22 ? rng.nextInt(6, 13) : rng.nextInt(1, 5);
  const hiddenPotential = Math.max(currentAbility, Math.min(96, currentAbility + potentialBoost));
  const ageFactor = age <= 21 ? 1.2 : age <= 27 ? 1.0 : age <= 31 ? 0.75 : 0.4;
  const marketValue = Math.round(currentAbility * currentAbility * 900 * ageFactor);
  const starterWageMult = entry.isStarter ? 1.15 : 0.85;
  const monthlyWage = Math.round((12_000 + currentAbility * 1_650) * starterWageMult);
  const preferredSide =
    entry.position === 'LAT'
      ? rng.next() < 0.5
        ? ('direito' as const)
        : ('esquerdo' as const)
      : entry.position === 'ZAG' || entry.position === 'GOL'
        ? ('centro' as const)
        : rng.next() < 0.35
          ? ('esquerdo' as const)
          : rng.next() < 0.7
            ? ('direito' as const)
            : ('ambos' as const);
  const preferredFoot =
    preferredSide === 'esquerdo'
      ? ('esquerdo' as const)
      : rng.next() < 0.22
        ? ('esquerdo' as const)
        : ('direito' as const);
  const monthsOptions = [12, 18, 24] as const;
  const monthsRemaining = monthsOptions[rng.nextInt(0, monthsOptions.length - 1)]!;
  const trait = TRAIT_POOL[rng.nextInt(0, TRAIT_POOL.length - 1)]!;
  const id = entry.playerId && !usedIds.has(entry.playerId)
    ? (usedIds.add(entry.playerId), entry.playerId)
    : buildGeneratedPlayerId(club.id, index, usedIds);

  const common = {
    id,
    name: entry.name,
    nationality: entry.nationality ?? club.countryId,
    age,
    clubId: club.id,
    position: entry.position,
    secondaryPositions: [],
    preferredFoot,
    preferredSide,
    traits: [trait],
    currentAbility,
    hiddenPotential,
    marketValue,
    moral: entry.isStarter ? 78 : 72,
    energy: 100,
    status: 'disponivel' as const,
    injuryDaysRemaining: 0,
    suspensionGamesRemaining: 0,
    isYouth: false,
    isStarter: entry.isStarter,
    starTier: currentAbility >= 86 ? ('estrela' as const) : ('nenhuma' as const),
    contract: {
      clubId: club.id,
      monthlyWage,
      monthsRemaining,
      durationMonths: 24 as const,
      releaseClause: marketValue * 2,
      sellOnPercentage: 0,
      isOnLoan: false,
    },
    careerHistory: [],
  };

  if (posData.isGoalkeeper) {
    return {
      ...common,
      isGoalkeeper: true,
      attributes: posData.attributes,
    };
  }

  return {
    ...common,
    isGoalkeeper: false,
    attributes: posData.attributes,
  };
}

/**
 * Hidrata `database.players` gerando deterministicamente os jogadores presentes em `club.roster`
 * que nao constam na lista de jogadores principais (`players.json`), usando `club.reputation`
 * e o marcador `isStarter` para calibrar atributos. Idempotente para bancos ja hidratados.
 */
export function hydrateDatabasePlayers(
  database: DatabasePack,
  rng: SeededRng,
): DatabasePack {
  const usedIds = new Set<string>();
  const playersById = new Map<string, Player>();
  const playersByClubAndName = new Map<string, Player>();

  for (const player of database.players) {
    usedIds.add(player.id);
    playersById.set(player.id, player);
    player.currentAbility = calculatePlayerAbility(player);
    if (player.clubId) {
      playersByClubAndName.set(
        `${player.clubId}::${normalizePlayerName(player.name)}`,
        player,
      );
    }
  }

  for (const club of database.clubs) {
    let generatedForClub = false;
    const roster = club.roster ?? [];

    for (let idx = 0; idx < roster.length; idx++) {
      const entry = roster[idx]!;
      const byId = entry.playerId ? playersById.get(entry.playerId) : undefined;
      const byName = playersByClubAndName.get(
        `${club.id}::${normalizePlayerName(entry.name)}`,
      );
      const existing = byId ?? byName;

      if (existing) {
        if (existing.isStarter === undefined) {
          existing.isStarter = entry.isStarter;
        }
        continue;
      }

      const generated = buildProceduralPlayer(club, entry, idx, usedIds, rng);
      database.players.push(generated);
      playersById.set(generated.id, generated);
      playersByClubAndName.set(
        `${club.id}::${normalizePlayerName(generated.name)}`,
        generated,
      );
      generatedForClub = true;
    }

    const clubPros = database.players.filter((p) => p.clubId === club.id && !p.isYouth);
    const isCompletelyEmpty = clubPros.length === 0 && roster.length === 0;
    const shouldAutoFill = isCompletelyEmpty || club.autoGenerateRoster === true;

    if (shouldAutoFill) {
      const usedNames = new Set(clubPros.map((p) => normalizePlayerName(p.name)));
      const missingSlots = planMissingAutoSlots(clubPros);
      let nextIndex = roster.length + clubPros.length;

      for (const slot of missingSlots) {
        const entry: ClubRosterEntry = {
          name: pickUniqueCountryName(club.countryId, usedNames, rng),
          position: slot.position,
          isStarter: slot.isStarter,
        };
        const generated = buildProceduralPlayer(club, entry, nextIndex++, usedIds, rng);
        database.players.push(generated);
        playersById.set(generated.id, generated);
        playersByClubAndName.set(
          `${club.id}::${normalizePlayerName(generated.name)}`,
          generated,
        );
        generatedForClub = true;
      }
    }

    if (generatedForClub) {
      const clubPlayers = database.players.filter((p) => p.clubId === club.id);
      recalculateClubMonthlyPayroll(club, clubPlayers);
    }
  }

  return database;
}
