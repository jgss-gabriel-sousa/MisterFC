import { performance } from 'node:perf_hooks';
import {
  SCHEMA_VERSION,
  computeTeamRatings,
  createSeededRng,
  simulateMatch,
  simulatePenaltyShootout,
  type MatchInput,
  type PlayerMatchState,
} from '../src/index.js';

function makeTeam(clubId: string, name: string, rating: number) {
  const gk: PlayerMatchState = {
    id: `${clubId}_gk`,
    name: `GK ${name}`,
    position: 'GOL',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    role: 'goleiro',
    traits: ['lider'],
    energy: 100,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: true,
    attributes: {
      reflexos: rating,
      jogoAereo: rating,
      saidaComPes: rating,
      agilidade: rating,
      fisico: rating,
      posicionamento: rating,
      defesaPenaltis: rating,
    },
  };

  const outfield: PlayerMatchState[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `${clubId}_p_${idx + 1}`,
    name: `Player ${idx + 1}`,
    position: idx < 4 ? 'ZAG' : idx < 8 ? 'MEI' : 'ATA',
    secondaryPositions: [],
    preferredFoot: 'direito',
    preferredSide: 'centro',
    role: idx < 4 ? 'rebatedor' : idx < 8 ? 'boxToBox' : 'pivo',
    traits: ['racudo'],
    energy: 100,
    moral: 75,
    yellowCards: 0,
    redCard: false,
    injured: false,
    isGoalkeeper: false,
    attributes: {
      finalizacao: rating,
      passe: rating,
      drible: rating,
      defesa: rating,
      velocidade: rating,
      fisico: rating,
      visaoJogo: rating,
    },
  }));

  return {
    clubId,
    name,
    starters: [gk, ...outfield],
    bench: [],
    tactics: {
      formation: '4-4-2',
      postura: 'equilibrado' as const,
      estiloPasse: 'misto' as const,
      linhaDefensiva: 'media' as const,
      intensidadeMarcacao: 'media' as const,
      roleBySlot: { slot_1: 'goleiro' as const },
    },
    reputation: 75,
    fanTrust: 70,
  };
}

function makeInput(
  homeRating: number,
  awayRating: number,
  neutralVenue: boolean,
  mode: 'full' | 'fast' = 'fast',
): MatchInput {
  return {
    schemaVersion: SCHEMA_VERSION,
    homeTeam: makeTeam('club_home', 'Home', homeRating),
    awayTeam: makeTeam('club_away', 'Away', awayRating),
    config: {
      seed: 1,
      neutralVenue,
      isFinal: false,
      isKnockout: false,
      allowPenalties: false,
      matchWeight: 1.5,
      stadiumCapacity: 40000,
      pitchCondition: 'muitoBom',
      mode,
    },
  };
}

function runBatch(iterations: number, baseInput: MatchInput) {
  let totalGoals = 0;
  let totalXg = 0;
  let totalShots = 0;
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;

  const start = performance.now();
  for (let i = 1; i <= iterations; i++) {
    const result = simulateMatch({
      ...baseInput,
      config: { ...baseInput.config, seed: i },
    });
    totalGoals += result.homeGoals + result.awayGoals;
    totalXg += result.stats.homeXg + result.stats.awayXg;
    totalShots += result.stats.homeShots + result.stats.awayShots;
    if (result.homeGoals > result.awayGoals) homeWins++;
    else if (result.homeGoals === result.awayGoals) draws++;
    else awayWins++;
  }

  return {
    elapsedMs: performance.now() - start,
    avgGoals: totalGoals / iterations,
    avgXg: totalXg / iterations,
    avgShots: totalShots / iterations,
    homeWinRate: homeWins / iterations,
    drawRate: draws / iterations,
    awayWinRate: awayWins / iterations,
  };
}

function assertRange(label: string, value: number, min: number, max: number, failures: string[]) {
  if (value < min || value > max) {
    failures.push(`${label}=${value.toFixed(4)} fora da faixa [${min}, ${max}]`);
  }
}

