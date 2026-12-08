import {
  DatabasePackSchema,
  type Club,
  type CompetitionRule,
  type DatabaseManifest,
  type DatabasePack,
  type Manager,
  type Player,
  type Rivalry,
} from '../schemas/index.js';

export type ValidationErrorCode =
  | 'SCHEMA_INVALID'
  | 'DUPLICATE_ID'
  | 'MISSING_REFERENCE'
  | 'INVALID_GOALKEEPER_POSITION'
  | 'CLUB_INSUFFICIENT_GOALKEEPERS'
  | 'CLUB_INSUFFICIENT_OUTFIELD'
  | 'COMPETITION_INSUFFICIENT_CLUBS';

export interface DatabaseValidationError {
  code: ValidationErrorCode;
  message: string;
  entityType?: 'manifest' | 'country' | 'competition' | 'club' | 'player' | 'manager' | 'rivalry';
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
  players: Player[];
  managers: Manager[];
  rivalries?: Rivalry[];
}): DatabasePack {
  return {
    manifest: parts.manifest,
    competitions: parts.competitions,
    clubs: parts.clubs,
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
  collectUniqueIds(data.players, 'player', errors);
  collectUniqueIds(data.managers, 'manager', errors);
  collectUniqueIds(data.rivalries, 'rivalry', errors);

  for (const club of data.clubs) {
    if (!countryIds.has(club.countryId)) {
      errors.push({
        code: 'MISSING_REFERENCE',
        message: `Clube '${club.id}' referencia país inexistente '${club.countryId}'.`,
        entityType: 'club',
        entityId: club.id,
      });
    }
  }

  const proGoalkeepersByClub = new Map<string, number>();
  const proOutfieldByClub = new Map<string, number>();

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
    const gkCount = proGoalkeepersByClub.get(club.id) ?? 0;
    const outfieldCount = proOutfieldByClub.get(club.id) ?? 0;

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
