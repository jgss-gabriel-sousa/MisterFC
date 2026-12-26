import type {
  CalendarFixture,
  Club,
  CompetitionRule,
  CupStageRule,
} from '../schemas/index.js';
import type { LeagueStandingRow } from './league.js';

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
  participantsUsed: string[];
  stageNamesUsed: string[];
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
  options?: { awayGoalsRule?: boolean },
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
  } else if (options?.awayGoalsRule && leg1.awayGoals !== leg2.awayGoals) {
    winnerClubId = leg1.awayGoals > leg2.awayGoals ? awayClubId : homeClubId;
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
 * Retorna a maior potencia de 2 menor ou igual a `count` (ou 0 se `count < 2`).
 */
export function largestPowerOfTwoAtMost(count: number): number {
  if (!Number.isFinite(count) || count < 2) {
    return 0;
  }
  return Math.pow(2, Math.floor(Math.log2(Math.floor(count))));
}

/**
 * Deduplica os clubes elegiveis preservando ordem de prioridade e ajusta para a maior
 * potencia de 2 suportada (limitado opcionalmente por `maxSlots`).
 */
export function selectDynamicCupParticipants(
  eligibleClubIds: ReadonlyArray<string>,
  maxSlots?: number,
): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const id of eligibleClubIds) {
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    unique.push(id);
  }

  const cappedCount =
    maxSlots !== undefined && maxSlots > 0
      ? Math.min(unique.length, Math.floor(maxSlots))
      : unique.length;
  const bracketSize = largestPowerOfTwoAtMost(cappedCount);
  return bracketSize >= 2 ? unique.slice(0, bracketSize) : [];
}

/**
 * Alinha as fases definidas da copa ao numero real de rodadas da chave, preservando
 * a Final e as fases decisivas de tras para frente.
 */
export function alignCupStagesToRoundCount(
  cupStages: ReadonlyArray<CupStageRule>,
  roundsNeeded: number,
): CupStageRule[] {
  if (roundsNeeded <= 0) {
    return [];
  }

  if (cupStages.length === 0) {
    return Array.from({ length: roundsNeeded }, (_, idx) => {
      const isFinal = idx === roundsNeeded - 1;
      const stageName = isFinal
        ? 'Final'
        : idx === roundsNeeded - 2
          ? 'Semifinal'
          : idx === roundsNeeded - 3
            ? 'Quartas de Final'
            : idx === roundsNeeded - 4
              ? 'Oitavas de Final'
              : `Fase ${idx + 1}`;
      return {
        stageNumber: idx + 1,
        name: stageName,
        legs: isFinal ? 1 : 2,
        tieResolution: isFinal ? 'penalties' : 'aggregateThenPenalties',
        splitGateRevenue: true,
        neutralVenue: isFinal,
      };
    });
  }

  let selected: CupStageRule[];
  if (cupStages.length >= roundsNeeded) {
    const startIdx = cupStages.length - roundsNeeded;
    const droppedPrefix = cupStages.slice(0, startIdx);
    selected = cupStages.slice(startIdx).map((stage) => ({ ...stage }));
    const hasDropDown = selected.some((s) => Boolean(s.dropDownToCompetitionId));
    if (!hasDropDown && selected.length > 1) {
      const inheritedDropDown = [...droppedPrefix]
        .reverse()
        .find((s) => Boolean(s.dropDownToCompetitionId))?.dropDownToCompetitionId;
      if (inheritedDropDown) {
        selected[0] = { ...selected[0]!, dropDownToCompetitionId: inheritedDropDown };
      }
    }
  } else {
    const extraCount = roundsNeeded - cupStages.length;
    const template = cupStages[0]!;
    const prefix: CupStageRule[] = Array.from({ length: extraCount }, (_, idx) => {
      const { dropDownToCompetitionId: _omit, ...rest } = template;
      return {
        ...rest,
        name: extraCount === 1 ? 'Fase Preliminar' : `Fase Preliminar ${idx + 1}`,
      };
    });
    selected = [...prefix, ...cupStages.map((stage) => ({ ...stage }))];
  }

  return selected.map((stage, idx) => ({
    ...stage,
    stageNumber: idx + 1,
  }));
}

