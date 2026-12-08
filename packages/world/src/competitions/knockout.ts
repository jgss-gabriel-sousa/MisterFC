import type {
  CalendarFixture,
  CompetitionRule,
  CupStageRule,
} from '../schemas/index.js';

export interface KnockoutMatchOutcome {
  homeGoals: number;
  awayGoals: number;
  winnerClubId?: string;
}

export type KnockoutMatchRunner = (
  homeClubId: string,
  awayClubId: string,
  options: {
    neutralVenue: boolean;
    allowPenalties: boolean;
    isKnockout: boolean;
    isFinal: boolean;
    stageName: string;
  },
) => KnockoutMatchOutcome;

export type KnockoutPenaltyDecider = (homeClubId: string, awayClubId: string) => string;

export interface KnockoutTieResult {
  winnerClubId: string;
  loserClubId: string;
  droppedDownToCompetitionId?: string;
  fixtures: CalendarFixture[];
}

export interface KnockoutTournamentResult {
  championClubId: string;
  runnerUpClubId: string;
  semifinalistLoserIds: string[];
  quarterfinalistLoserIds: string[];
  droppedDownByTarget: Record<string, string[]>;
  fixtures: CalendarFixture[];
}

function defaultPenaltyDecider(
  homeClubId: string,
  awayClubId: string,
  matchRunner: KnockoutMatchRunner,
  stageName: string,
): string {
  const tiebreak = matchRunner(homeClubId, awayClubId, {
    neutralVenue: true,
    allowPenalties: true,
    isKnockout: true,
    isFinal: false,
    stageName: `${stageName}_penaltis`,
  });
  return tiebreak.winnerClubId ?? homeClubId;
}

/**
 * Resolve um confronto mata-mata (1 jogo com visitante avancando/penaltis ou 2 jogos agregado).
 */
export function resolveKnockoutTie(
  stageRule: CupStageRule,
  homeClubId: string,
  awayClubId: string,
  competitionId: string,
  year: number,
  week: number,
  round: number,
  seqStart: number,
  isFinal: boolean,
  matchRunner: KnockoutMatchRunner,
  penaltyDecider?: KnockoutPenaltyDecider,
): KnockoutTieResult {
  const fixtures: CalendarFixture[] = [];

  if (stageRule.legs === 1) {
    const allowPenalties = stageRule.tieResolution !== 'awayAdvances';
    const outcome = matchRunner(homeClubId, awayClubId, {
      neutralVenue: stageRule.neutralVenue,
      allowPenalties,
      isKnockout: true,
      isFinal,
      stageName: stageRule.name,
    });

    fixtures.push({
      id: `fix_${competitionId}_${year}_r${round}_${seqStart}`,
      competitionId,
      round,
      week,
      homeClubId,
      awayClubId,
      neutralVenue: stageRule.neutralVenue,
      isKnockout: true,
      played: true,
      homeGoals: outcome.homeGoals,
      awayGoals: outcome.awayGoals,
    });

    let winnerClubId: string;
    if (outcome.homeGoals > outcome.awayGoals) {
      winnerClubId = homeClubId;
    } else if (outcome.awayGoals > outcome.homeGoals) {
      winnerClubId = awayClubId;
    } else if (stageRule.tieResolution === 'awayAdvances') {
      winnerClubId = awayClubId;
    } else {
      winnerClubId =
        outcome.winnerClubId ??
        (penaltyDecider
          ? penaltyDecider(homeClubId, awayClubId)
          : defaultPenaltyDecider(homeClubId, awayClubId, matchRunner, stageRule.name));
    }

    return {
      winnerClubId,
      loserClubId: winnerClubId === homeClubId ? awayClubId : homeClubId,
      droppedDownToCompetitionId: stageRule.dropDownToCompetitionId,
      fixtures,
    };
  }

  const leg1 = matchRunner(homeClubId, awayClubId, {
    neutralVenue: stageRule.neutralVenue,
    allowPenalties: false,
    isKnockout: true,
    isFinal: false,
    stageName: `${stageRule.name}_ida`,
  });
  fixtures.push({
    id: `fix_${competitionId}_${year}_r${round}_${seqStart}`,
    competitionId,
    round,
    week,
    homeClubId,
    awayClubId,
    neutralVenue: stageRule.neutralVenue,
    isKnockout: true,
    played: true,
    homeGoals: leg1.homeGoals,
    awayGoals: leg1.awayGoals,
  });

  const leg2Week = Math.min(52, week + 1);
  const leg2 = matchRunner(awayClubId, homeClubId, {
    neutralVenue: stageRule.neutralVenue,
    allowPenalties: false,
    isKnockout: true,
    isFinal,
    stageName: `${stageRule.name}_volta`,
  });
  fixtures.push({
    id: `fix_${competitionId}_${year}_r${round}_${seqStart + 1}`,
    competitionId,
    round,
    week: leg2Week,
    homeClubId: awayClubId,
    awayClubId: homeClubId,
    neutralVenue: stageRule.neutralVenue,
    isKnockout: true,
    played: true,
    homeGoals: leg2.homeGoals,
    awayGoals: leg2.awayGoals,
  });

  const homeAggregate = leg1.homeGoals + leg2.awayGoals;
  const awayAggregate = leg1.awayGoals + leg2.homeGoals;

  let winnerClubId: string;
  if (homeAggregate > awayAggregate) {
    winnerClubId = homeClubId;
  } else if (awayAggregate > homeAggregate) {
    winnerClubId = awayClubId;
  } else {
    winnerClubId = penaltyDecider
      ? penaltyDecider(awayClubId, homeClubId)
      : defaultPenaltyDecider(awayClubId, homeClubId, matchRunner, stageRule.name);
  }

  return {
    winnerClubId,
    loserClubId: winnerClubId === homeClubId ? awayClubId : homeClubId,
    droppedDownToCompetitionId: stageRule.dropDownToCompetitionId,
    fixtures,
  };
}

