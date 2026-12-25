import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HONEYMOON_MIN_FAN_TRUST } from '@misterfc/world';
import { App } from '../src/App.js';
import { createInitialSave } from '../src/data/default-pack.js';
import { MemoryStorageAdapter } from '../src/platform/storage-adapter.js';

afterEach(() => {
  cleanup();
});

function createUnemployedSave() {
  const save = createInitialSave('club_flamengo', 20260901);
  const humanMgr = save.database.managers.find((m) => m.isHuman)!;
  const oldClubId = humanMgr.clubId!;
  humanMgr.clubId = null;
  humanMgr.nationalTeamId = 'country_bra';
  humanMgr.unemployedWeeks = 2;
  humanMgr.careerHistory.push({
    clubId: oldClubId,
    fromYear: 2026,
    fromWeek: 1,
    toYear: 2026,
    toWeek: 6,
    reason: 'demitido',
    matches: 6,
  });
  save.season.currentWeek = 7;

  const targetClub = save.database.clubs.find((c) => c.id !== oldClubId && c.reputation <= 76)!;
  targetClub.fanTrust = 25;
  save.jobOffers.push({
    id: 'offer_unemp_test_1',
    clubId: targetClub.id,
    managerId: humanMgr.id,
    offeredClubReputation: targetClub.reputation,
    kind: 'desempregado',
    expiresWeek: 8,
  });

  return { save, targetClub, humanMgr };
}

describe('Fase 8 UI: Cargo ameacado, Modo Desempregado, Propostas e D9', () => {
  it('exibe alerta critico Cargo ameacado no Painel quando fanTrust < 30', () => {
    const save = createInitialSave('club_flamengo', 20260902);
    const fla = save.database.clubs.find((c) => c.id === 'club_flamengo')!;
    fla.fanTrust = 24;

    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);
    expect(screen.getByText(/Cargo ameaçado \(24% confiança\)/i)).toBeInTheDocument();
  });

  it('restringe club-switcher ao modo debug e bloqueia no modo desempregado (D9)', () => {
    const employedSave = createInitialSave('club_flamengo', 20260903);
    const { unmount } = render(
      <App initialSave={employedSave} storageAdapter={new MemoryStorageAdapter()} />,
    );
    expect(screen.queryByLabelText('Clube ativo')).not.toBeInTheDocument();
    expect(screen.getByTestId('active-club-indicator')).toHaveAttribute(
      'data-club-id',
      'club_flamengo',
    );
    unmount();

    // Em debugMode=true e empregado, club-switcher fica habilitado
    const { unmount: unmountDebug } = render(
      <App initialSave={employedSave} storageAdapter={new MemoryStorageAdapter()} debugMode />,
    );
    const switcher = screen.getByLabelText('Clube ativo');
    expect(switcher).toBeEnabled();
    unmountDebug();

    // Em debugMode=true e desempregado, club-switcher fica desabilitado
    const { save: unempSave } = createUnemployedSave();
    render(<App initialSave={unempSave} storageAdapter={new MemoryStorageAdapter()} debugMode />);
    expect(screen.getByLabelText('Clube ativo')).toBeDisabled();
  });

  it('exibe navegacao reduzida, sem Dia de Jogo/Canvas 2D, e mantem Selecoes no modo desempregado', () => {
    const { save } = createUnemployedSave();
    render(<App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />);

    expect(screen.getByTestId('unemployed-screen')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Jogar$/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('pitch-canvas-2d')).not.toBeInTheDocument();

    const desktopNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    const mobileNav = screen.getByRole('navigation', { name: 'Navegação mobile' });
    expect(within(desktopNav).getAllByRole('button')).toHaveLength(4);
    expect(within(mobileNav).getAllByRole('button')).toHaveLength(4);

    // Oculta telas restritas de clube
    for (const hidden of [
      /Elenco & Tática/i,
      /Mercado & Olheiros/i,
      /Finanças/i,
      /Categorias de Base/i,
      /^Clube$/i,
    ]) {
      expect(within(desktopNav).queryByRole('button', { name: hidden })).not.toBeInTheDocument();
    }

    // Mensagens em somente leitura
    fireEvent.click(within(desktopNav).getByRole('button', { name: /Mensagens/i }));
    expect(screen.getByText('Somente leitura')).toBeInTheDocument();

    // Selecoes seguem independentes e acessiveis
    fireEvent.click(within(desktopNav).getByRole('button', { name: /Histórico & Troféus/i }));
    fireEvent.click(screen.getByTestId('tab-national-teams'));
    expect(screen.getByText(/Você comanda atualmente:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Brasil/i).length).toBeGreaterThanOrEqual(1);
  });

  it('permite recusar propostas e avancar rodada via Fast Sim, ou aceitar e restaurar navegacao completa', () => {
    const { save, targetClub } = createUnemployedSave();
    const { unmount } = render(
      <App initialSave={save} storageAdapter={new MemoryStorageAdapter()} />,
    );

    // Avancar rodada bloqueado enquanto houver proposta pendente
    expect(screen.getByTestId('advance-unemployed-round-btn')).toBeDisabled();

    // Aceitar proposta restaura navegacao de 9 telas e aplica lua de mel
    fireEvent.click(screen.getByTestId(`accept-job-offer-${targetClub.id}`));
    expect(screen.queryByTestId('unemployed-screen')).not.toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(nav).getAllByRole('button')).toHaveLength(9);
    expect(screen.getByTestId('active-club-indicator')).toHaveAttribute(
      'data-club-id',
      targetClub.id,
    );
    expect(screen.getByText(new RegExp(`${Math.max(HONEYMOON_MIN_FAN_TRUST, 50)}%`))).toBeInTheDocument();
    unmount();

    // Recusar proposta libera e permite avancar rodada
    const { save: save2 } = createUnemployedSave();
    render(<App initialSave={save2} storageAdapter={new MemoryStorageAdapter()} />);
    fireEvent.click(screen.getByTestId('reject-job-offers-btn'));
    const advanceBtn = screen.getByTestId('advance-unemployed-round-btn');
    expect(advanceBtn).toBeEnabled();
    fireEvent.click(advanceBtn);
    expect(screen.getAllByText(/8\/52/).length).toBeGreaterThanOrEqual(1);
  });

  it('sobrevive a salvar e recarregar no modo desempregado', async () => {
    const storage = new MemoryStorageAdapter();
    const { save, targetClub } = createUnemployedSave();
    const { unmount } = render(<App initialSave={save} storageAdapter={storage} />);

    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Carreira salva/i);
    });
    unmount();

    render(<App storageAdapter={storage} />);
    await waitFor(() => {
      expect(screen.getByTestId('unemployed-screen')).toBeInTheDocument();
    });
    expect(screen.getByTestId(`job-offer-card-${targetClub.id}`)).toBeInTheDocument();
    expect(screen.getByTestId('active-club-indicator')).toHaveAttribute(
      'data-club-id',
      'unemployed',
    );
  });
});
