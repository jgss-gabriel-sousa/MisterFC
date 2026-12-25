import type { SaveGame } from '@misterfc/world';
import { AppShell } from './components/AppShell.js';
import { SeasonSummaryModal } from './components/SeasonSummaryModal.js';
import type { StorageAdapter } from './platform/storage-adapter.js';
import { ClubScreen } from './screens/ClubScreen.js';
import { FinancesScreen } from './screens/FinancesScreen.js';
import { HubScreen } from './screens/HubScreen.js';
import { MarketScoutingScreen } from './screens/MarketScoutingScreen.js';
import { MatchDayScreen } from './screens/MatchDayScreen.js';
import { MessagesScreen } from './screens/MessagesScreen.js';
import { SquadTacticsScreen } from './screens/SquadTacticsScreen.js';
import { StandingsScreen } from './screens/StandingsScreen.js';
import { StartScreen } from './screens/StartScreen.js';
import { UnemployedScreen } from './screens/UnemployedScreen.js';
import { WorldHistoryScreen } from './screens/WorldHistoryScreen.js';
import { YouthAcademyScreen } from './screens/YouthAcademyScreen.js';
import { GameProvider, useGame } from './state/game-store.js';

function ActiveScreenView() {
  const { activeScreen, isUnemployed, seasonSummaryModal } = useGame();

  if (isUnemployed) {
    return (
      <>
        {activeScreen === 'messages' ? (
          <MessagesScreen />
        ) : activeScreen === 'standings' ? (
          <StandingsScreen />
        ) : activeScreen === 'world' ? (
          <WorldHistoryScreen />
        ) : (
          <UnemployedScreen />
        )}
        <SeasonSummaryModal summary={seasonSummaryModal} />
      </>
    );
  }

  return (
    <>
      {activeScreen === 'hub' && <HubScreen />}
      {activeScreen === 'messages' && <MessagesScreen />}
      {activeScreen === 'squad' && <SquadTacticsScreen />}
      {activeScreen === 'market' && <MarketScoutingScreen />}
      {activeScreen === 'finances' && <FinancesScreen />}
      {activeScreen === 'youth' && <YouthAcademyScreen />}
      {activeScreen === 'club' && <ClubScreen />}
      {activeScreen === 'standings' && <StandingsScreen />}
      {activeScreen === 'world' && <WorldHistoryScreen />}
      {activeScreen === 'matchday' && <MatchDayScreen />}
      <SeasonSummaryModal summary={seasonSummaryModal} />
    </>
  );
}

function RootRouter() {
  const { viewMode } = useGame();

  if (viewMode === 'booting') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        Carregando carreira...
      </div>
    );
  }

  if (viewMode === 'start') {
    return <StartScreen />;
  }

  return (
    <AppShell>
      <ActiveScreenView />
    </AppShell>
  );
}

export function App({
  initialSave,
  storageAdapter,
  debugMode,
}: {
  initialSave?: SaveGame;
  storageAdapter?: StorageAdapter;
  debugMode?: boolean;
} = {}) {
  return (
    <GameProvider initialSave={initialSave} storageAdapter={storageAdapter} debugMode={debugMode}>
      <RootRouter />
    </GameProvider>
  );
}
