import { performance } from 'node:perf_hooks';
import {
  SCHEMA_VERSION,
  computeTeamRatings,
  createSeededRng,
  simulateMatch,
  simulatePenaltyShootout,
  type MatchInput,
  type PlayerMatchState,
  type TacticalSetup,
} from '../src/index.js';

function makeTeam(
  clubId: string,
  name: string,
  rating: number,
  options?: {
    fisico?: number;
    strikerSpeed?: number;
    strikerRole?: 'pivo' | 'atacanteProfundidade';
    tactics?: Partial<TacticalSetup>;
  },
) {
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
      fisico: options?.fisico ?? rating,
      posicionamento: rating,
      defesaPenaltis: rating,
    },
  };

  const outfield: PlayerMatchState[] = Array.from({ length: 10 }, (_, idx) => {
    const isStriker = idx >= 8;
    return {
      id: `${clubId}_p_${idx + 1}`,
      name: `Player ${idx + 1}`,
      position: idx < 4 ? 'ZAG' : idx < 8 ? 'MEI' : 'ATA',
      secondaryPositions: [],
      preferredFoot: 'direito',
      preferredSide: 'centro',
      role: idx < 4 ? 'rebatedor' : idx < 8 ? 'boxToBox' : (options?.strikerRole ?? 'pivo'),
      traits: ['lider'],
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
        velocidade: isStriker && options?.strikerSpeed !== undefined ? options.strikerSpeed : rating,
        fisico: options?.fisico ?? rating,
        visaoJogo: rating,
      },
    };
  });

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
      ...options?.tactics,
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
  let totalTackles = 0;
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
    totalTackles += result.stats.homeTackles + result.stats.awayTackles;
    if (result.homeGoals > result.awayGoals) homeWins++;
    else if (result.homeGoals === result.awayGoals) draws++;
    else awayWins++;
  }

  return {
    elapsedMs: performance.now() - start,
    avgGoals: totalGoals / iterations,
    avgXg: totalXg / iterations,
    avgShots: totalShots / iterations,
    avgTackles: totalTackles / iterations,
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
assertRange('Mando avgShots', homeBatch.avgShots, 20, 26, failures);
assertRange('Mando avgTackles', homeBatch.avgTackles, 25, 35, failures);
assertRange('Mando homeWinRate', homeBatch.homeWinRate, 0.42, 0.52, failures);
assertRange('Mando drawRate', homeBatch.drawRate, 0.22, 0.3, failures);
assertRange('Mando awayWinRate', homeBatch.awayWinRate, 0.22, 0.32, failures);
assertRange('Mando |goals - xG|', Math.abs(homeBatch.avgGoals - homeBatch.avgXg), 0, 0.08, failures);

for (const rating of [50, 70, 90] as const) {
  const neutralBatch = runBatch(10_000, makeInput(rating, rating, true, 'fast'));
  console.log(`2) Campo Neutro ${rating}x${rating} (10k):`, neutralBatch);
  assertRange(`Neutro ${rating}x${rating} avgGoals`, neutralBatch.avgGoals, 2.15, 2.85, failures);
  assertRange(`Neutro ${rating}x${rating} avgShots`, neutralBatch.avgShots, 20, 26, failures);
  assertRange(`Neutro ${rating}x${rating} avgTackles`, neutralBatch.avgTackles, 25, 35, failures);
  assertRange(
    `Neutro ${rating}x${rating} homeWinRate`,
    neutralBatch.homeWinRate,
    0.34,
    0.41,
    failures,
  );
  assertRange(`Neutro ${rating}x${rating} drawRate`, neutralBatch.drawRate, 0.22, 0.31, failures);
  assertRange(
    `Neutro ${rating}x${rating} awayWinRate`,
    neutralBatch.awayWinRate,
    0.34,
    0.41,
    failures,
  );
  assertRange(
    `Neutro ${rating}x${rating} simetria |home - away|`,
    Math.abs(neutralBatch.homeWinRate - neutralBatch.awayWinRate),
    0,
    0.02,
    failures,
  );
  assertRange(
    `Neutro ${rating}x${rating} |goals - xG|`,
    Math.abs(neutralBatch.avgGoals - neutralBatch.avgXg),
    0,
    0.08,
    failures,
  );
}

const mismatchBatch = runBatch(10_000, makeInput(88, 62, true, 'fast'));
console.log('3) Desnivel 88 vs 62 Campo Neutro (10k):', mismatchBatch);
if (mismatchBatch.homeWinRate <= mismatchBatch.awayWinRate * 3) {
  failures.push('Desnivel 88 vs 62 nao gerou favoritismo suficiente.');
}

// 4) Pedra-Papel-Tesoura Tatico (2.000 jogos por subcenario)
const rpsBaseConfig = {
  seed: 1,
  neutralVenue: true,
  isFinal: false,
  isKnockout: false,
  allowPenalties: false,
  matchWeight: 1,
  stadiumCapacity: 40000,
  pitchCondition: 'muitoBom' as const,
  mode: 'full' as const,
};

let highLineConceded = 0;
let lowLineConceded = 0;
let highLineCountersAgainst = 0;
let lowLineCountersAgainst = 0;

const fastDepthAway = makeTeam('club_depth', 'Depth', 75, {
  strikerSpeed: 90,
  strikerRole: 'atacanteProfundidade',
});

for (let i = 1; i <= 2000; i++) {
  const highRes = simulateMatch({
    schemaVersion: SCHEMA_VERSION,
    homeTeam: makeTeam('club_high', 'High', 75, { tactics: { linhaDefensiva: 'alta' } }),
    awayTeam: fastDepthAway,
    config: { ...rpsBaseConfig, seed: i },
  });
  highLineConceded += highRes.awayGoals;
  highLineCountersAgainst += highRes.events.filter(
    (e) => e.type === 'contraAtaque' && e.teamId === 'club_depth',
  ).length;

  const lowRes = simulateMatch({
    schemaVersion: SCHEMA_VERSION,
    homeTeam: makeTeam('club_low', 'Low', 75, { tactics: { linhaDefensiva: 'baixa' } }),
    awayTeam: fastDepthAway,
    config: { ...rpsBaseConfig, seed: i },
  });
  lowLineConceded += lowRes.awayGoals;
  lowLineCountersAgainst += lowRes.events.filter(
    (e) => e.type === 'contraAtaque' && e.teamId === 'club_depth',
  ).length;
}

console.log('4a) RPS Linha Alta vs Baixa contra Atacante Profundidade (2k):', {
  highLineConceded,
  lowLineConceded,
  highLineCountersAgainst,
  lowLineCountersAgainst,
});
if (highLineConceded <= lowLineConceded || highLineCountersAgainst <= lowLineCountersAgainst) {
  failures.push('RPS 1 falhou: Linha Alta nao sofreu mais contra-ataques/gols contra atacante de profundidade.');
}

let lowPhysEndEnergy = 0;
let highPhysEndEnergy = 0;
let lowPhysPost65Conceded = 0;
let highPhysPost65Conceded = 0;
let inMatchPenalties = 0;
let inMatchPenaltyGoals = 0;

for (let i = 1; i <= 1000; i++) {
  const lowPhysRes = simulateMatch({
    schemaVersion: SCHEMA_VERSION,
    homeTeam: makeTeam('club_lp', 'LowPhys', 75, {
      fisico: 55,
      tactics: { intensidadeMarcacao: 'pressaoAlta' },
    }),
    awayTeam: makeTeam('club_opp', 'Opp', 75),
    config: { ...rpsBaseConfig, seed: i },
  });
  const homeStatsLow = lowPhysRes.playerStats.filter((p) => p.teamId === 'club_lp');
  lowPhysEndEnergy +=
    homeStatsLow.reduce((s, p) => s + p.endEnergy, 0) / Math.max(1, homeStatsLow.length);
  lowPhysPost65Conceded += lowPhysRes.events.filter(
    (e) => e.type === 'gol' && e.teamId === 'club_opp' && e.minute > 65,
  ).length;

  const highPhysRes = simulateMatch({
    schemaVersion: SCHEMA_VERSION,
    homeTeam: makeTeam('club_hp', 'HighPhys', 75, {
      fisico: 85,
      tactics: { intensidadeMarcacao: 'pressaoAlta' },
    }),
    awayTeam: makeTeam('club_opp', 'Opp', 75),
    config: { ...rpsBaseConfig, seed: i },
  });
  const homeStatsHigh = highPhysRes.playerStats.filter((p) => p.teamId === 'club_hp');
  highPhysEndEnergy +=
    homeStatsHigh.reduce((s, p) => s + p.endEnergy, 0) / Math.max(1, homeStatsHigh.length);
  highPhysPost65Conceded += highPhysRes.events.filter(
    (e) => e.type === 'gol' && e.teamId === 'club_opp' && e.minute > 65,
  ).length;

  for (let j = 0; j < lowPhysRes.events.length; j++) {
    const ev = lowPhysRes.events[j]!;
    if (ev.type === 'penalti') {
      inMatchPenalties++;
      const next = lowPhysRes.events[j + 1];
      if (next && next.type === 'gol') inMatchPenaltyGoals++;
    }
  }
  for (let j = 0; j < highPhysRes.events.length; j++) {
    const ev = highPhysRes.events[j]!;
    if (ev.type === 'penalti') {
      inMatchPenalties++;
      const next = highPhysRes.events[j + 1];
      if (next && next.type === 'gol') inMatchPenaltyGoals++;
    }
  }
}

console.log('4b) RPS Pressao Alta Fisico 55 vs 85 (1k):', {
  avgEnergyLowPhys: lowPhysEndEnergy / 1000,
  avgEnergyHighPhys: highPhysEndEnergy / 1000,
  lowPhysPost65Conceded,
  highPhysPost65Conceded,
});
if (lowPhysEndEnergy >= highPhysEndEnergy || lowPhysPost65Conceded <= highPhysPost65Conceded) {
  failures.push('RPS 2 falhou: pressaoAlta com fisico 55 nao drenou mais energia ou sofreu menos gols pos-65.');
}

const inMatchPenRate = inMatchPenalties > 0 ? inMatchPenaltyGoals / inMatchPenalties : 0;
console.log('5a) Penaltis no Tempo Normal (2k jogos full):', {
  inMatchPenalties,
  inMatchPenaltyGoals,
  perMatch: Number((inMatchPenalties / 2000).toFixed(3)),
  conversionRate: Number(inMatchPenRate.toFixed(4)),
});
if (inMatchPenalties < 50) {
  failures.push(`Amostra insuficiente de penaltis no tempo normal: ${inMatchPenalties}`);
} else {
  assertRange('Penaltis tempo normal conversionRate', inMatchPenRate, 0.72, 0.82, failures);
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
console.log('5b) Penaltis pos-jogo (2k series):', { conversionRate: penRate });
assertRange('Penaltis pos-jogo conversionRate', penRate, 0.72, 0.82, failures);

// Aquecimento JIT antes do benchmark de 500 jogos
runBatch(10, makeInput(75, 75, false, 'fast'));
const bench500 = runBatch(500, makeInput(75, 75, false, 'fast'));
console.log('6) Benchmark Fast Sim (500 jogos):', { elapsedMs: bench500.elapsedMs });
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

console.log('Calibracao Monte Carlo Fase 10 (Markov v3) 100% aprovada dentro de todas as faixas-alvo.');
