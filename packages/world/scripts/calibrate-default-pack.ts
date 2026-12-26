import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { SCHEMA_VERSION, simulateMatch } from '@misterfc/engine';
import {
  assembleDatabasePack,
  buildClubTeamSheet,
  calculatePlayerAbility,
  compressSaveBytes,
  createSaveGame,
  getClubStadium,
  getEffectiveStadiumCapacity,
  serializeSaveCompact,
  simulateFullSeason,
  validateDatabase,
  type Club,
  type Player,
  type SaveGame,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/real-2026');

function readJson<T>(fileName: string): T {
  return JSON.parse(readFileSync(resolve(dataDir, fileName), 'utf-8')) as T;
}

function loadDefaultSave(seed = 20260707): SaveGame {
  const assembled = assembleDatabasePack({
    manifest: readJson('manifest.json'),
    competitions: readJson('competitions.json'),
    clubs: readJson('clubs.json'),
    stadiums: readJson('stadiums.json'),
    sponsors: readJson('sponsors.json'),
    players: readJson('players.json'),
    managers: readJson('managers.json'),
    rivalries: readJson('rivalries.json'),
  });
  const validation = validateDatabase(assembled);
  if (!validation.valid || !validation.data) {
    throw new Error(`Banco padrão inválido: ${validation.errors[0]?.message ?? 'erro desconhecido'}`);
  }
  const humanMgr =
    validation.data.managers.find((m) => m.clubId === 'club_flamengo') ??
    validation.data.managers[0]!;
  return createSaveGame(validation.data, {
    saveId: 'save_calibration',
    seed,
    startYear: 2026,
    humanManagerIds: [humanMgr.id],
  });
}

function getStarterStats(club: Club, players: ReadonlyArray<Player>) {
  const pros = players.filter((p) => p.clubId === club.id && !p.isYouth);
  const starters = pros.filter((p) => p.isStarter);
  const pool =
    starters.length >= 11
      ? starters
      : [...pros]
          .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a))
          .slice(0, 11);
  const gk = pool.find((p) => p.isGoalkeeper) ?? pros.find((p) => p.isGoalkeeper);
  const avgAbility =
    pool.reduce((sum, p) => sum + calculatePlayerAbility(p), 0) / Math.max(1, pool.length);
  const monthlyPayroll = pros.reduce((sum, p) => sum + p.contract.monthlyWage, 0);
  const avgMarketValue =
    pool.reduce((sum, p) => sum + p.marketValue, 0) / Math.max(1, pool.length);
  return {
    avgAbility,
    gkAbility: gk ? calculatePlayerAbility(gk) : 0,
    monthlyPayroll,
    avgMarketValue,
  };
}

function runPairBatch(
  iterations: number,
  homeClub: Club,
  awayClub: Club,
  save: SaveGame,
  neutralVenue: boolean,
) {
  const players = save.database.players;
  const homeStadium = getClubStadium(save.database, homeClub);
  const homeSheet = buildClubTeamSheet(
    homeClub,
    players.filter((p) => p.clubId === homeClub.id),
  );
  const awaySheet = buildClubTeamSheet(
    awayClub,
    players.filter((p) => p.clubId === awayClub.id),
  );

  let totalGoals = 0;
  let totalXg = 0;
  let totalShots = 0;
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;

  for (let i = 1; i <= iterations; i++) {
    const res = simulateMatch({
      schemaVersion: SCHEMA_VERSION,
      homeTeam: homeSheet,
      awayTeam: awaySheet,
      config: {
        seed: 900_000 + i,
        neutralVenue,
        isFinal: false,
        isKnockout: false,
        allowPenalties: false,
        matchWeight: 1.5,
        stadiumCapacity: getEffectiveStadiumCapacity(homeStadium),
        pitchCondition: homeStadium.pitchCondition,
        mode: 'fast',
      },
    });
    totalGoals += res.homeGoals + res.awayGoals;
    totalXg += res.stats.homeXg + res.stats.awayXg;
    totalShots += res.stats.homeShots + res.stats.awayShots;
    if (res.homeGoals > res.awayGoals) homeWins++;
    else if (res.homeGoals === res.awayGoals) draws++;
    else awayWins++;
  }

  return {
    avgGoals: Number((totalGoals / iterations).toFixed(3)),
    avgXg: Number((totalXg / iterations).toFixed(3)),
    avgShots: Number((totalShots / iterations).toFixed(2)),
    homeWinRate: Number((homeWins / iterations).toFixed(4)),
    drawRate: Number((draws / iterations).toFixed(4)),
    awayWinRate: Number((awayWins / iterations).toFixed(4)),
  };
}

