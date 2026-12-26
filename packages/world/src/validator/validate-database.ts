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
  | 'INVALID_STADIUM_OWNERSHIP'
  | 'INVALID_STAGE_REFERENCE'
  | 'STAGE_CYCLE_DETECTED'
  | 'INVALID_STAGE_CONFIGURATION'
  | 'INVALID_CALENDAR_WINDOW';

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

    if (comp.calendarWindow && comp.calendarWindow.startWeek > comp.calendarWindow.endWeek) {
      errors.push({
        code: 'INVALID_CALENDAR_WINDOW',
        message: `Janela de calendário inválida em '${comp.id}': startWeek (${comp.calendarWindow.startWeek}) > endWeek (${comp.calendarWindow.endWeek}).`,
        entityType: 'competition',
        entityId: comp.id,
      });
    }

    if (comp.stages.length > 0) {
      const stageMap = new Map<string, CompetitionRule['stages'][number]>();
      for (const stage of comp.stages) {
        if (stageMap.has(stage.id)) {
          errors.push({
            code: 'DUPLICATE_ID',
            message: `ID de etapa duplicado '${stage.id}' na competição '${comp.id}'.`,
            entityType: 'competition',
            entityId: comp.id,
          });
        } else {
          stageMap.set(stage.id, stage);
        }

        if (
          stage.calendarWindow &&
          stage.calendarWindow.startWeek > stage.calendarWindow.endWeek
        ) {
          errors.push({
            code: 'INVALID_CALENDAR_WINDOW',
            message: `Janela inválida na etapa '${stage.id}' de '${comp.id}'.`,
            entityType: 'competition',
            entityId: comp.id,
          });
        }

        if (stage.kind === 'groups') {
          const groupSize = stage.groupSize ?? 4;
          const advance = stage.advancePerGroup ?? 2;
          if (advance >= groupSize) {
            errors.push({
              code: 'INVALID_STAGE_CONFIGURATION',
              message: `Etapa de grupos '${stage.id}' em '${comp.id}' exige advancePerGroup (${advance}) < groupSize (${groupSize}).`,
              entityType: 'competition',
              entityId: comp.id,
            });
          }
        }

        if (stage.kind === 'swissLeague' && stage.swissRounds !== undefined) {
          const maxPossible = Math.max(1, comp.clubIds.length - 1);
          if (comp.clubIds.length >= 2 && stage.swissRounds > maxPossible) {
            errors.push({
              code: 'INVALID_STAGE_CONFIGURATION',
              message: `Etapa suíça '${stage.id}' em '${comp.id}' pede ${stage.swissRounds} rodadas, acima do limite ${maxPossible} para ${comp.clubIds.length} clubes.`,
              entityType: 'competition',
              entityId: comp.id,
            });
          }
        }

        for (const drop of stage.dropDownTo) {
          if (!competitionIds.has(drop.targetCompetitionId)) {
            errors.push({
              code: 'MISSING_REFERENCE',
              message: `dropDownTo da etapa '${stage.id}' em '${comp.id}' referencia competição inexistente '${drop.targetCompetitionId}'.`,
              entityType: 'competition',
              entityId: comp.id,
            });
          }
          if (drop.targetCompetitionId === comp.id) {
            errors.push({
              code: 'STAGE_CYCLE_DETECTED',
              message: `Competição '${comp.id}' não pode fazer dropDownTo para si mesma (etapa '${stage.id}').`,
              entityType: 'competition',
              entityId: comp.id,
            });
          }
        }
      }

      // Valida referências qualifiersFrom, janelas entre etapas dependentes e estimativa de classificados
      const estimatedCount = new Map<string, number>();
      const visiting = new Set<string>();
      const visited = new Set<string>();
      const reportedCycles = new Set<string>();

      const detectCycle = (stageId: string): boolean => {
        if (visiting.has(stageId)) {
          if (!reportedCycles.has(stageId)) {
            reportedCycles.add(stageId);
            errors.push({
              code: 'STAGE_CYCLE_DETECTED',
              message: `Ciclo detectado em qualifiersFrom envolvendo a etapa '${stageId}' em '${comp.id}'.`,
              entityType: 'competition',
              entityId: comp.id,
            });
          }
          return true;
        }
        if (visited.has(stageId)) return false;
        visiting.add(stageId);
        const stage = stageMap.get(stageId);
        if (stage) {
          for (const q of stage.qualifiersFrom) {
            if (stageMap.has(q.fromStageId)) {
              detectCycle(q.fromStageId);
            }
          }
        }
        visiting.delete(stageId);
        visited.add(stageId);
        return false;
      };

      for (const stage of comp.stages) {
        detectCycle(stage.id);
      }

      const estimateOutput = (stageId: string, stack: Set<string>): number => {
        if (estimatedCount.has(stageId)) return estimatedCount.get(stageId)!;
        if (stack.has(stageId)) return 0;
        const stage = stageMap.get(stageId);
        if (!stage) return 0;
        stack.add(stageId);

        let inputCount = 0;
        if (stage.qualifiersFrom.length === 0) {
          inputCount = comp.clubIds.length;
        } else {
          for (const q of stage.qualifiersFrom) {
            const dep = stageMap.get(q.fromStageId);
            if (!dep) continue;
            const depInput = estimateOutput(dep.id, stack);
            if (q.rule === 'topN') {
              inputCount += q.count ?? Math.min(2, depInput);
            } else if (q.rule === 'range') {
              const fromR = q.fromRank ?? 1;
              const toR = q.toRank ?? fromR;
              inputCount += Math.max(0, toR - fromR + 1);
            } else if (q.rule === 'groupTopN') {
              const gs = dep.groupSize ?? 4;
              const gc = Math.max(1, Math.floor(depInput / gs));
              inputCount += gc * (q.count ?? dep.advancePerGroup ?? 2);
            } else if (q.rule === 'bestThird') {
              inputCount += q.count ?? dep.bestThirdCount ?? 0;
            } else if (q.rule === 'stageWinners') {
              inputCount += q.count ?? 1;
            } else if (q.rule === 'knockoutWinners') {
              inputCount += q.count ?? Math.max(1, Math.floor(depInput / 2));
            }
          }
        }
        stack.delete(stageId);
        estimatedCount.set(stageId, inputCount);
        return inputCount;
      };

      for (const stage of comp.stages) {
        for (const q of stage.qualifiersFrom) {
          const dep = stageMap.get(q.fromStageId);
          if (!dep) {
            errors.push({
              code: 'INVALID_STAGE_REFERENCE',
              message: `Etapa '${stage.id}' em '${comp.id}' referencia etapa inexistente '${q.fromStageId}'.`,
              entityType: 'competition',
              entityId: comp.id,
            });
            continue;
          }
          if (
            stage.calendarWindow &&
            dep.calendarWindow &&
            stage.calendarWindow.startWeek < dep.calendarWindow.endWeek
          ) {
            errors.push({
              code: 'INVALID_CALENDAR_WINDOW',
              message: `Etapa '${stage.id}' (sem ${stage.calendarWindow.startWeek}) inicia antes do fim de '${dep.id}' (sem ${dep.calendarWindow.endWeek}) em '${comp.id}'.`,
              entityType: 'competition',
              entityId: comp.id,
            });
          }
        }

        if (stage.kind === 'knockout' && stage.qualifiersFrom.length > 0) {
          const est = estimateOutput(stage.id, new Set());
          if (est < 2 && reportedCycles.size === 0) {
            errors.push({
              code: 'INVALID_STAGE_CONFIGURATION',
              message: `Etapa eliminatória '${stage.id}' em '${comp.id}' recebe menos de 2 classificados (estimado: ${est}).`,
              entityType: 'competition',
              entityId: comp.id,
            });
          }
        }
      }
    }
  }

  // Detecta ciclos de dropDownTo entre competições
  const dropEdges = new Map<string, string[]>();
  for (const comp of data.competitions) {
    const targets = new Set<string>();
    for (const s of comp.cupStages) {
      if (s.dropDownToCompetitionId) targets.add(s.dropDownToCompetitionId);
    }
    for (const s of comp.stages) {
      for (const d of s.dropDownTo) targets.add(d.targetCompetitionId);
    }
    if (targets.size > 0) {
      dropEdges.set(comp.id, Array.from(targets));
    }
  }
  const compVisiting = new Set<string>();
  const compVisited = new Set<string>();
  const checkCompCycle = (cid: string): void => {
    if (compVisiting.has(cid)) {
      errors.push({
        code: 'STAGE_CYCLE_DETECTED',
        message: `Ciclo de transferência (dropDownTo) detectado envolvendo '${cid}'.`,
        entityType: 'competition',
        entityId: cid,
      });
      return;
    }
    if (compVisited.has(cid)) return;
    compVisiting.add(cid);
    for (const nextId of dropEdges.get(cid) ?? []) {
      if (nextId !== cid) {
        checkCompCycle(nextId);
      }
    }
    compVisiting.delete(cid);
    compVisited.add(cid);
  };
  for (const cid of dropEdges.keys()) {
    checkCompCycle(cid);
  }

  const valid = errors.length === 0;
  return {
    valid,
    errors,
    data: valid ? data : undefined,
    invalidClubIds: Array.from(invalidClubIds),
  };
}
