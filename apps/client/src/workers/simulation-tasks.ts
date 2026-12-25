import type { MatchResult } from '@misterfc/engine';
import {
  advanceWeek,
  closeSeason,
  getClubFixtureForWeek,
  recordCompletedMatchResult,
  type CalendarFixture,
  type SaveGame,
  type SeasonArchive,
  type TrophyEntry,
} from '@misterfc/world';

export interface SimulationProgressPayload {
  percent: number;
  label: string;
  currentWeek: number;
}

export type ProgressCallback = (progress: SimulationProgressPayload) => void;

export interface AdvanceToMatchResult {
  save: SaveGame;
  fixture: CalendarFixture | null;
}

export interface AdvanceUnemployedRoundResult {
  save: SaveGame;
  simulatedWeek: number;
}

export interface CommitAndAdvanceResult {
  save: SaveGame;
  newReportsCount: number;
}

export interface CloseSeasonResult {
  save: SaveGame;
  closingYear: number;
  trophies: TrophyEntry[];
  archives: SeasonArchive[];
}

export function runAdvanceToHumanMatchTask(
  save: SaveGame,
  humanClubId: string,
  onProgress?: ProgressCallback,
): AdvanceToMatchResult {
  const workingSave = structuredClone(save);
  let fixture = getClubFixtureForWeek(
    workingSave,
    humanClubId,
    workingSave.season.currentWeek,
  );

  const startWeek = workingSave.season.currentWeek;
  let safety = 0;
  while (!fixture && workingSave.season.currentWeek < 52 && safety < 52) {
    const pct = Math.min(95, Math.round(((workingSave.season.currentWeek - startWeek + 1) / Math.max(1, 52 - startWeek)) * 100));
    onProgress?.({
      percent: pct,
      label: `Simulando semana ${workingSave.season.currentWeek}/52...`,
      currentWeek: workingSave.season.currentWeek,
    });
    advanceWeek(workingSave, undefined, { autoCloseSeason: false });
    safety++;
    fixture = getClubFixtureForWeek(
      workingSave,
      humanClubId,
      workingSave.season.currentWeek,
    );
  }

  onProgress?.({
    percent: 100,
    label: fixture ? 'Partida pronta!' : 'Temporada concluída.',
    currentWeek: workingSave.season.currentWeek,
  });

  return {
    save: workingSave,
    fixture: fixture ?? null,
  };
}

export function runCommitAndAdvanceWeekTask(
  save: SaveGame,
  fixtureId: string,
  matchResult: MatchResult,
  humanClubId: string,
  onProgress?: ProgressCallback,
): CommitAndAdvanceResult {
  const workingSave = structuredClone(save);
  onProgress?.({
    percent: 30,
    label: 'Registrando resultado da partida...',
    currentWeek: workingSave.season.currentWeek,
  });

  recordCompletedMatchResult(workingSave, fixtureId, matchResult);
  const anotherMatchSameWeek = getClubFixtureForWeek(
    workingSave,
    humanClubId,
    workingSave.season.currentWeek,
  );
  const reportsBefore = workingSave.scoutReports.length;

  if (!anotherMatchSameWeek) {
    onProgress?.({
      percent: 65,
      label: `Simulando rodada ${workingSave.season.currentWeek}/52...`,
      currentWeek: workingSave.season.currentWeek,
    });
    advanceWeek(workingSave, undefined, { autoCloseSeason: false });
  }

  const newReportsCount = workingSave.scoutReports.length - reportsBefore;
  onProgress?.({
    percent: 100,
    label: 'Rodada concluída.',
    currentWeek: workingSave.season.currentWeek,
  });

  return {
    save: workingSave,
    newReportsCount,
  };
}

export function runAdvanceUnemployedRoundTask(
  save: SaveGame,
  onProgress?: ProgressCallback,
): AdvanceUnemployedRoundResult {
  const workingSave = structuredClone(save);
  const simulatedWeek = workingSave.season.currentWeek;
  onProgress?.({
    percent: 30,
    label: `Simulando rodada ${simulatedWeek}/52...`,
    currentWeek: simulatedWeek,
  });

  advanceWeek(workingSave, undefined, { autoCloseSeason: false });

  onProgress?.({
    percent: 100,
    label: `Rodada ${simulatedWeek} concluída.`,
    currentWeek: workingSave.season.currentWeek,
  });

  return {
    save: workingSave,
    simulatedWeek,
  };
}

export function runCloseSeasonTask(
  save: SaveGame,
  onProgress?: ProgressCallback,
): CloseSeasonResult {
  const closingYear = save.season.year;
  const workingSave = structuredClone(save);

  while (workingSave.season.currentWeek < 52) {
    const pct = Math.min(82, Math.round((workingSave.season.currentWeek / 52) * 82));
    onProgress?.({
      percent: pct,
      label: `Finalizando semana ${workingSave.season.currentWeek}/52...`,
      currentWeek: workingSave.season.currentWeek,
    });
    advanceWeek(workingSave, undefined, { autoCloseSeason: false });
  }

  onProgress?.({
    percent: 86,
    label: 'Encerrando competições da temporada...',
    currentWeek: workingSave.season.currentWeek,
  });
  advanceWeek(workingSave, undefined, { autoCloseSeason: false });

  onProgress?.({
    percent: 94,
    label: 'Processando premiações, acesso e nova temporada...',
    currentWeek: workingSave.season.currentWeek,
  });
  closeSeason(workingSave);

  const trophies = workingSave.trophyRoom.filter((t) => t.year === closingYear);
  const archives = workingSave.archives.filter((a) => a.year === closingYear);

  onProgress?.({
    percent: 100,
    label: `Temporada ${closingYear} encerrada!`,
    currentWeek: workingSave.season.currentWeek,
  });

  return {
    save: workingSave,
    closingYear,
    trophies,
    archives,
  };
}
