import { useState } from 'react';
import { SCHEMA_VERSION } from '@misterfc/engine';
import type { MonthlyTrainingFocus } from '@misterfc/world';

export type ScreenId = 'hub' | 'squad' | 'matchday' | 'market' | 'club' | 'world';

const SCREENS: ReadonlyArray<{ id: ScreenId; label: string; summary: string }> = [
  { id: 'hub', label: 'Painel', summary: 'Próximo jogo, caixa, alertas críticos e avançar.' },
  { id: 'squad', label: 'Elenco & Tática', summary: 'Lista filtrável, campinho drag-and-drop e 4 controles.' },
  { id: 'matchday', label: 'Dia de Jogo', summary: 'Campo 2D desacoplado, placar, velocidade e substituições.' },
  { id: 'market', label: 'Mercado & Olheiros', summary: 'Filtros diretos, negociações em 2 rodadas e olheiros.' },
  { id: 'club', label: 'Clube & Base', summary: 'Finanças mensais, metas, 4 estruturas e base.' },
  { id: 'world', label: 'Mundo & Histórico', summary: 'Tabelas, rankings, artilheiros e Hall da Fama.' },
];

const DEFAULT_TRAINING_FOCUS: MonthlyTrainingFocus = 'entrosamento';

export function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('hub');
  const currentScreen = SCREENS.find((screen) => screen.id === activeScreen) ?? SCREENS[0]!;

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '1.5rem', maxWidth: '960px', margin: '0 auto' }}>
      <header style={{ marginBottom: '1rem' }}>
        <h1>MisterFC</h1>
        <p>
          Fundação v{SCHEMA_VERSION} · Foco inicial: {DEFAULT_TRAINING_FOCUS}
        </p>
      </header>

      <nav aria-label="Navegação principal" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
        {SCREENS.map((screen) => (
          <button
            key={screen.id}
            type="button"
            onClick={() => setActiveScreen(screen.id)}
            aria-current={screen.id === activeScreen ? 'page' : undefined}
          >
            {screen.label}
          </button>
        ))}
      </nav>

      <main>
        <h2>{currentScreen.label}</h2>
        <p>{currentScreen.summary}</p>
      </main>
    </div>
  );
}
