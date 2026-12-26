import {
  compressSaveBytes,
  decompressSaveBytes,
  migrateAndValidateSaveGame,
  serializeSaveCompact,
  type SaveGame,
} from '@misterfc/world';
import { getClubBadgeSrc } from '../data/badges.js';
import { getBuiltInPackIds } from '../data/pack-registry.js';

export const AUTOSAVE_SLOT_ID = 'autosave';
export const DEFAULT_SLOT_ID = 'slot_1';
export const LEGACY_ACTIVE_SAVE_KEY = 'saves/active.json';

export interface SaveSlotSummary {
  slotId: string;
  name: string;
  isAutosave: boolean;
  clubId: string;
  clubName: string;
  packId: string;
  year: number;
  week: number;
  updatedAtIso: string;
  schemaVersion: string;
  sizeBytes: number;
}

export interface SaveSlotOptions {
  name?: string;
  isAutosave?: boolean;
}

export interface LoadedSaveSlot {
  save: SaveGame;
  migratedFrom?: string;
}

export interface StorageAdapter {
  readJson<T>(path: string): Promise<T>;
  writeJson<T>(path: string, data: T): Promise<void>;
  listPacks(): Promise<string[]>;
  getBadgeUrl(packId: string, clubId: string): Promise<string | null>;
  saveSlot(slotId: string, save: SaveGame, options?: SaveSlotOptions): Promise<SaveSlotSummary>;
  loadSlot(slotId: string): Promise<LoadedSaveSlot>;
  listSlots(): Promise<SaveSlotSummary[]>;
  deleteSlot(slotId: string): Promise<void>;
  getLastPlayedSlotId(): Promise<string | null>;
  setLastPlayedSlotId(slotId: string | null): Promise<void>;
}

interface StoredSlotRecord {
  summary: SaveSlotSummary;
  payload: Uint8Array | string;
  compressed: boolean;
}

function resolveHumanClubSummary(save: SaveGame): { clubId: string; clubName: string } {
  const humanMgr =
    save.database.managers.find((m) => save.humanManagerIds.includes(m.id)) ??
    save.database.managers.find((m) => m.isHuman);
  if (humanMgr && humanMgr.clubId === null) {
    return {
      clubId: 'unemployed',
      clubName: 'Desempregado',
    };
  }
  const club =
    (humanMgr?.clubId ? save.database.clubs.find((c) => c.id === humanMgr.clubId) : undefined) ??
    save.database.clubs[0];
  return {
    clubId: club?.id ?? 'unknown',
    clubName: club?.name ?? 'Clube',
  };
}

function buildSlotSummary(
  slotId: string,
  save: SaveGame,
  sizeBytes: number,
  options?: SaveSlotOptions,
): SaveSlotSummary {
  const { clubId, clubName } = resolveHumanClubSummary(save);
  const isAutosave = options?.isAutosave ?? slotId === AUTOSAVE_SLOT_ID;
  const defaultName = isAutosave ? 'Autosave' : `Carreira · ${clubName}`;
  return {
    slotId,
    name: options?.name?.trim() || defaultName,
    isAutosave,
    clubId,
    clubName,
    packId: save.database.manifest.packId,
    year: save.season.year,
    week: save.season.currentWeek,
    updatedAtIso: save.updatedAtIso ?? new Date().toISOString(),
    schemaVersion: save.schemaVersion,
    sizeBytes,
  };
}

function sortSlots(slots: SaveSlotSummary[]): SaveSlotSummary[] {
  return [...slots].sort((a, b) => {
    if (a.isAutosave !== b.isAutosave) return a.isAutosave ? -1 : 1;
    return b.updatedAtIso.localeCompare(a.updatedAtIso);
  });
}

function ensureUpdatedSave(save: SaveGame): SaveGame {
  const updatedAtIso = new Date().toISOString();
  return {
    ...save,
    updatedAtIso,
  };
}

export class MemoryStorageAdapter implements StorageAdapter {
  private readonly jsonStore = new Map<string, string>();
  private readonly slots = new Map<string, StoredSlotRecord>();
  private readonly packs = new Set<string>();
  private readonly badges = new Map<string, string>();
  private lastPlayedSlotId: string | null = null;

