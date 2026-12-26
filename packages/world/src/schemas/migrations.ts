import { DEFAULT_ERA_RULES } from './era.js';
import { SAVE_SCHEMA_VERSION, SaveGameSchema, type SaveGame } from './save.js';

export interface SaveMigrationStep {
  fromVersion: string;
  toVersion: string;
  migrate: (raw: Record<string, unknown>) => Record<string, unknown>;
}

export type SaveMigrationResult<T> =
  | { ok: true; data: T; migratedFrom?: string }
  | { ok: false; error: string };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Registro oficial de migrações versionadas de SaveGame (vN -> vN+1).
 */
export const SAVE_MIGRATIONS: ReadonlyArray<SaveMigrationStep> = [
  {
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    migrate: (raw) => {
      const next = structuredClone(raw);
      next.schemaVersion = '1.1.0';
      if (typeof next.updatedAtIso !== 'string' || next.updatedAtIso.length === 0) {
        next.updatedAtIso =
          typeof next.createdAtIso === 'string' && next.createdAtIso.length > 0
            ? next.createdAtIso
            : new Date().toISOString();
      }
      if (!Array.isArray(next.messages)) {
        next.messages = [];
      }
      if (!isPlainRecord(next.customLineups)) {
        next.customLineups = {};
      }
      return next;
    },
  },
  {
    fromVersion: '1.1.0',
    toVersion: '1.2.0',
    migrate: (raw) => {
      const next = structuredClone(raw);
      next.schemaVersion = '1.2.0';
      if (!isPlainRecord(next.clubVacancyWeeks)) {
        next.clubVacancyWeeks = {};
      }
      if (isPlainRecord(next.database) && Array.isArray(next.database.managers)) {
        next.database.managers = next.database.managers.map((entry: unknown) => {
          if (!isPlainRecord(entry)) return entry;
          return {
            ...entry,
            careerHistory: Array.isArray(entry.careerHistory) ? entry.careerHistory : [],
            matchesAtCurrentClub:
              typeof entry.matchesAtCurrentClub === 'number' ? entry.matchesAtCurrentClub : 0,
            unemployedWeeks: typeof entry.unemployedWeeks === 'number' ? entry.unemployedWeeks : 0,
            boardWarningActive:
              typeof entry.boardWarningActive === 'boolean' ? entry.boardWarningActive : false,
          };
        });
      }
      if (Array.isArray(next.jobOffers)) {
        next.jobOffers = next.jobOffers.map((offer: unknown) => {
          if (!isPlainRecord(offer)) return offer;
          return {
            ...offer,
            kind:
              offer.kind === 'desempregado' || offer.kind === 'fimTemporada'
                ? offer.kind
                : 'fimTemporada',
            expiresWeek:
              typeof offer.expiresWeek === 'number' && offer.expiresWeek >= 1 && offer.expiresWeek <= 52
                ? offer.expiresWeek
                : 52,
          };
        });
      }
      return next;
    },
  },
  {
    fromVersion: '1.2.0',
    toVersion: '1.3.0',
    migrate: (raw) => {
      const next = structuredClone(raw);
      next.schemaVersion = '1.3.0';

      const seasonYear =
        isPlainRecord(next.season) && typeof next.season.year === 'number'
          ? next.season.year
          : 2026;

      if (isPlainRecord(next.database)) {
        const db = next.database;
        const existingStadiums = Array.isArray(db.stadiums) ? db.stadiums : [];
        const migratedStadiums: Array<Record<string, unknown>> = [...existingStadiums]
          .filter(isPlainRecord);
        const stadiumIds = new Set<string>(
          migratedStadiums
            .map((s) => (typeof s.id === 'string' ? s.id : ''))
            .filter((id) => id.length > 0),
        );

        if (Array.isArray(db.clubs)) {
          db.clubs = db.clubs.map((entry: unknown) => {
            if (!isPlainRecord(entry)) return entry;
            const club = { ...entry };
            const clubId = typeof club.id === 'string' ? club.id : 'unknown';

            // 1) Estádio independente
            const legacyStadiumName =
              typeof club.stadiumName === 'string' && club.stadiumName.trim().length > 0
                ? club.stadiumName
                : `Estádio ${typeof club.name === 'string' ? club.name : clubId}`;
            const legacyStadiumCap =
              typeof club.stadiumCapacity === 'number' && club.stadiumCapacity >= 0
                ? Math.round(club.stadiumCapacity)
                : 20000;
            const legacyPitch =
              club.pitchCondition === 'excelente' ||
              club.pitchCondition === 'muitoBom' ||
              club.pitchCondition === 'ruim' ||
              club.pitchCondition === 'pessimo'
                ? club.pitchCondition
                : 'muitoBom';
            const infraObj = isPlainRecord(club.infrastructure) ? club.infrastructure : {};
            const infraQualObj = isPlainRecord(club.infrastructureQuality)
              ? club.infrastructureQuality
              : {};
            const stadiumLevel =
              typeof infraObj.estadio === 'number' ? infraObj.estadio : 2;
            const structureQuality =
              typeof infraQualObj.estadio === 'number'
                ? Math.max(0, Math.min(100, infraQualObj.estadio))
                : Math.max(0, Math.min(100, stadiumLevel * 20));

            if (typeof club.stadiumId !== 'string' || club.stadiumId.length === 0) {
              const stadiumId = `stad_${clubId}`;
              club.stadiumId = stadiumId;
              if (!stadiumIds.has(stadiumId)) {
                stadiumIds.add(stadiumId);
                migratedStadiums.push({
                  id: stadiumId,
                  name: legacyStadiumName,
                  countryId:
                    typeof club.countryId === 'string' ? club.countryId : 'country_bra',
                  city:
                    typeof club.stateCode === 'string'
                      ? club.stateCode
                      : typeof club.countryId === 'string'
                        ? club.countryId
                        : 'BRA',
                  capacity: legacyStadiumCap,
                  pitchCondition: legacyPitch,
                  structureQuality,
                  hasRoof: stadiumLevel >= 4,
                  ownership: 'proprio',
                  ownerClubId: clubId,
                });
              }
            }

            if (!isPlainRecord(club.stadiumUsage)) {
              club.stadiumUsage = {
                leaseModel: 'fixoMensal',
                leaseValue: 0,
                ticketShare: 1,
                startYear: seasonYear,
                endYear: seasonYear + 99,
                isLongConcession: false,
                namingRightsShare: 1,
              };
            }

            delete club.stadiumName;
            delete club.stadiumCapacity;
            delete club.pitchCondition;

            // 2) Patrocínio anual -> contrato master
            const existingSponsorships = Array.isArray(club.sponsorships)
              ? club.sponsorships
              : [];
            const nextSponsorships = [...existingSponsorships];
            if (isPlainRecord(club.finances)) {
              const finances = { ...club.finances };
              const annualSponsorship =
                typeof finances.annualSponsorship === 'number'
                  ? Math.max(0, finances.annualSponsorship)
                  : 0;
              if (annualSponsorship > 0 && nextSponsorships.length === 0) {
                nextSponsorships.push({
                  id: `spon_migrated_${clubId}_master`,
                  slot: 'master',
                  sponsorName: 'Patrocinador Master',
                  annualValue: Math.round(annualSponsorship),
                  bonuses: {
                    leagueTitle: 0,
                    continentalSpot: 0,
                    cupTitle: 0,
                  },
                  startYear: seasonYear,
                  endYear: seasonYear + 2,
                  terminationPenalty: Math.round(annualSponsorship * 0.25),
                });
              }
              delete finances.annualSponsorship;
              club.finances = finances;
            }
            club.sponsorships = nextSponsorships;

            // 3) Delegação padrão
            if (!isPlainRecord(club.delegation)) {
              club.delegation = {
                financas: false,
                estadio: false,
                patrocinios: false,
                directorId: null,
              };
            }

            return club;
          });
        }

        db.stadiums = migratedStadiums;
        if (!Array.isArray(db.sponsors)) {
          db.sponsors = [];
        }
      }

      if (!Array.isArray(next.financeTransactions)) {
        next.financeTransactions = [];
      }
      if (!Array.isArray(next.annualFinances)) {
        next.annualFinances = [];
      }
      if (!Array.isArray(next.sponsorshipOffers)) {
        next.sponsorshipOffers = [];
      }
      if (!Array.isArray(next.directors)) {
        next.directors = [];
      }

      if (Array.isArray(next.monthlyFinances)) {
        next.monthlyFinances = next.monthlyFinances.map((entry: unknown) => {
          if (!isPlainRecord(entry)) return entry;
          if (isPlainRecord(entry.byCategory) && Object.keys(entry.byCategory).length > 0) {
            return entry;
          }
          const byCategory: Record<string, number> = {};
          const gate = typeof entry.gateRevenue === 'number' ? entry.gateRevenue : 0;
          const transfer =
            typeof entry.transferRevenue === 'number' ? entry.transferRevenue : 0;
          const sponsorPrize =
            typeof entry.sponsorAndPrizeRevenue === 'number'
              ? entry.sponsorAndPrizeRevenue
              : 0;
          const payroll =
            typeof entry.payrollExpense === 'number' ? entry.payrollExpense : 0;
          const maintenance =
            typeof entry.maintenanceExpense === 'number' ? entry.maintenanceExpense : 0;

          if (gate !== 0) byCategory.bilheteria = gate;
          if (transfer > 0) byCategory.vendaJogadores = transfer;
          else if (transfer < 0) byCategory.compraJogadores = transfer;
          if (sponsorPrize !== 0) byCategory.patrocinioCamisa = sponsorPrize;
          if (payroll !== 0) byCategory.salarios = -Math.abs(payroll);
          if (maintenance !== 0) byCategory.manutencaoInfraestrutura = -Math.abs(maintenance);

          return {
            ...entry,
            byCategory,
          };
        });
      }

      return next;
    },
  },
  {
    fromVersion: '1.3.0',
    toVersion: '1.4.0',
    migrate: (raw) => {
      const next = structuredClone(raw);
      next.schemaVersion = '1.4.0';

      if (!Array.isArray(next.recentMatchReports)) {
        next.recentMatchReports = [];
      }

      if (isPlainRecord(next.playerSeasonStats)) {
        const updatedStats: Record<string, unknown> = {};
        for (const [playerId, value] of Object.entries(next.playerSeasonStats)) {
          if (!isPlainRecord(value)) {
            updatedStats[playerId] = value;
            continue;
          }
          updatedStats[playerId] = {
            ...value,
            xg: typeof value.xg === 'number' ? value.xg : 0,
            shots: typeof value.shots === 'number' ? value.shots : 0,
            shotsOnTarget: typeof value.shotsOnTarget === 'number' ? value.shotsOnTarget : 0,
            keyPasses: typeof value.keyPasses === 'number' ? value.keyPasses : 0,
            tackles: typeof value.tackles === 'number' ? value.tackles : 0,
            interceptions: typeof value.interceptions === 'number' ? value.interceptions : 0,
            goalsPrevented: typeof value.goalsPrevented === 'number' ? value.goalsPrevented : 0,
          };
        }
        next.playerSeasonStats = updatedStats;
      }

      return next;
    },
  },
  {
    fromVersion: '1.4.0',
    toVersion: '1.5.0',
    migrate: (raw) => {
      const next = structuredClone(raw);
      next.schemaVersion = '1.5.0';

      if (isPlainRecord(next.season) && !isPlainRecord(next.season.stagePipelines)) {
        next.season.stagePipelines = {};
      }
      if (!isPlainRecord(next.clubPromedioHistory)) {
        next.clubPromedioHistory = {};
      }
      if (isPlainRecord(next.database) && isPlainRecord(next.database.manifest)) {
        const manifest = next.database.manifest;
        if (typeof manifest.isOfficialBase !== 'boolean') {
          manifest.isOfficialBase = manifest.packId === 'base';
        }
        if (typeof manifest.startYear !== 'number') {
          manifest.startYear =
            isPlainRecord(next.season) && typeof next.season.year === 'number'
              ? next.season.year
              : 2026;
        }
        if (
          manifest.badgeFormat !== 'svg' &&
          manifest.badgeFormat !== 'png' &&
          manifest.badgeFormat !== 'auto'
        ) {
          manifest.badgeFormat = 'auto';
        }
        if (!isPlainRecord(manifest.eraRules)) {
          manifest.eraRules = structuredClone(DEFAULT_ERA_RULES);
        }
      }

      return next;
    },
  },
];

