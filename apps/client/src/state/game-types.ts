import type {
  MatchInput,
  MatchResult,
  MatchSessionState,
  PlayerRole,
  PrimaryPosition,
  TacticalSetup,
} from '@misterfc/engine';
import type {
  CalendarFixture,
  Club,
  ClubDelegation,
  ContractRenewalDecision,
  InfrastructurePillar,
  JobOffer,
  Manager,
  MonthlyTrainingFocus,
  Player,
  SaveGame,
  SavedCustomLineup,
  SavedGameMessage,
  SavedMessageCategory,
  SavedMessageScreen,
  ScoutRegion,
  SeasonArchive,
  StadiumLeaseModel,
  StadiumWorkKind,
  SubmitOfferInput,
  TransferActionResult,
  TrophyEntry,
} from '@misterfc/world';
import type { SaveSlotSummary } from '../platform/storage-adapter.js';
import type { SupportedFormation } from '../utils/formations.js';
import type { SimulationProgressPayload } from '../workers/simulation-tasks.js';

export type ScreenId = SavedMessageScreen | 'matchday';
export type MessageCategory = SavedMessageCategory;
export type GameMessage = SavedGameMessage;
export type CustomLineupState = SavedCustomLineup;
export type AppViewMode = 'booting' | 'start' | 'playing';
export type SimulationProgress = SimulationProgressPayload;

export interface SeasonSummaryData {
  year: number;
  trophies: TrophyEntry[];
  archives: SeasonArchive[];
}

export interface ToastMessage {
  type: 'info' | 'success' | 'error';
  message: string;
}

export interface ActiveMatchContext {
  fixture: CalendarFixture;
  input: MatchInput;
  sessionState: MatchSessionState;
  completedResult: MatchResult | null;
  humanSide: 'home' | 'away';
  isReplayDemo: boolean;
  isHistoricalInspection?: boolean;
  returnScreen?: ScreenId;
}

export interface NewCareerOptions {
  packId: string;
  clubId: string;
  slotId?: string;
  slotName?: string;
  seed?: number;
}

export interface GameContextValue {
  viewMode: AppViewMode;
  openStartScreen: () => void;
  resumeCurrentCareer: () => void;
  saveSlots: SaveSlotSummary[];
  activeSlotId: string;
  availablePacks: string[];
  refreshSlots: () => Promise<void>;
  startNewCareer: (options: NewCareerOptions) => Promise<void>;
  deleteCareerSlot: (slotId: string) => Promise<void>;
  simulationProgress: SimulationProgress | null;
  save: SaveGame;
  humanClub: Club;
  humanManager: Manager | undefined;
  isDebugMode: boolean;
  isUnemployed: boolean;
  unemployedJobOffers: JobOffer[];
  advanceUnemployedRound: () => void;
  acceptUnemployedOffer: (offerId: string) => boolean;
  rejectUnemployedOffers: (offerId?: string) => void;
  clubPlayers: Player[];
  activeScreen: ScreenId;
  setActiveScreen: (screen: ScreenId) => void;
  isMatchLocked: boolean;
  isSeasonReadyToClose: boolean;
  seasonSummaryModal: SeasonSummaryData | null;
  closeCurrentSeason: () => void;
  dismissSeasonSummary: () => void;
  lineup: CustomLineupState;
  activeMatch: ActiveMatchContext | null;
  toast: ToastMessage | null;
  dismissToast: () => void;
  messages: GameMessage[];
  unreadMessagesCount: number;
  markMessageRead: (id: string) => void;
  markAllMessagesRead: () => void;
  switchHumanClub: (clubId: string) => void;
  saveCareer: (slotId?: string, slotName?: string) => Promise<void>;
  loadCareer: (slotId?: string) => Promise<void>;
  swapLineupPlayers: (playerAId: string, playerBId: string) => void;
  autoPickBestLineup: () => void;
  setSlotRole: (slotKey: string, role: PlayerRole) => void;
  setFormation: (formation: SupportedFormation) => void;
  updateCollectiveTactics: (patch: Partial<Omit<TacticalSetup, 'roleBySlot' | 'formation'>>) => void;
  startHumanMatchDay: () => void;
  startReplayDemo: () => void;
  inspectCompletedMatch: (fixtureId: string) => boolean;
  stepLiveMinute: () => void;
  applyLiveSubstitution: (outPlayerId: string, inPlayerId: string, newRole?: PlayerRole) => boolean;
  updateLiveTactics: (patch: Partial<TacticalSetup>) => void;
  finishAndCommitMatch: () => void;
  submitOffer: (input: Omit<SubmitOfferInput, 'id' | 'buyerClubId'>) => TransferActionResult;
  replyToCounter: (offerId: string, accept: boolean, revisedAmount?: number) => TransferActionResult;
  proposeContractRenewal: (
    playerId: string,
    durationMonths: 6 | 12 | 24,
    proposedWage: number,
  ) => ContractRenewalDecision;
  acceptRenewalCounter: (
    playerId: string,
    durationMonths: 6 | 12 | 24,
    wage: number,
  ) => boolean;
  assignScout: (region: ScoutRegion, targetPosition?: PrimaryPosition, maxAge?: number) => boolean;
  setInfraInvestment: (pillar: InfrastructurePillar, monthlyAmount: number) => void;
  setTrainingFocus: (focus: MonthlyTrainingFocus) => void;
  toggleYouthIndividualFocus: (playerId: string) => void;
  promoteYouth: (playerId: string) => boolean;
  acceptNationalOffer: (offerId: string) => boolean;
  resignCurrentNationalTeam: () => boolean;
  updateNationalCallUp: (countryId: string, playerIds: ReadonlyArray<string> | null) => boolean;
  updateTicketPrice: (newPrice: number) => void;
  startClubStadiumWork: (kind: Exclude<StadiumWorkKind, 'construcaoNovoEstadio'>) => boolean;
  negotiateClubStadiumLease: (proposal: {
    leaseModel: StadiumLeaseModel;
    durationYears: number;
    requestLongConcession?: boolean;
  }) => boolean;
  buyClubStadium: () => boolean;
  startNewClubStadiumProject: (name: string, targetCapacity: number) => boolean;
  signClubStadiumNamingRights: (proposal: {
    sponsorName: string;
    annualValue: number;
    durationYears: number;
  }) => boolean;
  signClubStadiumAdSponsor: (proposal: {
    sponsorName: string;
    annualValue: number;
    durationYears: number;
  }) => boolean;
  respondSponsorshipOffer: (
    offerId: string,
    decision: { action: 'accept' | 'counter' | 'reject'; requestedAnnualValue?: number },
  ) => boolean;
  terminateClubSponsorship: (contractId: string) => boolean;
  requestClubSponsorshipOffers: () => void;
  hireClubDirector: (directorId: string) => boolean;
  fireClubDirector: () => boolean;
  updateDelegationFlags: (
    patch: Partial<Pick<ClubDelegation, 'financas' | 'estadio' | 'patrocinios'>>,
  ) => boolean;
}
