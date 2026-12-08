import type {
  PlayerMatchState,
  PlayerRole,
  PrimaryPosition,
  TeamSheet,
} from '@misterfc/engine';
import type { Club, Player, Rivalry } from '../schemas/index.js';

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

export function toPlayerMatchState(player: Player, role?: PlayerRole): PlayerMatchState {
  const effectiveRole = role ?? defaultRoleForPosition(player.position);
  if (player.isGoalkeeper) {
    return {
      id: player.id,
      name: player.name,
      position: player.position,
      secondaryPositions: [...player.secondaryPositions],
      preferredFoot: player.preferredFoot,
      preferredSide: player.preferredSide,
      assignedPosition: player.position,
      assignedSide: player.preferredSide,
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
    assignedPosition: player.position,
    assignedSide: player.preferredSide,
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
 */
export function buildClubTeamSheet(
  club: Club,
  clubPlayers: ReadonlyArray<Player>,
): TeamSheet {
  const available = clubPlayers
    .filter(
      (p) =>
        !p.isYouth &&
        p.status === 'disponivel' &&
        p.suspensionGamesRemaining === 0 &&
        p.injuryDaysRemaining === 0,
    )
    .sort((a, b) => b.currentAbility - a.currentAbility);

  const fallbackPool =
    available.length >= 11
      ? available
      : [...clubPlayers].filter((p) => !p.isYouth).sort((a, b) => b.currentAbility - a.currentAbility);

  const goalkeepers = fallbackPool.filter((p) => p.isGoalkeeper);
  const outfield = fallbackPool.filter((p) => !p.isGoalkeeper);

  const chosen: Player[] = [];
  const chosenIds = new Set<string>();

  if (goalkeepers.length > 0) {
    const gk = goalkeepers[0]!;
    chosen.push(gk);
    chosenIds.add(gk.id);
  } else if (outfield.length > 0) {
    const emergencyGk = outfield[outfield.length - 1]!;
    chosen.push(emergencyGk);
    chosenIds.add(emergencyGk.id);
  }

  const pickByPosition = (positions: ReadonlyArray<PrimaryPosition>, targetCount: number) => {
    let picked = 0;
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

  const bench = fallbackPool.filter((p) => !chosenIds.has(p.id)).slice(0, 7);

  const starters = chosen.map((p, idx) => {
    const slotKey = `slot_${idx + 1}`;
    const role = club.defaultTactics.roleBySlot[slotKey];
    return toPlayerMatchState(p, role);
  });

  return {
    clubId: club.id,
    name: club.name,
    starters,
    bench: bench.map((p) => toPlayerMatchState(p)),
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
