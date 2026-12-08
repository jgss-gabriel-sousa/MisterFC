import type { SaveGame } from '@misterfc/world';
import { AppShell } from './components/AppShell.js';
import type { StorageAdapter } from './platform/storage-adapter.js';
import { ClubYouthScreen } from './screens/ClubYouthScreen.js';
import { HubScreen } from './screens/HubScreen.js';
import { MarketScoutingScreen } from './screens/MarketScoutingScreen.js';
import { MatchDayScreen } from './screens/MatchDayScreen.js';
import { MatchHistoryScreen } from './screens/MatchHistoryScreen.js';
import { MessagesScreen } from './screens/MessagesScreen.js';
import { SquadTacticsScreen } from './screens/SquadTacticsScreen.js';
import { WorldHistoryScreen } from './screens/WorldHistoryScreen.js';
import { GameProvider, useGame } from './state/game-store.js';

function ActiveScreenView() {
  const { activeScreen } = useGame();

  switch (activeScreen) {
    case 'hub':
      return <HubScreen />;
    case 'messages':
      return <MessagesScreen />;
    case 'squad':
      return <SquadTacticsScreen />;
    case 'results':
      return <MatchHistoryScreen />;
    case 'market':
      return <MarketScoutingScreen />;
    case 'club':
      return <ClubYouthScreen />;
    case 'world':
      return <WorldHistoryScreen />;
    case 'matchday':
      return <MatchDayScreen />;
  }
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
