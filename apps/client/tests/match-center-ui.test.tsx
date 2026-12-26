import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { simulateMatch } from '@misterfc/engine';
import { buildFixtureMatchInput, recordCompletedMatchResult } from '@misterfc/world';
import { App } from '../src/App.js';
import { createInitialSave } from '../src/data/default-pack.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

afterEach(() => {
  cleanup();
});

describe('Central de Partida (Fase 11)', () => {
  it('permite alternar Compacto/Detalhado, navegar nas 5 abas, filtrar janelas e fazer cliques cruzados', () => {
    const save = createInitialSave('club_flamengo', 20261110);
    const fix = save.season.fixtures.find(
      (f) => f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo',
    )!;
    const input = buildFixtureMatchInput(save, fix)!;
    const result = simulateMatch({ ...input, config: { ...input.config, mode: 'full' } });
    expect(recordCompletedMatchResult(save, fix.id, result)).toBe(true);

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    // Abre inspecao historica a partir de Ultimos Jogos no Painel
    const openBtn = screen.getByTestId(`open-match-center-${fix.id}`);
    fireEvent.click(openBtn);

    const panel = screen.getByTestId('match-center-panel');
    expect(panel).toHaveAttribute('data-view-mode', 'detailed');
    expect(screen.getByTestId('momentum-chart')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/[★☆]/);

    // Clique cruzado em evento da linha do tempo -> abre Recorte do Lance
    const firstTimelineBtn = screen.getAllByTestId(/^timeline-event-/)[0]!;
    fireEvent.click(firstTimelineBtn);
    expect(screen.getByTestId('event-detail-card')).toBeInTheDocument();

    // Alterna para Compacto e volta para Detalhado
    fireEvent.click(screen.getByTestId('match-center-mode-toggle'));
    expect(panel).toHaveAttribute('data-view-mode', 'compact');
    fireEvent.click(screen.getByTestId('match-center-mode-toggle'));
    expect(panel).toHaveAttribute('data-view-mode', 'detailed');

    // Aba Estatisticas + filtros temporais (1oT, 2oT, 15')
    fireEvent.click(screen.getByTestId('mc-tab-stats'));
    expect(screen.getByTestId('stats-period-filter')).toBeInTheDocument();
    expect(screen.getByText(/PPDA/i)).toBeInTheDocument();
    expect(screen.getByText(/xGOT Sofrido/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('period-btn-firstHalf'));
    fireEvent.click(screen.getByTestId('period-btn-secondHalf'));
    fireEvent.click(screen.getByTestId('period-btn-61_75'));
    fireEvent.click(screen.getByTestId('period-btn-total'));

    // Aba Escalacoes & Notas + comparador + Ver no Mapa
    fireEvent.click(screen.getByTestId('mc-tab-lineups'));
    const firstPlayerNode = screen.getAllByTestId(/^lineup-player-/)[0]!;
    fireEvent.click(firstPlayerNode);
    const comparator = screen.getByTestId('player-comparator');
    expect(within(comparator).getByText(/Média Liga/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('view-player-on-map-btn'));
    expect(screen.getByTestId('match-map-svg')).toBeInTheDocument();
    expect(screen.getByTestId('map-player-filter-chip')).toBeInTheDocument();

    // Alterna entre os 4 modos de mapa
    fireEvent.click(screen.getByTestId('map-mode-zones'));
    expect(screen.getByText(/Terço Defensivo/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('map-mode-shots'));
    expect(screen.getAllByTestId(/^shot-point-/).length).toBeGreaterThanOrEqual(0);
    fireEvent.click(screen.getByTestId('map-mode-passNetwork'));
    fireEvent.click(screen.getByTestId('map-mode-heatmap'));

    // Aba H2H / Contexto
    fireEvent.click(screen.getByTestId('mc-tab-context'));
    expect(screen.getByText(/Confronto Direto \(H2H\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Forma Recente/i)).toBeInTheDocument();
    expect(screen.getByText(/Desfalques/i)).toBeInTheDocument();

    // Volta ao Painel pelo botao Voltar (sem mutar save nem disparar toast)
    fireEvent.click(screen.getByTestId('close-historical-match-btn'));
    expect(screen.queryByTestId('match-center-panel')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByTestId('hub-recent-matches')).toBeInTheDocument();
  });

  it('mantem Central de Partida em modo compacto ao vivo em jogo comum e permite expandir', () => {
    const save = createInitialSave('club_flamengo', 20261111);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    fireEvent.click(screen.getByRole('button', { name: /^Jogar$/i }));
    expect(screen.getByTestId('pitch-canvas-2d')).toBeInTheDocument();

    const panel = screen.getByTestId('match-center-panel');
    expect(panel).toHaveAttribute('data-view-mode', 'compact');

    fireEvent.click(screen.getByTestId('match-center-mode-toggle'));
    expect(panel).toHaveAttribute('data-view-mode', 'detailed');
    expect(screen.getByRole('tablist', { name: 'Abas da Central de Partida' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fim' }));
    fireEvent.click(screen.getByRole('button', { name: /Concluir Partida & Voltar ao Painel/i }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