  constructor(initial?: {
    files?: Record<string, unknown>;
    packs?: string[];
    badges?: Record<string, string>;
  }) {
    if (initial?.files) {
      for (const [path, value] of Object.entries(initial.files)) {
        this.jsonStore.set(path, JSON.stringify(value));
      }
    }
    if (initial?.packs) {
      for (const pack of initial.packs) {
        this.packs.add(pack);
      }
    }
    if (initial?.badges) {
      for (const [key, url] of Object.entries(initial.badges)) {
        this.badges.set(key, url);
      }
    }
  }

  async readJson<T>(path: string): Promise<T> {
    const raw = this.jsonStore.get(path);
    if (raw === undefined) {
      throw new Error(`Arquivo JSON não encontrado no storage: '${path}'.`);
    }
    return JSON.parse(raw) as T;
  }

  async writeJson<T>(path: string, data: T): Promise<void> {
    this.jsonStore.set(path, JSON.stringify(data));
  }

  async listPacks(): Promise<string[]> {
    return this.packs.size > 0 ? Array.from(this.packs).sort() : getBuiltInPackIds();
  }

  async getBadgeUrl(packId: string, clubId: string): Promise<string | null> {
    return this.badges.get(`${packId}:${clubId}`) ?? null;
  }

  async saveSlot(
    slotId: string,
    save: SaveGame,
    options?: SaveSlotOptions,
  ): Promise<SaveSlotSummary> {
    const prepared = ensureUpdatedSave(save);
    const json = serializeSaveCompact(prepared);
    const sizeBytes = new TextEncoder().encode(json).byteLength;
    const summary = buildSlotSummary(slotId, prepared, sizeBytes, options);
    this.slots.set(slotId, {
      summary,
      payload: json,
      compressed: false,
    });
    this.jsonStore.set(`saves/${slotId}.json`, json);
    return summary;
  }

  async loadSlot(slotId: string): Promise<LoadedSaveSlot> {
    const record = this.slots.get(slotId);
    if (!record) {
      const legacyRaw = this.jsonStore.get(`saves/${slotId}.json`);
      if (legacyRaw === undefined) {
        throw new Error(`Slot de save '${slotId}' não encontrado.`);
      }
      const parsed = JSON.parse(legacyRaw) as unknown;
      const migrated = migrateAndValidateSaveGame(parsed);
      if (!migrated.ok) {
        throw new Error(migrated.error);
      }
      return {
        save: migrated.data,
        ...(migrated.migratedFrom ? { migratedFrom: migrated.migratedFrom } : {}),
      };
    }

    if (record.payload instanceof Uint8Array) {
      const res = await decompressSaveBytes(record.payload);
      if (!res.ok) {
        throw new Error(res.error);
      }
      return {
        save: res.data,
        ...(res.migratedFrom ? { migratedFrom: res.migratedFrom } : {}),
      };
    }

    const parsed = JSON.parse(record.payload) as unknown;
    const migrated = migrateAndValidateSaveGame(parsed);
    if (!migrated.ok) {
      throw new Error(migrated.error);
    }
    return {
      save: migrated.data,
      ...(migrated.migratedFrom ? { migratedFrom: migrated.migratedFrom } : {}),
    };
  }

  async listSlots(): Promise<SaveSlotSummary[]> {
    return sortSlots(Array.from(this.slots.values(), (r) => r.summary));
  }

  async deleteSlot(slotId: string): Promise<void> {
    this.slots.delete(slotId);
    this.jsonStore.delete(`saves/${slotId}.json`);
    if (this.lastPlayedSlotId === slotId) {
      this.lastPlayedSlotId = null;
    }
  }

  async getLastPlayedSlotId(): Promise<string | null> {
    return this.lastPlayedSlotId;
  }

  async setLastPlayedSlotId(slotId: string | null): Promise<void> {
    this.lastPlayedSlotId = slotId;
  }
}

