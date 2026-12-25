import type {
  PlayerMatchState,
  PlayerRole,
  PrimaryPosition,
  TeamSheet,
} from '@misterfc/engine';
import { calculatePlayerAbility } from '../../management/ability.js';
import type { Country, NationalTeamCallUp, Player } from '../../schemas/index.js';
import { toPlayerMatchState } from '../../simulation/team-sheet-builder.js';
import {
  DEFAULT_NATIONAL_TACTICS,
  FILL_IN_TEMPLATE,
  NATIONAL_SQUAD_MAX_SIZE,
  SQUAD_POSITION_QUOTAS,
  getCountryBaseRating,
  sanitizeIdPart,
} from './constants.js';

export interface NationalSquadSelection {
  country: Country;
  players: Player[];
  starterIds: string[];
  realPlayerCount: number;
  averageAbility: number;
  isCustom: boolean;
}

function defaultRoleForPos(pos: PrimaryPosition): PlayerRole {
  switch (pos) {
    case 'GOL':
      return 'goleiro';
    case 'ZAG':
      return 'rebatedor';
    case 'LAT':
      return 'defensivo';
    case 'MEI':
      return 'boxToBox';
    case 'ATA':
      return 'pivo';
  }
}

function buildTempFillInMatchPlayer(
  country: Country,
  idx: number,
  position: PrimaryPosition,
  rating: number,
): PlayerMatchState {
  const safeVal = Math.max(40, Math.min(92, Math.round(rating)));
  const id = `nt_fill_${sanitizeIdPart(country.id)}_${idx}`;
  const isGk = position === 'GOL';
  const base = {
    id,
    name: `${country.code} ${position} ${idx + 1}`,
    position,
    secondaryPositions: [],
    preferredFoot: 'direito' as const,
    preferredSide:
      position === 'LAT'
        ? idx % 2 === 0
          ? ('direito' as const)
          : ('esquerdo' as const)
        : ('centro' as const),
    assignedPosition: position,
    assignedSide:
      position === 'LAT'
        ? idx % 2 === 0
          ? ('direito' as const)
          : ('esquerdo' as const)
        : ('centro' as const),
    role: defaultRoleForPos(position),
    traits: ['racudo' as const],
    energy: 95,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
  };

  if (isGk) {
    return {
      ...base,
      isGoalkeeper: true,
      attributes: {
        reflexos: safeVal,
        jogoAereo: safeVal,
        saidaComPes: Math.max(40, safeVal - 4),
        agilidade: safeVal,
        fisico: safeVal,
        posicionamento: safeVal,
        defesaPenaltis: safeVal,
      },
    };
  }

  return {
    ...base,
    isGoalkeeper: false,
    attributes: {
      finalizacao: position === 'ATA' ? Math.min(95, safeVal + 3) : Math.max(40, safeVal - 5),
      passe: position === 'MEI' ? Math.min(95, safeVal + 3) : safeVal,
      drible: position === 'ATA' || position === 'MEI' ? safeVal : Math.max(40, safeVal - 4),
      defesa:
        position === 'ZAG' || position === 'LAT'
          ? Math.min(95, safeVal + 3)
          : Math.max(40, safeVal - 8),
      velocidade: position === 'LAT' || position === 'ATA' ? Math.min(95, safeVal + 2) : safeVal,
      fisico: safeVal,
      visaoJogo: position === 'MEI' ? Math.min(95, safeVal + 2) : Math.max(40, safeVal - 3),
    },
  };
}

export function compareNationalCandidates(a: Player, b: Player): number {
  const abDiff = calculatePlayerAbility(b) - calculatePlayerAbility(a);
  if (abDiff !== 0) return abDiff;
  if (b.currentAbility !== a.currentAbility) return b.currentAbility - a.currentAbility;
  if (b.moral !== a.moral) return b.moral - a.moral;
  return a.name.localeCompare(b.name);
}

/**
 * Seleciona dinamicamente os melhores jogadores de um pais presentes no banco global (sem cadastro separado).
 * Se houver convocacao manual valida, prioriza os atletas indicados e completa o restante automaticamente.
 */
export function selectBestNationalSquad(
  country: Country,
  allPlayers: ReadonlyArray<Player>,
  options?: { maxSize?: number; customPlayerIds?: ReadonlyArray<string> },
): Player[] {
  const maxSize = Math.max(11, Math.min(26, options?.maxSize ?? NATIONAL_SQUAD_MAX_SIZE));
  const compatriots = allPlayers.filter((p) => p.nationality === country.id);
  if (compatriots.length === 0) return [];

  const ordered = [...compatriots].sort((a, b) => {
    const tier = (p: Player): number => {
      if (!p.isYouth && p.status === 'disponivel' && p.injuryDaysRemaining === 0) return 0;
      if (!p.isYouth) return 1;
      return 2;
    };
    const tierDiff = tier(a) - tier(b);
    if (tierDiff !== 0) return tierDiff;
    return compareNationalCandidates(a, b);
  });

  const byId = new Map(ordered.map((p) => [p.id, p]));
  const chosen: Player[] = [];
  const chosenIds = new Set<string>();

  if (options?.customPlayerIds && options.customPlayerIds.length > 0) {
    for (const id of options.customPlayerIds) {
      if (chosen.length >= maxSize) break;
      const candidate = byId.get(id);
      if (candidate && !chosenIds.has(candidate.id)) {
        chosen.push(candidate);
        chosenIds.add(candidate.id);
      }
    }
  }

  const positions: ReadonlyArray<PrimaryPosition> = ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];
  for (const pos of positions) {
    const quota = SQUAD_POSITION_QUOTAS[pos];
    let current = chosen.filter((p) => p.position === pos).length;
    for (const candidate of ordered) {
      if (current >= quota || chosen.length >= maxSize) break;
      if (!chosenIds.has(candidate.id) && candidate.position === pos) {
        chosen.push(candidate);
        chosenIds.add(candidate.id);
        current++;
      }
    }
  }

  for (const candidate of ordered) {
    if (chosen.length >= maxSize) break;
    if (!chosenIds.has(candidate.id)) {
      chosen.push(candidate);
      chosenIds.add(candidate.id);
    }
  }

  return chosen.sort(compareNationalCandidates);
}

