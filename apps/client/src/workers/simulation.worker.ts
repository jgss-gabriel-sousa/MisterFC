import type { MatchResult } from '@misterfc/engine';
import type { SaveGame } from '@misterfc/world';
import {
  runAdvanceToHumanMatchTask,
  runAdvanceUnemployedRoundTask,
  runCloseSeasonTask,
  runCommitAndAdvanceWeekTask,
  type AdvanceToMatchResult,
  type AdvanceUnemployedRoundResult,
  type CloseSeasonResult,
  type CommitAndAdvanceResult,
  type SimulationProgressPayload,
} from './simulation-tasks.js';

export type SimulationWorkerRequest =
  | {
      id: number;
      type: 'advanceToHumanMatch';
      save: SaveGame;
      humanClubId: string;
    }
  | {
      id: number;
      type: 'commitAndAdvanceWeek';
      save: SaveGame;
      fixtureId: string;
      matchResult: MatchResult;
      humanClubId: string;
    }
  | {
      id: number;
      type: 'advanceUnemployedRound';
      save: SaveGame;
    }
  | {
      id: number;
      type: 'closeSeason';
      save: SaveGame;
    };

export type SimulationWorkerResponse =
  | {
      id: number;
      type: 'progress';
      progress: SimulationProgressPayload;
    }
  | {
      id: number;
      type: 'result';
      result:
        | AdvanceToMatchResult
        | AdvanceUnemployedRoundResult
        | CommitAndAdvanceResult
        | CloseSeasonResult;
    }
  | {
      id: number;
      type: 'error';
      error: string;
    };

interface MinimalWorkerGlobalScope {
  onmessage: ((event: MessageEvent<SimulationWorkerRequest>) => void) | null;
  postMessage: (message: SimulationWorkerResponse) => void;
}

const workerScope = globalThis as unknown as MinimalWorkerGlobalScope;

workerScope.onmessage = (event: MessageEvent<SimulationWorkerRequest>) => {
  const req = event.data;
  const emitProgress = (progress: SimulationProgressPayload) => {
    workerScope.postMessage({
      id: req.id,
      type: 'progress',
      progress,
    });
  };

  try {
    if (req.type === 'advanceToHumanMatch') {
      const result = runAdvanceToHumanMatchTask(req.save, req.humanClubId, emitProgress);
      workerScope.postMessage({ id: req.id, type: 'result', result });
    } else if (req.type === 'commitAndAdvanceWeek') {
      const result = runCommitAndAdvanceWeekTask(
        req.save,
        req.fixtureId,
        req.matchResult,
        req.humanClubId,
        emitProgress,
      );
      workerScope.postMessage({ id: req.id, type: 'result', result });
    } else if (req.type === 'advanceUnemployedRound') {
      const result = runAdvanceUnemployedRoundTask(req.save, emitProgress);
      workerScope.postMessage({ id: req.id, type: 'result', result });
    } else {
      const result = runCloseSeasonTask(req.save, emitProgress);
      workerScope.postMessage({ id: req.id, type: 'result', result });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido na simulação.';
    workerScope.postMessage({ id: req.id, type: 'error', error: message });
  }
};
