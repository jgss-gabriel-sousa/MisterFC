import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '@misterfc/engine';
import {
  acceptNationalTeamOffer,
  assembleDatabasePack,
  buildNationalTeamSheet,
  calculatePlayerAbility,
  createSaveGame,
  evaluateNationalTeamOffers,
  getNationalTeamSquad,
  processSeasonNationalTeams,
  resignNationalTeam,
  selectBestNationalSquad,
  setNationalTeamCallUp,
  validateDatabase,
  type Club,
  type CompetitionRule,
  type DatabaseManifest,
  type Manager,
  type Player,
  type Rivalry,
} from '../src/index.js';

function loadDefaultPack() {
  const baseDir = resolve(__dirname, '../../../data/real-2026');
  const readJson = <T,>(file: string): T =>
    JSON.parse(readFileSync(resolve(baseDir, file), 'utf-8')) as T;
  const pack = assembleDatabasePack({
    manifest: readJson<DatabaseManifest>('manifest.json'),
    competitions: readJson<CompetitionRule[]>('competitions.json'),
    clubs: readJson<Club[]>('clubs.json'),
    stadiums: readJson('stadiums.json'),
    sponsors: readJson('sponsors.json'),
    players: readJson<Player[]>('players.json'),
    managers: readJson<Manager[]>('managers.json'),
    rivalries: readJson<Rivalry[]>('rivalries.json'),
  });
  const check = validateDatabase(pack);
  expect(check.valid).toBe(true);
  return check.data!;
}