function pickStartingEleven(squad: ReadonlyArray<Player>): Player[] {
  const chosen: Player[] = [];
  const usedIds = new Set<string>();

  const gk = squad.find((p) => p.isGoalkeeper);
  if (gk) {
    chosen.push(gk);
    usedIds.add(gk.id);
  }

  const pick = (positions: ReadonlyArray<PrimaryPosition>, target: number) => {
    let count = chosen.filter((p) => positions.includes(p.position)).length;
    for (const p of squad) {
      if (count >= target || chosen.length >= 11) break;
      if (!usedIds.has(p.id) && !p.isGoalkeeper && positions.includes(p.position)) {
        chosen.push(p);
        usedIds.add(p.id);
        count++;
      }
    }
  };

  pick(['ZAG'], 2);
  pick(['LAT'], 2);
  pick(['MEI'], 3);
  pick(['ATA'], 3);

  for (const p of squad) {
    if (chosen.length >= 11) break;
    if (!usedIds.has(p.id)) {
      chosen.push(p);
      usedIds.add(p.id);
    }
  }

  return chosen;
}

/**
 * Retorna a convocacao completa de uma selecao (automatica por padrao ou customizada se houver).
 */
export function getNationalTeamSquad(
  country: Country,
  allPlayers: ReadonlyArray<Player>,
  customCallUp?: NationalTeamCallUp,
): NationalSquadSelection {
  const isCustom = Boolean(customCallUp?.isCustom && customCallUp.playerIds.length > 0);
  const players = selectBestNationalSquad(country, allPlayers, {
    customPlayerIds: isCustom ? customCallUp?.playerIds : undefined,
  });
  const starters = pickStartingEleven(players);
  const baseRating = getCountryBaseRating(country.id);
  const averageAbility =
    players.length > 0
      ? Math.round(players.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / players.length)
      : baseRating;

  return {
    country,
    players,
    starterIds: starters.map((p) => p.id),
    realPlayerCount: players.length,
    averageAbility,
    isCustom,
  };
}

/**
 * Monta um TeamSheet valido para a Match Engine usando os melhores atletas reais do pais.
 * Completa temporariamente apenas se o pais tiver menos de 16 atletas (ou 0 goleiros) no banco,
 * sem adicionar jogadores sinteticos ao save.database.players.
 */
export function buildNationalTeamSheet(
  country: Country,
  allPlayers: ReadonlyArray<Player>,
  options?: { customCallUp?: NationalTeamCallUp; rankingPoints?: number },
): TeamSheet {
  const squad = getNationalTeamSquad(country, allPlayers, options?.customCallUp);
  const baseRating = getCountryBaseRating(country.id);

  const realStarters = pickStartingEleven(squad.players);
  const realStarterIds = new Set(realStarters.map((p) => p.id));
  const realBench = squad.players.filter((p) => !realStarterIds.has(p.id)).slice(0, 7);

  const starters: PlayerMatchState[] = realStarters.map((p, idx) => {
    const slotKey = `slot_${idx + 1}`;
    const role =
      DEFAULT_NATIONAL_TACTICS.roleBySlot[
        slotKey as keyof typeof DEFAULT_NATIONAL_TACTICS.roleBySlot
      ];
    return toPlayerMatchState(p, role);
  });
  const bench: PlayerMatchState[] = realBench.map((p) => toPlayerMatchState(p));

  let fillIdx = 0;
  if (!starters.some((s) => s.isGoalkeeper)) {
    const tempGk = buildTempFillInMatchPlayer(country, fillIdx++, 'GOL', baseRating);
    if (starters.length >= 11) {
      starters[0] = tempGk;
    } else {
      starters.unshift(tempGk);
    }
  }

  while (starters.length < 11) {
    const templatePos = FILL_IN_TEMPLATE[fillIdx % FILL_IN_TEMPLATE.length] ?? 'MEI';
    const pos = templatePos === 'GOL' ? 'MEI' : templatePos;
    const jitter = (fillIdx % 5) - 2;
    starters.push(buildTempFillInMatchPlayer(country, fillIdx++, pos, baseRating + jitter));
  }

  while (bench.length < 5) {
    const templatePos =
      FILL_IN_TEMPLATE[(starters.length + bench.length) % FILL_IN_TEMPLATE.length] ?? 'MEI';
    const jitter = -3 - (bench.length % 3);
    bench.push(buildTempFillInMatchPlayer(country, fillIdx++, templatePos, baseRating + jitter));
  }

  const strengthRep = Math.max(45, Math.min(96, Math.round((squad.averageAbility + baseRating) / 2)));

  return {
    clubId: `nt_${sanitizeIdPart(country.id)}`,
    name: country.name,
    starters: starters.slice(0, 11),
    bench: bench.slice(0, 7),
    tactics: {
      ...DEFAULT_NATIONAL_TACTICS,
      roleBySlot: { ...DEFAULT_NATIONAL_TACTICS.roleBySlot },
    },
    reputation: strengthRep,
    fanTrust: 75,
  };
}
