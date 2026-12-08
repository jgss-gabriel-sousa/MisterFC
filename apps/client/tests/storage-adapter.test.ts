import { describe, expect, it } from 'vitest';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

describe('MemoryStorageAdapter', () => {
  it('lê e grava pacotes JSON em memória', async () => {
    const adapter = new MemoryStorageAdapter({
      packs: ['default_br', 'europa_pack'],
      badges: { 'default_br:club_flamengo': '/escudos/club_flamengo.png' },
    });

    await adapter.writeJson('saves/save_01.json', { week: 3, clubId: 'club_flamengo' });
    const loaded = await adapter.readJson<{ week: number; clubId: string }>('saves/save_01.json');

    expect(loaded).toEqual({ week: 3, clubId: 'club_flamengo' });
    expect(await adapter.listPacks()).toEqual(['default_br', 'europa_pack']);
    expect(await adapter.getBadgeUrl('default_br', 'club_flamengo')).toBe(
      '/escudos/club_flamengo.png',
    );
    expect(await adapter.getBadgeUrl('default_br', 'club_inexistente')).toBeNull();
  });

  it('lança erro ao ler caminho inexistente', async () => {
    const adapter = new MemoryStorageAdapter();
    await expect(adapter.readJson('missing.json')).rejects.toThrow();
  });
});
