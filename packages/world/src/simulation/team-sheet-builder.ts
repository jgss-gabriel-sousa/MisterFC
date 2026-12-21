import type {
  PlayerMatchState,
  PlayerRole,
  PreferredSide,
  PrimaryPosition,
  TeamSheet,
} from '@misterfc/engine';
import type { Club, Player, Rivalry } from '../schemas/index.js';

export interface CustomLineupOverride {
  starterIds?: ReadonlyArray<string>;
  benchIds?: ReadonlyArray<string>;
  assignedPositions?: Readonly<Record<string, PrimaryPosition>>;
  assignedSides?: Readonly<Record<string, PreferredSide>>;
  roles?: Readonly<Record<string, PlayerRole>>;
}

function defaultRoleForPosition(position: PrimaryPosition): PlayerRole {
  switch (position) {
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

export function toPlayerMatchState(
  player: Player,
  role?: PlayerRole,
  assignedPosition?: PrimaryPosition,
  assignedSide?: PreferredSide,
): PlayerMatchState {
  const effectiveRole = role ?? defaultRoleForPosition(assignedPosition ?? player.position);
  const effPos = assignedPosition ?? player.position;
  const effSide = assignedSide ?? player.preferredSide;
  if (player.isGoalkeeper) {
    return {
      id: player.id,
      name: player.name,
      position: player.position,
      secondaryPositions: [...player.secondaryPositions],
      preferredFoot: player.preferredFoot,
      preferredSide: player.preferredSide,
      assignedPosition: effPos,
      assignedSide: effSide,
      role: effectiveRole,
      traits: [...player.traits],
      energy: player.energy,
      moral: player.moral,
      yellowCards: 0,
      redCard: false,
      injured: false,
      isGoalkeeper: true,
      attributes: { ...player.attributes },
    };
  }

  return {
    id: player.id,
    name: player.name,
    position: player.position,
    secondaryPositions: [...player.secondaryPositions],
    preferredFoot: player.preferredFoot,
    preferredSide: player.preferredSide,
    assignedPosition: effPos,
    assignedSide: effSide,
    role: effectiveRole,
    traits: [...player.traits],
    energy: player.energy,
    moral: player.moral,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: false,
    attributes: { ...player.attributes },
  };
}

/**
 * Monta um TeamSheet valido (11 titulares + banco) filtrando jogadores indisponiveis.
 * Aceita customLineup opcional para preservar escalacao e funcoes definidas pelo jogador humano.
 */
export function buildClubTeamSheet(
  club: Club,
  clubPlayers: ReadonlyArray<Player>,
  customLineup?: CustomLineupOverride,
): TeamSheet {
  const isPlayerAvailable = (p: Player) =>
    !p.isYouth &&
    p.status === 'disponivel' &&
    p.suspensionGamesRemaining === 0 &&
    p.injuryDaysRemaining === 0;

  const byId = new Map(clubPlayers.map((p) => [p.id, p]));
  const comparePlayers = (a: Player, b: Player): number =>
    b.currentAbility - a.currentAbility ||
    Number(Boolean(b.isStarter)) - Number(Boolean(a.isStarter));
  const available = clubPlayers.filter(isPlayerAvailable).sort(comparePlayers);

  const fallbackPool =
    available.length >= 11
      ? available
      : [...clubPlayers].filter((p) => !p.isYouth).sort(comparePlayers);

  const chosen: Player[] = [];
  const chosenIds = new Set<string>();

  if (customLineup?.starterIds && customLineup.starterIds.length > 0) {
    for (const id of customLineup.starterIds) {
      if (chosen.length >= 11) break;
      const p = byId.get(id);
      if (p && !p.isYouth && !chosenIds.has(p.id) && (isPlayerAvailable(p) || available.length < 11)) {
        chosen.push(p);
        chosenIds.add(p.id);
      }
    }
  }

  if (chosen.length < 11) {
    const goalkeepers = fallbackPool.filter((p) => p.isGoalkeeper && !chosenIds.has(p.id));
    const outfield = fallbackPool.filter((p) => !p.isGoalkeeper && !chosenIds.has(p.id));

    if (!chosen.some((p) => p.isGoalkeeper)) {
      if (goalkeepers.length > 0) {
        const gk = goalkeepers[0]!;
        chosen.push(gk);
        chosenIds.add(gk.id);
      } else if (outfield.length > 0 && chosen.length === 0) {
        const emergencyGk = outfield[outfield.length - 1]!;
        chosen.push(emergencyGk);
        chosenIds.add(emergencyGk.id);
      }
    }

    const pickByPosition = (positions: ReadonlyArray<PrimaryPosition>, targetCount: number) => {
      let picked = chosen.filter((p) => positions.includes(p.position)).length;
      for (const p of outfield) {
        if (picked >= targetCount || chosen.length >= 11) {
          break;
        }
        if (!chosenIds.has(p.id) && positions.includes(p.position)) {
          chosen.push(p);
          chosenIds.add(p.id);
          picked++;
        }
      }
    };

    pickByPosition(['ZAG', 'LAT'], 4);
    pickByPosition(['MEI'], 4);
    pickByPosition(['ATA'], 2);

    for (const p of fallbackPool) {
      if (chosen.length >= 11) {
        break;
      }
      if (!chosenIds.has(p.id)) {
        chosen.push(p);
        chosenIds.add(p.id);
      }
    }
  }

  const customBench: Player[] = [];
  if (customLineup?.benchIds) {
    for (const id of customLineup.benchIds) {
      if (customBench.length >= 7) break;
      const p = byId.get(id);
      if (p && !p.isYouth && !chosenIds.has(p.id) && isPlayerAvailable(p)) {
        customBench.push(p);
        chosenIds.add(p.id);
      }
    }
  }

  const remainingBench = fallbackPool
    .filter((p) => !chosenIds.has(p.id))
    .slice(0, Math.max(0, 7 - customBench.length));
  const bench = [...customBench, ...remainingBench];

  const starters = chosen.map((p, idx) => {
    const slotKey = `slot_${idx + 1}`;
    const role = customLineup?.roles?.[p.id] ?? club.defaultTactics.roleBySlot[slotKey];
    const assignedPos = customLineup?.assignedPositions?.[p.id];
    const assignedSide = customLineup?.assignedSides?.[p.id];
    return toPlayerMatchState(p, role, assignedPos, assignedSide);
  });

  return {
    clubId: club.id,
    name: club.name,
    starters,
    bench: bench.map((p) =>
      toPlayerMatchState(
        p,
        customLineup?.roles?.[p.id],
        customLineup?.assignedPositions?.[p.id],
        customLineup?.assignedSides?.[p.id],
      ),
    ),
    tactics: {
      ...club.defaultTactics,
      roleBySlot: { ...club.defaultTactics.roleBySlot },
    },
    reputation: club.reputation,
    fanTrust: club.fanTrust,
  };
}

export function getRivalryWeightMultiplier(
  clubAId: string,
  clubBId: string,
  rivalries: ReadonlyArray<Rivalry>,
): number {
  for (const r of rivalries) {
    const [a, b] = r.clubIds;
    if ((a === clubAId && b === clubBId) || (a === clubBId && b === clubAId)) {
      return r.level === 'historica' ? 1.5 : 1.2;
    }
  }
  return 1;
}