/**
 * Seleciona dinamicamente os participantes de uma copa nacional a partir dos clubes
 * disponiveis no pais, ajustando a quantidade para a maior potencia de 2 suportada.
 */
export function resolveDynamicNationalCupParticipants(
  competition: CompetitionRule,
  allClubs: ReadonlyArray<Club>,
  leagues: ReadonlyArray<CompetitionRule>,
  standingsByLeagueId: ReadonlyMap<string, ReadonlyArray<LeagueStandingRow>>,
): string[] {
  const validClubIds = new Set(allClubs.map((c) => c.id));
  const ordered: string[] = [];
  const seen = new Set<string>();

  const pushIfValid = (clubId: string) => {
    if (!clubId || !validClubIds.has(clubId) || seen.has(clubId)) {
      return;
    }
    seen.add(clubId);
    ordered.push(clubId);
  };

  if (competition.countryId) {
    const countryLeagues = leagues
      .filter((l) => l.type === 'league' && l.countryId === competition.countryId)
      .sort((a, b) => (a.divisionLevel ?? 99) - (b.divisionLevel ?? 99));

    for (const lg of countryLeagues) {
      const table = standingsByLeagueId.get(lg.id);
      if (table && table.length > 0) {
        for (const row of table) {
          pushIfValid(row.clubId);
        }
      }
      for (const cid of lg.clubIds) {
        pushIfValid(cid);
      }
    }
  }

  for (const cid of competition.clubIds) {
    pushIfValid(cid);
  }

  if (competition.countryId) {
    const remainingCountryClubs = allClubs
      .filter((c) => c.countryId === competition.countryId && !seen.has(c.id))
      .sort((a, b) => b.reputation - a.reputation);
    for (const c of remainingCountryClubs) {
      pushIfValid(c.id);
    }
  }

  const stageCapacity =
    competition.cupStages.length > 0 ? Math.pow(2, competition.cupStages.length) : ordered.length;
  return selectDynamicCupParticipants(ordered, stageCapacity);
}

/**
 * Executa um torneio mata-mata completo escalando dinamicamente para a maior potencia de 2
 * suportada pelos participantes elegiveis, sem duplicatas ou BYEs quebrados.
 */
export function simulateKnockoutTournament(
  competition: CompetitionRule,
  participantClubIds: ReadonlyArray<string>,
  year: number,
  startWeek: number,
  matchRunner: KnockoutMatchRunner,
  penaltyDecider?: KnockoutPenaltyDecider,
  options?: { maxParticipants?: number },
): KnockoutTournamentResult {
  const initialParticipants = selectDynamicCupParticipants(
    participantClubIds,
    options?.maxParticipants,
  );
  if (initialParticipants.length < 2) {
    throw new Error(`Competicao mata-mata '${competition.id}' exige ao menos 2 clubes.`);
  }

  const roundsNeeded = Math.round(Math.log2(initialParticipants.length));
  const alignedStages = alignCupStagesToRoundCount(competition.cupStages, roundsNeeded);

  const allFixtures: CalendarFixture[] = [];
  const droppedDownByTarget: Record<string, string[]> = {};
  const roundLosersHistory: string[][] = [];
  const stageNamesUsed: string[] = [];

  let active = [...initialParticipants];
  let currentWeek = startWeek;
  let seq = 1;
  let lastRunnerUp = active[1]!;

  for (let roundIndex = 0; roundIndex < roundsNeeded; roundIndex++) {
    const isFinal = active.length === 2;
    const stageRule = alignedStages[roundIndex]!;
    stageNamesUsed.push(stageRule.name);

    const nextRound: string[] = [];
    const losers: string[] = [];

    for (let i = 0; i < active.length; i += 2) {
      const homeId = active[i]!;
      const awayId = active[i + 1]!;
      const tie = resolveKnockoutTie(
        stageRule,
        homeId,
        awayId,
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
        if (!list.includes(tie.loserClubId)) {
          list.push(tie.loserClubId);
        }
        droppedDownByTarget[tie.droppedDownToCompetitionId] = list;
      }
    }

    roundLosersHistory.push(losers);
    active = nextRound;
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
    participantsUsed: initialParticipants,
    stageNamesUsed,
  };
}
