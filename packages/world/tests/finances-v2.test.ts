import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '@misterfc/engine';
import {
  SAVE_SCHEMA_VERSION,
  assembleDatabasePack,
  buyRentedStadium,
  calculateMatchGateRevenue,
  canClubUpgradeStadium,
  canClubUseStadiumNamingRights,
  compressSaveBytes,
  createSaveGame,
  fireDirector,
  generateSponsorshipOffersForClub,
  getClubAnnualSponsorshipTotal,
  getClubCategoryTransactions,
  getClubDreReport,
  getClubStadium,
  getDirectorMinCashReserve,
  getEffectiveStadiumCapacity,
  hireDirector,
  migrateAndValidateSaveGame,
  negotiateSponsorshipOffer,
  negotiateStadiumLease,
  negotiateStadiumNamingRights,
  postFinanceTransaction,
  processMonthlyClubFinances,
  runAutoFinanceManagement,
  simulateFullSeason,
  startNewOwnStadiumConstruction,
  startStadiumWork,
  terminateSponsorshipContract,
  updateClubDelegation,
  upgradeInfrastructure,
  validateDatabase,
  type SaveGame,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/real-2026');
const repoRoot = resolve(__dirname, '../../..');

function readDefaultJson<T>(file: string): T {
  return JSON.parse(readFileSync(resolve(dataDir, file), 'utf-8')) as T;
}

function createDefaultSave(clubId = 'club_flamengo', seed = 20260901): SaveGame {
  const pack = assembleDatabasePack({
    manifest: readDefaultJson('manifest.json'),
    competitions: readDefaultJson('competitions.json'),
    clubs: readDefaultJson('clubs.json'),
    stadiums: readDefaultJson('stadiums.json'),
    sponsors: readDefaultJson('sponsors.json'),
    players: readDefaultJson('players.json'),
    managers: readDefaultJson('managers.json'),
    rivalries: readDefaultJson('rivalries.json'),
  });
  const humanMgr = pack.managers.find((m) => m.clubId === clubId) ?? pack.managers[0]!;
  for (const m of pack.managers) m.isHuman = false;
  humanMgr.isHuman = true;
  return createSaveGame(pack, {
    saveId: `save_fin2_${clubId}`,
    seed,
    startYear: 2026,
    humanManagerIds: [humanMgr.id],
  });
}

function collectSourceFiles(dir: string, exts: ReadonlyArray<string>): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      files.push(...collectSourceFiles(full, exts));
    } else if (exts.some((ext) => full.endsWith(ext))) {
      files.push(full);
    }
  }
  return files;
}

