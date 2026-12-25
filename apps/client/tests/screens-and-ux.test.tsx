import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSeededRng } from '@misterfc/engine';
import {
  calculatePlayerAbility,
  generateScoutReport,
  getClubStadium,
  getNextClubFixture,
  postFinanceTransaction,
} from '@misterfc/world';
import { App } from '../src/App.js';
import { TOAST_AUTO_DISMISS_MS } from '../src/components/AppShell.js';
import { createInitialSave } from '../src/data/default-pack.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';
import { getMatchupDifficultyMeta } from '../src/screens/HubScreen.js';
import { INTERNATIONAL_OPTION_ID } from '../src/screens/StandingsScreen.js';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('Interface Ajustada (9 Telas de Menu, Finanças, Base, Clube e Últimos Jogos no Painel)', () => {
  it('renderiza 9 telas no menu sem Resultados & Estatísticas e migra Últimos Jogos para o Painel', () => {
    const save = createInitialSave('club_flamengo', 20260101);
    // Marca uma partida disputada para validar o resumo e a listagem em Últimos Jogos no Painel
    const firstFix = save.season.fixtures.find(
      (f) => f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo',
    )!;
    firstFix.played = true;
    firstFix.homeGoals = 2;
    firstFix.awayGoals = 0;

    const nextFix = getNextClubFixture(save, 'club_flamengo')!;
    nextFix.neutralVenue = true;

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const desktopNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    const mobileNav = screen.getByRole('navigation', { name: 'Navegação mobile' });
    expect(within(desktopNav).getAllByRole('button')).toHaveLength(9);
    expect(within(mobileNav).getAllByRole('button')).toHaveLength(9);

    for (const label of [
      /Painel/i,
      /Mensagens/i,
      /Elenco & Tática/i,
      /Mercado & Olheiros/i,
      /Finanças/i,
      /Categorias de Base/i,
      /^Clube\s*7$/i,
      /Classificação/i,
      /Histórico & Troféus/i,
    ]) {
      expect(within(desktopNav).getByRole('button', { name: label })).toBeInTheDocument();
    }

    expect(within(desktopNav).queryByRole('button', { name: /Resultados & Estatísticas/i })).not.toBeInTheDocument();
    expect(within(desktopNav).queryByRole('button', { name: /Clube & Base/i })).not.toBeInTheDocument();

    // Sem caixa, folha salarial, Avancar Semana nem Desempenho Individual no Painel
    expect(screen.queryByText(/Caixa Atual/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Folha/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Avançar Semana/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Desempenho Individual/i)).not.toBeInTheDocument();

    // Últimos Jogos migrados para o Painel com resumo da temporada
    const recentSection = screen.getByTestId('hub-recent-matches');
    expect(within(recentSection).getByText(/Últimos Jogos \(1\)/i)).toBeInTheDocument();
    const summaryStrip = screen.getByTestId('hub-season-summary');
    expect(within(summaryStrip).getByText(/Partidas/i)).toBeInTheDocument();
    expect(within(summaryStrip).getByText(/Campanha \(V-E-D\)/i)).toBeInTheDocument();
    expect(within(summaryStrip).getByText(/Gols Pró/i)).toBeInTheDocument();
    expect(within(summaryStrip).getByText(/Gols Contra/i)).toBeInTheDocument();
    expect(within(summaryStrip).getByText(/Aproveitamento/i)).toBeInTheDocument();
    expect(within(recentSection).getByText(/2 × 0/)).toBeInTheDocument();
    expect(within(recentSection).getByText(firstFix.homeClubId === 'club_flamengo' ? 'V' : 'D')).toBeInTheDocument();

    expect(screen.getByText(/Confiança da Torcida/i)).toBeInTheDocument();
    const opponentStrengthEl = screen.getByTestId('opponent-strength');
    expect(opponentStrengthEl.textContent).toMatch(
      /^Confronto (Muito Favorável|Favorável|Parelho|Difícil|Muito Difícil)$/,
    );
    expect(opponentStrengthEl.textContent).not.toMatch(/Força \d+/);
    expect(screen.getByText(/Campo Neutro/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Jogar$/i })).toBeInTheDocument();
    expect(screen.getAllByAltText(/Escudo/i).length).toBeGreaterThanOrEqual(2);
    expect(document.body.textContent).not.toMatch(/[★☆]/);

    // Mensagens nao possui categoria Jogos dentro do main
    fireEvent.click(within(desktopNav).getByRole('button', { name: /Mensagens/i }));
    expect(screen.getAllByText(/Meta da Diretoria para 2026/i).length).toBeGreaterThanOrEqual(2);
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Jogos' })).not.toBeInTheDocument();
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
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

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
    const modalitySelect = within(marketModal).getByLabelText('Modalidade da Proposta');
    expect(within(modalitySelect).queryByRole('option', { name: /Pagar Multa/i })).not.toBeInTheDocument();
    expect(within(modalitySelect).getByRole('option', { name: 'Empréstimo' })).toBeInTheDocument();
    expect(within(modalitySelect).queryByRole('option', { name: /Opção de Compra/i })).not.toBeInTheDocument();
    expect(within(marketModal).getByTestId('release-clause-info')).toHaveTextContent(/Multa Rescisória:/i);
    expect(within(marketModal).getByTestId('pay-release-clause-btn')).toBeInTheDocument();

    // Empréstimo: deixa claro que o valor é taxa à vista e oculta % de Revenda Futura
    fireEvent.change(modalitySelect, { target: { value: 'loanWithOption' } });
    expect(within(marketModal).getByText('Taxa de Empréstimo (à vista ao clube de origem)')).toBeInTheDocument();
    expect(
      within(marketModal).getByText(/Valor pago à vista ao clube de origem pelo empréstimo/i),
    ).toBeInTheDocument();
    expect(within(marketModal).queryByLabelText('% Revenda Futura')).not.toBeInTheDocument();

    // Compra Direta restaura rótulo e % de Revenda Futura
    fireEvent.change(modalitySelect, { target: { value: 'direct' } });
    expect(within(marketModal).getByText('Valor da Oferta')).toBeInTheDocument();
    expect(within(marketModal).getByLabelText('% Revenda Futura')).toBeInTheDocument();

    fireEvent.click(within(marketModal).getByRole('button', { name: 'Cancelar' }));

    // Volta ao Painel e verifica se alerta de contrato navega para Finanças
    fireEvent.click(within(nav).getByRole('button', { name: /Painel/i }));
    const renewAlertBtn = screen.getByRole('button', { name: 'Renovar' });
    fireEvent.click(renewAlertBtn);
    expect(screen.getByText('Finanças Mensais')).toBeInTheDocument();
    expect(screen.getByText(/Renovação de Contratos/i)).toBeInTheDocument();
    expect(screen.getByTestId('infra-quality-estadio').textContent).toMatch(/\d+%/);
    expect(screen.queryByTestId(`youth-ability-${youthClone.id}`)).not.toBeInTheDocument();
    expect(screen.queryByText(/Treino Mensal & Sub-21/i)).not.toBeInTheDocument();

    // Aceita contraproposta de renovacao em Finanças
    fireEvent.click(screen.getByTestId(`renew-btn-${ownMid.id}`));
    const renewModal = screen.getByTestId('negotiation-modal');
    fireEvent.click(within(renewModal).getByRole('button', { name: /Aceitar Contraproposta/i }));

    // Categorias de Base: exibe faixa numerica, modal sem valor exato/potencial oculto, treino e promocao
    fireEvent.click(within(nav).getByRole('button', { name: /Categorias de Base/i }));
    expect(screen.getByText(/Elenco das Categorias de Base/i)).toBeInTheDocument();
    expect(screen.getByText(/Treino Mensal & Sub-21/i)).toBeInTheDocument();
    expect(screen.getByTestId(`youth-ability-${youthClone.id}`).textContent).toMatch(/\d+–\d+/);
    expect(document.body.textContent).not.toMatch(/[★☆]/);

    fireEvent.click(screen.getByTestId(`youth-ability-${youthClone.id}`));
    const youthModal = screen.getByTestId('player-detail-modal');
    expect(within(youthModal).getByTestId('player-modal-ability').textContent).toMatch(/HAB \d+–\d+/);
    expect(youthModal.textContent).not.toContain('99');
    fireEvent.click(within(youthModal).getByRole('button', { name: 'Fechar' }));

    fireEvent.click(screen.getByTestId(`promote-youth-${youthClone.id}`));
    expect(screen.queryByTestId(`youth-ability-${youthClone.id}`)).not.toBeInTheDocument();

    // Clube: exibe apenas dados do clube e estádio
    fireEvent.click(within(nav).getByRole('button', { name: /^Clube\s*7$/i }));
    expect(screen.getByTestId('club-info-section')).toBeInTheDocument();
    const stadiumSection = screen.getByTestId('club-stadium-section');
    expect(stadiumSection).toBeInTheDocument();
    const flaStadium = getClubStadium(save.database, fla);
    expect(within(stadiumSection).getByText(flaStadium.name)).toBeInTheDocument();
    expect(within(stadiumSection).getByText(flaStadium.capacity.toLocaleString('pt-BR'))).toBeInTheDocument();
    expect(within(stadiumSection).getByText(/Condição do Gramado/i)).toBeInTheDocument();
    expect(screen.queryByText('Finanças Mensais')).not.toBeInTheDocument();
    expect(screen.queryByTestId('slider-infra-estadio')).not.toBeInTheDocument();
    expect(screen.queryByText(/Renovação de Contratos/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Elenco das Categorias de Base/i)).not.toBeInTheDocument();

    // Nenhuma mensagem de Contrato renovado deve aparecer em Mensagens e link de contrato aponta para Finanças
    fireEvent.click(within(nav).getByRole('button', { name: /Mensagens/i }));
    expect(screen.queryByText(/Contrato renovado:/i)).not.toBeInTheDocument();
    const contractMsg = screen.queryByRole('button', { name: /contrato\(s\) exigem atenção/i });
    if (contractMsg) {
      fireEvent.click(contractMsg);
      fireEvent.click(screen.getByRole('button', { name: /Abrir Contratos/i }));
      expect(screen.getByText('Finanças Mensais')).toBeInTheDocument();
    }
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

    // Tela separada Classificacao: dois selects encadeados (Pais/Internacional + Campeonato)
    fireEvent.click(within(nav).getByRole('button', { name: /Classificação/i }));
    const countrySelect = screen.getByLabelText('País da visualização');
    expect(countrySelect).toBeInTheDocument();
    expect(within(countrySelect).getAllByRole('option')).toHaveLength(13);
    expect(within(countrySelect).getByRole('option', { name: 'Internacional' })).toBeInTheDocument();
    expect(within(countrySelect).queryByRole('option', { name: /Dinamarca/i })).not.toBeInTheDocument();
    expect(within(countrySelect).queryByRole('option', { name: /Japao/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Campeonatos' })).not.toBeInTheDocument();
    expect(screen.getByTestId('competition-top-scorers')).toBeInTheDocument();
    expect(screen.getByTestId('round-results-panel')).toBeInTheDocument();

    const compSelect = screen.getByTestId('competition-select');
    expect(within(compSelect).getByRole('option', { name: /Campeonato Carioca/i })).toBeInTheDocument();
    expect(within(compSelect).getByRole('option', { name: /Campeonato Paulista/i })).toBeInTheDocument();
    expect(within(compSelect).getByRole('option', { name: /Copa do Nordeste/i })).toBeInTheDocument();
    expect(within(compSelect).getByRole('option', { name: /Copa do Brasil/i })).toBeInTheDocument();
    // Continentais ficam apenas na opcao "Internacional"
    expect(within(compSelect).queryByRole('option', { name: /Libertadores/i })).not.toBeInTheDocument();
    expect(within(compSelect).queryByRole('option', { name: /Champions League/i })).not.toBeInTheDocument();

    // Copa do Brasil exibe confrontos da chave no calendario (Oitavas de Final)
    fireEvent.change(compSelect, { target: { value: 'comp_copa_brasil' } });
    expect(screen.getAllByText(/Oitavas de Final/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.change(compSelect, { target: { value: 'comp_brasileirao_a' } });
    expect(container.querySelectorAll('[data-zone-color="blue"]')).toHaveLength(4);
    expect(container.querySelectorAll('[data-zone-color="red"]')).toHaveLength(4);

    // Selecionar "Internacional" exibe Libertadores, Sul-Americana, Champions League e Europa League
    fireEvent.change(countrySelect, { target: { value: INTERNATIONAL_OPTION_ID } });
    expect(within(compSelect).getByRole('option', { name: /Libertadores/i })).toBeInTheDocument();
    expect(within(compSelect).getByRole('option', { name: /Sul-Americana/i })).toBeInTheDocument();
    expect(within(compSelect).getByRole('option', { name: /Champions League/i })).toBeInTheDocument();
    expect(within(compSelect).getByRole('option', { name: /Europa League/i })).toBeInTheDocument();
    expect(within(compSelect).queryByRole('option', { name: /Campeonato Brasileiro/i })).not.toBeInTheDocument();

    // Libertadores exibe tabelas dos grupos ao selecionar
    fireEvent.change(compSelect, { target: { value: 'comp_libertadores' } });
    expect(screen.getByText('Grupo A')).toBeInTheDocument();
    expect(screen.getByText('Grupo D')).toBeInTheDocument();

    // Trocar pais para Inglaterra exibe Premier League e FA Cup (sem continentais)
    fireEvent.change(countrySelect, {
      target: { value: 'country_eng' },
    });
    expect(within(compSelect).getByRole('option', { name: /Premier League/i })).toBeInTheDocument();
    expect(within(compSelect).getByRole('option', { name: /FA Cup/i })).toBeInTheDocument();
    expect(within(compSelect).queryByRole('option', { name: /Champions League/i })).not.toBeInTheDocument();
    expect(within(compSelect).queryByRole('option', { name: /Libertadores/i })).not.toBeInTheDocument();

    // Trocar pais para Argentina exibe a liga argentina
    fireEvent.change(countrySelect, {
      target: { value: 'country_arg' },
    });
    expect(within(compSelect).getByRole('option', { name: /Liga Profesional Argentina/i })).toBeInTheDocument();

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

  it('Posição & Meta e Alertas Críticos acompanham o campeonato da próxima partida', () => {
    // 1) Campeonato estadual (Carioca) como próximo jogo
    const saveState = createInitialSave('club_flamengo', 20260110);
    const cariocaComp = saveState.database.competitions.find((c) => c.id === 'comp_carioca')!;
    const firstCarioca = saveState.season.fixtures.find(
      (f) =>
        f.competitionId === 'comp_carioca' &&
        (f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo'),
    )!;
    // Garante que o Flamengo está fora da meta no Carioca (derrota na estreia)
    saveState.season.fixtures = [
      ...saveState.season.fixtures.filter((f) => f.competitionId !== 'comp_carioca'),
      ...saveState.season.fixtures.filter((f) => f.competitionId === 'comp_carioca'),
    ];
    for (const f of saveState.season.fixtures) {
      if (f.competitionId !== 'comp_carioca' && f.week <= firstCarioca.week) {
        f.played = true;
        f.homeGoals = 1;
        f.awayGoals = 0;
      }
    }
    firstCarioca.played = true;
    firstCarioca.homeGoals = firstCarioca.homeClubId === 'club_flamengo' ? 0 : 4;
    firstCarioca.awayGoals = firstCarioca.awayClubId === 'club_flamengo' ? 0 : 4;
    // Marca demais jogos da rodada 1 do Carioca para empurrar o Flamengo para baixo
    for (const f of saveState.season.fixtures) {
      if (f.competitionId === 'comp_carioca' && f.round === firstCarioca.round && f.id !== firstCarioca.id) {
        f.played = true;
        f.homeGoals = 2;
        f.awayGoals = 0;
      }
    }

    render(<App initialSave={saveState} storageAdapter={new MemoryStorageAdapter()} />);
    const posGoal = screen.getByTestId('hub-position-goal');
    expect(posGoal.textContent).toContain(cariocaComp.shortName);
    expect(screen.getByText(new RegExp(`Abaixo da meta em ${cariocaComp.shortName}`, 'i'))).toBeInTheDocument();

    cleanup();

    // 2) Copa do Brasil (mata-mata) como próximo jogo
    const saveCup = createInitialSave('club_flamengo', 20260111);
    const cupComp = saveCup.database.competitions.find((c) => c.id === 'comp_copa_brasil')!;
    // Marca todos os jogos antes da próxima partida de Copa do Brasil como disputados
    const firstCupFix = saveCup.season.fixtures
      .filter(
        (f) =>
          f.competitionId === 'comp_copa_brasil' &&
          (f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo'),
      )
      .sort((a, b) => a.week - b.week)[0];
    expect(firstCupFix).toBeDefined();
    saveCup.season.currentWeek = firstCupFix!.week;
    for (const f of saveCup.season.fixtures) {
      if (
        (f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo') &&
        f.week < firstCupFix!.week
      ) {
        f.played = true;
        f.homeGoals = 1;
        f.awayGoals = 0;
      }
      if (
        (f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo') &&
        f.week === firstCupFix!.week &&
        f.id !== firstCupFix!.id
      ) {
        f.played = true;
        f.homeGoals = 1;
        f.awayGoals = 0;
      }
    }

    render(<App initialSave={saveCup} storageAdapter={new MemoryStorageAdapter()} />);
    expect(screen.getByTestId('hub-position-goal').textContent).toContain(cupComp.shortName);
    expect(screen.getByTestId('hub-position-goal').textContent).toMatch(/Meta: (Avançar|Título)/i);
    expect(screen.getByText(new RegExp(`(Duelo Eliminatório|Decisão de Título).*${cupComp.shortName}`, 'i'))).toBeInTheDocument();
  });

  it('Histórico & Troféus exibe o clube atual dos jogadores em Melhores Notas Médias', () => {
    const save = createInitialSave('club_flamengo', 20260112);
    const player = save.database.players.find((p) => p.clubId === 'club_flamengo' && !p.isYouth)!;
    const palmeiras = save.database.clubs.find((c) => c.id === 'club_palmeiras')!;
    // Simula jogador que registrou notas pelo Flamengo mas hoje joga no Palmeiras
    player.clubId = palmeiras.id;
    save.playerSeasonStats[player.id] = {
      playerId: player.id,
      clubId: 'club_flamengo',
      naturalPosition: player.position,
      matchesInNaturalPos: 10,
      goals: 4,
      assists: 2,
      ratingSum: 82,
      ratingCount: 10,
      competitionGoals: {},
    };

    const freeAgent = save.database.players.find(
      (p) => p.id !== player.id && p.clubId === 'club_palmeiras' && !p.isYouth,
    )!;
    freeAgent.clubId = null;
    save.playerSeasonStats[freeAgent.id] = {
      playerId: freeAgent.id,
      clubId: 'club_palmeiras',
      naturalPosition: freeAgent.position,
      matchesInNaturalPos: 5,
      goals: 1,
      assists: 0,
      ratingSum: 39,
      ratingCount: 5,
      competitionGoals: {},
    };

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Histórico & Troféus/i }));

    expect(
      screen.getByText(/Melhores Notas Médias \(Bola de Ouro & Prata · 0\.0–10\.0\)/i),
    ).toBeInTheDocument();

    const row = screen.getByTestId(`top-rating-row-${player.id}`);
    expect(within(row).getByText(palmeiras.name)).toBeInTheDocument();
    expect(row.textContent).not.toContain('club_flamengo');
    expect(row.textContent).not.toContain('club_palmeiras');

    const freeRow = screen.getByTestId(`top-rating-row-${freeAgent.id}`);
    expect(within(freeRow).getByText('Sem clube')).toBeInTheDocument();
  });

  it('Mercado de Transferências permite ordenar todas as colunas em ordem crescente e decrescente', () => {
    const save = createInitialSave('club_flamengo', 20260113);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Mercado & Olheiros/i }));

    const allCols = ['name', 'club', 'position', 'age', 'ability', 'contract', 'marketValue'] as const;
    for (const col of allCols) {
      const btn = screen.getByTestId(`sort-col-${col}`);
      const th = btn.closest('th')!;
      fireEvent.click(btn);
      const firstDir = th.getAttribute('aria-sort');
      expect(['ascending', 'descending']).toContain(firstDir);
      fireEvent.click(btn);
      const secondDir = th.getAttribute('aria-sort');
      expect(secondDir).toBe(firstDir === 'ascending' ? 'descending' : 'ascending');
    }

    // Verifica ordenacao real por Idade (crescente -> decrescente)
    const ageBtn = screen.getByTestId('sort-col-age');
    // Depois do loop acima, age foi clicado 2 vezes (asc -> desc); mais 1 clique volta para asc
    fireEvent.click(ageBtn);
    expect(ageBtn.closest('th')).toHaveAttribute('aria-sort', 'ascending');
    const ascAges = screen
      .getAllByTestId(/^market-row-/)
      .slice(0, 5)
      .map((row) => Number(row.querySelectorAll('td')[3]?.textContent));
    for (let i = 1; i < ascAges.length; i++) {
      expect(ascAges[i]!).toBeGreaterThanOrEqual(ascAges[i - 1]!);
    }

    fireEvent.click(ageBtn);
    expect(ageBtn.closest('th')).toHaveAttribute('aria-sort', 'descending');
    const descAges = screen
      .getAllByTestId(/^market-row-/)
      .slice(0, 5)
      .map((row) => Number(row.querySelectorAll('td')[3]?.textContent));
    for (let i = 1; i < descAges.length; i++) {
      expect(descAges[i]!).toBeLessThanOrEqual(descAges[i - 1]!);
    }
  });

  it('avisos de status (role="status") fecham automaticamente e reiniciam o timer ao trocar aviso', () => {
    vi.useFakeTimers();
    const save = createInitialSave('club_flamengo', 20260114);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} debugMode />);

    const clubSwitcher = screen.getByLabelText('Clube ativo');
    fireEvent.change(clubSwitcher, { target: { value: 'club_palmeiras' } });
    const statusToast = screen.getByRole('status');
    expect(statusToast).toBeInTheDocument();
    expect(statusToast.parentElement?.className).toMatch(/\b(absolute|fixed)\b/);

    // Avanca 3s: ainda deve estar visivel
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByRole('status')).toBeInTheDocument();

    // Dispara novo aviso: o timer anterior deve ser limpo e reiniciado
    fireEvent.change(clubSwitcher, { target: { value: 'club_flamengo' } });
    expect(screen.getByRole('status').textContent).toContain('Flamengo');

    // Mais 3s (6s desde o primeiro aviso, mas apenas 3s desde o segundo): ainda visivel
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByRole('status')).toBeInTheDocument();

    // Completa o tempo do segundo aviso: deve fechar automaticamente
    act(() => {
      vi.advanceTimersByTime(TOAST_AUTO_DISMISS_MS - 3000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('classifica o confronto contra o rival de forma relativa à força do clube do jogador', () => {
    expect(getMatchupDifficultyMeta(10).label).toBe('Confronto Muito Difícil');
    expect(getMatchupDifficultyMeta(4).label).toBe('Confronto Difícil');
    expect(getMatchupDifficultyMeta(0).label).toBe('Confronto Parelho');
    expect(getMatchupDifficultyMeta(-5).label).toBe('Confronto Favorável');
    expect(getMatchupDifficultyMeta(-10).label).toBe('Confronto Muito Favorável');

    const save = createInitialSave('club_flamengo', 20260115);
    const nextFix = getNextClubFixture(save, 'club_flamengo')!;
    const oppId = nextFix.homeClubId === 'club_flamengo' ? nextFix.awayClubId : nextFix.homeClubId;
    const setTeamAttrValue = (clubId: string, val: number) => {
      for (const p of save.database.players) {
        if (p.clubId !== clubId || p.isYouth) continue;
        if (p.isGoalkeeper) {
          p.attributes = {
            reflexos: val,
            jogoAereo: val,
            saidaComPes: val,
            agilidade: val,
            fisico: val,
            posicionamento: val,
            defesaPenaltis: val,
          };
        } else {
          p.attributes = {
            finalizacao: val,
            passe: val,
            drible: val,
            defesa: val,
            velocidade: val,
            fisico: val,
            visaoJogo: val,
          };
        }
      }
    };

    // Rival bem mais forte -> Confronto Muito Difícil / Difícil
    setTeamAttrValue('club_flamengo', 65);
    setTeamAttrValue(oppId, 88);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    expect(screen.getByTestId('opponent-strength').textContent).toMatch(
      /^Confronto (Muito Difícil|Difícil)$/,
    );
    cleanup();

    // Rival bem mais fraco -> Confronto Muito Favorável / Favorável
    setTeamAttrValue('club_flamengo', 88);
    setTeamAttrValue(oppId, 60);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    expect(screen.getByTestId('opponent-strength').textContent).toMatch(
      /^Confronto (Muito Favorável|Favorável)$/,
    );
  });

  it('modal de transferência exibe Multa Rescisória como texto e permite pagamento direto pelo botão separado', () => {
    const save = createInitialSave('club_flamengo', 20260116);
    const fla = save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    postFinanceTransaction(save, fla.id, 'outrasReceitas', 100_000_000);

    // Garante um alvo acessivel e no topo da listagem (maior valor de mercado dentro do filtro)
    const target = save.database.players.find(
      (p) => p.clubId !== 'club_flamengo' && p.clubId !== null && !p.isYouth,
    )!;
    target.marketValue = 25_000_000;
    target.contract.releaseClause = 15_000_000;
    target.contract.monthsRemaining = 18;

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Mercado & Olheiros/i }));

    const row = screen.getByTestId(`market-row-${target.id}`);
    fireEvent.click(within(row).getByRole('button', { name: 'Negociar' }));

    const modal = screen.getByTestId('negotiation-modal');
    const modalitySelect = within(modal).getByLabelText('Modalidade da Proposta');
    expect(within(modalitySelect).queryByRole('option', { name: /Pagar Multa/i })).not.toBeInTheDocument();

    const releaseInfo = within(modal).getByTestId('release-clause-info');
    expect(releaseInfo.textContent).toContain('Multa Rescisória');
    expect(releaseInfo.textContent).toContain('R$ 15,00M');

    fireEvent.click(within(modal).getByTestId('pay-release-clause-btn'));
    expect(screen.queryByTestId('negotiation-modal')).not.toBeInTheDocument();
    expect(screen.queryByTestId(`market-row-${target.id}`)).not.toBeInTheDocument();
  });

  it('aba Seleções exibe ranking, convocação automática, convites e Copa do Mundo de 2026', () => {
    const save = createInitialSave('club_flamengo', 20260117);
    for (const f of save.season.fixtures) {
      if (f.homeClubId === 'club_flamengo' || f.awayClubId === 'club_flamengo') {
        f.played = true;
        f.homeGoals = 2;
        f.awayGoals = 1;
      }
    }

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });

    fireEvent.click(within(nav).getByRole('button', { name: /Histórico & Troféus/i }));
    fireEvent.click(screen.getByTestId('tab-national-teams'));

    // Ranking mundial e filtro por continente
    expect(screen.getByTestId('nt-rank-country_bra')).toBeInTheDocument();
    expect(screen.getByTestId('nt-rank-country_fra')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Continente do ranking de seleções'), {
      target: { value: 'americaSul' },
    });
    expect(screen.getByTestId('nt-rank-country_bra')).toBeInTheDocument();
    expect(screen.queryByTestId('nt-rank-country_fra')).not.toBeInTheDocument();

    // Convocação automática com os melhores atletas brasileiros
    expect(screen.getByTestId('nt-squad-mode').textContent).toContain('Seleção Automática');
    expect(screen.getAllByTestId(/^nt-player-/).length).toBeGreaterThanOrEqual(16);
    expect(document.body.textContent).not.toMatch(/[★☆]/);

    // Aceita convite, alterna lista manual e restaura automática
    const offerBtn = screen.getAllByRole('button', { name: 'Aceitar Convite' })[0]!;
    fireEvent.click(offerBtn);
    expect(screen.getByRole('button', { name: 'Deixar Seleção' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ajustar Lista' }));
    fireEvent.click(screen.getAllByRole('button', { name: /Convocado/i })[0]!);
    expect(screen.getByTestId('nt-squad-mode').textContent).toContain('Convocação Manual');
    fireEvent.click(screen.getByRole('button', { name: /Restaurar Automática/i }));
    expect(screen.getByTestId('nt-squad-mode').textContent).toContain('Seleção Automática');

    // Encerra temporada 2026 e valida registro da Copa do Mundo 2026
    fireEvent.click(within(nav).getByRole('button', { name: /Painel/i }));
    fireEvent.click(screen.getByTestId('close-season-button'));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Nova Temporada/i }));

    fireEvent.click(within(nav).getByRole('button', { name: /Histórico & Troféus/i }));
    fireEvent.click(screen.getByTestId('tab-national-teams'));
    expect(screen.getByTestId('nt-history-nt_world_cup_2026')).toBeInTheDocument();
  }, 15000);
});
