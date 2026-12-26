import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const SCREENSHOT_DIR = 'test-results/screenshots';

function ensureScreenshotDir() {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Overflow horizontal detectado em '${label}' (${overflow.scrollWidth} > ${overflow.innerWidth})`,
  ).toBeLessThanOrEqual(overflow.innerWidth + 1);
}

async function navigateTo(page: Page, desktopLabel: RegExp, mobileShortLabel: RegExp, isMobile: boolean) {
  const nav = page.getByRole('navigation', {
    name: isMobile ? 'Navegação mobile' : 'Navegação principal',
  });
  await nav.getByRole('button', { name: isMobile ? mobileShortLabel : desktopLabel }).click();
}

test.describe('Fluxos E2E MisterFC (Fase 7)', () => {
  test('Novo Jogo -> Escalação -> Mensagens -> Dia de Jogo (Worker) -> Ctrl+S -> Reload -> Multi-Slot', async ({
    page,
  }, testInfo) => {
    ensureScreenshotDir();
    const isMobile = testInfo.project.name === 'mobile';
    const tag = testInfo.project.name;

    await page.goto('/');

    // 1) Tela inicial sem saves (pacote base SVG padrao)
    await expect(page.getByTestId('start-screen')).toBeVisible();
    await expect(page.getByLabel('Pacote de Dados')).toHaveValue('base');
    await expect(page.getByTestId('pack-era-summary')).toContainText(/Escudos SVG/i);
    await assertNoHorizontalOverflow(page, `start-screen-${tag}`);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/01-start-${tag}.png`, fullPage: false });

    // Alterna para real_2026 e inicia Novo Jogo com Palmeiras
    await page.getByLabel('Pacote de Dados').selectOption('real_2026');
    await expect(page.getByTestId('pack-era-summary')).toContainText(/Escudos PNG/i);
    await page.getByLabel('Clube do novo jogo').selectOption('club_palmeiras');
    await page.getByTestId('start-new-career-btn').click();
    await expect(page.getByTestId('start-screen')).toBeHidden();
    await assertNoHorizontalOverflow(page, `hub-${tag}`);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/02-hub-${tag}.png`, fullPage: false });

    // 2) Altera formacao em Elenco & Tatica
    await navigateTo(page, /Elenco & Tática/i, /^Elenco$/i, isMobile);
    await page.getByLabel(/Formação:/i).selectOption('4-4-2');
    await assertNoHorizontalOverflow(page, `squad-${tag}`);

    // 3) Marca mensagens como lidas
    await navigateTo(page, /Mensagens/i, /^Msgs$/i, isMobile);
    await page.getByRole('button', { name: /Marcar lidas/i }).click();
    await expect(page.getByText(/0 não lidas/i)).toBeVisible();

    // 4) Testa ordenacao por teclado no Mercado e responsividade em Classificacao
    await navigateTo(page, /Mercado & Olheiros/i, /^Mercado$/i, isMobile);
    await assertNoHorizontalOverflow(page, `market-${tag}`);
    const nameSortBtn = page.getByTestId('sort-col-name');
    await nameSortBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('th', { has: nameSortBtn })).toHaveAttribute('aria-sort', 'ascending');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('sort-col-club')).toBeFocused();

    await navigateTo(page, /Classificação/i, /^Tabela$/i, isMobile);
    await assertNoHorizontalOverflow(page, `standings-${tag}`);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/03-standings-${tag}.png`, fullPage: false });

    // 4b) Fase 9: Finanças (DRE 3 colunas + drill-down, Patrocínios, Gestor) e Clube -> Estádio
    await navigateTo(page, /Finanças/i, /^Finanças$/i, isMobile);
    await expect(page.getByTestId('monthly-dre')).toBeVisible();
    await assertNoHorizontalOverflow(page, `finances-dre-${tag}`);
    await page.getByTestId('dre-cat-bilheteria').click();
    await expect(page.getByTestId('dre-drilldown')).toBeVisible();
    await page.getByTestId('finances-tab-sponsorships').click();
    await expect(page.getByTestId('jersey-preview')).toBeVisible();
    await assertNoHorizontalOverflow(page, `finances-sponsors-${tag}`);
    await page.getByTestId('finances-tab-director').click();
    await expect(page.getByTestId('director-panel')).toBeVisible();
    await assertNoHorizontalOverflow(page, `finances-director-${tag}`);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/03b-finances-${tag}.png`, fullPage: false });

    await navigateTo(page, /Clube/i, /^Clube$/i, isMobile);
    await page.getByTestId('club-tab-stadium').click();
    await expect(page.getByTestId('stadium-miniature')).toBeVisible();
    await assertNoHorizontalOverflow(page, `club-stadium-${tag}`);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/03c-stadium-${tag}.png`, fullPage: false });

    // 5) Volta ao Painel, inicia Dia de Jogo e conclui partida via Web Worker medindo rAF
    await navigateTo(page, /Painel/i, /^Painel$/i, isMobile);
    await page.getByRole('button', { name: /^Jogar$/i }).click();
    await expect(page.getByTestId('pitch-canvas-2d')).toBeVisible();
    await assertNoHorizontalOverflow(page, `matchday-${tag}`);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/04-matchday-${tag}.png`, fullPage: false });

    await page.getByRole('button', { name: 'Fim' }).click();

    // Fase 11: Central de Partida em modo detalhado (5 abas, filtro temporal e mapas sem overflow)
    const mcPanel = page.getByTestId('match-center-panel');
    await expect(mcPanel).toBeVisible();
    if ((await mcPanel.getAttribute('data-view-mode')) === 'compact') {
      await page.getByTestId('match-center-mode-toggle').click();
    }
    await expect(page.getByTestId('momentum-chart')).toBeVisible();
    await assertNoHorizontalOverflow(page, `match-center-overview-${tag}`);
    await page.getByTestId('mc-tab-stats').click();
    await page.getByTestId('period-btn-firstHalf').click();
    await assertNoHorizontalOverflow(page, `match-center-stats-${tag}`);
    await page.getByTestId('mc-tab-lineups').click();
    await assertNoHorizontalOverflow(page, `match-center-lineups-${tag}`);
    await page.getByTestId('mc-tab-maps').click();
    await page.getByTestId('map-mode-shots').click();
    await assertNoHorizontalOverflow(page, `match-center-maps-${tag}`);
    await page.getByTestId('mc-tab-context').click();
    await assertNoHorizontalOverflow(page, `match-center-context-${tag}`);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/04b-match-center-${tag}.png`, fullPage: false });

    // Mede maior intervalo entre frames (rAF) durante commit + simulacao da semana no Web Worker
    const maxGapPromise = page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let last = performance.now();
          let maxGap = 0;
          const start = last;
          function tick(now: number) {
            const gap = now - last;
            if (gap > maxGap) maxGap = gap;
            last = now;
            if (now - start < 900) {
              requestAnimationFrame(tick);
            } else {
              resolve(maxGap);
            }
          }
          requestAnimationFrame(tick);
        }),
    );

    await page.getByRole('button', { name: /Concluir Partida & Voltar ao Painel/i }).click();
    await expect(page.getByRole('button', { name: /^Jogar$/i })).toBeVisible();
    const maxRafGap = await maxGapPromise;
    expect(maxRafGap).toBeLessThan(500);

    // 6) Salva explicitamente com Ctrl+S e recarrega a pagina
    await page.keyboard.press('Control+s');
    await expect(page.getByRole('status')).toContainText(/Carreira salva/i);

    await page.reload();
    await expect(page.getByTestId('start-screen')).toBeHidden();
    await expect(page.getByTestId('active-club-indicator')).toHaveAttribute(
      'data-club-id',
      'club_palmeiras',
    );

    await navigateTo(page, /Mensagens/i, /^Msgs$/i, isMobile);
    // As mensagens iniciais seguem lidas apos reload; se houver feedback "Vestiário & Treino" da Fase 11, pode haver 1 nova não lida
    await expect(page.getByText(/[01] não lidas/i)).toBeVisible();
    const markReadAfterMatch = page.getByRole('button', { name: /Marcar lidas/i });
    if (await markReadAfterMatch.isEnabled()) {
      await expect(page.getByText(/Vestiário & Treino/i).first()).toBeVisible();
      await markReadAfterMatch.click();
    }
    await expect(page.getByText(/0 não lidas/i)).toBeVisible();

    await navigateTo(page, /Elenco & Tática/i, /^Elenco$/i, isMobile);
    await expect(page.getByLabel(/Formação:/i)).toHaveValue('4-4-2');

    // 7) Multi-slot: salva slot nomeado, inicia outro clube e restaura o slot anterior
    await page.getByRole('button', { name: /Carregar|Menu/i }).click();
    await expect(page.getByTestId('start-screen')).toBeVisible();

    await page.getByLabel('Nome do novo slot').fill('Slot Palmeiras');
    await page.getByTestId('save-new-slot-btn').click();
    await expect(page.getByText('Slot Palmeiras')).toBeVisible();

    await page.getByLabel('Pacote de Dados').selectOption('real_2026');
    await page.getByLabel('Clube do novo jogo').selectOption('club_flamengo');
    await page.getByTestId('start-new-career-btn').click();
    await expect(page.getByTestId('active-club-indicator')).toHaveAttribute(
      'data-club-id',
      'club_flamengo',
    );

    await page.getByRole('button', { name: /Carregar|Menu/i }).click();
    const palSlotCard = page.locator('li', { hasText: 'Slot Palmeiras' });
    await palSlotCard.getByRole('button', { name: /Carregar/i }).click();
    await expect(page.getByTestId('active-club-indicator')).toHaveAttribute(
      'data-club-id',
      'club_palmeiras',
    );
  });
});
