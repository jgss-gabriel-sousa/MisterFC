import { AppShell } from './components/AppShell.js';
import { ClubYouthScreen } from './screens/ClubYouthScreen.js';
import { HubScreen } from './screens/HubScreen.js';
import { MarketScoutingScreen } from './screens/MarketScoutingScreen.js';
import { MatchDayScreen } from './screens/MatchDayScreen.js';
import { SquadTacticsScreen } from './screens/SquadTacticsScreen.js';
import { WorldHistoryScreen } from './screens/WorldHistoryScreen.js';
import { GameProvider, useGame } from './state/game-store.js';
import type { SaveGame } from '@misterfc/world';
import type { StorageAdapter } from './platform/storage-adapter.js';

function ActiveScreenView() {
  const { activeScreen } = useGame();

  switch (activeScreen) {
    case 'hub':
      return <HubScreen />;
    case 'squad':
      return <SquadTacticsScreen />;
    case 'matchday':
      return <MatchDayScreen />;
    case 'market':
      return <MarketScoutingScreen />;
    case 'club':
      return <ClubYouthScreen />;
    case 'world':
      return <WorldHistoryScreen />;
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
