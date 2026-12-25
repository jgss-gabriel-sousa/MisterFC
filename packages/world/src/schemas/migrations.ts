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
