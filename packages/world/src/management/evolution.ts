import type { PrimaryPosition, SeededRng } from '@misterfc/engine';
import type {
  Club,
  Manager,
  MonthlyTrainingFocus,
  Player,
  SaveGame,
} from '../schemas/index.js';
import { calculatePlayerAbility } from './ability.js';
import { recalculateClubMonthlyPayroll } from './finances.js';
import { getClubAnnualSponsorshipTotal } from './sponsorships.js';

export const MAX_YOUTH_ACADEMY_SIZE = 18;

const NEWGEN_FIRST_NAMES = [
  'Caua', 'Enzo', 'Breno', 'Vini', 'Kauã', 'Davi', 'Murilo', 'Ruan',
  'Luan', 'Heitor', 'Yuri', 'Yan', 'Joao', 'Ryan', 'Henrique', 'Arthur',
];

const NEWGEN_LAST_NAMES = [
  'Nunes', 'Campos', 'Moura', 'Castro', 'Duarte', 'Pinto', 'Sales', 'Vieira',
  'Cavalcanti', 'Correia', 'Barros', 'Neves', 'Machado', 'Freitas', 'Borges', 'Lopes',
];

const TRAITS = ['decisivo', 'lider', 'inconsistente', 'vidro', 'racudo'] as const;

function clampAttr(v: number): number {
  return Math.max(1, Math.min(100, Math.round(v)));
}

export function recalculatePlayerAbilityAndValue(player: Player): void {
  player.currentAbility = calculatePlayerAbility(player);

  const ageFactor =
    player.age <= 21 ? 1.2 : player.age <= 27 ? 1.0 : player.age <= 31 ? 0.75 : 0.4;
  player.marketValue = Math.round(player.currentAbility * player.currentAbility * 900 * ageFactor);
}

function getOutfieldFocusKeys(
  focus: MonthlyTrainingFocus,
): Array<keyof Extract<Player, { isGoalkeeper: false }>['attributes']> {
  switch (focus) {
    case 'condicionamento':
      return ['fisico', 'velocidade'];
    case 'finalizacao':
      return ['finalizacao', 'drible'];
    case 'defesa':
      return ['defesa', 'fisico'];
    case 'bolaParada':
      return ['finalizacao', 'visaoJogo'];
    case 'entrosamento':
      return ['passe', 'visaoJogo'];
  }
}

/**
 * Aplica o treino mensal (foco coletivo + ate 3 jovens) e a curva etaria:
 * sub-21 acelerado pela Base, maduros desacelerando ate o teto e declinio a partir dos 32 anos.
 */
export function processMonthlyTraining(save: SaveGame, rng: SeededRng): void {
  const clubsById = new Map(save.database.clubs.map((c) => [c.id, c]));

  for (const player of save.database.players) {
    if (!player.clubId) {
      continue;
    }
    const club = clubsById.get(player.clubId);
    if (!club) {
      continue;
    }

    if (player.age >= 32) {
      // Curva etaria descendente a partir dos 32 anos
      const declineChance = Math.min(0.85, 0.22 + (player.age - 32) * 0.09);
      if (rng.next() < declineChance) {
        if (player.isGoalkeeper) {
          player.attributes.agilidade = clampAttr(player.attributes.agilidade - 1);
          player.attributes.fisico = clampAttr(player.attributes.fisico - 1);
          if (player.age >= 35 && rng.next() < 0.45) {
            player.attributes.reflexos = clampAttr(player.attributes.reflexos - 1);
          }
        } else {
          player.attributes.velocidade = clampAttr(player.attributes.velocidade - 1);
          player.attributes.fisico = clampAttr(player.attributes.fisico - 1);
          if (player.age >= 35 && rng.next() < 0.4) {
            player.attributes.drible = clampAttr(player.attributes.drible - 1);
          }
        }
        recalculatePlayerAbilityAndValue(player);
      }
      continue;
    }

    if (player.currentAbility >= player.hiddenPotential) {
      continue;
    }

    const baseInfraBonus = 0.8 + club.infrastructure.base * 0.16;
    const isIndividualYouthFocus = club.individualYouthFocusIds.includes(player.id);
    const focusBoost = isIndividualYouthFocus ? 1.65 : 1;

    let ageGrowthRate: number;
    if (player.age <= 20) {
      ageGrowthRate = 0.42 * baseInfraBonus;
    } else if (player.age <= 24) {
      ageGrowthRate = 0.28 * (0.9 + club.infrastructure.base * 0.08);
    } else {
      ageGrowthRate = 0.12;
    }

    // Mais dificil evoluir quando ja esta acima de 88
    const ceilingFriction = player.currentAbility >= 88 ? 0.35 : player.currentAbility >= 80 ? 0.7 : 1;
    const growthChance = Math.min(0.9, ageGrowthRate * focusBoost * ceilingFriction);

    if (rng.next() < growthChance) {
      if (player.isGoalkeeper) {
        const gkKeys: Array<keyof typeof player.attributes> = [
          'reflexos',
          'posicionamento',
          'jogoAereo',
          'agilidade',
          'defesaPenaltis',
        ];
        const key = gkKeys[rng.nextInt(0, gkKeys.length - 1)]!;
        player.attributes[key] = clampAttr(player.attributes[key] + 1);
      } else {
        const focusKeys = getOutfieldFocusKeys(club.monthlyTrainingFocus);
        const key = focusKeys[rng.nextInt(0, focusKeys.length - 1)]!;
        player.attributes[key] = clampAttr(player.attributes[key] + 1);
        if (isIndividualYouthFocus && rng.next() < 0.5) {
          const secondKey = focusKeys[rng.nextInt(0, focusKeys.length - 1)]!;
          player.attributes[secondKey] = clampAttr(player.attributes[secondKey] + 1);
        }
      }
      recalculatePlayerAbilityAndValue(player);
    }

    if (club.monthlyTrainingFocus === 'entrosamento' && rng.next() < 0.3) {
      player.moral = Math.min(100, player.moral + 1);
    }
  }
}