/**
 * Executa o pipeline sequencial de migrações até `targetVersion`, protegendo contra ciclos.
 */
export function runSaveMigrationPipeline(
  raw: unknown,
  steps: ReadonlyArray<SaveMigrationStep> = SAVE_MIGRATIONS,
  targetVersion: string = SAVE_SCHEMA_VERSION,
): SaveMigrationResult<Record<string, unknown>> {
  if (!isPlainRecord(raw)) {
    return { ok: false, error: 'Save inválido: esperado objeto JSON.' };
  }

  const initialVersion = raw.schemaVersion;
  if (typeof initialVersion !== 'string' || initialVersion.trim().length === 0) {
    return { ok: false, error: 'Save inválido: campo schemaVersion ausente.' };
  }

  if (initialVersion === targetVersion) {
    return { ok: true, data: structuredClone(raw) };
  }

  let currentVersion = initialVersion;
  let current = structuredClone(raw);
  const visited = new Set<string>([currentVersion]);

  while (currentVersion !== targetVersion) {
    const step = steps.find((s) => s.fromVersion === currentVersion);
    if (!step) {
      return {
        ok: false,
        error: `Versão de save não suportada ou futura: '${currentVersion}' (alvo: '${targetVersion}').`,
      };
    }
    if (visited.has(step.toVersion)) {
      return {
        ok: false,
        error: `Ciclo detectado no pipeline de migração ao ir de '${currentVersion}' para '${step.toVersion}'.`,
      };
    }
    current = step.migrate(current);
    currentVersion = step.toVersion;
    visited.add(currentVersion);
  }

  return { ok: true, data: current, migratedFrom: initialVersion };
}

/**
 * Migra um SaveGame legado para a versão atual e valida integralmente com SaveGameSchema.
 */
export function migrateAndValidateSaveGame(raw: unknown): SaveMigrationResult<SaveGame> {
  const migrated = runSaveMigrationPipeline(raw, SAVE_MIGRATIONS, SAVE_SCHEMA_VERSION);
  if (!migrated.ok) {
    return migrated;
  }

  const parsed = SaveGameSchema.safeParse(migrated.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue?.path.join('.') ?? '';
    const detail = firstIssue ? `${path ? `${path}: ` : ''}${firstIssue.message}` : 'Schema inválido.';
    return { ok: false, error: `Save corrompido ou incompatível (${detail}).` };
  }

  return {
    ok: true,
    data: parsed.data,
    ...(migrated.migratedFrom ? { migratedFrom: migrated.migratedFrom } : {}),
  };
}