const failures: string[] = [];

const homeBatch = runBatch(10_000, makeInput(75, 75, false, 'fast'));
console.log('1) Equilibrado Mando Normal (10k):', homeBatch);
assertRange('Mando avgGoals', homeBatch.avgGoals, 2.2, 2.9, failures);
assertRange('Mando avgShots', homeBatch.avgShots, 18, 28, failures);
assertRange('Mando homeWinRate', homeBatch.homeWinRate, 0.42, 0.52, failures);
assertRange('Mando drawRate', homeBatch.drawRate, 0.22, 0.3, failures);
assertRange('Mando awayWinRate', homeBatch.awayWinRate, 0.22, 0.32, failures);
assertRange('Mando |goals - xG|', Math.abs(homeBatch.avgGoals - homeBatch.avgXg), 0, 0.08, failures);

const neutralBatch = runBatch(10_000, makeInput(75, 75, true, 'fast'));
console.log('2) Equilibrado Campo Neutro (10k):', neutralBatch);
assertRange('Neutro avgGoals', neutralBatch.avgGoals, 2.15, 2.85, failures);
assertRange('Neutro avgShots', neutralBatch.avgShots, 18, 28, failures);
assertRange('Neutro homeWinRate', neutralBatch.homeWinRate, 0.35, 0.4, failures);
assertRange('Neutro drawRate', neutralBatch.drawRate, 0.22, 0.3, failures);
assertRange('Neutro awayWinRate', neutralBatch.awayWinRate, 0.35, 0.4, failures);
assertRange(
  'Neutro simetria |home - away|',
  Math.abs(neutralBatch.homeWinRate - neutralBatch.awayWinRate),
  0,
  0.02,
  failures,
);
assertRange(
  'Neutro |goals - xG|',
  Math.abs(neutralBatch.avgGoals - neutralBatch.avgXg),
  0,
  0.08,
  failures,
);

const mismatchBatch = runBatch(10_000, makeInput(88, 62, true, 'fast'));
console.log('3) Desnivel 88 vs 62 Campo Neutro (10k):', mismatchBatch);
if (mismatchBatch.homeWinRate <= mismatchBatch.awayWinRate * 3) {
  failures.push('Desnivel 88 vs 62 nao gerou favoritismo suficiente.');
}

const homeTeam = makeTeam('club_a', 'A', 75);
const awayTeam = makeTeam('club_b', 'B', 75);
const homeRatings = computeTeamRatings(homeTeam);
const awayRatings = computeTeamRatings(awayTeam);
let totalPenGoals = 0;
let totalPenKicks = 0;
for (let i = 1; i <= 2000; i++) {
  const shootout = simulatePenaltyShootout(
    homeTeam,
    awayTeam,
    homeRatings,
    awayRatings,
    createSeededRng(i),
  );
  totalPenGoals += shootout.homeScore + shootout.awayScore;
  totalPenKicks += shootout.rounds * 2;
}
const penRate = totalPenGoals / totalPenKicks;
console.log('4) Penaltis (2k series):', { conversionRate: penRate });
assertRange('Penaltis conversionRate', penRate, 0.72, 0.82, failures);

const bench500 = runBatch(500, makeInput(75, 75, false, 'fast'));
console.log('5) Benchmark Fast Sim (500 jogos):', { elapsedMs: bench500.elapsedMs });
if (bench500.elapsedMs >= 500) {
  failures.push(`Benchmark 500 jogos demorou ${bench500.elapsedMs.toFixed(1)}ms (>= 500ms)`);
}

if (failures.length > 0) {
  console.error('FALHAS NA CALIBRACAO MONTE CARLO:');
  for (const f of failures) {
    console.error(`- ${f}`);
  }
  process.exit(1);
}

console.log('Calibracao Monte Carlo 100% aprovada dentro de todas as faixas-alvo.');