/**
 * Gera safra anual de newgens na Academia de Base (teto 18 juniores, qualidade escalando com Base).
 */
export function generateAnnualNewgens(
  club: Club,
  currentYear: number,
  rng: SeededRng,
  startSeq: number,
  count = 2,
  existingAcademyPlayers: ReadonlyArray<Player> = [],
): Player[] {
  const availableSlots = Math.max(0, MAX_YOUTH_ACADEMY_SIZE - club.youthAcademyPlayerIds.length);
  const toCreate = Math.min(count, availableSlots);
  if (toCreate === 0) {
    return [];
  }

  const baseLevel = Math.max(1, Math.min(5, club.infrastructure.base));
  const hasAcademyGk = existingAcademyPlayers.some((p) => p.isGoalkeeper);
  const positions: PrimaryPosition[] = ['ZAG', 'LAT', 'MEI', 'ATA'];
  const created: Player[] = [];

  for (let i = 0; i < toCreate; i++) {
    const pos: PrimaryPosition =
      !hasAcademyGk && i === 0 ? 'GOL' : positions[rng.nextInt(0, positions.length - 1)]!;
    const age = rng.nextInt(16, 18);
    const baseAbility = clampAttr(42 + baseLevel * 3 + rng.nextInt(0, 12));
    const potential = clampAttr(
      Math.max(baseAbility + 8, 58 + baseLevel * 5 + rng.nextInt(0, 14)),
    );
    const first = NEWGEN_FIRST_NAMES[rng.nextInt(0, NEWGEN_FIRST_NAMES.length - 1)]!;
    const last = NEWGEN_LAST_NAMES[rng.nextInt(0, NEWGEN_LAST_NAMES.length - 1)]!;
    const trait = TRAITS[rng.nextInt(0, TRAITS.length - 1)]!;
    const id = `ply_ng_${currentYear}_${startSeq + i}`;
    const wage = Math.round(5_000 + baseAbility * 400);
    const marketValue = Math.round(baseAbility * baseAbility * 950);

    const common = {
      id,
      name: `${first} ${last}`,
      nationality: club.countryId,
      age,
      clubId: club.id,
      position: pos,
      secondaryPositions: [],
      preferredFoot: rng.next() < 0.25 ? ('esquerdo' as const) : ('direito' as const),
      preferredSide: pos === 'LAT' ? (rng.next() < 0.5 ? ('direito' as const) : ('esquerdo' as const)) : ('centro' as const),
      traits: [trait],
      currentAbility: baseAbility,
      hiddenPotential: potential,
      marketValue,
      moral: 78,
      energy: 100,
      status: 'disponivel' as const,
      injuryDaysRemaining: 0,
      suspensionGamesRemaining: 0,
      isYouth: true,
      starTier: potential >= 90 ? ('estrela' as const) : ('nenhuma' as const),
      contract: {
        clubId: club.id,
        monthlyWage: wage,
        monthsRemaining: 24,
        durationMonths: 24 as const,
        releaseClause: marketValue * 2,
        sellOnPercentage: 0,
        isOnLoan: false,
      },
      careerHistory: [],
    };

    const newgen: Player =
      pos === 'GOL'
        ? {
            ...common,
            isGoalkeeper: true,
            attributes: {
              reflexos: clampAttr(baseAbility + rng.nextInt(-2, 4)),
              jogoAereo: clampAttr(baseAbility + rng.nextInt(-3, 3)),
              saidaComPes: clampAttr(baseAbility + rng.nextInt(-5, 2)),
              agilidade: clampAttr(baseAbility + rng.nextInt(-2, 3)),
              fisico: clampAttr(baseAbility + rng.nextInt(-3, 3)),
              posicionamento: clampAttr(baseAbility + rng.nextInt(-2, 4)),
              defesaPenaltis: clampAttr(baseAbility + rng.nextInt(-3, 4)),
            },
          }
        : {
            ...common,
            isGoalkeeper: false,
            attributes: {
              finalizacao: clampAttr(baseAbility + (pos === 'ATA' ? 5 : -5)),
              passe: clampAttr(baseAbility + (pos === 'MEI' ? 5 : 0)),
              drible: clampAttr(baseAbility + (pos === 'ATA' || pos === 'MEI' ? 3 : -6)),
              defesa: clampAttr(baseAbility + (pos === 'ZAG' || pos === 'LAT' ? 6 : -12)),
              velocidade: clampAttr(baseAbility + (pos === 'LAT' || pos === 'ATA' ? 5 : -2)),
              fisico: clampAttr(baseAbility + (pos === 'ZAG' ? 4 : 0)),
              visaoJogo: clampAttr(baseAbility + (pos === 'MEI' ? 5 : -2)),
            },
          };

    recalculatePlayerAbilityAndValue(newgen);
    newgen.hiddenPotential = clampAttr(
      Math.max(newgen.currentAbility + 8, newgen.hiddenPotential),
    );
    newgen.contract.releaseClause = newgen.marketValue * 2;
    club.youthAcademyPlayerIds.push(newgen.id);
    created.push(newgen);
  }

  return created;
}

