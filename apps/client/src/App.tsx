import type { SaveGame } from '@misterfc/world';
import { AppShell } from './components/AppShell.js';
import { SeasonSummaryModal } from './components/SeasonSummaryModal.js';
import type { StorageAdapter } from './platform/storage-adapter.js';
import { ClubYouthScreen } from './screens/ClubYouthScreen.js';
import { HubScreen } from './screens/HubScreen.js';
import { MarketScoutingScreen } from './screens/MarketScoutingScreen.js';
import { MatchDayScreen } from './screens/MatchDayScreen.js';
import { MatchHistoryScreen } from './screens/MatchHistoryScreen.js';
import { MessagesScreen } from './screens/MessagesScreen.js';
import { SquadTacticsScreen } from './screens/SquadTacticsScreen.js';
import { StandingsScreen } from './screens/StandingsScreen.js';
import { WorldHistoryScreen } from './screens/WorldHistoryScreen.js';
import { GameProvider, useGame } from './state/game-store.js';

function ActiveScreenView() {
  const { activeScreen, seasonSummaryModal } = useGame();

  return (
    <>
      {activeScreen === 'hub' && <HubScreen />}
      {activeScreen === 'messages' && <MessagesScreen />}
      {activeScreen === 'squad' && <SquadTacticsScreen />}
      {activeScreen === 'results' && <MatchHistoryScreen />}
      {activeScreen === 'market' && <MarketScoutingScreen />}
      {activeScreen === 'club' && <ClubYouthScreen />}
      {activeScreen === 'standings' && <StandingsScreen />}
      {activeScreen === 'world' && <WorldHistoryScreen />}
      {activeScreen === 'matchday' && <MatchDayScreen />}
      <SeasonSummaryModal summary={seasonSummaryModal} />
    </>
  );
}

export function App({
  initialSave,
  storageAdapter,
}: {
  initialSave?: SaveGame;
  storageAdapter?: StorageAdapter;
} = {}) {
  return (
    <GameProvider initialSave={initialSave} storageAdapter={storageAdapter}>
      <AppShell>
        <ActiveScreenView />
      </AppShell>
    </GameProvider>
  );
}
