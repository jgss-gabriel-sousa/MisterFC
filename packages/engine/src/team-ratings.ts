import type { PlayerMatchState, TeamSheet } from './schemas.js';

export interface TeamRatings {
  attack: number;
  midfield: number;
  defense: number;
  goalkeeping: number;
  penaltyShooting: number;
  penaltySaving: number;
}

function clampRating(value: number): number {
  if (!Number.isFinite(value)) {
    return 50;
  }
  return Math.max(1, Math.min(100, value));
}

function average(values: ReadonlyArray<number>, fallback = 50): number {
  if (values.length === 0) {
    return fallback;
  }
  let sum = 0;
  for (const v of values) {
    sum += v;
  }
  return sum / values.length;
}

function computeOutfieldOverall(player: Extract<PlayerMatchState, { isGoalkeeper: false }>): number {
  const a = player.attributes;
  return (a.finalizacao + a.passe + a.drible + a.defesa + a.velocidade + a.fisico + a.visaoJogo) / 7;
}

/**
 * Deriva forcas setoriais e de cobranca/defesa de penaltis a partir dos 11 titulares.
 */
export function computeTeamRatings(team: TeamSheet): TeamRatings {
  const activeStarters = team.starters.filter((p) => !p.redCard && !p.injured);
  const outfield = activeStarters.filter(
    (p): p is Extract<PlayerMatchState, { isGoalkeeper: false }> => !p.isGoalkeeper,
  );
  const goalkeepers = activeStarters.filter(
    (p): p is Extract<PlayerMatchState, { isGoalkeeper: true }> => p.isGoalkeeper,
  );

  const attackers = outfield.filter((p) => p.position === 'ATA');
  const midfielders = outfield.filter((p) => p.position === 'MEI');
  const defenders = outfield.filter((p) => p.position === 'ZAG' || p.position === 'LAT');

  const attackPool = attackers.length > 0 ? attackers : outfield;
  const midfieldPool = midfielders.length > 0 ? midfielders : outfield;
  const defensePool = defenders.length > 0 ? defenders : outfield;

  const attack = average(
    attackPool.map(
      (p) =>
        p.attributes.finalizacao * 0.45 +
        p.attributes.velocidade * 0.2 +
        p.attributes.drible * 0.2 +
        p.attributes.visaoJogo * 0.15,
    ),
  );

  const midfield = average(
    midfieldPool.map(
      (p) =>
        p.attributes.passe * 0.3 +
        p.attributes.visaoJogo * 0.3 +
        p.attributes.fisico * 0.2 +
        p.attributes.drible * 0.1 +
        p.attributes.defesa * 0.1,
    ),
  );

  const defense = average(
    defensePool.map(
      (p) =>
        p.attributes.defesa * 0.5 +
        p.attributes.fisico * 0.25 +
        p.attributes.velocidade * 0.15 +
        p.attributes.passe * 0.1,
    ),
  );

  const gkRatings = goalkeepers.map(
    (gk) =>
      gk.attributes.reflexos * 0.3 +
      gk.attributes.posicionamento * 0.3 +
      gk.attributes.jogoAereo * 0.2 +
      gk.attributes.agilidade * 0.2,
  );

  const fallbackGkFromOutfield = average(outfield.map(computeOutfieldOverall)) * 0.55;
  const goalkeeping = gkRatings.length > 0 ? Math.max(...gkRatings) : fallbackGkFromOutfield;

  const penaltyTakerScores = [...outfield]
    .map((p) => p.attributes.finalizacao * 0.75 + p.attributes.visaoJogo * 0.25)
    .sort((a, b) => b - a)
    .slice(0, 5);

  const penaltyShooting = average(penaltyTakerScores);

  const penaltySaving =
    goalkeepers.length > 0
      ? Math.max(
          ...goalkeepers.map(
            (gk) => gk.attributes.defesaPenaltis * 0.7 + gk.attributes.reflexos * 0.3,
          ),
        )
      : fallbackGkFromOutfield;

  return {
    attack: clampRating(attack),
    midfield: clampRating(midfield),
    defense: clampRating(defense),
    goalkeeping: clampRating(goalkeeping),
    penaltyShooting: clampRating(penaltyShooting),
    penaltySaving: clampRating(penaltySaving),
  };
}
