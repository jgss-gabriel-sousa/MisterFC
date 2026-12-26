import type { MatchResult } from '@misterfc/engine';
import type { MonthlyTrainingFocus, SaveGame } from '../schemas/index.js';

export interface TrainingFocusSuggestion {
  focus: MonthlyTrainingFocus;
  reason: string;
}

/**
 * Analisa metricas da partida (xG, erros defensivos, energia final e precisao de passe)
 * para sugerir ajuste objetivo no foco mensal de treino.
 */
export function suggestTrainingFocusFromMatch(
  result: MatchResult,
  clubId: string,
): TrainingFocusSuggestion | null {
  const isHome = result.homeTeamId === clubId;
  if (!isHome && result.awayTeamId !== clubId) {
    return null;
  }

  const teamStats = result.playerStats.filter((s) => s.teamId === clubId);
  if (teamStats.length === 0) {
    return null;
  }

  const goalsFor = isHome ? result.homeGoals : result.awayGoals;
  const xgFor = isHome ? result.stats.homeXg : result.stats.awayXg;
  const xgAgainst = isHome ? result.stats.awayXg : result.stats.homeXg;
  const errors = teamStats.reduce((acc, s) => acc + (s.errorsLeadingToShot ?? 0), 0);
  const avgEndEnergy =
    teamStats.reduce((acc, s) => acc + s.endEnergy, 0) / teamStats.length;

  const periodTotal = result.telemetry?.byPeriod.total;
  const myMetrics = periodTotal ? (isHome ? periodTotal.home : periodTotal.away) : undefined;

  if (xgFor - goalsFor >= 0.85) {
    return {
      focus: 'finalizacao',
      reason: `Conversão abaixo do esperado (${goalsFor} gol(s) para ${xgFor.toFixed(2)} xG).`,
    };
  }

  if (xgAgainst >= 1.9 || errors >= 2) {
    return {
      focus: 'defesa',
      reason: `Sistema defensivo exposto (${xgAgainst.toFixed(2)} xG cedido${errors > 0 ? `, ${errors} erro(s) decisivo(s)` : ''}).`,
    };
  }

  if (avgEndEnergy < 58) {
    return {
      focus: 'condicionamento',
      reason: `Desgaste físico elevado (energia final média de ${Math.round(avgEndEnergy)}%).`,
    };
  }

  if (myMetrics && myMetrics.passAccuracyPct > 0 && myMetrics.passAccuracyPct < 74) {
    return {
      focus: 'entrosamento',
      reason: `Construção instável (${myMetrics.passAccuracyPct.toFixed(0)}% de precisão nos passes).`,
    };
  }

  return null;
}

export interface DressingRoomFeedbackResult {
  praisedCount: number;
  criticizedCount: number;
  suggestion: TrainingFocusSuggestion | null;
}

/**
 * Aplica reflexos de desempenho no vestiario (moral) e registra alerta curto opcional
 * em Mensagens (categoria 'clube', sem nunca usar o prefixo "Fim de Jogo:").
 */
export function applyPostMatchDressingRoomFeedback(
  save: SaveGame,
  clubId: string,
  result: MatchResult,
): DressingRoomFeedbackResult {
  const playersById = new Map(save.database.players.map((p) => [p.id, p]));
  const teamStats = result.playerStats.filter((s) => s.teamId === clubId && s.minutesPlayed >= 20);

  let praisedCount = 0;
  let criticizedCount = 0;
  let topHighlight: { name: string; rating: number } | null = null;
  let lowHighlight: { name: string; rating: number } | null = null;

  for (const stat of teamStats) {
    const player = playersById.get(stat.playerId);
    if (!player) continue;

    if (stat.rating >= 7.8) {
      const boost = stat.rating >= 8.5 ? 5 : 3;
      player.moral = Math.min(100, player.moral + boost);
      praisedCount++;
      if (!topHighlight || stat.rating > topHighlight.rating) {
        topHighlight = { name: player.name, rating: stat.rating };
      }
    } else if (
      stat.rating <= 5.4 ||
      (stat.errorsLeadingToShot ?? 0) >= 2 ||
      (stat.xg >= 0.85 && stat.goals === 0)
    ) {
      const drop = stat.rating <= 5.0 || (stat.errorsLeadingToShot ?? 0) >= 2 ? 5 : 3;
      player.moral = Math.max(10, player.moral - drop);
      criticizedCount++;
      if (!lowHighlight || stat.rating < lowHighlight.rating) {
        lowHighlight = { name: player.name, rating: stat.rating };
      }
    }
  }

  const suggestion = suggestTrainingFocusFromMatch(result, clubId);

  if (topHighlight || lowHighlight || suggestion) {
    const parts: string[] = [];
    if (topHighlight) {
      parts.push(`Destaque: ${topHighlight.name} (${topHighlight.rating.toFixed(1)}) elevou a moral.`);
    }
    if (lowHighlight) {
      parts.push(`Cobrança: ${lowHighlight.name} (${lowHighlight.rating.toFixed(1)}) ficou abaixo do esperado.`);
    }
    if (suggestion) {
      parts.push(`Sugestão de treino: ${suggestion.focus} — ${suggestion.reason}`);
    }

    const msgId = `msg_vest_${save.season.year}_${save.season.currentWeek}_${result.seed}`;
    if (!save.messages.some((m) => m.id === msgId)) {
      save.messages = [
        {
          id: msgId,
          year: save.season.year,
          week: save.season.currentWeek,
          title: 'Vestiário & Treino',
          body: parts.join(' '),
          category: 'clube' as const,
          read: false,
          actionScreen: 'youth' as const,
          actionLabel: 'Ajustar Treino',
        },
        ...save.messages,
      ].slice(0, 60);
    }
  }

  return {
    praisedCount,
    criticizedCount,
    suggestion,
  };
}
