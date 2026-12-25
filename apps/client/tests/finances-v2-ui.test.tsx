import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { postFinanceTransaction } from '@misterfc/world';
import { App } from '../src/App.js';
import { createInitialSave } from '../src/data/default-pack.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

afterEach(() => {
  cleanup();
});

describe('Fase 9 UI — DRE Real, Estádio, Patrocínios e Gestor Delegado', () => {
  it('exibe DRE real em 3 colunas com drill-down e bloqueia pilar estadio quando nao e proprio', () => {
    const save = createInitialSave('club_flamengo', 20260910);
    postFinanceTransaction(save, 'club_flamengo', 'bilheteria', 1_850_000, {
      description: 'Renda Clássico FLA x FLU',
    });

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Finanças/i }));

    const dre = screen.getByTestId('monthly-dre');
    expect(within(dre).getByText(/Mês Atual/i)).toBeInTheDocument();
    expect(within(dre).getByText(/Mês Anterior/i)).toBeInTheDocument();
    expect(within(dre).getByText(/Temporada/i)).toBeInTheDocument();

    // Drill-down até o lançamento bruto
    fireEvent.click(screen.getByTestId('dre-cat-bilheteria'));
    const drilldown = screen.getByTestId('dre-drilldown');
    expect(within(drilldown).getByText(/Renda Clássico FLA x FLU/i)).toBeInTheDocument();

    // Flamengo joga no Maracanã (público): slider de estádio fica bloqueado
    expect(screen.getByTestId('slider-infra-estadio')).toBeDisabled();
    expect(screen.getByTestId('infra-card-estadio').textContent).toMatch(/Bloqueado/i);
  });

  it('exibe aba Estádio com miniatura SVG e aplica regras de posse para próprio, público e alugado', () => {
    // 1) Palmeiras: próprio (libera expansão)
    const palSave = createInitialSave('club_palmeiras', 20260911);
    render(<App initialSave={palSave} storageAdapter={new MemoryStorageAdapter()} />);
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole(
        'button',
        { name: /^Clube\s*7$/i },
      ),
    );
    fireEvent.click(screen.getByTestId('club-tab-stadium'));
    expect(screen.getByTestId('club-stadium-tab-panel')).toBeInTheDocument();
    expect(screen.getByTestId('stadium-miniature')).toBeInTheDocument();
    expect(screen.getByTestId('stadium-work-expansaoCapacidade')).not.toBeDisabled();
    cleanup();

    // 2) Flamengo: público com concessão longa (bloqueia expansão estrutural, libera modernização)
    const flaSave = createInitialSave('club_flamengo', 20260912);
    render(<App initialSave={flaSave} storageAdapter={new MemoryStorageAdapter()} />);
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole(
        'button',
        { name: /^Clube\s*7$/i },
      ),
    );
    fireEvent.click(screen.getByTestId('club-tab-stadium'));
    expect(screen.getByTestId('stadium-work-expansaoCapacidade')).toBeDisabled();
    expect(screen.getByTestId('stadium-work-modernizacao')).not.toBeDisabled();
    cleanup();

    // 3) Grêmio: alugado (exibe botão de compra do estádio)
    const greSave = createInitialSave('club_gremio', 20260913);
    render(<App initialSave={greSave} storageAdapter={new MemoryStorageAdapter()} />);
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole(
        'button',
        { name: /^Clube\s*7$/i },
      ),
    );
    fireEvent.click(screen.getByTestId('club-tab-stadium'));
    expect(screen.getByTestId('buy-stadium-btn')).toBeInTheDocument();
  });

  it('negocia patrocínio de camisa com prévia visual e delega gestão com Retomar controle', () => {
    const save = createInitialSave('club_palmeiras', 20260914);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Finanças/i }));

    // Aba Patrocínios
    fireEvent.click(screen.getByTestId('finances-tab-sponsorships'));
    expect(screen.getByTestId('jersey-preview')).toBeInTheDocument();
    const mangaOffer = screen.getByTestId('sponsorship-offer-manga');
    fireEvent.click(within(mangaOffer).getByRole('button', { name: 'Aceitar' }));
    expect(screen.queryByTestId('sponsorship-offer-manga')).not.toBeInTheDocument();

    // Aba Gestor Delegado: contrata diretor, ativa delegação e verifica somente leitura + Retomar controle
    fireEvent.click(screen.getByTestId('finances-tab-director'));
    const firstDirectorId = save.directors[0]!.id;
    fireEvent.click(screen.getByTestId(`hire-director-${firstDirectorId}`));
    fireEvent.click(screen.getByTestId('toggle-delegation-financas'));
    fireEvent.click(screen.getByTestId('toggle-delegation-patrocinios'));

    // Volta à DRE: botão Retomar controle visível e slider bloqueado
    fireEvent.click(screen.getByTestId('finances-tab-dre'));
    expect(screen.getByTestId('slider-infra-base')).toBeDisabled();
    fireEvent.click(screen.getByTestId('resume-control-financas'));
    expect(screen.getByTestId('slider-infra-base')).not.toBeDisabled();
  });
});
