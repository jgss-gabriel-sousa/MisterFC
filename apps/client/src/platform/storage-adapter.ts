export interface StorageAdapter {
  readJson<T>(path: string): Promise<T>;
  writeJson<T>(path: string, data: T): Promise<void>;
  listPacks(): Promise<string[]>;
  getBadgeUrl(packId: string, clubId: string): Promise<string | null>;
}

export class MemoryStorageAdapter implements StorageAdapter {
  private readonly jsonStore = new Map<string, string>();
  private readonly packs = new Set<string>();
  private readonly badges = new Map<string, string>();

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
    return Array.from(this.packs).sort();
  }

  async getBadgeUrl(packId: string, clubId: string): Promise<string | null> {
    return this.badges.get(`${packId}:${clubId}`) ?? null;
  }
}

export class WebStorageAdapter implements StorageAdapter {
  private readonly prefix: string;
  private readonly fallback = new MemoryStorageAdapter({ packs: ['default_br'] });

  constructor(prefix = 'misterfc:') {
    this.prefix = prefix;
  }

  private getLocalStorage(): Storage | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch {
      return null;
    }
    return null;
  }

  async readJson<T>(path: string): Promise<T> {
    const storage = this.getLocalStorage();
    if (!storage) {
      return this.fallback.readJson<T>(path);
    }
    const raw = storage.getItem(`${this.prefix}${path}`);
    if (raw === null) {
      throw new Error(`Save ou arquivo '${path}' não encontrado no armazenamento local.`);
    }
    return JSON.parse(raw) as T;
  }

  async writeJson<T>(path: string, data: T): Promise<void> {
    const storage = this.getLocalStorage();
    if (!storage) {
      await this.fallback.writeJson(path, data);
      return;
    }
    storage.setItem(`${this.prefix}${path}`, JSON.stringify(data));
  }

  async listPacks(): Promise<string[]> {
    return ['default_br'];
  }

  async getBadgeUrl(_packId: string, _clubId: string): Promise<string | null> {
    return null;
  }
}
