import { normalizePlayerName } from '../simulation/roster-hydrator.js';
import {
  DatabasePackSchema,
  type Club,
  type CompetitionRule,
  type DatabaseManifest,
  type DatabasePack,
  type Manager,
  type Player,
  type Rivalry,
  type SponsorCatalogEntry,
  type Stadium,
} from '../schemas/index.js';

export type ValidationErrorCode =
  | 'SCHEMA_INVALID'
  | 'DUPLICATE_ID'
  | 'MISSING_REFERENCE'
  | 'INVALID_GOALKEEPER_POSITION'
  | 'CLUB_INSUFFICIENT_GOALKEEPERS'
  | 'CLUB_INSUFFICIENT_OUTFIELD'
  | 'COMPETITION_INSUFFICIENT_CLUBS'
  | 'INVALID_STADIUM_OWNERSHIP';

export interface DatabaseValidationError {
  code: ValidationErrorCode;
  message: string;
  entityType?:
    | 'manifest'
    | 'country'
    | 'competition'
    | 'club'
    | 'stadium'
    | 'sponsor'
    | 'player'
    | 'manager'
    | 'rivalry';
  entityId?: string;
  path?: string;
}

export interface DatabaseValidationResult {
  valid: boolean;
  errors: DatabaseValidationError[];
  data?: DatabasePack;
  invalidClubIds: string[];
}

export function assembleDatabasePack(parts: {
  manifest: DatabaseManifest;
  competitions: CompetitionRule[];
  clubs: Club[];
  stadiums: Stadium[];
  sponsors?: SponsorCatalogEntry[];
  players: Player[];
  managers: Manager[];
  rivalries?: Rivalry[];
}): DatabasePack {
  return {
    manifest: parts.manifest,
    competitions: parts.competitions,
    clubs: parts.clubs,
    stadiums: parts.stadiums,
    sponsors: parts.sponsors ?? [],
    players: parts.players,
    managers: parts.managers,
    rivalries: parts.rivalries ?? [],
  };
}

function collectUniqueIds<T extends { id: string }>(
  items: T[],
  entityType: DatabaseValidationError['entityType'],
  errors: DatabaseValidationError[],
): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) {
      errors.push({
        code: 'DUPLICATE_ID',
        message: `ID duplicado encontrado em ${entityType}: '${item.id}'.`,
        entityType,
        entityId: item.id,
      });
    } else {
      ids.add(item.id);
    }
  }
  return ids;
}