/**
 * Executa um torneio mata-mata completo suportando byes na fase inicial para contagens nao potencia de 2.
 */
export function simulateKnockoutTournament(
  competition: CompetitionRule,
  participantClubIds: ReadonlyArray<string>,
  year: number,
  startWeek: number,
  matchRunner: KnockoutMatchRunner,
  penaltyDecider?: KnockoutPenaltyDecider,
): KnockoutTournamentResult {
  if (participantClubIds.length < 2) {
    throw new Error(`Competicao mata-mata '${competition.id}' exige ao menos 2 clubes.`);
  }

  const allFixtures: CalendarFixture[] = [];
  const droppedDownByTarget: Record<string, string[]> = {};
  const roundLosersHistory: string[][] = [];

  let active = [...participantClubIds];
  let roundIndex = 0;
  let currentWeek = startWeek;
  let seq = 1;
  let lastRunnerUp = active[1]!;

  // Se nao for potencia de 2, realiza fase preliminar reduzindo para a maior potencia de 2 abaixo
  const highestPow2 = Math.pow(2, Math.floor(Math.log2(active.length)));
  if (active.length > highestPow2) {
    const excessMatches = active.length - highestPow2;
    const byeCount = active.length - excessMatches * 2;
    const byes = active.slice(0, byeCount);
    const prelimPool = active.slice(byeCount);

    const stageRule: CupStageRule = competition.cupStages[roundIndex] ?? {
      stageNumber: roundIndex + 1,
      name: 'Fase Preliminar',
      legs: 1,
      tieResolution: 'penalties',
      splitGateRevenue: true,
      neutralVenue: false,
    };

    const winners: string[] = [...byes];
    const losers: string[] = [];

    for (let i = 0; i < prelimPool.length; i += 2) {
      const tie = resolveKnockoutTie(
        stageRule,
        prelimPool[i]!,
        prelimPool[i + 1]!,
        competition.id,
        year,
        currentWeek,
        roundIndex + 1,
        seq,
        false,
        matchRunner,
        penaltyDecider,
      );
      seq += tie.fixtures.length;
      allFixtures.push(...tie.fixtures);
      winners.push(tie.winnerClubId);
      losers.push(tie.loserClubId);
      if (tie.droppedDownToCompetitionId) {
        const list = droppedDownByTarget[tie.droppedDownToCompetitionId] ?? [];
        list.push(tie.loserClubId);
        droppedDownByTarget[tie.droppedDownToCompetitionId] = list;
      }
    }

    roundLosersHistory.push(losers);
    active = winners;
    roundIndex++;
    currentWeek = Math.min(52, currentWeek + stageRule.legs);
  }

  while (active.length > 1) {
    const isFinal = active.length === 2;
    const stageIdx = Math.min(roundIndex, Math.max(0, competition.cupStages.length - 1));
    const stageRule: CupStageRule = competition.cupStages[stageIdx] ?? {
      stageNumber: roundIndex + 1,
      name: isFinal ? 'Final' : `Fase ${roundIndex + 1}`,
      legs: isFinal ? 1 : 2,
      tieResolution: isFinal ? 'penalties' : 'aggregateThenPenalties',
      splitGateRevenue: true,
      neutralVenue: isFinal,
    };

    const nextRound: string[] = [];
    const losers: string[] = [];

    for (let i = 0; i < active.length; i += 2) {
      const tie = resolveKnockoutTie(
        stageRule,
        active[i]!,
        active[i + 1]!,
        competition.id,
        year,
        currentWeek,
        roundIndex + 1,
        seq,
        isFinal,
        matchRunner,
        penaltyDecider,
      );
      seq += tie.fixtures.length;
      allFixtures.push(...tie.fixtures);
      nextRound.push(tie.winnerClubId);
      losers.push(tie.loserClubId);

      if (isFinal) {
        lastRunnerUp = tie.loserClubId;
      }
      if (tie.droppedDownToCompetitionId) {
        const list = droppedDownByTarget[tie.droppedDownToCompetitionId] ?? [];
        list.push(tie.loserClubId);
        droppedDownByTarget[tie.droppedDownToCompetitionId] = list;
      }
    }

    roundLosersHistory.push(losers);
    active = nextRound;
    roundIndex++;
    currentWeek = Math.min(52, currentWeek + stageRule.legs);
  }

  const totalRounds = roundLosersHistory.length;
  const semifinalistLoserIds = totalRounds >= 2 ? roundLosersHistory[totalRounds - 2]! : [];
  const quarterfinalistLoserIds = totalRounds >= 3 ? roundLosersHistory[totalRounds - 3]! : [];

  return {
    championClubId: active[0]!,
    runnerUpClubId: lastRunnerUp,
    semifinalistLoserIds,
    quarterfinalistLoserIds,
    droppedDownByTarget,
    fixtures: allFixtures,
  };
}
