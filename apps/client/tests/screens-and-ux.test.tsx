import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createSeededRng } from '@misterfc/engine';
import { calculatePlayerAbility, generateScoutReport, getNextClubFixture } from '@misterfc/world';
import { App } from '../src/App.js';
import { createInitialSave } from '../src/data/default-pack.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

afterEach(() => {
  cleanup();
});

describe('Interface Ajustada (8 Telas de Menu, Classificacao Separada e Fim de Temporada)', () => {
  it('renderiza 8 telas no menu incluindo Classificacao e Historico & Trofeus', () => {
    const save = createInitialSave('club_flamengo', 20260101);
    const nextFix = getNextClubFixture(save, 'club_flamengo')!;
    nextFix.neutralVenue = true;

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const desktopNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    const mobileNav = screen.getByRole('navigation', { name: 'Navegação mobile' });
    expect(within(desktopNav).getAllByRole('button')).toHaveLength(8);
    expect(within(mobileNav).getAllByRole('button')).toHaveLength(8);

    expect(within(desktopNav).getByRole('button', { name: /Classificação/i })).toBeInTheDocument();
    expect(within(desktopNav).getByRole('button', { name: /Histórico & Troféus/i })).toBeInTheDocument();

    // Sem caixa, folha salarial nem Avancar Semana no Painel
    expect(screen.queryByText(/Caixa Atual/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Folha/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Avançar Semana/i })).not.toBeInTheDocument();

    expect(screen.getByText(/Confiança da Torcida/i)).toBeInTheDocument();
    expect(screen.getByTestId('opponent-strength').textContent).toMatch(/Força \d+–\d+/);
    expect(screen.getByText(/Campo Neutro/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Jogar$/i })).toBeInTheDocument();
    expect(screen.getAllByAltText(/Escudo/i).length).toBeGreaterThanOrEqual(2);
    expect(document.body.textContent).not.toMatch(/[★☆]/);

    // Mensagens nao possui categoria Jogos dentro do main
    fireEvent.click(within(desktopNav).getByRole('button', { name: /Mensagens/i }));
    expect(screen.getAllByText(/Meta da Diretoria para 2026/i).length).toBeGreaterThanOrEqual(2);
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Jogos' })).not.toBeInTheDocument();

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

    const flaPros = save.database.players
      .filter((p) => p.clubId === 'club_flamengo' && !p.isYouth)
      .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a));
    const firstRow = screen.getByTestId(`squad-player-${flaPros[0]!.id}`);
    expect(screen.getByTestId(`squad-ability-${flaPros[0]!.id}`).textContent).toBe(
      `HAB ${calculatePlayerAbility(flaPros[0]!)}`,
    );

    fireEvent.click(firstRow);
    expect(screen.getByTestId('player-detail-modal')).toBeInTheDocument();
    expect(screen.getByTestId('player-modal-ability').textContent).toBe(
      `HAB ${calculatePlayerAbility(flaPros[0]!)}`,
    );
    expect(document.body.textContent).not.toMatch(/[★☆]/);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByTestId('player-detail-modal')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('auto-lineup-button'));
    fireEvent.click(screen.getByTestId('pitch-slot-slot_1'));
    fireEvent.click(screen.getByTestId('pitch-slot-slot_11'));
    expect(screen.getByTestId('pitch-slot-slot_1')).toHaveAttribute('data-improvised', 'true');
  });

  it('concluir partida nao gera mensagem de Fim de Jogo e bloqueia navegacao ao vivo', () => {
    const save = createInitialSave('club_flamengo', 20260103);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(screen.getByRole('button', { name: /^Jogar$/i }));

    expect(screen.getByTestId('pitch-canvas-2d')).toBeInTheDocument();
    for (const btn of within(nav).getAllByRole('button')) {
      expect(btn).toBeDisabled();
    }

    fireEvent.click(screen.getByRole('button', { name: 'Fim' }));
    fireEvent.click(screen.getByRole('button', { name: /Concluir Partida & Voltar ao Painel/i }));

    // Nenhuma mensagem de Fim de Jogo deve existir em Mensagens
    fireEvent.click(within(nav).getByRole('button', { name: /Mensagens/i }));
    expect(screen.queryByText(/Fim de Jogo:/i)).not.toBeInTheDocument();
  });

  it('Mercado abre modal com sliders e renovacao aceita nao cria mensagem de Contrato renovado', () => {
    const save = createInitialSave('club_flamengo', 20260104);
    const rivalPlayer = save.database.players.find(
      (p) => p.clubId !== 'club_flamengo' && !p.isYouth,
    )!;
    rivalPlayer.hiddenPotential = 99;
    const fla = save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    save.scoutReports.push(generateScoutReport(rivalPlayer, fla, 1, createSeededRng(42)));

    const ownMid = save.database.players.find(
      (p) => p.clubId === 'club_flamengo' && !p.isYouth && p.currentAbility >= 80,
    )!;
    ownMid.contract.monthsRemaining = 4;
    ownMid.contract.monthlyWage = 90_000;

    // Adiciona um jovem na base para validar intervalo numerico
    const youthClone = structuredClone(ownMid);
    youthClone.id = 'ply_youth_test_01';
    youthClone.name = 'Garoto da Base';
    youthClone.age = 17;
    youthClone.isYouth = true;
    save.database.players.push(youthClone);

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });

    fireEvent.click(within(nav).getByRole('button', { name: /Mercado & Olheiros/i }));
    fireEvent.click(screen.getByRole('button', { name: /Olheiros \(/i }));
    const reportEl = screen.getByTestId(`scout-report-${rivalPlayer.id}`);
    expect(reportEl.textContent).not.toContain('99');
    expect(reportEl.textContent).toMatch(/HAB \d+–\d+/);
    expect(document.body.textContent).not.toMatch(/[★☆]/);

    fireEvent.click(screen.getByRole('button', { name: /Mercado de Transferências/i }));
    const marketAbilityBadges = screen.getAllByTestId(/^market-ability-/);
    expect(marketAbilityBadges.length).toBeGreaterThanOrEqual(1);
    expect(marketAbilityBadges[0]!.textContent).toMatch(/\d+–\d+/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Negociar' })[0]!);
    const marketModal = screen.getByTestId('negotiation-modal');
    expect(within(marketModal).getAllByRole('slider').length).toBeGreaterThanOrEqual(2);
    fireEvent.click(within(marketModal).getByRole('button', { name: 'Cancelar' }));

    fireEvent.click(within(nav).getByRole('button', { name: /Clube & Base/i }));
    expect(screen.getByText('Finanças Mensais')).toBeInTheDocument();
    expect(screen.queryByText(/Metas & Torcida/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('infra-quality-estadio').textContent).toMatch(/\d+%/);
    expect(screen.getByTestId(`youth-ability-${youthClone.id}`).textContent).toMatch(/\d+–\d+/);

    // Aceita contraproposta de renovacao
    fireEvent.click(screen.getByTestId(`renew-btn-${ownMid.id}`));
    const renewModal = screen.getByTestId('negotiation-modal');
    fireEvent.click(within(renewModal).getByRole('button', { name: /Aceitar Contraproposta/i }));

    // Nenhuma mensagem de Contrato renovado deve aparecer em Mensagens
    fireEvent.click(within(nav).getByRole('button', { name: /Mensagens/i }));
    expect(screen.queryByText(/Contrato renovado:/i)).not.toBeInTheDocument();
  });

  it('separa Classificacao e Historico & Trofeus e exibe modal de campeoes ao Encerrar Temporada', () => {
    const save = createInitialSave('club_flamengo', 20260105);
    // Marca todos os jogos do Flamengo na temporada como ja disputados para simular fim de temporada
    for (const f of save.season.fixtures) {
      if (f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo') {
        f.played = true;
        f.homeGoals = 2;
        f.awayGoals = 1;
      }
    }

    const { container } = render(
      <App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />,
    );
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });

    // Tela separada Classificacao: Flamengo inicia na semana 1 pelo Campeonato Carioca e pode alternar campeonatos e pais
    fireEvent.click(within(nav).getByRole('button', { name: /Classificação/i }));
    const countrySelect = screen.getByLabelText('País da visualização');
    expect(countrySelect).toBeInTheDocument();
    expect(within(countrySelect).getAllByRole('option')).toHaveLength(12);
    expect(within(countrySelect).queryByRole('option', { name: /Dinamarca/i })).not.toBeInTheDocument();
    expect(within(countrySelect).queryByRole('option', { name: /Japao/i })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Campeonatos' })).toBeInTheDocument();
    expect(screen.getByTestId('competition-top-scorers')).toBeInTheDocument();
    expect(screen.getByTestId('round-results-panel')).toBeInTheDocument();

    expect(screen.getByTestId('comp-select-comp_carioca')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_paulistao')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_copa_nordeste')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_copa_brasil')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_libertadores')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_sul_americana')).toBeInTheDocument();

    // Copa do Brasil exibe confrontos da chave no calendario (Oitavas de Final)
    fireEvent.click(screen.getByTestId('comp-select-comp_copa_brasil'));
    expect(screen.getAllByText(/Oitavas de Final/i).length).toBeGreaterThanOrEqual(1);

    // Libertadores exibe tabelas dos grupos ao selecionar
    fireEvent.click(screen.getByTestId('comp-select-comp_libertadores'));
    expect(screen.getByText('Grupo A')).toBeInTheDocument();
    expect(screen.getByText('Grupo D')).toBeInTheDocument();

    // Brasil exibe Libertadores e Sul-Americana, mas nao Champions nem Europa League
    expect(screen.queryByTestId('comp-select-comp_champions_league')).not.toBeInTheDocument();
    expect(screen.queryByTestId('comp-select-comp_europa_league')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('comp-select-comp_brasileirao_a'));
    expect(container.querySelectorAll('[data-zone-color="blue"]')).toHaveLength(4);
    expect(container.querySelectorAll('[data-zone-color="red"]')).toHaveLength(4);

    // Trocar pais para Inglaterra exibe Premier League, FA Cup e Champions/Europa League (sem Libertadores)
    fireEvent.change(screen.getByLabelText('País da visualização'), {
      target: { value: 'country_eng' },
    });
    expect(screen.getByTestId('comp-select-comp_premier_league')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_fa_cup')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_champions_league')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_europa_league')).toBeInTheDocument();
    expect(screen.queryByTestId('comp-select-comp_libertadores')).not.toBeInTheDocument();

    // Trocar pais para Argentina exibe a liga argentina e continentais sul-americanos
    fireEvent.change(screen.getByLabelText('País da visualização'), {
      target: { value: 'country_arg' },
    });
    expect(screen.getByTestId('comp-select-comp_liga_argentina')).toBeInTheDocument();
    expect(screen.getByTestId('comp-select-comp_libertadores')).toBeInTheDocument();

    // Tela renomeada Historico & Trofeus (sem aba Classificacao dentro dela)
    fireEvent.click(within(nav).getByRole('button', { name: /Histórico & Troféus/i }));
    expect(screen.getByText(/Galeria de Troféus & Notas/i)).toBeInTheDocument();
    expect(screen.queryByTestId('round-results-panel')).not.toBeInTheDocument();

    // Volta ao Painel: botao deve ser Encerrar Temporada e abrir modal de titulos por pais
    fireEvent.click(within(nav).getByRole('button', { name: /Painel/i }));
    const closeSeasonBtn = screen.getByTestId('close-season-button');
    expect(closeSeasonBtn.textContent).toContain('Encerrar Temporada');
    fireEvent.click(closeSeasonBtn);

    const summaryModal = screen.getByTestId('season-summary-modal');
    expect(summaryModal).toBeInTheDocument();
    expect(within(summaryModal).getByLabelText('País do resumo da temporada')).toBeInTheDocument();
    expect(within(summaryModal).getByText(/Campeonatos Nacionais/i)).toBeInTheDocument();
    expect(within(summaryModal).getByText(/Campeonatos Internacionais Relacionados/i)).toBeInTheDocument();
    expect(within(summaryModal).getByText(/Campeonato Brasileiro Serie A/i)).toBeInTheDocument();
    expect(within(summaryModal).getByText(/Copa Libertadores da America/i)).toBeInTheDocument();
    expect(within(summaryModal).getByText(/Copa Sul-Americana/i)).toBeInTheDocument();
    expect(within(summaryModal).queryByText(/UEFA Champions League/i)).not.toBeInTheDocument();

    fireEvent.change(within(summaryModal).getByLabelText('País do resumo da temporada'), {
      target: { value: 'country_eng' },
    });
    expect(within(summaryModal).getByText(/Premier League/i)).toBeInTheDocument();
    expect(within(summaryModal).getByText(/UEFA Champions League/i)).toBeInTheDocument();
    expect(within(summaryModal).queryByText(/Copa Libertadores da America/i)).not.toBeInTheDocument();

    fireEvent.change(within(summaryModal).getByLabelText('País do resumo da temporada'), {
      target: { value: 'country_uru' },
    });
    expect(within(summaryModal).getByText(/Campeonato Uruguayo/i)).toBeInTheDocument();

    fireEvent.click(within(summaryModal).getByRole('button', { name: /Iniciar Nova Temporada/i }));
    expect(screen.queryByTestId('season-summary-modal')).not.toBeInTheDocument();
  }, 15000);
});