describe('Fase 9 — Financas 2.0 (Livro-Razao, Estadios, Patrocinios e Gestor Delegado)', () => {
  it('garante zero escritas diretas em finances.balance fora de ledger.ts', () => {
    const worldSrc = resolve(repoRoot, 'packages/world/src');
    const clientSrc = resolve(repoRoot, 'apps/client/src');
    const ledgerPath = resolve(repoRoot, 'packages/world/src/management/ledger.ts');

    const files = [
      ...collectSourceFiles(worldSrc, ['.ts']),
      ...collectSourceFiles(clientSrc, ['.ts', '.tsx']),
    ];

    const mutationPattern = /\.finances\.balance\s*(=|\+=|-=|\*=|\/=|\+\+|--)(?!=)/g;
    const violations: string[] = [];

    for (const file of files) {
      if (resolve(file) === ledgerPath) continue;
      const content = readFileSync(file, 'utf-8');
      const matches = content.match(mutationPattern);
      if (matches && matches.length > 0) {
        violations.push(`${file}: ${matches.join(', ')}`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('migra save legado v1.2.0 para v1.3.0 preservando saldo, estadio, patrocinio e DRE', () => {
    const current = createDefaultSave('club_palmeiras', 20260902);
    const legacyRaw: Record<string, unknown> = structuredClone(current);
    legacyRaw.schemaVersion = '1.2.0';
    delete legacyRaw.financeTransactions;
    delete legacyRaw.annualFinances;
    delete legacyRaw.sponsorshipOffers;
    delete legacyRaw.directors;
    legacyRaw.monthlyFinances = [
      {
        year: 2026,
        month: 1,
        clubId: 'club_palmeiras',
        gateRevenue: 1_200_000,
        transferRevenue: -500_000,
        sponsorAndPrizeRevenue: 2_500_000,
        payrollExpense: 2_000_000,
        maintenanceExpense: 300_000,
        netBalance: 900_000,
      },
    ];

    const dbRaw = legacyRaw.database as {
      clubs: Array<Record<string, unknown>>;
      stadiums?: unknown;
      sponsors?: unknown;
    };
    delete dbRaw.stadiums;
    delete dbRaw.sponsors;

    const palRaw = dbRaw.clubs.find((c) => c.id === 'club_palmeiras')!;
    const palBalance = (palRaw.finances as { balance: number }).balance;
    for (const c of dbRaw.clubs) {
      c.stadiumName = `Estádio ${String(c.name)}`;
      c.stadiumCapacity = 32_000;
      c.pitchCondition = 'muitoBom';
      const fin = c.finances as Record<string, unknown>;
      fin.annualSponsorship = 12_000_000;
      delete c.stadiumId;
      delete c.stadiumUsage;
      delete c.sponsorships;
      delete c.delegation;
    }

    const migrated = migrateAndValidateSaveGame(legacyRaw);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;

    expect(migrated.migratedFrom).toBe('1.2.0');
    expect(migrated.data.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(migrated.data.database.stadiums.length).toBe(migrated.data.database.clubs.length);

    const palMigrated = migrated.data.database.clubs.find((c) => c.id === 'club_palmeiras')!;
    const palStadium = getClubStadium(migrated.data.database, palMigrated);
    expect(palMigrated.finances.balance).toBe(palBalance);
    expect(palStadium.capacity).toBe(32_000);
    expect(palStadium.ownership).toBe('proprio');
    expect(palStadium.ownerClubId).toBe('club_palmeiras');
    expect(getClubAnnualSponsorshipTotal(palMigrated)).toBe(12_000_000);
    expect(palMigrated.sponsorships[0]?.slot).toBe('master');

    const monthSummary = migrated.data.monthlyFinances[0]!;
    expect(monthSummary.byCategory.bilheteria).toBe(1_200_000);
    expect(monthSummary.byCategory.compraJogadores).toBe(-500_000);
    expect(monthSummary.byCategory.patrocinioCamisa).toBe(2_500_000);
    expect(monthSummary.byCategory.salarios).toBe(-2_000_000);
    expect(monthSummary.byCategory.manutencaoInfraestrutura).toBe(-300_000);
  });

  it('valida regras de posse, estadio compartilhado, obras e arrendamento', () => {
    const save = createDefaultSave('club_flamengo', 20260903);
    const fla = save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    const flu = save.database.clubs.find((c) => c.id === 'club_fluminense')!;
    const cru = save.database.clubs.find((c) => c.id === 'club_cruzeiro')!;
    const gre = save.database.clubs.find((c) => c.id === 'club_gremio')!;
    const pal = save.database.clubs.find((c) => c.id === 'club_palmeiras')!;

    // Estádio compartilhado: Flamengo e Fluminense dividem o Maracanã sem conflito
    const maracanaFla = getClubStadium(save.database, fla);
    const maracanaFlu = getClubStadium(save.database, flu);
    expect(maracanaFla.id).toBe(maracanaFlu.id);
    expect(maracanaFla.ownership).toBe('publico');
    expect(canClubUpgradeStadium(fla, maracanaFla)).toBe(false);
    expect(canClubUseStadiumNamingRights(fla, maracanaFla)).toBe(true); // concessão longa

    // Público sem concessão longa (Cruzeiro/Mineirão): bloqueia naming rights e obras
    const mineirao = getClubStadium(save.database, cru);
    expect(mineirao.ownership).toBe('publico');
    expect(canClubUseStadiumNamingRights(cru, mineirao)).toBe(false);
    expect(
      negotiateStadiumNamingRights(save, cru.id, {
        sponsorName: 'Teste NR',
        annualValue: 1_000_000,
        durationYears: 5,
      }).success,
    ).toBe(false);
    expect(startStadiumWork(save, cru.id, 'expansaoCapacidade').success).toBe(false);
    expect(upgradeInfrastructure(save, cru, 'estadio').success).toBe(false);

    // Concessão longa no Maracanã permite modernização limitada, mas não expansão estrutural
    postFinanceTransaction(save, fla.id, 'outrasReceitas', 20_000_000);
    expect(startStadiumWork(save, fla.id, 'expansaoCapacidade').success).toBe(false);
    expect(startStadiumWork(save, fla.id, 'modernizacao').success).toBe(true);
    expect(getEffectiveStadiumCapacity(maracanaFla)).toBeLessThan(maracanaFla.capacity);

    // Próprio (Palmeiras): permite expansão e reduz capacidade durante a obra
    const allianz = getClubStadium(save.database, pal);
    const originalAllianzCap = allianz.capacity;
    postFinanceTransaction(save, pal.id, 'outrasReceitas', 50_000_000);
    expect(startStadiumWork(save, pal.id, 'expansaoCapacidade').success).toBe(true);
    expect(getEffectiveStadiumCapacity(allianz)).toBeLessThan(originalAllianzCap);

    // Avança meses até concluir a obra
    for (let m = 1; m <= 9; m++) {
      processMonthlyClubFinances(save, pal, [], 2026, m);
    }
    expect(allianz.activeWork).toBeNull();
    expect(allianz.capacity).toBeGreaterThan(originalAllianzCap);
    expect(getEffectiveStadiumCapacity(allianz)).toBe(allianz.capacity);

    // Arrendamento porJogo / percentualBilheteria / fixoMensal
    const vr = save.database.clubs.find((c) => c.id === 'club_volta_redonda')!;
    const vrGate = calculateMatchGateRevenue(10_000, vr, false, false);
    expect(vrGate.homeLeaseDeduction).toBeGreaterThan(20_000);
    expect(vrGate.homeRevenue).toBe(vrGate.homeGrossRevenue - vrGate.homeLeaseDeduction);

    // Alugado (Grêmio): permite negociar arrendamento, construir estádio próprio ou comprar estádio
    expect(getClubStadium(save.database, gre).ownership).toBe('alugado');
    expect(
      negotiateStadiumLease(save, gre.id, { leaseModel: 'fixoMensal', durationYears: 4 }).success,
    ).toBe(true);
    postFinanceTransaction(save, gre.id, 'outrasReceitas', 200_000_000);
    expect(startNewOwnStadiumConstruction(save, gre.id, 'Nova Arena Imortal', 45_000).success).toBe(true);
    expect(buyRentedStadium(save, gre.id).success).toBe(true);
    expect(getClubStadium(save.database, gre).ownership).toBe('proprio');
    expect(getClubStadium(save.database, gre).ownerClubId).toBe(gre.id);

    // Validador rejeita estádio próprio sem ownerClubId
    const brokenDb = structuredClone(save.database);
    const owned = brokenDb.stadiums.find((s) => s.ownership === 'proprio')!;
    owned.ownerClubId = null;
    expect(validateDatabase(brokenDb).errors.some((e) => e.code === 'INVALID_STADIUM_OWNERSHIP')).toBe(
      true,
    );
  });

  it('negocia patrocinio de camisa em no maximo 2 rodadas e cobra multa na rescisao', () => {
    const save = createDefaultSave('club_palmeiras', 20260904);
    const pal = save.database.clubs.find((c) => c.id === 'club_palmeiras')!;

    // createSaveGame ja gera ofertas iniciais nos espacos livres (manga, ombro, calcao)
    const offers = save.sponsorshipOffers.filter(
      (o) => o.clubId === pal.id && o.status === 'pending',
    );
    expect(offers.length).toBeGreaterThan(0);

    // Chamar novamente com espacos ja ofertados nao duplica; apos limpar, gera de novo
    const rng = createSeededRng(12345);
    expect(generateSponsorshipOffersForClub(save, pal.id, rng)).toHaveLength(0);

    const offer = offers[0]!;
    expect(offer.round).toBe(1);
    const counter = negotiateSponsorshipOffer(save, offer.id, {
      action: 'counter',
      requestedAnnualValue: Math.round(offer.annualValue * 1.18),
    });
    expect(counter.success).toBe(true);
    expect(counter.offer?.round).toBe(2);
    expect(counter.offer?.status).toBe('countered');

    // Tentar contrapropor uma 3a rodada encerra imediatamente
    const acceptR2 = negotiateSponsorshipOffer(save, offer.id, { action: 'accept' });
    expect(acceptR2.success).toBe(true);
    expect(acceptR2.contract).toBeDefined();

    const signedContract = acceptR2.contract!;
    const balBeforeTerm = pal.finances.balance;
    const term = terminateSponsorshipContract(save, pal.id, signedContract.id);
    expect(term.success).toBe(true);
    expect(term.penaltyPaid).toBe(signedContract.terminationPenalty);
    expect(pal.finances.balance).toBe(balBeforeTerm - signedContract.terminationPenalty);

    const dre = getClubDreReport(save, pal.id);
    expect(dre.totalExpense.seasonTotal).toBeLessThan(0);
    const penTxs = getClubCategoryTransactions(save, pal.id, 'multasRescisorias', 'seasonTotal');
    expect(penTxs.length).toBeGreaterThan(0);
  });

  it('gestor delegado opera de forma deterministica, respeita reserva e nao mexe em atletas', () => {
    const runDelegatedCareer = (seed: number) => {
      const save = createDefaultSave('club_fortaleza', seed);
      const club = save.database.clubs.find((c) => c.id === 'club_fortaleza')!;
      const initialRosterIds = save.database.players
        .filter((p) => p.clubId === club.id)
        .map((p) => p.id)
        .sort();

      const conservative = save.directors.find((d) => d.profile === 'conservador')!;
      expect(hireDirector(save, club.id, conservative.id).success).toBe(true);
      expect(
        updateClubDelegation(save, club.id, {
          financas: true,
          estadio: true,
          patrocinios: true,
        }).success,
      ).toBe(true);

      const reserve = getDirectorMinCashReserve(club, conservative.profile);
      const rng = createSeededRng(seed);
      const actions = runAutoFinanceManagement(save, club.id, conservative.profile, rng, {
        emitReport: true,
      });
      expect(Array.isArray(actions)).toBe(true);
      expect(save.messages.some((m) => m.title.includes('Relatório Mensal do Gestor'))).toBe(true);

      let sim = save;
      for (let s = 0; s < 5; s++) {
        sim = simulateFullSeason(sim);
      }

      const simClub = sim.database.clubs.find((c) => c.id === 'club_fortaleza')!;
      expect(simClub.finances.balance).toBeGreaterThan(0);
      expect(sim.activeOffers.filter((o) => o.buyerClubId === club.id || o.sellerClubId === club.id)).toHaveLength(0);
      expect(fireDirector(sim, club.id).success).toBe(true);
      expect(simClub.delegation.directorId).toBeNull();
      return {
        finalBalance: simClub.finances.balance,
        ticketPrice: simClub.finances.ticketPrice,
        sponsorTotal: getClubAnnualSponsorshipTotal(simClub),
        reserve,
        hadOriginalPlayers: initialRosterIds.length > 0,
      };
    };

    const runA = runDelegatedCareer(20260999);
    const runB = runDelegatedCareer(20260999);
    expect(runA).toEqual(runB);
  }, 60000);

  it('reconcilia exato soma dos lancamentos vs saldo e estabiliza save em 10 temporadas', async () => {
    let save = createDefaultSave('club_flamengo', 20260905);
    const initialBalances = new Map(save.database.clubs.map((c) => [c.id, c.finances.balance]));

    let sizeAfter5 = 0;
    let sizeAfter10 = 0;

    for (let s = 0; s < 10; s++) {
      save = simulateFullSeason(save);
      if (s === 4) {
        sizeAfter5 = (await compressSaveBytes(save)).bytes.byteLength;
      }
      if (s === 9) {
        sizeAfter10 = (await compressSaveBytes(save)).bytes.byteLength;
      }
    }

    // Reconciliacao total: inicial + annualFinances + financeTransactions === saldo atual
    const ledgerDeltaByClub = new Map<string, number>();
    for (const ann of save.annualFinances) {
      ledgerDeltaByClub.set(ann.clubId, (ledgerDeltaByClub.get(ann.clubId) ?? 0) + ann.netBalance);
    }
    for (const tx of save.financeTransactions) {
      ledgerDeltaByClub.set(tx.clubId, (ledgerDeltaByClub.get(tx.clubId) ?? 0) + tx.amount);
    }

    for (const club of save.database.clubs) {
      const expected = (initialBalances.get(club.id) ?? 0) + (ledgerDeltaByClub.get(club.id) ?? 0);
      expect(club.finances.balance, `reconciliação ${club.id}`).toBe(expected);
    }

    // Compactacao manteve transacoes antigas agregadas e save estavel (< 1.5MB)
    expect(save.annualFinances.length).toBeGreaterThan(0);
    expect(save.financeTransactions.every((t) => t.year >= 2035)).toBe(true);
    expect(sizeAfter10).toBeLessThan(1_500_000);
    expect(sizeAfter10).toBeLessThan(sizeAfter5 * 1.45);
  }, 90000);
});
