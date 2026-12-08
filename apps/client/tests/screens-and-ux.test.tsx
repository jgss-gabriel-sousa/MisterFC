import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createSeededRng } from '@misterfc/engine';
import { generateScoutReport, getNextClubFixture } from '@misterfc/world';
import { App } from '../src/App.js';
import { createInitialSave } from '../src/data/default-pack.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

afterEach(() => {
  cleanup();
});

describe('Interface Ajustada (7 Telas de Menu, Escudos, Modais e Fluxos)', () => {
  it('renderiza 7 telas no menu, Painel sem caixa/folha e com estadio/confianca/forma', () => {
    const save = createInitialSave('club_flamengo', 20260101);
    const nextFix = getNextClubFixture(save, 'club_flamengo')!;
    nextFix.neutralVenue = true;

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const desktopNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    const mobileNav = screen.getByRole('navigation', { name: 'Navegação mobile' });
    expect(within(desktopNav).getAllByRole('button')).toHaveLength(7);
    expect(within(mobileNav).getAllByRole('button')).toHaveLength(7);

    // Sem caixa, folha salarial nem Avancar Semana no Painel
    expect(screen.queryByText(/Caixa Atual/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Folha/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Avançar Semana/i })).not.toBeInTheDocument();

    expect(screen.getByText(/Confiança da Torcida/i)).toBeInTheDocument();
    expect(screen.getByText(/Campo Neutro/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Jogar$/i })).toBeInTheDocument();

    // Escudos carregados via img (sidebar, header e card do adversario)
    expect(screen.getAllByAltText(/Escudo/i).length).toBeGreaterThanOrEqual(2);

    // Navega para Mensagens e Resultados & Estatisticas
    fireEvent.click(within(desktopNav).getByRole('button', { name: /Mensagens/i }));
    expect(screen.getAllByText(/Meta da Diretoria para 2026/i).length).toBeGreaterThanOrEqual(2);

    fireEvent.click(within(desktopNav).getByRole('button', { name: /Resultados & Estatísticas/i }));
    expect(screen.getByText(/Jogos Disputados/i)).toBeInTheDocument();
  });

  it('Elenco & Tatica: ordena melhores->piores, abre modal de jogador, escalacao ideal e Comandos Taticos', () => {
    const save = createInitialSave('club_flamengo', 20260102);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Elenco & Tática/i }));

    expect(screen.getByText(/Comandos Táticos/i)).toBeInTheDocument();
    expect(screen.getByTestId('auto-lineup-button')).toBeInTheDocument();

    // Lista deve vir ordenada do melhor para o pior
    const flaPros = save.database.players
      .filter((p) => p.clubId === 'club_flamengo' && !p.isYouth)
      .sort((a, b) => b.currentAbility - a.currentAbility);
    const firstRow = screen.getByTestId(`squad-player-${flaPros[0]!.id}`);
    expect(firstRow).toBeInTheDocument();

    // Clique no jogador abre modal de detalhes
    fireEvent.click(firstRow);
    expect(screen.getByTestId('player-detail-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByTestId('player-detail-modal')).not.toBeInTheDocument();

    // Escalação Ideal e troca no campinho gerando destaque amarelo de improvisacao
    fireEvent.click(screen.getByTestId('auto-lineup-button'));
    fireEvent.click(screen.getByTestId('pitch-slot-slot_1'));
    fireEvent.click(screen.getByTestId('pitch-slot-slot_11'));
    expect(screen.getByTestId('pitch-slot-slot_1')).toHaveAttribute('data-improvised', 'true');
  });

  it('ao clicar em Jogar bloqueia navegacao e permite painel de 3 cliques no Dia de Jogo', () => {
    const save = createInitialSave('club_flamengo', 20260103);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(screen.getByRole('button', { name: /^Jogar$/i }));

    expect(screen.getByTestId('pitch-canvas-2d')).toBeInTheDocument();
    expect(screen.getByText(/Partida ao Vivo/i)).toBeInTheDocument();

    // Todas as opcoes do menu ficam bloqueadas durante a partida
    for (const btn of within(nav).getAllByRole('button')) {
      expect(btn).toBeDisabled();
    }

    fireEvent.click(screen.getByTestId('quick-sub-open'));
    expect(screen.getByTestId('quick-sub-panel')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Postura Tática'), {
      target: { value: 'tudoOuNada' },
    });
    fireEvent.click(screen.getByTestId('quick-sub-confirm'));
    expect(screen.queryByTestId('quick-sub-panel')).not.toBeInTheDocument();
  });

  it('Mercado abre modal estilizado com sliders e Clube & Base tem DRE, Infra 0-100% e contraproposta de renovacao', () => {
    const save = createInitialSave('club_flamengo', 20260104);
    const rivalPlayer = save.database.players.find(
      (p) => p.clubId !== 'club_flamengo' && !p.isYouth,
    )!;
    rivalPlayer.hiddenPotential = 99;
    const fla = save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    save.scoutReports.push(generateScoutReport(rivalPlayer, fla, 1, createSeededRng(42)));

    // Prepara atleta do Flamengo com contrato curto e pedido salarial maior que +5% para disparar contraproposta
    const ownMid = save.database.players.find(
      (p) => p.clubId === 'club_flamengo' && !p.isYouth && p.currentAbility >= 80,
    )!;
    ownMid.contract.monthsRemaining = 4;
    ownMid.contract.monthlyWage = 90_000;

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });

    // Mercado & Olheiros
    fireEvent.click(within(nav).getByRole('button', { name: /Mercado & Olheiros/i }));
    fireEvent.click(screen.getByRole('button', { name: /Olheiros \(/i }));
    expect(screen.getByTestId(`scout-report-${rivalPlayer.id}`).textContent).not.toContain('99');

    fireEvent.click(screen.getByRole('button', { name: /Mercado de Transferências/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Negociar' })[0]!);
    const marketModal = screen.getByTestId('negotiation-modal');
    expect(marketModal).toBeInTheDocument();
    expect(within(marketModal).getAllByRole('slider').length).toBeGreaterThanOrEqual(2);
    fireEvent.click(within(marketModal).getByRole('button', { name: 'Cancelar' }));

    // Clube & Base
    fireEvent.click(within(nav).getByRole('button', { name: /Clube & Base/i }));
    expect(screen.getByText('Finanças Mensais')).toBeInTheDocument();
    expect(screen.queryByText(/Metas & Torcida/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('infra-quality-estadio').textContent).toMatch(/\d+%/);

    const sliderEstadio = screen.getByTestId('slider-infra-estadio') as HTMLInputElement;
    fireEvent.change(sliderEstadio, { target: { value: '350000' } });
    expect(sliderEstadio.value).toBe('350000');

    // Contraproposta na renovacao abre modal de negociacao
    fireEvent.click(screen.getByTestId(`renew-btn-${ownMid.id}`));
    const renewModal = screen.getByTestId('negotiation-modal');
    expect(within(renewModal).getByText(/Contraproposta Final \(Rodada 2\/2\)/i)).toBeInTheDocument();
    fireEvent.click(within(renewModal).getByRole('button', { name: /Aceitar Contraproposta/i }));
  });

  it('Mundo & Historico pre-seleciona competicao do proximo jogo e exibe artilharia + rodadas', () => {
    const save = createInitialSave('club_flamengo', 20260105);
    const { container } = render(
      <App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />,
    );

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Mundo & Histórico/i }));

    expect(screen.getByRole('button', { name: 'Classificação' })).toBeInTheDocument();
    expect(screen.getByLabelText('País da visualização')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Campeonatos' })).toBeInTheDocument();
    expect(screen.getByTestId('competition-top-scorers')).toBeInTheDocument();
    expect(screen.getByTestId('round-results-panel')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-zone-color="blue"]')).toHaveLength(4);
    expect(container.querySelectorAll('[data-zone-color="red"]')).toHaveLength(4);
  });
});
