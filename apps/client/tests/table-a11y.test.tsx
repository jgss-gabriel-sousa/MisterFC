import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/App.js';
import { createInitialSave } from '../src/data/default-pack.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

afterEach(() => {
  cleanup();
});

describe('Acessibilidade e navegação por teclado em tabelas ordenáveis', () => {
  it('Mercado: suporta scope="col", aria-sort e navegação por setas/Home/End no cabeçalho', () => {
    const save = createInitialSave('club_flamengo', 20260501);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Mercado & Olheiros/i }));

    const nameBtn = screen.getByTestId('sort-col-name');
    const clubBtn = screen.getByTestId('sort-col-club');
    const valueBtn = screen.getByTestId('sort-col-marketValue');

    const headers = screen.getAllByRole('columnheader');
    for (const th of headers) {
      expect(th).toHaveAttribute('scope', 'col');
    }
    expect(valueBtn.closest('th')).toHaveAttribute('aria-sort', 'descending');

    nameBtn.focus();
    expect(document.activeElement).toBe(nameBtn);

    fireEvent.keyDown(nameBtn, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(clubBtn);

    fireEvent.keyDown(clubBtn, { key: 'End' });
    expect(document.activeElement).toBe(valueBtn);

    fireEvent.keyDown(valueBtn, { key: 'Home' });
    expect(document.activeElement).toBe(nameBtn);

    fireEvent.keyDown(nameBtn, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(valueBtn);
  });

  it('Classificação: permite ordenar colunas com aria-sort e navegar pelo teclado', () => {
    const save = createInitialSave('club_flamengo', 20260502);
    // Simula alguns resultados na liga para diferenciar pontos
    const leagueFixtures = save.season.fixtures.filter(
      (f) => f.competitionId === 'comp_brasileirao_a',
    );
    if (leagueFixtures[0]) {
      leagueFixtures[0].played = true;
      leagueFixtures[0].homeGoals = 3;
      leagueFixtures[0].awayGoals = 0;
    }

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Classificação/i }));

    fireEvent.change(screen.getByTestId('competition-select'), {
      target: { value: 'comp_brasileirao_a' },
    });

    const posBtn = screen.getByTestId('standings-sort-position');
    const clubBtn = screen.getByTestId('standings-sort-clubName');
    const ptsBtn = screen.getByTestId('standings-sort-points');

    expect(posBtn.closest('th')).toHaveAttribute('scope', 'col');
    expect(posBtn.closest('th')).toHaveAttribute('aria-sort', 'ascending');

    posBtn.focus();
    fireEvent.keyDown(posBtn, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(clubBtn);

    fireEvent.click(ptsBtn);
    expect(ptsBtn.closest('th')).toHaveAttribute('aria-sort', 'descending');
    fireEvent.click(ptsBtn);
    expect(ptsBtn.closest('th')).toHaveAttribute('aria-sort', 'ascending');
  });
});
