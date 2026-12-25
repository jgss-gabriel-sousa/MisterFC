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
  type ProgressCallback,
} from '../workers/simulation-tasks.js';
import type {
  SimulationWorkerRequest,
  SimulationWorkerResponse,
} from '../workers/simulation.worker.js';

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
type SimulationWorkerPayload = DistributiveOmit<SimulationWorkerRequest, 'id'>;

type SimulationResultUnion =
  | AdvanceToMatchResult
  | AdvanceUnemployedRoundResult
  | CommitAndAdvanceResult
  | CloseSeasonResult;

interface PendingRequest {
  resolve: (value: SimulationResultUnion) => void;
  reject: (reason: Error) => void;
  onProgress?: ProgressCallback;
  timerId: ReturnType<typeof setTimeout>;
}

export interface SimulationRunnerOptions {
  workerFactory?: () => Worker;
  timeoutMs?: number;
}

export class SimulationRunner {
  private worker: Worker | null = null;
  private workerDisabled = false;
  private nextId = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private readonly workerFactory: (() => Worker) | undefined;
  private readonly timeoutMs: number;

  constructor(options?: SimulationRunnerOptions) {
    this.workerFactory = options?.workerFactory;
    this.timeoutMs = options?.timeoutMs ?? 60_000;
  }

  supportsWorker(): boolean {
    if (this.workerDisabled) return false;
    if (this.workerFactory) return true;
    return typeof Worker !== 'undefined';
  }

  private ensureWorker(): Worker | null {
    if (!this.supportsWorker()) return null;
    if (this.worker) return this.worker;

    try {
      const worker = this.workerFactory
        ? this.workerFactory()
        : new Worker(new URL('../workers/simulation.worker.ts', import.meta.url), {
            type: 'module',
          });

      worker.onmessage = (event: MessageEvent<SimulationWorkerResponse>) => {
        const msg = event.data;
        const entry = this.pending.get(msg.id);
        if (!entry) return;

        if (msg.type === 'progress') {
          entry.onProgress?.(msg.progress);
          return;
        }

        clearTimeout(entry.timerId);
        this.pending.delete(msg.id);
        if (msg.type === 'result') {
          entry.resolve(msg.result);
        } else {
          entry.reject(new Error(msg.error));
        }
      };

      worker.onerror = (event) => {
        const errorMsg = event.message || 'Falha interna no Web Worker de simulação.';
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timerId);
          entry.reject(new Error(errorMsg));
          this.pending.delete(id);
        }
      };

      this.worker = worker;
      return worker;
    } catch {
      this.workerDisabled = true;
      return null;
    }
  }

  private dispatch<T extends SimulationResultUnion>(
    payload: SimulationWorkerPayload,
    onProgress?: ProgressCallback,
  ): Promise<T> {
    const worker = this.ensureWorker();
    if (!worker) {
      return Promise.reject(new Error('Web Worker indisponível.'));
    }

    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timerId = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Tempo limite excedido na simulação em segundo plano.'));
      }, this.timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (value: SimulationResultUnion) => void,
        reject,
        onProgress,
        timerId,
      });

      worker.postMessage({ ...payload, id } as SimulationWorkerRequest);
    });
  }

  advanceToHumanMatch(
    save: SaveGame,
    humanClubId: string,
    onProgress?: ProgressCallback,
  ): Promise<AdvanceToMatchResult> {
    if (!this.supportsWorker()) {
      return Promise.resolve(runAdvanceToHumanMatchTask(save, humanClubId, onProgress));
    }
    return this.dispatch<AdvanceToMatchResult>(
      { type: 'advanceToHumanMatch', save, humanClubId },
      onProgress,
    );
  }

  commitAndAdvanceWeek(
    save: SaveGame,
    fixtureId: string,
    matchResult: MatchResult,
    humanClubId: string,
    onProgress?: ProgressCallback,
  ): Promise<CommitAndAdvanceResult> {
    if (!this.supportsWorker()) {
      return Promise.resolve(
        runCommitAndAdvanceWeekTask(save, fixtureId, matchResult, humanClubId, onProgress),
      );
    }
    return this.dispatch<CommitAndAdvanceResult>(
      { type: 'commitAndAdvanceWeek', save, fixtureId, matchResult, humanClubId },
      onProgress,
    );
  }

  advanceUnemployedRound(
    save: SaveGame,
    onProgress?: ProgressCallback,
  ): Promise<AdvanceUnemployedRoundResult> {
    if (!this.supportsWorker()) {
      return Promise.resolve(runAdvanceUnemployedRoundTask(save, onProgress));
    }
    return this.dispatch<AdvanceUnemployedRoundResult>(
      { type: 'advanceUnemployedRound', save },
      onProgress,
    );
  }

  closeSeason(save: SaveGame, onProgress?: ProgressCallback): Promise<CloseSeasonResult> {
    if (!this.supportsWorker()) {
      return Promise.resolve(runCloseSeasonTask(save, onProgress));
    }
    return this.dispatch<CloseSeasonResult>({ type: 'closeSeason', save }, onProgress);
  }

  dispose(): void {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timerId);
      entry.reject(new Error('SimulationRunner encerrado.'));
      this.pending.delete(id);
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
