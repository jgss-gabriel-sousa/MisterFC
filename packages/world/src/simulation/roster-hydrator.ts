import type { PrimaryPosition, SeededRng } from '@misterfc/engine';
import { calculatePlayerAbility } from '../management/ability.js';
import { recalculateClubMonthlyPayroll } from '../management/finances.js';
import type { Club, ClubRosterEntry, DatabasePack, Player } from '../schemas/index.js';

const TRAIT_POOL = ['decisivo', 'lider', 'inconsistente', 'vidro', 'racudo'] as const;

interface NamePool {
  first: ReadonlyArray<string>;
  last: ReadonlyArray<string>;
}

const DEFAULT_LATAM_NAME_POOL: NamePool = {
  first: [
    'Santiago', 'Mateo', 'Facundo', 'Lautaro', 'Julian', 'Agustin', 'Franco', 'Joaquin',
    'Nicolas', 'Emiliano', 'Maximiliano', 'Ignacio', 'Sebastian', 'Tomas', 'Rodrigo', 'Diego',
  ],
  last: [
    'Gomez', 'Rodriguez', 'Fernandez', 'Lopez', 'Martinez', 'Diaz', 'Perez', 'Sanchez',
    'Romero', 'Sosa', 'Torres', 'Alvarez', 'Benitez', 'Acosta', 'Morales', 'Medina',
  ],
};

const NAME_POOLS_BY_COUNTRY: Readonly<Record<string, NamePool>> = {
  country_bra: {
    first: [
      'Lucas', 'Gabriel', 'Matheus', 'Rafael', 'Pedro', 'Bruno', 'Gustavo', 'Thiago',
      'Leonardo', 'Felipe', 'Igor', 'Caio', 'Vitor', 'Danilo', 'Rodrigo', 'Eduardo',
    ],
    last: [
      'Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Almeida', 'Ferreira',
      'Ribeiro', 'Carvalho', 'Gomes', 'Martins', 'Rocha', 'Barbosa', 'Mendes', 'Teixeira',
    ],
  },
  country_eng: {
    first: [
      'Harry', 'Jude', 'Bukayo', 'Phil', 'Declan', 'Cole', 'Jack', 'Trent',
      'Mason', 'Marcus', 'Callum', 'Ollie', 'Luke', 'Reece', 'Jordan', 'Lewis',
    ],
    last: [
      'Kane', 'Bellingham', 'Walker', 'Stones', 'Rice', 'Foden', 'Palmer', 'Bowen',
      'Watkins', 'Grealish', 'Trippier', 'Ward', 'Clarke', 'Taylor', 'Bennett', 'Hughes',
    ],
  },
  country_esp: {
    first: [
      'Rodri', 'Pedri', 'Gavi', 'Lamine', 'Alvaro', 'Dani', 'Mikel', 'Ferran',
      'Nico', 'Marc', 'Iago', 'Pablo', 'Carlos', 'Unai', 'Sergio', 'Aleix',
    ],
    last: [
      'Hernandez', 'Morata', 'Olmo', 'Merino', 'Oyarzabal', 'Torres', 'Williams', 'Ruiz',
      'Simon', 'Laporte', 'Navas', 'Grimaldo', 'Cubarsi', 'Baena', 'Soler', 'Gaya',
    ],
  },
  country_ita: {
    first: [
      'Nicolo', 'Federico', 'Alessandro', 'Gianluigi', 'Lorenzo', 'Matteo', 'Davide', 'Andrea',
      'Giacomo', 'Marco', 'Riccardo', 'Samuele', 'Francesco', 'Luca', 'Stefano', 'Pietro',
    ],
    last: [
      'Barella', 'Bastoni', 'Chiesa', 'Donnarumma', 'Pellegrini', 'Dimarco', 'Frattesi', 'Raspadori',
      'Scamacca', 'Calafiori', 'Tonali', 'Ricci', 'Bellanova', 'Locatelli', 'Acerbi', 'Mancini',
    ],
  },
  country_ger: {
    first: [
      'Jamal', 'Florian', 'Joshua', 'Kai', 'Ilkay', 'Antonio', 'Leroy', 'Serge',
      'Leon', 'Nico', 'Julian', 'Robert', 'Jonathan', 'David', 'Pascal', 'Maximilian',
    ],
    last: [
      'Musiala', 'Wirtz', 'Kimmich', 'Havertz', 'Gundogan', 'Rudiger', 'Sane', 'Gnabry',
      'Goretzka', 'Schlotterbeck', 'Brandt', 'Andrich', 'Tah', 'Raum', 'Gross', 'Beier',
    ],
  },
  country_fra: {
    first: [
      'Kylian', 'Antoine', 'Ousmane', 'Aurelien', 'Eduardo', 'William', 'Jules', 'Theo',
      'Olivier', 'Marcus', 'Randal', 'Bradley', 'Adrien', 'Ibrahima', 'Benjamin', 'Lucas',
    ],
    last: [
      'Mbappe', 'Griezmann', 'Dembele', 'Tchouameni', 'Camavinga', 'Saliba', 'Kounde', 'Hernandez',
      'Giroud', 'Thuram', 'Barcola', 'Rabiot', 'Konate', 'Pavard', 'Maignan', 'Fofana',
    ],
  },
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