const IDB_NAME = 'misterfc_db';
const IDB_VERSION = 1;
const STORE_SAVES = 'saves';
const STORE_KV = 'kv';
const KV_LAST_SLOT = 'lastPlayedSlotId';
const KV_LEGACY_MIGRATED = 'legacyLocalStorageMigrated';

function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getIndexedDbFactory(): IDBFactory | null {
  try {
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
  } catch {
    return null;
  }
  return null;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Erro na operação IndexedDB.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro na transação IndexedDB.'));
    tx.onabort = () => reject(tx.error ?? new Error('Transação IndexedDB abortada.'));
  });
}

export class IndexedDbStorageAdapter implements StorageAdapter {
  private readonly prefix: string;
  private readonly fallback = new MemoryStorageAdapter({ packs: getBuiltInPackIds() });
  private dbPromise: Promise<IDBDatabase> | null = null;
  private legacyMigrationDone = false;

  constructor(prefix = 'misterfc:') {
    this.prefix = prefix;
  }

  private async openDb(): Promise<IDBDatabase | null> {
    const idb = getIndexedDbFactory();
    if (!idb) return null;

    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        const req = idb.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_SAVES)) {
            db.createObjectStore(STORE_SAVES, { keyPath: 'summary.slotId' });
          }
          if (!db.objectStoreNames.contains(STORE_KV)) {
            db.createObjectStore(STORE_KV);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Falha ao abrir IndexedDB.'));
      });
    }

    try {
      return await this.dbPromise;
    } catch {
      this.dbPromise = null;
      return null;
    }
  }

  private async migrateLegacyLocalStorageIfNeeded(db: IDBDatabase): Promise<void> {
    if (this.legacyMigrationDone) return;
    this.legacyMigrationDone = true;

    const storage = getLocalStorageSafe();
    if (!storage) return;

    try {
      const checkTx = db.transaction([STORE_KV, STORE_SAVES], 'readonly');
      const alreadyDone = await requestToPromise<unknown>(
        checkTx.objectStore(STORE_KV).get(KV_LEGACY_MIGRATED),
      );
      const existingCount = await requestToPromise<number>(
        checkTx.objectStore(STORE_SAVES).count(),
      );
      if (alreadyDone || existingCount > 0) return;

      const legacyKey = `${this.prefix}${LEGACY_ACTIVE_SAVE_KEY}`;
      const raw = storage.getItem(legacyKey);
      if (!raw) return;

      const parsed = JSON.parse(raw) as unknown;
      const migrated = migrateAndValidateSaveGame(parsed);
      if (!migrated.ok) return;

      await this.saveSlot(DEFAULT_SLOT_ID, migrated.data, {
        name: 'Save Migrado',
        isAutosave: false,
      });
      await this.setLastPlayedSlotId(DEFAULT_SLOT_ID);

      const markTx = db.transaction(STORE_KV, 'readwrite');
      markTx.objectStore(STORE_KV).put(true, KV_LEGACY_MIGRATED);
      await txDone(markTx);
    } catch {
      // Silencioso: nunca bloqueia boot se localStorage estiver corrompido
    }
  }

  async readJson<T>(path: string): Promise<T> {
    const db = await this.openDb();
    if (!db) {
      return this.fallback.readJson<T>(path);
    }
    const tx = db.transaction(STORE_KV, 'readonly');
    const stored = await requestToPromise<string | undefined>(
      tx.objectStore(STORE_KV).get(`json:${path}`),
    );
    if (stored === undefined) {
      throw new Error(`Save ou arquivo '${path}' não encontrado.`);
    }
    return JSON.parse(stored) as T;
  }

  async writeJson<T>(path: string, data: T): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.writeJson(path, data);
      return;
    }
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(JSON.stringify(data), `json:${path}`);
    await txDone(tx);
  }

  async listPacks(): Promise<string[]> {
    return getBuiltInPackIds();
  }

  async getBadgeUrl(packId: string, clubId: string): Promise<string | null> {
    return getClubBadgeSrc({ id: clubId }, packId);
  }

  async saveSlot(
    slotId: string,
    save: SaveGame,
    options?: SaveSlotOptions,
  ): Promise<SaveSlotSummary> {
    const db = await this.openDb();
    if (!db) {
      return this.fallback.saveSlot(slotId, save, options);
    }
    const prepared = ensureUpdatedSave(save);
    const packed = await compressSaveBytes(prepared);
    const summary = buildSlotSummary(slotId, prepared, packed.bytes.byteLength, options);
    const record: StoredSlotRecord = {
      summary,
      payload: packed.bytes,
      compressed: packed.compressed,
    };

    const tx = db.transaction(STORE_SAVES, 'readwrite');
    tx.objectStore(STORE_SAVES).put(record);
    await txDone(tx);
    return summary;
  }

  async loadSlot(slotId: string): Promise<LoadedSaveSlot> {
    const db = await this.openDb();
    if (!db) {
      return this.fallback.loadSlot(slotId);
    }
    await this.migrateLegacyLocalStorageIfNeeded(db);

    const tx = db.transaction(STORE_SAVES, 'readonly');
    const record = await requestToPromise<StoredSlotRecord | undefined>(
      tx.objectStore(STORE_SAVES).get(slotId),
    );
    if (!record) {
      throw new Error(`Slot de save '${slotId}' não encontrado.`);
    }

    if (record.payload instanceof Uint8Array) {
      const res = await decompressSaveBytes(record.payload);
      if (!res.ok) {
        throw new Error(res.error);
      }
      return {
        save: res.data,
        ...(res.migratedFrom ? { migratedFrom: res.migratedFrom } : {}),
      };
    }

    const parsed = JSON.parse(record.payload) as unknown;
    const migrated = migrateAndValidateSaveGame(parsed);
    if (!migrated.ok) {
      throw new Error(migrated.error);
    }
    return {
      save: migrated.data,
      ...(migrated.migratedFrom ? { migratedFrom: migrated.migratedFrom } : {}),
    };
  }

  async listSlots(): Promise<SaveSlotSummary[]> {
    const db = await this.openDb();
    if (!db) {
      return this.fallback.listSlots();
    }
    await this.migrateLegacyLocalStorageIfNeeded(db);

    const tx = db.transaction(STORE_SAVES, 'readonly');
    const records = await requestToPromise<StoredSlotRecord[]>(
      tx.objectStore(STORE_SAVES).getAll(),
    );
    return sortSlots(records.map((r) => r.summary));
  }

  async deleteSlot(slotId: string): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.deleteSlot(slotId);
      return;
    }
    const lastId = await this.getLastPlayedSlotId();
    const tx = db.transaction([STORE_SAVES, STORE_KV], 'readwrite');
    tx.objectStore(STORE_SAVES).delete(slotId);
    if (lastId === slotId) {
      tx.objectStore(STORE_KV).delete(KV_LAST_SLOT);
    }
    await txDone(tx);
  }

  async getLastPlayedSlotId(): Promise<string | null> {
    const db = await this.openDb();
    if (!db) {
      return this.fallback.getLastPlayedSlotId();
    }
    await this.migrateLegacyLocalStorageIfNeeded(db);

    const tx = db.transaction(STORE_KV, 'readonly');
    const value = await requestToPromise<string | undefined>(
      tx.objectStore(STORE_KV).get(KV_LAST_SLOT),
    );
    return typeof value === 'string' && value.length > 0 ? value : null;
  }

  async setLastPlayedSlotId(slotId: string | null): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.setLastPlayedSlotId(slotId);
      return;
    }
    const tx = db.transaction(STORE_KV, 'readwrite');
    if (slotId === null) {
      tx.objectStore(STORE_KV).delete(KV_LAST_SLOT);
    } else {
      tx.objectStore(STORE_KV).put(slotId, KV_LAST_SLOT);
    }
    await txDone(tx);
  }
}

/**
 * Alias retrocompatível: delega para IndexedDbStorageAdapter (com fallback em memória).
 */
export class WebStorageAdapter extends IndexedDbStorageAdapter {}
