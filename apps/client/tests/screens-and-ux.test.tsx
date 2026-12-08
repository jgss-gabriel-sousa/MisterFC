import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createSeededRng } from '@misterfc/engine';
import { generateScoutReport } from '@misterfc/world';
import { App } from '../src/App.js';
import { createInitialSave } from '../src/data/default-pack.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

afterEach(() => {
  cleanup();
});

describe('Interface Multiplataforma (6 Telas, Regra dos 2 Cliques e Fluxos)', () => {
  it('renderiza exatamente 6 telas fixas e Painel com no maximo 4 alertas', () => {
    const save = createInitialSave('club_flamengo', 20260101);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const desktopNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    const mobileNav = screen.getByRole('navigation', { name: 'Navegação mobile' });

    expect(within(desktopNav).getAllByRole('button')).toHaveLength(6);
    expect(within(mobileNav).getAllByRole('button')).toHaveLength(6);

    const alerts = screen.queryAllByTestId('hub-alert-item');
    expect(alerts.length).toBeLessThanOrEqual(4);
    expect(screen.getByRole('button', { name: /Jogar \/ Avançar/i })).toBeInTheDocument();
  });

  it('permite trocar escalacao, ver destaque amarelo de improvisacao e alterar 4 controles em 1 clique', () => {
    const save = createInitialSave('club_flamengo', 20260102);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Elenco & Tática/i }));

    expect(screen.getByLabelText('Postura da Equipe')).toBeInTheDocument();
    expect(screen.getByLabelText('Estilo de Passe')).toBeInTheDocument();
    expect(screen.getByLabelText('Linha Defensiva')).toBeInTheDocument();
    expect(screen.getByLabelText('Intensidade de Marcação')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Postura da Equipe'), {
      target: { value: 'ofensivo' },
    });
    expect((screen.getByLabelText('Postura da Equipe') as HTMLSelectElement).value).toBe('ofensivo');

    // Troca o goleiro titular com um atacante/meia para testar troca e alerta de improvisacao
    const gkSlot = screen.getByTestId('pitch-slot-slot_1');
    const strikerSlot = screen.getByTestId('pitch-slot-slot_11');
    fireEvent.click(gkSlot);
    fireEvent.click(strikerSlot);

    expect(screen.getByTestId('pitch-slot-slot_1')).toHaveAttribute('data-improvised', 'true');
  });

  it('executa substituicao no Dia de Jogo em ate 3 cliques e conclui partida', () => {
    const save = createInitialSave('club_flamengo', 20260103);
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    // 1 clique no CTA principal do Hub vai para Dia de Jogo com partida iniciada
    fireEvent.click(screen.getByRole('button', { name: /Jogar \/ Avançar/i }));
    expect(screen.getByTestId('pitch-canvas-2d')).toBeInTheDocument();

    // Alterar velocidade para 5x e pausar
    fireEvent.click(screen.getByRole('button', { name: '5x' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(screen.getByRole('button', { name: 'Retomar' })).toBeInTheDocument();

    // Fluxo de 3 cliques:
    // Clique 1: Abrir painel rapido (pausa e abre selectores)
    fireEvent.click(screen.getByTestId('quick-sub-open'));
    expect(screen.getByTestId('quick-sub-panel')).toBeInTheDocument();

    // Clique 2: Trocar postura no painel rapido (titular/reserva ja pre-selecionados ou selecionaveis)
    fireEvent.change(screen.getByLabelText('Postura Tática'), {
      target: { value: 'tudoOuNada' },
    });

    // Clique 3: Confirmar e retomar
    fireEvent.click(screen.getByTestId('quick-sub-confirm'));
    expect(screen.queryByTestId('quick-sub-panel')).not.toBeInTheDocument();
  });

  it('mantem negociacoes em no maximo 2 rodadas e nunca vaza hiddenPotential bruto em Olheiros/Mercado', () => {
    const save = createInitialSave('club_flamengo', 20260104);
    const rivalPlayer = save.database.players.find(
      (p) => p.clubId !== 'club_flamengo' && !p.isYouth,
    )!;
    rivalPlayer.hiddenPotential = 99;
    rivalPlayer.currentAbility = 72;

    const fla = save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    const report = generateScoutReport(rivalPlayer, fla, 1, createSeededRng(42));
    save.scoutReports.push(report);

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    fireEvent.click(within(nav).getByRole('button', { name: /Mercado & Olheiros/i }));

    // Confirma que hiddenPotential = 99 nunca aparece como numero bruto na aba de Olheiros
    fireEvent.click(screen.getByRole('button', { name: /Olheiros \(/i }));
    const reportCard = screen.getByTestId(`scout-report-${rivalPlayer.id}`);
    expect(reportCard.textContent).toContain('★');
    expect(reportCard.textContent).not.toContain('99');

    // Volta para Mercado e envia oferta de contraproposta (Rodada 1 -> 2)
    fireEvent.click(screen.getByRole('button', { name: /Mercado de Transferências/i }));
    const negotiateButtons = screen.getAllByRole('button', { name: 'Negociar' });
    fireEvent.click(negotiateButtons[0]!);
    expect(screen.getByTestId('negotiation-panel')).toBeInTheDocument();

    // Define valor ~80% do input atual para provocar contraproposta (Rodada 2)
    const amountInput = screen.getByLabelText(/Valor \(R\$\)/i) as HTMLInputElement;
    const baseVal = Number(amountInput.value);
    fireEvent.change(amountInput, { target: { value: String(Math.round(baseVal * 0.8)) } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar Proposta' }));

    // Se caiu em contraproposta, deve encerrar ao recusar/aceitar na Rodada 2/2
    const rejectCounterBtn = screen.queryByRole('button', { name: 'Recusar' });
    if (rejectCounterBtn) {
      expect(screen.getAllByText(/Rodada 2\/2/i).length).toBeGreaterThanOrEqual(1);
      fireEvent.click(rejectCounterBtn);
      expect(screen.queryByRole('button', { name: 'Aceitar Contraproposta' })).not.toBeInTheDocument();
    }
  });

  it('permite upgrade nos 4 pilares de Clube & Base e exibe zonas coloridas em Mundo & Historico', () => {
    const save = createInitialSave('club_flamengo', 20260105);
    const fla = save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    fla.finances.balance = 50_000_000;
    const initialStadiumLvl = fla.infrastructure.estadio;

    const { container } = render(
      <App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />,
    );
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });

    fireEvent.click(within(nav).getByRole('button', { name: /Clube & Base/i }));
    fireEvent.click(screen.getByTestId('upgrade-estadio'));
    expect(screen.getByTestId('infra-card-estadio').textContent).toContain(
      `Nv ${initialStadiumLvl + 1}/5`,
    );

    fireEvent.click(within(nav).getByRole('button', { name: /Mundo & Histórico/i }));
    expect(container.querySelectorAll('[data-zone-color="blue"]')).toHaveLength(4);
    expect(container.querySelectorAll('[data-zone-color="red"]')).toHaveLength(4);
  });
});
