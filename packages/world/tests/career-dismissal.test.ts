import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '@misterfc/engine';
import {
  CRISIS_AI_TRUST_THRESHOLD,
  FIRING_GRACE_MATCHES,
  FIRING_TRUST_THRESHOLD,
  HONEYMOON_MIN_FAN_TRUST,
  MAX_INTERIM_WEEKS,
  MAX_UNEMPLOYED_JOB_OFFERS,
  WARNING_TRUST_THRESHOLD,
  acceptJobOffer,
  assembleDatabasePack,
  calculateUnemployedOfferChance,
  createSaveGame,
  evaluateManagerDismissals,
  fillClubManagerVacancies,
  generateUnemployedJobOffers,
  rejectJobOffers,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/real-2026');

function createDefaultSave(seed = 20260801) {
  const readJson = (file: string) =>
    JSON.parse(readFileSync(resolve(dataDir, file), 'utf-8')) as never;
  const pack = assembleDatabasePack({
    manifest: readJson('manifest.json'),
    competitions: readJson('competitions.json'),
    clubs: readJson('clubs.json'),
    stadiums: readJson('stadiums.json'),
    sponsors: readJson('sponsors.json'),
    players: readJson('players.json'),
    managers: readJson('managers.json'),
    rivalries: readJson('rivalries.json'),
  });
  const humanMgr = pack.managers.find((m) => m.clubId === 'club_flamengo') ?? pack.managers[0]!;
  humanMgr.isHuman = true;
  return createSaveGame(pack, {
    saveId: 'save_career_test',
    seed,
    startYear: 2026,
    humanManagerIds: [humanMgr.id],
  });
}

function markOfficialFixturePlayed(
  save: ReturnType<typeof createDefaultSave>,
  clubId: string,
  week: number,
) {
  const fix = save.season.fixtures.find(
    (f) => f.week === week && (f.homeClubId === clubId || f.awayClubId === clubId),
  );
  if (fix) {
    fix.played = true;
    fix.homeGoals = 0;
    fix.awayGoals = 2;
    return fix;
  }
  const comp = save.database.competitions.find((c) => c.type === 'league')!;
  const other = save.database.clubs.find((c) => c.id !== clubId)!;
  const synthetic = {
    id: `fix_syn_${week}_${clubId}`,
    competitionId: comp.id,
    round: week,
    week,
    homeClubId: clubId,
    awayClubId: other.id,
    neutralVenue: false,
    isKnockout: false,
    played: true,
    homeGoals: 0,
    awayGoals: 2,
  };
  save.season.fixtures.push(synthetic);
  return synthetic;
}

describe('Carreira do Tecnico: demissao, carencia, interinos e propostas', () => {
  it('nao demite dentro da carencia de 5 jogos oficiais, mas emite aviso de cargo ameacado', () => {
    const save = createDefaultSave();
    const humanMgr = save.database.managers.find((m) => m.isHuman)!;
    const club = save.database.clubs.find((c) => c.id === humanMgr.clubId)!;

    club.fanTrust = FIRING_TRUST_THRESHOLD - 1; // 19
    humanMgr.matchesAtCurrentClub = FIRING_GRACE_MATCHES - 1; // 4
    markOfficialFixturePlayed(save, club.id, save.season.currentWeek);

    const out = evaluateManagerDismissals(save, createSeededRng(100));
    expect(out.dismissals.some((d) => d.managerId === humanMgr.id)).toBe(false);
    expect(humanMgr.clubId).toBe(club.id);
    expect(humanMgr.boardWarningActive).toBe(true);
    expect(out.warnings.some((w) => w.managerId === humanMgr.id)).toBe(true);
    expect(save.messages.some((m) => m.title.includes('Cargo ameaçado'))).toBe(true);
  });

  it('demite com fanTrust < 20 apos carencia, registra historico e preserva selecao nacional', () => {
    const save = createDefaultSave();
    const humanMgr = save.database.managers.find((m) => m.isHuman)!;
    const club = save.database.clubs.find((c) => c.id === humanMgr.clubId)!;

    humanMgr.nationalTeamId = 'country_bra';
    humanMgr.matchesAtCurrentClub = FIRING_GRACE_MATCHES; // 5
    club.fanTrust = FIRING_TRUST_THRESHOLD - 1; // 19
    markOfficialFixturePlayed(save, club.id, save.season.currentWeek);

    const out = evaluateManagerDismissals(save, createSeededRng(101));
    expect(out.dismissals.some((d) => d.managerId === humanMgr.id)).toBe(true);
    expect(humanMgr.clubId).toBeNull();
    expect(humanMgr.nationalTeamId).toBe('country_bra');
    expect(humanMgr.matchesAtCurrentClub).toBe(0);
    expect(humanMgr.boardWarningActive).toBe(false);
    expect(save.clubVacancyWeeks[club.id]).toBe(0);

    const lastHistory = humanMgr.careerHistory[humanMgr.careerHistory.length - 1]!;
    expect(lastHistory.clubId).toBe(club.id);
    expect(lastHistory.reason).toBe('demitido');
    expect(lastHistory.toYear).toBe(save.season.year);
    expect(lastHistory.toWeek).toBe(save.season.currentWeek);
    expect(lastHistory.matches).toBe(FIRING_GRACE_MATCHES);
    expect(save.messages.some((m) => m.title.includes('Demissão confirmada'))).toBe(true);
  });

  it('emite aviso sem demitir quando fanTrust esta entre 20 e 29', () => {
    const save = createDefaultSave();
    const humanMgr = save.database.managers.find((m) => m.isHuman)!;
    const club = save.database.clubs.find((c) => c.id === humanMgr.clubId)!;

    humanMgr.matchesAtCurrentClub = 10;
    club.fanTrust = WARNING_TRUST_THRESHOLD - 5; // 25
    markOfficialFixturePlayed(save, club.id, save.season.currentWeek);

    const out = evaluateManagerDismissals(save, createSeededRng(102));
    expect(out.dismissals.some((d) => d.managerId === humanMgr.id)).toBe(false);
    expect(out.warnings.some((w) => w.managerId === humanMgr.id)).toBe(true);
    expect(humanMgr.boardWarningActive).toBe(true);
  });

  it('preenche vaga de tecnico da IA demitido em no maximo 4 rodadas com lua de mel', () => {
    const save = createDefaultSave();
    const aiMgr = save.database.managers.find((m) => !m.isHuman && m.clubId !== null)!;
    const club = save.database.clubs.find((c) => c.id === aiMgr.clubId)!;

    aiMgr.matchesAtCurrentClub = 8;
    club.fanTrust = 15;
    markOfficialFixturePlayed(save, club.id, save.season.currentWeek);

    const rng = createSeededRng(2026);
    const out1 = evaluateManagerDismissals(save, rng);
    expect(out1.dismissals.some((d) => d.managerId === aiMgr.id)).toBe(true);
    expect(save.database.managers.some((m) => m.clubId === club.id)).toBe(false);

    // Adiciona um tecnico desempregado da IA elegivel para validar prioridade
    const freeAiId = 'mgr_free_candidate';
    save.database.managers.push({
      id: freeAiId,
      name: 'Candidato Livre',
      nationality: club.countryId,
      age: 44,
      isHuman: false,
      clubId: null,
      nationalTeamId: null,
      rankingPoints: Math.round(club.reputation * 1.5),
      titlesCount: 1,
      isFormerPlayer: false,
      careerHistory: [],
      matchesAtCurrentClub: 0,
      unemployedWeeks: 2,
      boardWarningActive: false,
    });

    let filledWeek = -1;
    for (let step = 1; step <= MAX_INTERIM_WEEKS; step++) {
      save.season.currentWeek += 1;
      fillClubManagerVacancies(save, rng);
      if (save.database.managers.some((m) => m.clubId === club.id)) {
        filledWeek = step;
        break;
      }
    }

    expect(filledWeek).toBeGreaterThanOrEqual(1);
    expect(filledWeek).toBeLessThanOrEqual(MAX_INTERIM_WEEKS);
    expect(club.fanTrust).toBeGreaterThanOrEqual(HONEYMOON_MIN_FAN_TRUST);
    expect(save.clubVacancyWeeks[club.id]).toBeUndefined();
  });

  it('gera propostas desempregado deterministicas com chance crescente, teto 3, expiracao e aceite com lua de mel', () => {
    expect(calculateUnemployedOfferChance(0)).toBeCloseTo(0.25);
    expect(calculateUnemployedOfferChance(1)).toBeCloseTo(0.3);
    expect(calculateUnemployedOfferChance(10)).toBeCloseTo(0.7);
    expect(calculateUnemployedOfferChance(20)).toBeCloseTo(0.7);

    const saveA = createDefaultSave(9999);
    const saveB = createDefaultSave(9999);

    for (const s of [saveA, saveB]) {
      const hm = s.database.managers.find((m) => m.isHuman)!;
      const oldClub = s.database.clubs.find((c) => c.id === hm.clubId)!;
      hm.clubId = null;
      hm.nationalTeamId = 'country_bra';
      hm.unemployedWeeks = 10; // teto 70%
      hm.rankingPoints = 40;
      hm.careerHistory.push({
        clubId: oldClub.id,
        fromYear: 2026,
        fromWeek: 1,
        toYear: 2026,
        toWeek: 5,
        reason: 'demitido',
        matches: 5,
      });
      s.season.currentWeek = 6;

      // Deixa clubes de reputacao compativel vagos ou em crise
      const candidates = s.database.clubs
        .filter((c) => c.id !== oldClub.id && c.reputation <= 76)
        .slice(0, 5);
      for (const c of candidates) {
        c.fanTrust = CRISIS_AI_TRUST_THRESHOLD - 5; // 30
      }
    }

    // Avanca RNG ate disparar ofertas identicas em ambas as copias
    const offersA = generateUnemployedJobOffers(saveA, saveA.humanManagerIds[0]!, createSeededRng(7));
    const offersB = generateUnemployedJobOffers(saveB, saveB.humanManagerIds[0]!, createSeededRng(7));
    expect(offersA).toEqual(offersB);
    expect(offersA.length).toBeGreaterThanOrEqual(1);
    expect(offersA.length).toBeLessThanOrEqual(MAX_UNEMPLOYED_JOB_OFFERS);
    for (const offer of offersA) {
      expect(offer.kind).toBe('desempregado');
      expect(offer.expiresWeek).toBe(saveA.season.currentWeek + 1);
      expect(offer.offeredClubReputation).toBeLessThanOrEqual(76);
    }

    // Aceitar proposta desloca tecnico IA, aplica lua de mel, gera meta proporcional e preserva selecao
    const chosenOffer = offersA[0]!;
    const targetClub = saveA.database.clubs.find((c) => c.id === chosenOffer.clubId)!;
    const prevAiMgr = saveA.database.managers.find((m) => m.clubId === targetClub.id)!;
    const acceptRes = acceptJobOffer(saveA, saveA.humanManagerIds[0]!, chosenOffer.id);

    expect(acceptRes.success).toBe(true);
    expect(acceptRes.clubId).toBe(targetClub.id);
    expect(acceptRes.displacedManagerId).toBe(prevAiMgr.id);
    expect(prevAiMgr.clubId).toBeNull();
    expect(targetClub.fanTrust).toBeGreaterThanOrEqual(HONEYMOON_MIN_FAN_TRUST);
    expect(acceptRes.goal?.clubId).toBe(targetClub.id);

    const hmA = saveA.database.managers.find((m) => m.isHuman)!;
    expect(hmA.clubId).toBe(targetClub.id);
    expect(hmA.nationalTeamId).toBe('country_bra');
    expect(saveA.jobOffers.filter((o) => o.managerId === hmA.id)).toHaveLength(0);

    // Em saveB, testar expiracao e recusa
    saveB.season.currentWeek += 1;
    generateUnemployedJobOffers(saveB, saveB.humanManagerIds[0]!, createSeededRng(999));
    expect(saveB.jobOffers.some((o) => o.id === offersB[0]!.id)).toBe(false);

    rejectJobOffers(saveB, saveB.humanManagerIds[0]!);
    expect(
      saveB.jobOffers.filter(
        (o) => o.managerId === saveB.humanManagerIds[0]! && o.kind === 'desempregado',
      ),
    ).toHaveLength(0);
  });
});
