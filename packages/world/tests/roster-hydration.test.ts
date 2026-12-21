import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  assembleDatabasePack,
  calculatePlayerAbility,
  createSaveGame,
  estimatePlayerAbilityRange,
  validateDatabase,
  type DatabasePack,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/default');

function loadDefaultPack(): DatabasePack {
  const read = <T>(name: string): T =>
    JSON.parse(readFileSync(resolve(dataDir, name), 'utf-8')) as T;

  return assembleDatabasePack({
    manifest: read('manifest.json'),
    competitions: read('competitions.json'),
    clubs: read('clubs.json'),
    players: read('players.json'),
    managers: read('managers.json'),
    rivalries: read('rivalries.json'),
  });
}

describe('habilidade ponderada por posicao e hidratacao hibrida de elenco', () => {
  it('calcula habilidade ponderada sem penalizar atacantes por defesa ou zagueiros por finalizacao', () => {
    const strikerAbility = calculatePlayerAbility({
      position: 'ATA',
      isGoalkeeper: false,
      attributes: {
        finalizacao: 92,
        velocidade: 90,
        drible: 88,
        fisico: 80,
        passe: 76,
        visaoJogo: 74,
        defesa: 12,
      },
    });
    expect(strikerAbility).toBeGreaterThanOrEqual(85);

    const defenderAbility = calculatePlayerAbility({
      position: 'ZAG',
      isGoalkeeper: false,
      attributes: {
        defesa: 90,
        fisico: 88,
        passe: 78,
        velocidade: 76,
        visaoJogo: 72,
        drible: 55,
        finalizacao: 10,
      },
    });
    expect(defenderAbility).toBeGreaterThanOrEqual(82);

    const gkAbility = calculatePlayerAbility({
      position: 'GOL',
      isGoalkeeper: true,
      attributes: {
        reflexos: 90,
        posicionamento: 88,
        jogoAereo: 85,
        agilidade: 84,
        fisico: 75,
        saidaComPes: 50,
        defesaPenaltis: 78,
      },
    });
    expect(gkAbility).toBeGreaterThanOrEqual(82);

    // Faixa de incerteza deterministica e estreitando de nivel 0 para 5
    const r0 = estimatePlayerAbilityRange(75, 0, 'test_player');
    const r5 = estimatePlayerAbilityRange(75, 5, 'test_player');
    expect(r0.min).toBeLessThan(r0.max);
    expect(r5.min).toBeLessThan(r5.max);
    expect(r5.max - r5.min).toBeLessThan(r0.max - r0.min);
    expect(estimatePlayerAbilityRange(75, 0, 'test_player')).toEqual(r0);
  });

  it('hidrata deterministicamente o pacote hibrido preservando principais e respeitando reputacao e titularidade', () => {
    const pack = loadDefaultPack();
    expect(pack.players.length).toBeLessThan(400);
    expect(pack.clubs.every((c) => (c.roster?.length ?? 0) === 16)).toBe(true);

    const keyPlayerSnapshot = pack.players[0]!;
    const saveA = createSaveGame(pack, {
      saveId: 'save_hyd_a',
      seed: 202612,
      humanManagerIds: ['mgr_flamengo'],
    });
    const saveB = createSaveGame(pack, {
      saveId: 'save_hyd_b',
      seed: 202612,
      humanManagerIds: ['mgr_flamengo'],
    });
    const saveC = createSaveGame(pack, {
      saveId: 'save_hyd_c',
      seed: 999999,
      humanManagerIds: ['mgr_flamengo'],
    });

    expect(saveA.database.players).toHaveLength(1888);
    expect(validateDatabase(saveA.database).valid).toBe(true);

    // Jogador principal preservado exatamente igual em qualquer seed
    const keyInA = saveA.database.players.find((p) => p.id === keyPlayerSnapshot.id)!;
    const keyInC = saveC.database.players.find((p) => p.id === keyPlayerSnapshot.id)!;
    expect(keyInA.attributes).toEqual(keyPlayerSnapshot.attributes);
    expect(keyInC.attributes).toEqual(keyPlayerSnapshot.attributes);

    // Mesma seed gera exatamente os mesmos atributos procedurais
    const procId = saveA.database.players.find(
      (p) => !pack.players.some((kp) => kp.id === p.id),
    )!.id;
    const procA = saveA.database.players.find((p) => p.id === procId)!;
    const procB = saveB.database.players.find((p) => p.id === procId)!;
    expect(procA.attributes).toEqual(procB.attributes);
    expect(procA.currentAbility).toBe(calculatePlayerAbility(procA));

    // Em clube sem principais cadastrados (ex.: ABC), titulares > reservas
    const smallClub = saveA.database.clubs.find((c) => c.id === 'club_abc')!;
    const smallPlayers = saveA.database.players.filter((p) => p.clubId === smallClub.id);
    const smallStarters = smallPlayers.filter((p) => p.isStarter);
    const smallReserves = smallPlayers.filter((p) => !p.isStarter);
    expect(smallStarters).toHaveLength(11);
    expect(smallReserves).toHaveLength(5);

    const avg = (list: typeof smallPlayers) =>
      list.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / list.length;
    expect(avg(smallStarters)).toBeGreaterThan(avg(smallReserves));

    // Clube de alta reputacao (Real Madrid) supera clube de baixa reputacao (ABC)
    const bigClubPlayers = saveA.database.players.filter(
      (p) => p.clubId === 'club_real_madrid' && p.isStarter,
    );
    expect(avg(bigClubPlayers)).toBeGreaterThan(avg(smallStarters) + 15);
  });
});
