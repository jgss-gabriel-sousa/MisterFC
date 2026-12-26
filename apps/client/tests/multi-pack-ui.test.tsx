import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/App.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

afterEach(() => {
  cleanup();
});

describe('Multi-Pacote, Escudos SVG/PNG e Regras Multi-Era (Fase 12)', () => {
  it('alterna entre base (SVG), real_2026 (PNG) e retro_1994 (2V, 3 subs, Copa 32) na StartScreen', async () => {
    render(<App storageAdapter={new MemoryStorageAdapter()} />);

    const startScreen = await screen.findByTestId('start-screen');
    expect(startScreen).toBeInTheDocument();

    // Pacote inicial: base (oficial ficticio, SVG, 2026, 3 pts/V)
    const packSelect = screen.getByLabelText('Pacote de Dados');
    expect(packSelect).toHaveValue('base');
    const summary = screen.getByTestId('pack-era-summary');
    expect(summary).toHaveTextContent(/Ano 2026/i);
    expect(summary).toHaveTextContent(/3 pts\/V/i);
    expect(summary).toHaveTextContent(/Escudos SVG/i);
    expect(summary).toHaveTextContent(/Elencos gerados/i);

    const previewImgBase = within(startScreen).getByRole('img', { name: /Escudo/i });
    expect(previewImgBase.getAttribute('src') ?? '').toMatch(/\.svg|data:image\/svg/i);

    // Troca para real_2026 (PNG, elencos reais)
    fireEvent.change(packSelect, { target: { value: 'real_2026' } });
    expect(screen.getByTestId('pack-era-summary')).toHaveTextContent(/Escudos PNG/i);
    expect(screen.getByTestId('pack-era-summary')).toHaveTextContent(/Elencos reais/i);
    expect(screen.getByLabelText('Clube do novo jogo')).toHaveValue('club_flamengo');

    // Troca para retro_1994 (1994, 2 pts/V, 3 subs, Copa 32, SVG)
    fireEvent.change(packSelect, { target: { value: 'retro_1994' } });
    const retroSummary = screen.getByTestId('pack-era-summary');
    expect(retroSummary).toHaveTextContent(/Ano 1994/i);
    expect(retroSummary).toHaveTextContent(/2 pts\/V/i);
    expect(retroSummary).toHaveTextContent(/3 subs/i);
    expect(retroSummary).toHaveTextContent(/Copa 32 seleções/i);
    expect(retroSummary).toHaveTextContent(/Escudos SVG/i);

    // Inicia carreira em retro_1994 e confirma ano 1994 + seletor de etapas na Classificacao
    fireEvent.click(screen.getByTestId('start-new-career-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('start-screen')).not.toBeInTheDocument();
    });

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Classificação/i }));

    expect(screen.getByTestId('stage-selector')).toBeInTheDocument();
    expect(screen.getByText(/2 pts\/V/i)).toBeInTheDocument();
    expect(screen.getByTestId('stage-tab-fase_classificatoria')).toBeInTheDocument();
    expect(screen.getByTestId('stage-tab-mata_mata_titulo')).toBeInTheDocument();
  });

  it('inicia carreira no pacote base oficial com escudo SVG e elenco gerado valido', async () => {
    render(<App storageAdapter={new MemoryStorageAdapter()} />);

    await screen.findByTestId('start-screen');
    expect(screen.getByLabelText('Pacote de Dados')).toHaveValue('base');

    fireEvent.click(screen.getByTestId('start-new-career-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('start-screen')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('active-club-indicator')).toHaveAttribute(
      'data-club-id',
      expect.stringMatching(/^club_base_/),
    );
    const badgeImgs = screen.getAllByAltText(/Escudo/i);
    expect(badgeImgs.length).toBeGreaterThan(0);
    expect(badgeImgs[0]!.getAttribute('src') ?? '').toMatch(/\.svg|data:image\/svg/i);
  });
});