export function promoteYouthPlayer(club: Club, player: Player): boolean {
  if (!player.isYouth || player.clubId !== club.id) {
    return false;
  }

  player.isYouth = false;
  player.contract.durationMonths = 24;
  player.contract.monthsRemaining = 24;
  const sustainableCap = Math.max(10_000, getClubAnnualSponsorshipTotal(club) / (12 * 18));
  player.contract.monthlyWage = Math.round(
    Math.min(sustainableCap, 6_000 + player.currentAbility * 1_000),
  );

  club.youthAcademyPlayerIds = club.youthAcademyPlayerIds.filter((id) => id !== player.id);
  club.individualYouthFocusIds = club.individualYouthFocusIds.filter((id) => id !== player.id);
  return true;
}

/**
 * Renovacao anual do mundo: envelhecimento, aposentadorias (gerando novos tecnicos),
 * safra de newgens e promocoes automaticas na IA mantendo todos os elencos validos.
 */
export function processAnnualSquadRenewal(save: SaveGame, rng: SeededRng): void {
  const year = save.season.year;
  const humanClubIds = new Set<string>();
  for (const mgr of save.database.managers) {
    mgr.age = Math.min(85, mgr.age + 1);
    if (mgr.isHuman && mgr.clubId) {
      humanClubIds.add(mgr.clubId);
    }
  }

  const clubsById = new Map(save.database.clubs.map((c) => [c.id, c]));

  // 1) Envelhece todos os atletas
  for (const player of save.database.players) {
    player.age = Math.min(48, player.age + 1);
  }

  // 2) Avalia aposentadorias (32+), garantindo que nenhum clube fique abaixo do minimo legal
  const retiredIds = new Set<string>();
  let managerSeq = 1;

  for (const club of save.database.clubs) {
    const isHumanClub = humanClubIds.has(club.id);
    const clubPros = save.database.players.filter((p) => p.clubId === club.id && !p.isYouth);
    let gkCount = clubPros.filter((p) => p.isGoalkeeper).length;
    let outfieldCount = clubPros.filter((p) => !p.isGoalkeeper).length;

    for (const player of clubPros) {
      if (player.age < 32) {
        continue;
      }
      if (isHumanClub && player.age < 44) {
        // Times humanos escolhem manualmente aposentar a partir dos 32 anos
        continue;
      }

      if (player.isGoalkeeper && gkCount <= 1) {
        continue;
      }
      if (!player.isGoalkeeper && outfieldCount <= 11) {
        continue;
      }

      const retireChance =
        player.age >= 38 ? 1 : Math.min(0.85, 0.12 + (player.age - 32) * 0.14);

      if (rng.next() < retireChance) {
        retiredIds.add(player.id);
        save.retiredPlayerIds.push(player.id);
        if (player.isGoalkeeper) gkCount--;
        else outfieldCount--;

        if (rng.next() < 0.35) {
          const newManager: Manager = {
            id: `mgr_ex_${year}_${managerSeq++}`,
            name: player.name,
            nationality: player.nationality,
            age: Math.max(32, player.age),
            isHuman: false,
            clubId: null,
            nationalTeamId: null,
            rankingPoints: Math.round(player.currentAbility * 0.5),
            titlesCount: 0,
            isFormerPlayer: true,
            formerPlayerId: player.id,
            careerHistory: [],
            matchesAtCurrentClub: 0,
            unemployedWeeks: 0,
            boardWarningActive: false,
          };
          save.database.managers.push(newManager);
        }
      }
    }
  }

  if (retiredIds.size > 0) {
    save.database.players = save.database.players.filter((p) => !retiredIds.has(p.id));
    for (const club of save.database.clubs) {
      if (club.roster && club.roster.length > 0) {
        club.roster = club.roster.filter(
          (entry) => !entry.playerId || !retiredIds.has(entry.playerId),
        );
      }
    }
  }

  // Limita tecnicos desempregados antigos para manter save leve em 30 temporadas
  const employedManagers = save.database.managers.filter(
    (m) => m.clubId !== null || m.nationalTeamId !== null || m.isHuman,
  );
  const freeManagers = save.database.managers
    .filter((m) => m.clubId === null && m.nationalTeamId === null && !m.isHuman)
    .sort((a, b) => b.rankingPoints - a.rankingPoints)
    .slice(0, 25);
  save.database.managers = [...employedManagers, ...freeManagers];

  // 3) Gera nova safra de newgens e promove jovens em clubes da IA
  let newgenSeq = 1;
  for (const club of save.database.clubs) {
    const academy = save.database.players.filter((p) => p.clubId === club.id && p.isYouth);
    const created = generateAnnualNewgens(club, year, rng, newgenSeq, 2, academy);
    newgenSeq += created.length;
    save.database.players.push(...created);

    const isHumanClub = humanClubIds.has(club.id);
    if (!isHumanClub) {
      const clubPlayers = save.database.players.filter((p) => p.clubId === club.id);
      const pros = clubPlayers.filter((p) => !p.isYouth);
      let proGks = pros.filter((p) => p.isGoalkeeper).length;
      let proOutfield = pros.filter((p) => !p.isGoalkeeper).length;
      const academyUpdated = clubPlayers.filter((p) => p.isYouth);

      for (const youth of academyUpdated) {
        const needsGk = youth.isGoalkeeper && proGks < 2;
        const needsOutfield = !youth.isGoalkeeper && proOutfield < 14;
        if (youth.age >= 21 || needsGk || needsOutfield) {
          promoteYouthPlayer(club, youth);
          if (youth.isGoalkeeper) proGks++;
          else proOutfield++;
        }
      }

      // Garante tamanho enxuto de elenco IA (dispensa excedente velho se > 24 profissionais)
      const updatedPros = save.database.players.filter((p) => p.clubId === club.id && !p.isYouth);
      if (updatedPros.length > 24) {
        const gks = updatedPros.filter((p) => p.isGoalkeeper);
        const outfield = updatedPros.filter((p) => !p.isGoalkeeper).sort((a, b) => b.currentAbility - a.currentAbility);
        const keepIds = new Set([
          ...gks.slice(0, 3).map((g) => g.id),
          ...outfield.slice(0, 20).map((o) => o.id),
        ]);
        save.database.players = save.database.players.filter(
          (p) => p.clubId !== club.id || p.isYouth || keepIds.has(p.id),
        );
      }

      const finalClub = clubsById.get(club.id);
      if (finalClub) {
        recalculateClubMonthlyPayroll(
          finalClub,
          save.database.players.filter((p) => p.clubId === finalClub.id),
        );
      }
    }
  }
}
