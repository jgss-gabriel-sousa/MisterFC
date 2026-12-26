import { describe, expect, it } from 'vitest';
import { SAVE_SCHEMA_VERSION } from '@misterfc/world';
import { createInitialSave, getBuiltInPackIds } from '../src/data/default-pack.js';
import {
  AUTOSAVE_SLOT_ID,
  DEFAULT_SLOT_ID,
  IndexedDbStorageAdapter,
  MemoryStorageAdapter,
} from '../src/platform/storage-adapter.js';

describe('StorageAdapter (Memory & IndexedDB fallback)', () => {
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

  it('gerencia múltiplos slots, autosave, último slot e exclusão', async () => {
    const adapter = new MemoryStorageAdapter();
    const flaSave = createInitialSave('club_flamengo', 20260101);
    const palSave = createInitialSave('club_palmeiras', 20260102);

    await adapter.saveSlot(DEFAULT_SLOT_ID, flaSave, { name: 'Carreira Flamengo' });
    await adapter.saveSlot('slot_2', palSave, { name: 'Carreira Palmeiras' });
    await adapter.saveSlot(AUTOSAVE_SLOT_ID, flaSave, { name: 'Autosave', isAutosave: true });
    await adapter.setLastPlayedSlotId('slot_2');

    const slots = await adapter.listSlots();
    expect(slots).toHaveLength(3);
    expect(slots[0]!.slotId).toBe(AUTOSAVE_SLOT_ID);
    expect(await adapter.getLastPlayedSlotId()).toBe('slot_2');

    const loaded = await adapter.loadSlot('slot_2');
    expect(loaded.save.saveId).toBe('save_club_palmeiras');

    await adapter.deleteSlot('slot_2');
    expect(await adapter.getLastPlayedSlotId()).toBeNull();
    expect(await adapter.listSlots()).toHaveLength(2);
  });

  it('migra save legado v1.0.0 e rejeita payload corrompido no loadSlot', async () => {
    const adapter = new MemoryStorageAdapter();
    const modern = createInitialSave('club_flamengo', 20260103);
    const legacy: Record<string, unknown> = structuredClone(modern);
    legacy.schemaVersion = '1.0.0';
    delete legacy.messages;
    delete legacy.customLineups;
    delete legacy.updatedAtIso;

    await adapter.writeJson('saves/legacy_slot.json', legacy);
    const loaded = await adapter.loadSlot('legacy_slot');
    expect(loaded.migratedFrom).toBe('1.0.0');
    expect(loaded.save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(loaded.save.messages).toEqual([]);
    expect(loaded.save.customLineups).toEqual({});

    await adapter.writeJson('saves/corrupt.json', { schemaVersion: '1.1.0', broken: true });
    await expect(adapter.loadSlot('corrupt')).rejects.toThrow(/corrompido|incompatível/i);
  });

  it('IndexedDbStorageAdapter funciona via fallback seguro quando indexedDB está ausente', async () => {
    const adapter = new IndexedDbStorageAdapter('misterfc_test:');
    const save = createInitialSave('club_flamengo', 20260104);

    const summary = await adapter.saveSlot('slot_1', save, { name: 'Teste IDB' });
    expect(summary.slotId).toBe('slot_1');
    expect(summary.clubName).toBe('Flamengo');

    const loaded = await adapter.loadSlot('slot_1');
    expect(loaded.save.saveId).toBe(save.saveId);
    expect(await adapter.listPacks()).toEqual(getBuiltInPackIds());
    expect(await adapter.getBadgeUrl('base', 'club_base_fla')).toMatch(/\.svg|data:image\/svg/i);
    expect(await adapter.getBadgeUrl('real_2026', 'club_flamengo')).toMatch(/\.png|data:image\/png/i);
    expect(await adapter.getBadgeUrl('base', 'club_flamengo')).toBeNull();
  });

  it('lança erro ao ler caminho inexistente', async () => {
    const adapter = new MemoryStorageAdapter();
    await expect(adapter.readJson('missing.json')).rejects.toThrow();
  });
});