export function validateDatabase(rawData: unknown): DatabaseValidationResult {
  const parsed = DatabasePackSchema.safeParse(rawData);
  if (!parsed.success) {
    const errors: DatabaseValidationError[] = parsed.error.issues.map((issue) => ({
      code: 'SCHEMA_INVALID',
      message: issue.message,
      path: issue.path.join('.'),
    }));
    return { valid: false, errors, invalidClubIds: [] };
  }

  const data = parsed.data;
  const errors: DatabaseValidationError[] = [];
  const invalidClubIds = new Set<string>();

  const countryIds = collectUniqueIds(data.manifest.countries, 'country', errors);
  const competitionIds = collectUniqueIds(data.competitions, 'competition', errors);
  const clubIds = collectUniqueIds(data.clubs, 'club', errors);
  const stadiumIds = collectUniqueIds(data.stadiums, 'stadium', errors);
  collectUniqueIds(data.sponsors, 'sponsor', errors);
  const playerIds = collectUniqueIds(data.players, 'player', errors);
  collectUniqueIds(data.managers, 'manager', errors);
  collectUniqueIds(data.rivalries, 'rivalry', errors);

  const stadiumsById = new Map(data.stadiums.map((s) => [s.id, s]));

  for (const stadium of data.stadiums) {
    if (!countryIds.has(stadium.countryId)) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Estádio '${stadium.id}' referencia país inexistente '${stadium.countryId}'.`,
        entityType: 'stadium',
        entityId: stadium.id,
      });
    }
    if (stadium.ownership === 'proprio') {
      if (!stadium.ownerClubId) {
        errors.push({
          code: 'INVALID_STADIUM_OWNERSHIP',
          message: `Estádio próprio '${stadium.id}' precisa definir ownerClubId.`,
          entityType: 'stadium',
          entityId: stadium.id,
        });
      } else if (!clubIds.has(stadium.ownerClubId)) {
        errors.push({
          code: 'MISSING_REFERENCE',
          message: `Estádio '${stadium.id}' referencia clube proprietário inexistente '${stadium.ownerClubId}'.`,
          entityType: 'stadium',
          entityId: stadium.id,
        });
      }
    } else if (stadium.ownerClubId) {
      errors.push({
        code: 'INVALID_STADIUM_OWNERSHIP',
        message: `Estádio '${stadium.id}' (${stadium.ownership}) não pode definir ownerClubId.`,
        entityType: 'stadium',
        entityId: stadium.id,
      });
    }
  }

  for (const club of data.clubs) {
    if (!countryIds.has(club.countryId)) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Clube '${club.id}' referencia país inexistente '${club.countryId}'.`,
        entityType: 'club',
        entityId: club.id,
      });
    }
    if (!stadiumIds.has(club.stadiumId)) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Clube '${club.id}' referencia estádio inexistente '${club.stadiumId}'.`,
        entityType: 'club',
        entityId: club.id,
      });
    } else {
      const stadium = stadiumsById.get(club.stadiumId)!;
      if (
        stadium.ownership === 'proprio' &&
        stadium.ownerClubId !== club.id &&
        club.stadiumUsage.ticketShare === 1 &&
        club.stadiumUsage.leaseValue === 0
      ) {
        errors.push({
          code: 'INVALID_STADIUM_OWNERSHIP',
          message: `Clube '${club.id}' utiliza estádio próprio '${stadium.id}' pertencente a '${stadium.ownerClubId ?? 'desconhecido'}' sem contrato de aluguel.`,
          entityType: 'club',
          entityId: club.id,
        });
      }
    }
  }

  const proGoalkeepersByClub = new Map<string, number>();
  const proOutfieldByClub = new Map<string, number>();
  const countedPlayerIdsByClub = new Map<string, Set<string>>();
  const countedNamesByClub = new Map<string, Set<string>>();

  for (const player of data.players) {
    if (player.isGoalkeeper !== (player.position === 'GOL')) {
      errors.push({
        code: 'INVALID_GOALKEEPER_POSITION',
        message: `Jogador '${player.id}' possui inconsistência entre isGoalkeeper=${String(player.isGoalkeeper)} e position='${player.position}'.`,
        entityType: 'player',
        entityId: player.id,
      });
    }

    if (!countryIds.has(player.nationality)) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Jogador '${player.id}' referencia nacionalidade inexistente '${player.nationality}'.`,
        entityType: 'player',
        entityId: player.id,
      });
    }

    if (player.clubId !== null) {
      if (!clubIds.has(player.clubId)) {
        errors.push({
          code: 'MISSING_REFERENCE',
          message: `Jogador '${player.id}' pertence a clube inexistente '${player.clubId}'.`,
          entityType: 'player',
          entityId: player.id,
        });
      } else if (!player.isYouth) {
        const clubIdSet = countedPlayerIdsByClub.get(player.clubId) ?? new Set<string>();
        clubIdSet.add(player.id);
        countedPlayerIdsByClub.set(player.clubId, clubIdSet);

        const clubNameSet = countedNamesByClub.get(player.clubId) ?? new Set<string>();
        clubNameSet.add(normalizePlayerName(player.name));
        countedNamesByClub.set(player.clubId, clubNameSet);

        if (player.isGoalkeeper) {
          proGoalkeepersByClub.set(
            player.clubId,
            (proGoalkeepersByClub.get(player.clubId) ?? 0) + 1,
          );
        } else {
          proOutfieldByClub.set(player.clubId, (proOutfieldByClub.get(player.clubId) ?? 0) + 1);
        }
      }
    }
  }

  for (const club of data.clubs) {
    const countedIds = countedPlayerIdsByClub.get(club.id) ?? new Set<string>();
    const countedNames = countedNamesByClub.get(club.id) ?? new Set<string>();
    const seenRosterIds = new Set<string>();

    for (const entry of club.roster ?? []) {
      if (entry.nationality && !countryIds.has(entry.nationality)) {
        errors.push({
          code: 'MISSING_REFERENCE',
          message: `Entrada de elenco '${entry.name}' no clube '${club.id}' referencia nacionalidade inexistente '${entry.nationality}'.`,
          entityType: 'club',
          entityId: club.id,
        });
      }
      if (entry.playerId) {
        if (!playerIds.has(entry.playerId)) {
          errors.push({
            code: 'MISSING_REFERENCE',
            message: `Entrada de elenco '${entry.name}' no clube '${club.id}' referencia jogador inexistente '${entry.playerId}'.`,
            entityType: 'club',
            entityId: club.id,
          });
        } else if (seenRosterIds.has(entry.playerId)) {
          errors.push({
            code: 'DUPLICATE_ID',
            message: `Jogador '${entry.playerId}' duplicado no elenco (roster) de '${club.id}'.`,
            entityType: 'club',
            entityId: club.id,
          });
        }
        seenRosterIds.add(entry.playerId);
      }

      const normName = normalizePlayerName(entry.name);
      const alreadyCounted =
        (entry.playerId ? countedIds.has(entry.playerId) : false) || countedNames.has(normName);
      if (alreadyCounted) {
        continue;
      }

      countedNames.add(normName);
      if (entry.position === 'GOL') {
        proGoalkeepersByClub.set(club.id, (proGoalkeepersByClub.get(club.id) ?? 0) + 1);
      } else {
        proOutfieldByClub.set(club.id, (proOutfieldByClub.get(club.id) ?? 0) + 1);
      }
    }
  }

  for (const club of data.clubs) {
    const gkCount = proGoalkeepersByClub.get(club.id) ?? 0;
    const outfieldCount = proOutfieldByClub.get(club.id) ?? 0;
    const isCompletelyEmpty = gkCount === 0 && outfieldCount === 0;

    if (isCompletelyEmpty || club.autoGenerateRoster === true) {
      continue;
    }

    if (gkCount < 1) {
      invalidClubIds.add(club.id);
      errors.push({
        code: 'CLUB_INSUFFICIENT_GOALKEEPERS',
        message: `Clube '${club.id}' (${club.name}) precisa de ao menos 1 goleiro profissional (atual: ${gkCount}).`,
        entityType: 'club',
        entityId: club.id,
      });
    }

    if (outfieldCount < 11) {
      invalidClubIds.add(club.id);
      errors.push({
        code: 'CLUB_INSUFFICIENT_OUTFIELD',
        message: `Clube '${club.id}' (${club.name}) precisa de ao menos 11 jogadores de linha profissionais (atual: ${outfieldCount}).`,
        entityType: 'club',
        entityId: club.id,
      });
    }
  }

  for (const manager of data.managers) {
    if (!countryIds.has(manager.nationality)) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Técnico '${manager.id}' referencia nacionalidade inexistente '${manager.nationality}'.`,
        entityType: 'manager',
        entityId: manager.id,
      });
    }
    if (manager.clubId !== null && !clubIds.has(manager.clubId)) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Técnico '${manager.id}' referencia clube inexistente '${manager.clubId}'.`,
        entityType: 'manager',
        entityId: manager.id,
      });
    }
  }

  for (const rivalry of data.rivalries) {
    for (const clubId of rivalry.clubIds) {
      if (!clubIds.has(clubId)) {
        errors.push({
          code: 'MISSING_REFERENCE',
          message: `Rivalidade '${rivalry.id}' referencia clube inexistente '${clubId}'.`,
          entityType: 'rivalry',
          entityId: rivalry.id,
        });
      }
    }
  }

  for (const comp of data.competitions) {
    if (comp.countryId !== null && !countryIds.has(comp.countryId)) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Competição '${comp.id}' referencia país inexistente '${comp.countryId}'.`,
        entityType: 'competition',
        entityId: comp.id,
      });
    }

    for (const clubId of comp.clubIds) {
      if (!clubIds.has(clubId)) {
        errors.push({
          code: 'MISSING_REFERENCE',
          message: `Competição '${comp.id}' referencia clube inexistente '${clubId}'.`,
          entityType: 'competition',
          entityId: comp.id,
        });
      }
    }

    if (comp.type === 'cup') {
      const countryCount = comp.countryId
        ? data.clubs.filter((c) => c.countryId === comp.countryId).length
        : 0;
      const eligibleCount = Math.max(comp.clubIds.length, countryCount);
      if (eligibleCount < 2) {
        errors.push({
          code: 'COMPETITION_INSUFFICIENT_CLUBS',
          message: `Copa '${comp.id}' exige ao menos 2 clubes elegíveis (atual: ${eligibleCount}).`,
          entityType: 'competition',
          entityId: comp.id,
        });
      }
    } else if (comp.type !== 'continental' && comp.clubIds.length < comp.minClubsRequired) {
      errors.push({
        code: 'COMPETITION_INSUFFICIENT_CLUBS',
        message: `Competição '${comp.id}' exige ao menos ${comp.minClubsRequired} clubes (atual: ${comp.clubIds.length}).`,
        entityType: 'competition',
        entityId: comp.id,
      });
    }

    for (const zone of comp.qualificationZones) {
      if (!competitionIds.has(zone.targetCompetitionId)) {
        errors.push({
          code: 'MISSING_REFERENCE',
          message: `Zona da competição '${comp.id}' referencia competição alvo inexistente '${zone.targetCompetitionId}'.`,
          entityType: 'competition',
          entityId: comp.id,
        });
      }
    }

    if (
      comp.relegation?.relegationTargetCompetitionId &&
      !competitionIds.has(comp.relegation.relegationTargetCompetitionId)
    ) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Rebaixamento de '${comp.id}' referencia competição inexistente '${comp.relegation.relegationTargetCompetitionId}'.`,
        entityType: 'competition',
        entityId: comp.id,
      });
    }

    if (
      comp.relegation?.promotionTargetCompetitionId &&
      !competitionIds.has(comp.relegation.promotionTargetCompetitionId)
    ) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Acesso de '${comp.id}' referencia competição inexistente '${comp.relegation.promotionTargetCompetitionId}'.`,
        entityType: 'competition',
        entityId: comp.id,
      });
    }

    for (const stage of comp.cupStages) {
      if (stage.dropDownToCompetitionId && !competitionIds.has(stage.dropDownToCompetitionId)) {
        errors.push({
          code: 'MISSING_REFERENCE',
          message: `Fase '${stage.name}' de '${comp.id}' referencia competição de transferência inexistente '${stage.dropDownToCompetitionId}'.`,
          entityType: 'competition',
          entityId: comp.id,
        });
      }
    }
  }

  const valid = errors.length === 0;
  return {
    valid,
    errors,
    data: valid ? data : undefined,
    invalidClubIds: Array.from(invalidClubIds),
  };
}