describe('Seleções (convocação automática dos melhores do país e ciclo internacional)', () => {
  it('convoca automaticamente os melhores atletas do país sem cadastro separado e reflete novos craques', () => {
    const db = loadDefaultPack();
    const save = createSaveGame(db, {
      saveId: 'save_nt_auto',
      seed: 20260501,
      startYear: 2026,
      humanManagerIds: [db.managers[0]!.id],
    });
    const bra = save.database.manifest.countries.find((c) => c.id === 'country_bra')!;
    const squad = getNationalTeamSquad(bra, save.database.players);

    expect(squad.isCustom).toBe(false);
    expect(squad.players.length).toBeGreaterThanOrEqual(16);
    expect(squad.players.length).toBeLessThanOrEqual(23);
    expect(squad.players.every((p) => p.nationality === 'country_bra')).toBe(true);
    expect(squad.players.some((p) => p.isGoalkeeper)).toBe(true);

    // Adiciona um craque 99 brasileiro diretamente no banco global — deve entrar automaticamente
    const starTemplate = structuredClone(
      save.database.players.find((p) => p.nationality === 'country_bra' && !p.isGoalkeeper)!,
    );
    starTemplate.id = 'ply_bra_superstar_99';
    starTemplate.name = 'Craque Dinamico';
    starTemplate.currentAbility = 99;
    starTemplate.isYouth = false;
    starTemplate.status = 'disponivel';
    starTemplate.injuryDaysRemaining = 0;
    starTemplate.attributes = {
      finalizacao: 99,
      passe: 99,
      drible: 99,
      defesa: 90,
      velocidade: 99,
      fisico: 95,
      visaoJogo: 99,
    };
    save.database.players.push(starTemplate);

    const updated = selectBestNationalSquad(bra, save.database.players);
    expect(updated.some((p) => p.id === 'ply_bra_superstar_99')).toBe(true);
    expect(calculatePlayerAbility(updated[0]!)).toBeGreaterThanOrEqual(95);
  });

  it('monta TeamSheet válido mesmo para países sem jogadores cadastrados sem mutar players', () => {
    const db = loadDefaultPack();
    const save = createSaveGame(db, {
      saveId: 'save_nt_empty_country',
      seed: 20260502,
      startYear: 2026,
      humanManagerIds: [db.managers[0]!.id],
    });
    const beforeCount = save.database.players.length;
    const nzl = save.database.manifest.countries.find((c) => c.id === 'country_nzl')!;
    const sheet = buildNationalTeamSheet(nzl, save.database.players);

    expect(sheet.starters).toHaveLength(11);
    expect(sheet.starters.some((s) => s.isGoalkeeper)).toBe(true);
    expect(sheet.bench.length).toBeGreaterThanOrEqual(5);
    expect(save.database.players).toHaveLength(beforeCount);
  });

  it('permite convocação manual apenas com compatriotas e restauração automática', () => {
    const db = loadDefaultPack();
    const save = createSaveGame(db, {
      saveId: 'save_nt_custom',
      seed: 20260503,
      startYear: 2026,
      humanManagerIds: [db.managers[0]!.id],
    });
    const bra = save.database.manifest.countries.find((c) => c.id === 'country_bra')!;
    const braPlayers = save.database.players.filter((p) => p.nationality === 'country_bra');
    const foreignPlayer = save.database.players.find((p) => p.nationality !== 'country_bra')!;

    expect(
      setNationalTeamCallUp(save, 'country_bra', [braPlayers[0]!.id, foreignPlayer.id]),
    ).toBe(true);
    expect(save.nationalTeamCallUps.country_bra?.playerIds).toEqual([braPlayers[0]!.id]);

    const customSquad = getNationalTeamSquad(
      bra,
      save.database.players,
      save.nationalTeamCallUps.country_bra,
    );
    expect(customSquad.isCustom).toBe(true);
    expect(customSquad.players.some((p) => p.id === braPlayers[0]!.id)).toBe(true);
    expect(customSquad.players.some((p) => p.id === foreignPlayer.id)).toBe(false);

    expect(setNationalTeamCallUp(save, 'country_bra', null)).toBe(true);
    expect(save.nationalTeamCallUps.country_bra).toBeUndefined();
  });

  it('executa ciclo completo 2026–2030 (Copa 48 seleções, Continentais, Liga das Nações e Eliminatórias)', () => {
    const db = loadDefaultPack();
    const save = createSaveGame(db, {
      saveId: 'save_nt_cycle',
      seed: 20260504,
      startYear: 2026,
      humanManagerIds: [db.managers[0]!.id],
    });
    const rng = createSeededRng(20260504);

    // 2026: Liga das Nacoes + Copa do Mundo (48 selecoes)
    const s2026 = processSeasonNationalTeams(save, rng);
    const wc2026 = s2026.find((t) => t.kind === 'worldCup');
    expect(wc2026).toBeDefined();
    expect(wc2026!.qualifiedCountryIds).toHaveLength(48);
    expect(wc2026!.championCountryId).toBeDefined();
    expect(wc2026!.runnerUpCountryId).toBeDefined();
    expect(wc2026!.thirdPlaceCountryId).toBeDefined();
    expect(s2026.some((t) => t.kind === 'nationsLeague')).toBe(true);

    // 2027: Liga das Nacoes + Copas Continentais
    save.season.year = 2027;
    const s2027 = processSeasonNationalTeams(save, rng);
    expect(s2027.some((t) => t.kind === 'continentalCup' && t.name === 'Copa América')).toBe(true);
    expect(s2027.some((t) => t.kind === 'continentalCup' && t.name === 'Eurocopa')).toBe(true);

    // 2028: Apenas Liga das Nacoes
    save.season.year = 2028;
    const s2028 = processSeasonNationalTeams(save, rng);
    expect(s2028.every((t) => t.kind === 'nationsLeague')).toBe(true);

    // 2029: Eliminatorias + Copas Continentais + Liga das Nacoes
    save.season.year = 2029;
    const s2029 = processSeasonNationalTeams(save, rng);
    expect(s2029.some((t) => t.kind === 'qualifiers')).toBe(true);
    expect(s2029.some((t) => t.kind === 'continentalCup')).toBe(true);
    expect(save.worldCupQualifiersPool.length).toBeGreaterThanOrEqual(40);

    // 2030: Copa do Mundo utilizando o pool das eliminatorias
    save.season.year = 2030;
    const s2030 = processSeasonNationalTeams(save, rng);
    const wc2030 = s2030.find((t) => t.kind === 'worldCup');
    expect(wc2030).toBeDefined();
    expect(wc2030!.qualifiedCountryIds).toHaveLength(48);
  }, 20000);

  it('gera convites por ranking, permite assumir e deixar seleção', () => {
    const db = loadDefaultPack();
    const humanMgr = db.managers[0]!;
    humanMgr.rankingPoints = 200;
    const save = createSaveGame(db, {
      saveId: 'save_nt_offers',
      seed: 20260505,
      startYear: 2026,
      humanManagerIds: [humanMgr.id],
    });

    const offers = evaluateNationalTeamOffers(save);
    expect(offers.length).toBeGreaterThanOrEqual(1);
    expect(offers.length).toBeLessThanOrEqual(3);

    const picked = offers[0]!;
    expect(acceptNationalTeamOffer(save, humanMgr.id, picked.id)).toBe(true);
    const updatedMgr = save.database.managers.find((m) => m.id === humanMgr.id)!;
    expect(updatedMgr.nationalTeamId).toBe(picked.countryId);
    expect(save.nationalTeamOffers).toHaveLength(0);

    expect(resignNationalTeam(save, humanMgr.id)).toBe(true);
    expect(updatedMgr.nationalTeamId).toBeNull();
  });
});
