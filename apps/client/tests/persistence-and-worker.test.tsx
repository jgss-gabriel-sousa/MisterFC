import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { createInitialSave } from '../src/data/default-pack.js';
import {
  DEFAULT_SLOT_ID,
  MemoryStorageAdapter,
} from '../src/platform/storage-adapter.js';
import { SimulationRunner } from '../src/state/simulation-runner.js';
import type {
  SimulationWorkerRequest,
  SimulationWorkerResponse,
} from '../src/workers/simulation.worker.js';

afterEach(() => {
  cleanup();
});

describe('Persistência multi-slot, StartScreen, Ctrl+S e SimulationRunner', () => {
  it('abre StartScreen sem saves, inicia Novo Jogo e persiste mensagens lidas e escalação após reload', async () => {
    const storage = new MemoryStorageAdapter();
    const { unmount } = render(<App storageAdapter={storage} />);

    // Sem saves: exibe tela de Novo Jogo / Carregar
    const startScreen = await screen.findByTestId('start-screen');
    expect(startScreen).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Pacote de Dados'), {
      target: { value: 'real_2026' },
    });
    fireEvent.change(screen.getByLabelText('Clube do novo jogo'), {
      target: { value: 'club_palmeiras' },
    });
    fireEvent.click(screen.getByTestId('start-new-career-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('start-screen')).not.toBeInTheDocument();
    });

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    // Altera formacao em Elenco & Tatica
    fireEvent.click(within(nav).getByRole('button', { name: /Elenco & Tática/i }));
    const formationSelect = screen.getByLabelText(/Formação:/i);
    fireEvent.change(formationSelect, { target: { value: '4-4-2' } });

    // Marca todas as mensagens como lidas
    fireEvent.click(within(nav).getByRole('button', { name: /Mensagens/i }));
    fireEvent.click(screen.getByRole('button', { name: /Marcar lidas/i }));

    // Salva com Ctrl+S
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Carreira salva/i);
    });

    unmount();

    // Simula reload da pagina com o mesmo storage
    render(<App storageAdapter={storage} />);
    await waitFor(() => {
      expect(screen.queryByTestId('start-screen')).not.toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument();
    });

    const nav2 = screen.getByRole('navigation', { name: 'Navegação principal' });
    // Mensagens lidas foram restauradas (0 nao lidas)
    fireEvent.click(within(nav2).getByRole('button', { name: /Mensagens/i }));
    expect(screen.getByText(/0 não lidas/i)).toBeInTheDocument();

    // Clube e formacao restaurados
    expect(screen.getByTestId('active-club-indicator')).toHaveAttribute(
      'data-club-id',
      'club_palmeiras',
    );
    fireEvent.click(within(nav2).getByRole('button', { name: /Elenco & Tática/i }));
    expect(screen.getByLabelText(/Formação:/i)).toHaveValue('4-4-2');
  }, 15000);

  it('permite abrir menu de slots, salvar novo slot, carregar e excluir slot', async () => {
    const storage = new MemoryStorageAdapter();
    const flaSave = createInitialSave('club_flamengo', 20260110);
    await storage.saveSlot(DEFAULT_SLOT_ID, flaSave, { name: 'Slot Principal FLA' });
    await storage.setLastPlayedSlotId(DEFAULT_SLOT_ID);

    render(<App storageAdapter={storage} />);
    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Carregar \/ Menu/i }));
    await screen.findByTestId('start-screen');

    fireEvent.change(screen.getByLabelText('Nome do novo slot'), {
      target: { value: 'Backup Temporada 1' },
    });
    fireEvent.click(screen.getByTestId('save-new-slot-btn'));

    await waitFor(() => {
      expect(screen.getByText('Backup Temporada 1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Excluir slot Backup Temporada 1' }));
    await waitFor(() => {
      expect(screen.queryByText('Backup Temporada 1')).not.toBeInTheDocument();
    });
  });

  it('SimulationRunner despacha para Web Worker e propaga progresso e resultado', async () => {
    const save = createInitialSave('club_flamengo', 20260111);
    const posted: SimulationWorkerRequest[] = [];
    const progressEvents: number[] = [];

    const fakeWorkerObj: {
      onmessage: ((event: MessageEvent<SimulationWorkerResponse>) => void) | null;
      onerror: ((event: ErrorEvent) => void) | null;
      postMessage: (msg: SimulationWorkerRequest) => void;
      terminate: ReturnType<typeof vi.fn>;
    } = {
      onmessage: null,
      onerror: null,
      postMessage(msg: SimulationWorkerRequest) {
        posted.push(msg);
        queueMicrotask(() => {
          fakeWorkerObj.onmessage?.({
            data: {
              id: msg.id,
              type: 'progress',
              progress: { percent: 50, label: 'Simulando...', currentWeek: 1 },
            },
          } as MessageEvent<SimulationWorkerResponse>);
          fakeWorkerObj.onmessage?.({
            data: {
              id: msg.id,
              type: 'result',
              result: { save, fixture: null },
            },
          } as MessageEvent<SimulationWorkerResponse>);
        });
      },
      terminate: vi.fn(),
    };
    const fakeWorker = fakeWorkerObj as unknown as Worker;

    const runner = new SimulationRunner({ workerFactory: () => fakeWorker });
    const out = await runner.advanceToHumanMatch(save, 'club_flamengo', (p) => {
      progressEvents.push(p.percent);
    });

    expect(posted).toHaveLength(1);
    expect(posted[0]!.type).toBe('advanceToHumanMatch');
    expect(progressEvents).toEqual([50]);
    expect(out.fixture).toBeNull();
    runner.dispose();
    expect(fakeWorker.terminate).toHaveBeenCalledOnce();
  });
});