async function main() {
  const seasonsArg = process.argv.find((a) => a.startsWith('--seasons='));
  const targetSeasons = seasonsArg ? Math.max(1, Number(seasonsArg.split('=')[1]) || 10) : 10;

  const initialSave = loadDefaultSave();
  const rawPlayers = readJson<Player[]>('players.json');
  const clubsWithExplicitPlayers = new Set(rawPlayers.map((p) => p.clubId).filter(Boolean));
  const explicitClubIds = new Set(
    initialSave.database.clubs
      .filter((c) => clubsWithExplicitPlayers.has(c.id))
      .map((c) => c.id),
  );
  const hydratedOnlyClubIds = new Set(
    initialSave.database.clubs
      .filter((c) => !clubsWithExplicitPlayers.has(c.id))
      .map((c) => c.id),
  );

  const pairs: Array<{ real: Club; auto: Club; repDiff: number }> = [];
  for (const club of initialSave.database.clubs) {
    if (!explicitClubIds.has(club.id)) continue;
    const match = initialSave.database.clubs
      .filter((c) => hydratedOnlyClubIds.has(c.id) && Math.abs(c.reputation - club.reputation) <= 3)
      .sort(
        (a, b) => Math.abs(a.reputation - club.reputation) - Math.abs(b.reputation - club.reputation),
      )[0];
    if (match) {
      pairs.push({ real: club, auto: match, repDiff: match.reputation - club.reputation });
    }
  }

  console.log('=== AUDITORIA D7: CLUBES COM PLAYERS.JSON VS SOMENTE HIDRATADOS (data/default) ===');
  let sumRealRep = 0;
  let sumAutoRep = 0;
  let sumRealAb = 0;
  let sumAutoAb = 0;
  let sumRealGk = 0;
  let sumAutoGk = 0;
  let sumRealPay = 0;
  let sumAutoPay = 0;
  let sumRealVal = 0;
  let sumAutoVal = 0;

  for (const pair of pairs) {
    const rs = getStarterStats(pair.real, initialSave.database.players);
    const as = getStarterStats(pair.auto, initialSave.database.players);
    sumRealRep += pair.real.reputation;
    sumAutoRep += pair.auto.reputation;
    sumRealAb += rs.avgAbility;
    sumAutoAb += as.avgAbility;
    sumRealGk += rs.gkAbility;
    sumAutoGk += as.gkAbility;
    sumRealPay += rs.monthlyPayroll;
    sumAutoPay += as.monthlyPayroll;
    sumRealVal += rs.avgMarketValue;
    sumAutoVal += as.avgMarketValue;
  }

  const nPairs = Math.max(1, pairs.length);
  console.log({
    totalClubs: initialSave.database.clubs.length,
    explicitClubs: explicitClubIds.size,
    hydratedOnlyClubs: hydratedOnlyClubIds.size,
    comparedPairs: pairs.length,
    realAvgRep: Number((sumRealRep / nPairs).toFixed(2)),
    autoAvgRep: Number((sumAutoRep / nPairs).toFixed(2)),
    realAvgStarterAbility: Number((sumRealAb / nPairs).toFixed(2)),
    autoAvgStarterAbility: Number((sumAutoAb / nPairs).toFixed(2)),
    realAvgGkAbility: Number((sumRealGk / nPairs).toFixed(2)),
    autoAvgGkAbility: Number((sumAutoGk / nPairs).toFixed(2)),
    realAvgMonthlyPayroll: Math.round(sumRealPay / nPairs),
    autoAvgMonthlyPayroll: Math.round(sumAutoPay / nPairs),
    realAvgMarketValue: Math.round(sumRealVal / nPairs),
    autoAvgMarketValue: Math.round(sumAutoVal / nPairs),
  });

  const fla = initialSave.database.clubs.find((c) => c.id === 'club_flamengo')!;
  const pal = initialSave.database.clubs.find((c) => c.id === 'club_palmeiras')!;
  console.log(
    '1) Clássico real (FLA x PAL) Mando Normal (2k):',
    runPairBatch(2000, fla, pal, initialSave, false),
  );
  console.log(
    '2) Clássico real (FLA x PAL) Campo Neutro (2k):',
    runPairBatch(2000, fla, pal, initialSave, true),
  );
  console.log(
    '3) Espelho simétrico (FLA x FLA) Campo Neutro (2k):',
    runPairBatch(2000, fla, fla, initialSave, true),
  );

  const samplePair = [...pairs].sort((a, b) => Math.abs(a.repDiff) - Math.abs(b.repDiff))[0];
  if (samplePair) {
    console.log(
      `4) Real (${samplePair.real.name} rep ${samplePair.real.reputation}) vs Hidratado (${samplePair.auto.name} rep ${samplePair.auto.reputation}) Campo Neutro (2k):`,
      runPairBatch(2000, samplePair.real, samplePair.auto, initialSave, true),
    );
  }

  console.log(`\n=== AUDITORIA D8: ECONOMIA ${targetSeasons} TEMPORADAS (PACOTE COMPLETO) ===`);
  let simSave = loadDefaultSave();
  const rows: Array<{
    year: number;
    jsonKB: number;
    gzipKB: number;
    solvent: number;
    medianBalanceM: number;
    maxBalanceM: number;
    minBalanceM: number;
  }> = [];
  const simStart = performance.now();

  for (let s = 0; s < targetSeasons; s++) {
    simSave = simulateFullSeason(simSave);
    const balances = simSave.database.clubs.map((c) => c.finances.balance).sort((a, b) => a - b);
    const solvent = balances.filter((b) => b > 0).length;
    const medianBalance = balances[Math.floor(balances.length / 2)] ?? 0;
    const packed = await compressSaveBytes(simSave);
    rows.push({
      year: simSave.season.year,
      jsonKB: Math.round(Buffer.byteLength(serializeSaveCompact(simSave), 'utf-8') / 1024),
      gzipKB: Math.round(packed.bytes.byteLength / 1024),
      solvent,
      medianBalanceM: Number((medianBalance / 1_000_000).toFixed(1)),
      maxBalanceM: Number(((balances[balances.length - 1] ?? 0) / 1_000_000).toFixed(1)),
      minBalanceM: Number(((balances[0] ?? 0) / 1_000_000).toFixed(1)),
    });
  }

  const elapsedMs = performance.now() - simStart;
  console.table(rows);
  console.log(
    `Tempo total (${targetSeasons} temporadas / ${simSave.database.clubs.length} clubes / ${simSave.database.competitions.length} competições): ${elapsedMs.toFixed(0)}ms`,
  );

  const dbValid = validateDatabase(simSave.database);
  console.log('Database válida após simulação:', dbValid.valid);
  if (!dbValid.valid) {
    console.error('Erros de validação:', dbValid.errors.slice(0, 10));
    process.exit(1);
  }
}

void main();
