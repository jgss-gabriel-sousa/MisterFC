import type { PlayerRole, PreferredSide, PrimaryPosition } from '@misterfc/engine';
import {
  buildClubTeamSheet,
  calculatePlayerAbility,
  getContractAlertLevel,
  type Club,
  type CustomLineupOverride,
  type Player,
  type SaveGame,
} from '@misterfc/world';
import { getFormationSlots } from '../utils/formations.js';
import type { CustomLineupState, GameMessage } from './game-types.js';

export function resolveHumanClub(save: SaveGame): Club {
  const humanMgr =
    save.database.managers.find((m) => save.humanManagerIds.includes(m.id) && m.clubId) ??
    save.database.managers.find((m) => m.isHuman && m.clubId);

  if (humanMgr?.clubId) {
    const found = save.database.clubs.find((c) => c.id === humanMgr.clubId);
    if (found) return found;
  }
  return save.database.clubs[0]!;
}

export function buildDefaultLineupState(
  club: Club,
  clubPlayers: ReadonlyArray<Player>,
): CustomLineupState {
  const sheet = buildClubTeamSheet(club, clubPlayers);
  const starterIds = sheet.starters.map((p) => p.id);
  const starterSet = new Set(starterIds);
  const benchIds = clubPlayers
    .filter((p) => !p.isYouth && !starterSet.has(p.id))
    .sort((a, b) => b.currentAbility - a.currentAbility)
    .map((p) => p.id);

  const slots = getFormationSlots(club.defaultTactics.formation);
  const roleBySlot: Record<string, PlayerRole> = {};
  slots.forEach((slot) => {
    roleBySlot[slot.slotKey] = club.defaultTactics.roleBySlot[slot.slotKey] ?? slot.defaultRole;
  });

  return {
    starterIds,
    benchIds,
    roleBySlot,
  };
}

export function buildInitialMessages(save: SaveGame, club: Club): GameMessage[] {
  const goal = save.boardGoals.find(
    (g) => g.clubId === club.id && g.seasonYear === save.season.year,
  );
  const list: GameMessage[] = [
    {
      id: `msg_welcome_${save.season.year}_${club.id}`,
      year: save.season.year,
      week: save.season.currentWeek,
      title: `Meta da Diretoria para ${save.season.year}`,
      body: `Bem-vindo ao comando do ${club.name}. Nossa diretoria definiu como objetivo terminar no Top ${goal?.targetMaxPosition ?? 8} da liga principal e manter a confiança da torcida elevada (${club.fanTrust}%).`,
      category: 'diretoria',
      read: false,
      actionScreen: 'hub',
      actionLabel: 'Ver Painel',
    },
  ];

  const expiring = save.database.players.filter(
    (p) =>
      p.clubId === club.id &&
      !p.isYouth &&
      getContractAlertLevel(p.contract.monthsRemaining) !== 'ok',
  );
  if (expiring.length > 0) {
    list.push({
      id: `msg_contracts_${save.season.year}_${club.id}`,
      year: save.season.year,
      week: save.season.currentWeek,
      title: `${expiring.length} contrato(s) exigem atenção`,
      body: `Jogadores como ${expiring[0]!.name} estão nos meses finais de vínculo e podem assinar pré-contrato com rivais se não houver renovação.`,
      category: 'clube',
      read: false,
      actionScreen: 'finances',
      actionLabel: 'Abrir Contratos',
    });
  }

  return list;
}

export function toLineupOverride(
  club: Club,
  lineup: CustomLineupState | undefined,
): CustomLineupOverride | undefined {
  if (!lineup || lineup.starterIds.length !== 11) {
    return undefined;
  }
  const slots = getFormationSlots(club.defaultTactics.formation);
  const assignedPositions: Record<string, PrimaryPosition> = {};
  const assignedSides: Record<string, PreferredSide> = {};
  const roles: Record<string, PlayerRole> = {};

  lineup.starterIds.forEach((playerId, idx) => {
    const meta = slots[idx];
    if (!meta) return;
    assignedPositions[playerId] = meta.position;
    assignedSides[playerId] = meta.side;
    roles[playerId] = lineup.roleBySlot[meta.slotKey] ?? meta.defaultRole;
  });

  return {
    starterIds: lineup.starterIds,
    benchIds: lineup.benchIds,
    assignedPositions,
    assignedSides,
    roles,
  };
}

export function swapLineupPlayersState(
  current: CustomLineupState,
  playerAId: string,
  playerBId: string,
): CustomLineupState {
  const starters = [...current.starterIds];
  const bench = [...current.benchIds];
  const sA = starters.indexOf(playerAId);
  const sB = starters.indexOf(playerBId);
  const bA = bench.indexOf(playerAId);
  const bB = bench.indexOf(playerBId);

  if (sA >= 0 && sB >= 0) {
    starters[sA] = playerBId;
    starters[sB] = playerAId;
  } else if (sA >= 0 && bB >= 0) {
    starters[sA] = playerBId;
    bench[bB] = playerAId;
  } else if (bA >= 0 && sB >= 0) {
    starters[sB] = playerAId;
    bench[bA] = playerBId;
  } else if (bA >= 0 && bB >= 0) {
    bench[bA] = playerBId;
    bench[bB] = playerAId;
  }

  return {
    ...current,
    starterIds: starters,
    benchIds: bench,
  };
}

export function computeAutoBestLineup(
  club: Club,
  clubPlayers: ReadonlyArray<Player>,
  currentRoleBySlot: Readonly<Record<string, PlayerRole>>,
): CustomLineupState {
  const slots = getFormationSlots(club.defaultTactics.formation);
  const available = clubPlayers
    .filter(
      (p) =>
        !p.isYouth &&
        p.status === 'disponivel' &&
        p.suspensionGamesRemaining === 0 &&
        p.injuryDaysRemaining === 0,
    )
    .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a));

  const pool =
    available.length >= 11
      ? available
      : clubPlayers.filter((p) => !p.isYouth).sort((a, b) => b.currentAbility - a.currentAbility);

  const usedIds = new Set<string>();
  const starterIds: string[] = [];

  for (const slot of slots) {
    const candidate =
      pool.find(
        (p) =>
          !usedIds.has(p.id) &&
          p.position === slot.position &&
          (p.preferredSide === slot.side || p.preferredSide === 'ambos' || slot.side === 'centro'),
      ) ??
      pool.find((p) => !usedIds.has(p.id) && p.position === slot.position) ??
      pool.find(
        (p) =>
          !usedIds.has(p.id) &&
          !p.isGoalkeeper &&
          slot.position !== 'GOL' &&
          p.secondaryPositions.includes(slot.position),
      ) ??
      pool.find((p) => !usedIds.has(p.id) && (slot.position === 'GOL' || !p.isGoalkeeper)) ??
      pool.find((p) => !usedIds.has(p.id));

    if (candidate) {
      usedIds.add(candidate.id);
      starterIds.push(candidate.id);
    }
  }

  const benchIds = pool
    .filter((p) => !usedIds.has(p.id))
    .sort((a, b) => b.currentAbility - a.currentAbility)
    .map((p) => p.id);

  const roleBySlot: Record<string, PlayerRole> = {};
  slots.forEach((slot) => {
    roleBySlot[slot.slotKey] = currentRoleBySlot[slot.slotKey] ?? slot.defaultRole;
  });

  return {
    starterIds,
    benchIds,
    roleBySlot,
  };
}
