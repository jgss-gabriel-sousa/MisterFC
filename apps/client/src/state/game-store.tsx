import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createMatchSession,
  simulateMatch,
  type MatchInput,
  type MatchResult,
  type MatchSession,
  type MatchSessionState,
  type PlayerRole,
  type PreferredSide,
  type PrimaryPosition,
  type TacticalSetup,
} from '@misterfc/engine';
import {
  acceptNationalTeamOffer,
  advanceWeek,
  buildClubTeamSheet,
  buildFixtureMatchInput,
  calculatePlayerAbility,
  closeSeason,
  createScoutAssignment,
  evaluateContractRenewalProposal,
  getClubFixtureForWeek,
  getContractAlertLevel,
  getNextClubFixture,
  promoteYouthPlayer,
  recalculateClubMonthlyPayroll,
  recordCompletedMatchResult,
  renewPlayerContract,
  resignNationalTeam,
  respondToCounterOffer,
  setInfrastructureInvestment,
  setNationalTeamCallUp,
  submitTransferOffer,
  type CalendarFixture,
  type Club,
  type ContractRenewalDecision,
  type CustomLineupOverride,
  type InfrastructurePillar,
  type Manager,
  type MonthlyTrainingFocus,
  type Player,
  type SaveGame,
  type ScoutRegion,
  type SeasonArchive,
  type SubmitOfferInput,
  type TransferActionResult,
  type TrophyEntry,
} from '@misterfc/world';
import { createInitialSave } from '../data/default-pack.js';
import { WebStorageAdapter, type StorageAdapter } from '../platform/storage-adapter.js';
import { getFormationSlots, type SupportedFormation } from '../utils/formations.js';

export type ScreenId =
  | 'hub'
  | 'messages'
  | 'squad'
  | 'market'
  | 'finances'
  | 'youth'
  | 'club'
  | 'standings'
  | 'world'
  | 'matchday';

export type MessageCategory = 'mercado' | 'clube' | 'diretoria' | 'olheiros';

export interface SeasonSummaryData {
  year: number;
  trophies: TrophyEntry[];
  archives: SeasonArchive[];
}

export interface GameMessage {
  id: string;
  year: number;
  week: number;
  title: string;
  body: string;
  category: MessageCategory;
  read: boolean;
  actionScreen?: Exclude<ScreenId, 'matchday'>;
  actionLabel?: string;
}

export interface ToastMessage {
  type: 'info' | 'success' | 'error';
  message: string;
}

export interface CustomLineupState {
  starterIds: string[];
  benchIds: string[];
  roleBySlot: Record<string, PlayerRole>;
}

export interface ActiveMatchContext {
  fixture: CalendarFixture;
  input: MatchInput;
  sessionState: MatchSessionState;
  completedResult: MatchResult | null;
  humanSide: 'home' | 'away';
  isReplayDemo: boolean;
}

export interface GameContextValue {
  save: SaveGame;
  humanClub: Club;
  humanManager: Manager | undefined;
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
  saveCareer: () => Promise<void>;
  loadCareer: () => Promise<void>;
  swapLineupPlayers: (playerAId: string, playerBId: string) => void;
  autoPickBestLineup: () => void;
  setSlotRole: (slotKey: string, role: PlayerRole) => void;
  setFormation: (formation: SupportedFormation) => void;
  updateCollectiveTactics: (patch: Partial<Omit<TacticalSetup, 'roleBySlot' | 'formation'>>) => void;
  startHumanMatchDay: () => void;
  startReplayDemo: () => void;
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
}

const GameContext = createContext<GameContextValue | null>(null);

function resolveHumanClub(save: SaveGame): Club {
  const humanMgr =
    save.database.managers.find((m) => save.humanManagerIds.includes(m.id) && m.clubId) ??
    save.database.managers.find((m) => m.isHuman && m.clubId);

  if (humanMgr?.clubId) {
    const found = save.database.clubs.find((c) => c.id === humanMgr.clubId);
    if (found) return found;
  }
  return save.database.clubs[0]!;
}

function buildDefaultLineupState(club: Club, clubPlayers: ReadonlyArray<Player>): CustomLineupState {
  const sheet = buildClubTeamSheet(club, clubPlayers);
  const starterIds = sheet.starters.map((p) => p.id);
  const starterSet = new Set(starterIds);
  const benchIds = clubPlayers
    .filter((p) => !p.isYouth && !starterSet.has(p.id))
    .sort((a, b) => b.currentAbility - a.currentAbility)
    .map((p) => p.id);

  const slots = getFormationSlots(club.defaultTactics.formation);
  const roleBySlot: Record<string, PlayerRole> = {};
  slots.forEach((slot) => {
    roleBySlot[slot.slotKey] = club.defaultTactics.roleBySlot[slot.slotKey] ?? slot.defaultRole;
  });

  return {
    starterIds,
    benchIds,
    roleBySlot,
  };
}

function buildInitialMessages(save: SaveGame, club: Club): GameMessage[] {
  const goal = save.boardGoals.find(
    (g) => g.clubId === club.id && g.seasonYear === save.season.year,
  );
  const list: GameMessage[] = [
    {
      id: `msg_welcome_${save.season.year}_${club.id}`,
      year: save.season.year,
      week: save.season.currentWeek,
      title: `Meta da Diretoria para ${save.season.year}`,
      body: `Bem-vindo ao comando do ${club.name}. Nossa diretoria definiu como objetivo terminar no Top ${goal?.targetMaxPosition ?? 8} da liga principal e manter a confiança da torcida elevada (${club.fanTrust}%).`,
      category: 'diretoria',
      read: false,
      actionScreen: 'hub',
      actionLabel: 'Ver Painel',
    },
  ];

  const expiring = save.database.players.filter(
    (p) =>
      p.clubId === club.id &&
      !p.isYouth &&
      getContractAlertLevel(p.contract.monthsRemaining) !== 'ok',
  );
  if (expiring.length > 0) {
    list.push({
      id: `msg_contracts_${save.season.year}_${club.id}`,
      year: save.season.year,
      week: save.season.currentWeek,
      title: `${expiring.length} contrato(s) exigem atenção`,
      body: `Jogadores como ${expiring[0]!.name} estão nos meses finais de vínculo e podem assinar pré-contrato com rivais se não houver renovação.`,
      category: 'clube',
      read: false,
      actionScreen: 'finances',
      actionLabel: 'Abrir Contratos',
    });
  }

  return list;
}

function toLineupOverride(
  club: Club,
  lineup: CustomLineupState | undefined,
): CustomLineupOverride | undefined {
  if (!lineup || lineup.starterIds.length !== 11) {
    return undefined;
  }
  const slots = getFormationSlots(club.defaultTactics.formation);
  const assignedPositions: Record<string, PrimaryPosition> = {};
  const assignedSides: Record<string, PreferredSide> = {};
  const roles: Record<string, PlayerRole> = {};

  lineup.starterIds.forEach((playerId, idx) => {
    const meta = slots[idx];
    if (!meta) return;
    assignedPositions[playerId] = meta.position;
    assignedSides[playerId] = meta.side;
    roles[playerId] = lineup.roleBySlot[meta.slotKey] ?? meta.defaultRole;
  });

  return {
    starterIds: lineup.starterIds,
    benchIds: lineup.benchIds,
    assignedPositions,
    assignedSides,
    roles,
  };
}

export function GameProvider({
  children,
  initialSave,
  storageAdapter,
}: {
  children: ReactNode;
  initialSave?: SaveGame;
  storageAdapter?: StorageAdapter;
}) {
  const storageRef = useRef<StorageAdapter>(storageAdapter ?? new WebStorageAdapter());
  const sessionRef = useRef<MatchSession | null>(null);
  const offerSeqRef = useRef(1);
  const scoutSeqRef = useRef(1);
  const msgSeqRef = useRef(1);

  const [save, setSave] = useState<SaveGame>(() => initialSave ?? createInitialSave());
  const [activeScreen, setActiveScreenRaw] = useState<ScreenId>('hub');
  const [lineupByClub, setLineupByClub] = useState<Record<string, CustomLineupState>>({});
  const [activeMatch, setActiveMatch] = useState<ActiveMatchContext | null>(null);
  const [seasonSummaryModal, setSeasonSummaryModal] = useState<SeasonSummaryData | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [messages, setMessages] = useState<GameMessage[]>(() => {
    const initSave = initialSave ?? createInitialSave();
    return buildInitialMessages(initSave, resolveHumanClub(initSave));
  });

  const isMatchLocked = activeMatch !== null;

  const setActiveScreen = useCallback(
    (screen: ScreenId) => {
      if (isMatchLocked && screen !== 'matchday') {
        return;
      }
      setActiveScreenRaw(screen);
    },
    [isMatchLocked],
  );

  const pushMessage = useCallback(
    (msg: Omit<GameMessage, 'id' | 'read'>) => {
      const id = `msg_${msg.year}_${msg.week}_${msgSeqRef.current++}`;
      setMessages((prev) => [{ ...msg, id, read: false }, ...prev].slice(0, 60));
    },
    [],
  );

  const markMessageRead = useCallback((id: string) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, read: true } : m)));
  }, []);

  const markAllMessagesRead = useCallback(() => {
    setMessages((prev) => prev.map((m) => ({ ...m, read: true })));
  }, []);

  const unreadMessagesCount = useMemo(
    () => messages.filter((m) => !m.read).length,
    [messages],
  );

  const humanClub = useMemo(() => resolveHumanClub(save), [save]);
  const humanManager = useMemo(
    () =>
      save.database.managers.find((m) => save.humanManagerIds.includes(m.id)) ??
      save.database.managers.find((m) => m.isHuman),
    [save.database.managers, save.humanManagerIds],
  );
  const isSeasonReadyToClose = useMemo(
    () => getNextClubFixture(save, humanClub.id) === undefined,
    [humanClub.id, save],
  );
  const clubPlayers = useMemo(
    () => save.database.players.filter((p) => p.clubId === humanClub.id),
    [save.database.players, humanClub.id],
  );

  const lineup = useMemo(() => {
    const existing = lineupByClub[humanClub.id];
    const proIds = new Set(clubPlayers.filter((p) => !p.isYouth).map((p) => p.id));
    if (
      existing &&
      existing.starterIds.length === 11 &&
      existing.starterIds.every((id) => proIds.has(id))
    ) {
      const used = new Set(existing.starterIds);
      const validBench = existing.benchIds.filter((id) => proIds.has(id) && !used.has(id));
      const missingBench = clubPlayers
        .filter((p) => !p.isYouth && !used.has(p.id) && !validBench.includes(p.id))
        .sort((a, b) => b.currentAbility - a.currentAbility)
        .map((p) => p.id);
      return {
        ...existing,
        benchIds: [...validBench, ...missingBench],
      };
    }
    return buildDefaultLineupState(humanClub, clubPlayers);
  }, [lineupByClub, humanClub, clubPlayers]);

  const dismissToast = useCallback(() => setToast(null), []);

  const mutateSave = useCallback((mutator: (draft: SaveGame) => void) => {
    setSave((prev) => {
      const draft = structuredClone(prev);
      mutator(draft);
      return draft;
    });
  }, []);

  const switchHumanClub = useCallback(
    (clubId: string) => {
      if (isMatchLocked) return;
      const draft = structuredClone(save);
      const target = draft.database.clubs.find((c) => c.id === clubId);
      if (!target) return;

      for (const m of draft.database.managers) {
        m.isHuman = false;
      }

      let mgr = draft.database.managers.find((m) => m.clubId === target.id);
      if (!mgr) {
        mgr = {
          id: `mgr_human_${target.id}`,
          name: 'Você (Treinador)',
          nationality: target.countryId,
          age: 36,
          isHuman: true,
          clubId: target.id,
          nationalTeamId: null,
          rankingPoints: 50,
          titlesCount: 0,
          isFormerPlayer: false,
        };
        draft.database.managers.push(mgr);
      } else {
        mgr.isHuman = true;
      }
      draft.humanManagerIds = [mgr.id];
      draft.saveId = `save_${target.id}`;
      setSave(draft);
      setMessages(buildInitialMessages(draft, target));
      setToast({ type: 'info', message: `Clube ativo alterado para ${target.name}.` });
    },
    [isMatchLocked, save],
  );

  const saveCareer = useCallback(async () => {
    if (isMatchLocked) return;
    await storageRef.current.writeJson('saves/active.json', save);
    setToast({
      type: 'success',
      message: `Carreira salva (Semana ${save.season.currentWeek}/${save.season.year}).`,
    });
  }, [isMatchLocked, save]);

  const loadCareer = useCallback(async () => {
    if (isMatchLocked) return;
    try {
      const loaded = await storageRef.current.readJson<SaveGame>('saves/active.json');
      sessionRef.current = null;
      setActiveMatch(null);
      setSave(loaded);
      setMessages(buildInitialMessages(loaded, resolveHumanClub(loaded)));
      setToast({
        type: 'success',
        message: `Save carregado (Semana ${loaded.season.currentWeek}/${loaded.season.year}).`,
      });
    } catch {
      setToast({ type: 'error', message: 'Nenhum save salvo encontrado ainda.' });
    }
  }, [isMatchLocked]);

  const swapLineupPlayers = useCallback(
    (playerAId: string, playerBId: string) => {
      if (playerAId === playerBId) return;
      const pA = clubPlayers.find((p) => p.id === playerAId);
      const pB = clubPlayers.find((p) => p.id === playerBId);
      if (!pA || !pB) return;

      const isBlocked = (p: Player) =>
        p.isYouth ||
        p.status !== 'disponivel' ||
        p.suspensionGamesRemaining > 0 ||
        p.injuryDaysRemaining > 0;
      if (isBlocked(pA) || isBlocked(pB)) {
        setToast({
          type: 'error',
          message: 'Jogador indisponível (lesão, suspensão ou sem contrato).',
        });
        return;
      }

      setLineupByClub((prev) => {
        const current = prev[humanClub.id] ?? lineup;
        const starters = [...current.starterIds];
        const bench = [...current.benchIds];
        const sA = starters.indexOf(playerAId);
        const sB = starters.indexOf(playerBId);
        const bA = bench.indexOf(playerAId);
        const bB = bench.indexOf(playerBId);

        if (sA >= 0 && sB >= 0) {
          starters[sA] = playerBId;
          starters[sB] = playerAId;
        } else if (sA >= 0 && bB >= 0) {
          starters[sA] = playerBId;
          bench[bB] = playerAId;
        } else if (bA >= 0 && sB >= 0) {
          starters[sB] = playerAId;
          bench[bA] = playerBId;
        } else if (bA >= 0 && bB >= 0) {
          bench[bA] = playerBId;
          bench[bB] = playerAId;
        }

        return {
          ...prev,
          [humanClub.id]: {
            ...current,
            starterIds: starters,
            benchIds: bench,
          },
        };
      });
    },
    [clubPlayers, humanClub.id, lineup],
  );

  const autoPickBestLineup = useCallback(() => {
    const slots = getFormationSlots(humanClub.defaultTactics.formation);
    const available = clubPlayers
      .filter(
        (p) =>
          !p.isYouth &&
          p.status === 'disponivel' &&
          p.suspensionGamesRemaining === 0 &&
          p.injuryDaysRemaining === 0,
      )
      .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a));

    const pool =
      available.length >= 11
        ? available
        : clubPlayers.filter((p) => !p.isYouth).sort((a, b) => b.currentAbility - a.currentAbility);

    const usedIds = new Set<string>();
    const starterIds: string[] = [];

    for (const slot of slots) {
      const candidate =
        // 1) Posicao e lado exatos
        pool.find(
          (p) =>
            !usedIds.has(p.id) &&
            p.position === slot.position &&
            (p.preferredSide === slot.side ||
              p.preferredSide === 'ambos' ||
              slot.side === 'centro'),
        ) ??
        // 2) Posicao primaria
        pool.find((p) => !usedIds.has(p.id) && p.position === slot.position) ??
        // 3) Posicao secundaria (exceto GOL)
        pool.find(
          (p) =>
            !usedIds.has(p.id) &&
            !p.isGoalkeeper &&
            slot.position !== 'GOL' &&
            p.secondaryPositions.includes(slot.position),
        ) ??
        // 4) Melhor restante disponivel
        pool.find((p) => !usedIds.has(p.id) && (slot.position === 'GOL' || !p.isGoalkeeper)) ??
        pool.find((p) => !usedIds.has(p.id));

      if (candidate) {
        usedIds.add(candidate.id);
        starterIds.push(candidate.id);
      }
    }

    const benchIds = pool
      .filter((p) => !usedIds.has(p.id))
      .sort((a, b) => b.currentAbility - a.currentAbility)
      .map((p) => p.id);

    const roleBySlot: Record<string, PlayerRole> = {};
    slots.forEach((slot) => {
      roleBySlot[slot.slotKey] = lineup.roleBySlot[slot.slotKey] ?? slot.defaultRole;
    });

    setLineupByClub((prev) => ({
      ...prev,
      [humanClub.id]: {
        starterIds,
        benchIds,
        roleBySlot,
      },
    }));
    setToast({ type: 'success', message: 'Escalação ideal aplicada para a formação atual.' });
  }, [clubPlayers, humanClub.defaultTactics.formation, humanClub.id, lineup.roleBySlot]);

  const setSlotRole = useCallback(
    (slotKey: string, role: PlayerRole) => {
      setLineupByClub((prev) => {
        const current = prev[humanClub.id] ?? lineup;
        return {
          ...prev,
          [humanClub.id]: {
            ...current,
            roleBySlot: { ...current.roleBySlot, [slotKey]: role },
          },
        };
      });
      mutateSave((draft) => {
        const club = draft.database.clubs.find((c) => c.id === humanClub.id);
        if (club) {
          club.defaultTactics.roleBySlot[slotKey] = role;
        }
      });
    },
    [humanClub.id, lineup, mutateSave],
  );

  const setFormation = useCallback(
    (formation: SupportedFormation) => {
      const slots = getFormationSlots(formation);
      const nextRoleBySlot: Record<string, PlayerRole> = {};
      for (const s of slots) {
        nextRoleBySlot[s.slotKey] = s.defaultRole;
      }

      setLineupByClub((prev) => {
        const current = prev[humanClub.id] ?? lineup;
        return {
          ...prev,
          [humanClub.id]: {
            ...current,
            roleBySlot: nextRoleBySlot,
          },
        };
      });
      mutateSave((draft) => {
        const club = draft.database.clubs.find((c) => c.id === humanClub.id);
        if (club) {
          club.defaultTactics.formation = formation;
          club.defaultTactics.roleBySlot = nextRoleBySlot;
        }
      });
    },
    [humanClub.id, lineup, mutateSave],
  );

  const updateCollectiveTactics = useCallback(
    (patch: Partial<Omit<TacticalSetup, 'roleBySlot' | 'formation'>>) => {
      mutateSave((draft) => {
        const club = draft.database.clubs.find((c) => c.id === humanClub.id);
        if (club) {
          club.defaultTactics = {
            ...club.defaultTactics,
            ...patch,
          };
        }
      });
    },
    [humanClub.id, mutateSave],
  );

  const startHumanMatchDay = useCallback(() => {
    const workingSave = structuredClone(save);
    let fixture = getClubFixtureForWeek(
      workingSave,
      humanClub.id,
      workingSave.season.currentWeek,
    );

    // Avanca automaticamente semanas vazias da temporada atual ate o proximo jogo
    let safety = 0;
    while (!fixture && workingSave.season.currentWeek < 52 && safety < 52) {
      advanceWeek(workingSave, undefined, { autoCloseSeason: false });
      safety++;
      fixture = getClubFixtureForWeek(
        workingSave,
        humanClub.id,
        workingSave.season.currentWeek,
      );
    }

    if (!fixture) {
      setSave(workingSave);
      setToast({
        type: 'info',
        message: 'Todos os jogos da temporada concluídos. Encerre a temporada no Painel.',
      });
      return;
    }

    const updatedClub =
      workingSave.database.clubs.find((c) => c.id === humanClub.id) ?? humanClub;
    const updatedPlayers = workingSave.database.players.filter((p) => p.clubId === humanClub.id);
    const customSheet = buildClubTeamSheet(
      updatedClub,
      updatedPlayers,
      toLineupOverride(updatedClub, lineup),
    );
    const input = buildFixtureMatchInput(workingSave, fixture, {
      [humanClub.id]: customSheet,
    });
    if (!input) {
      setToast({ type: 'error', message: 'Não foi possível montar a partida desta rodada.' });
      return;
    }

    const session = createMatchSession(input);
    sessionRef.current = session;
    setSave(workingSave);
    setActiveMatch({
      fixture,
      input,
      sessionState: session.getState(),
      completedResult: null,
      humanSide: fixture.homeClubId === humanClub.id ? 'home' : 'away',
      isReplayDemo: false,
    });
    setActiveScreenRaw('matchday');
  }, [humanClub, lineup, save]);

  const startReplayDemo = useCallback(() => {
    const sampleClubA = humanClub;
    const sampleClubB = save.database.clubs.find((c) => c.id !== sampleClubA.id) ?? sampleClubA;
    const demoFixture: CalendarFixture = {
      id: `demo_${save.season.year}_${save.season.currentWeek}`,
      competitionId: save.database.competitions[0]!.id,
      round: 1,
      week: save.season.currentWeek,
      homeClubId: sampleClubA.id,
      awayClubId: sampleClubB.id,
      neutralVenue: false,
      isKnockout: false,
      played: false,
    };

    const customSheet = buildClubTeamSheet(
      sampleClubA,
      clubPlayers,
      toLineupOverride(sampleClubA, lineup),
    );
    const input = buildFixtureMatchInput(save, demoFixture, {
      [sampleClubA.id]: customSheet,
    });
    if (!input) return;

    const result = simulateMatch(input);
    sessionRef.current = null;
    setActiveMatch({
      fixture: demoFixture,
      input,
      sessionState: {
        currentMinute: result.durationMinutes,
        durationMinutes: result.durationMinutes,
        isFinished: true,
        homeGoals: result.homeGoals,
        awayGoals: result.awayGoals,
        homeSubsUsed: 0,
        awaySubsUsed: 0,
        homeStarters: input.homeTeam.starters,
        awayStarters: input.awayTeam.starters,
        homeBench: input.homeTeam.bench,
        awayBench: input.awayTeam.bench,
        homeTactics: input.homeTeam.tactics,
        awayTactics: input.awayTeam.tactics,
        liveStats: {
          homePossessionPct: result.stats.homePossessionPct,
          awayPossessionPct: result.stats.awayPossessionPct,
          homeShots: result.stats.homeShots,
          awayShots: result.stats.awayShots,
          homeShotsOnTarget: result.stats.homeShotsOnTarget,
          awayShotsOnTarget: result.stats.awayShotsOnTarget,
          homeXg: result.stats.homeXg,
          awayXg: result.stats.awayXg,
        },
        events: result.events,
      },
      completedResult: result,
      humanSide: 'home',
      isReplayDemo: true,
    });
    setActiveScreenRaw('matchday');
  }, [clubPlayers, humanClub, lineup, save]);

  const stepLiveMinute = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;

    const nextState = session.stepMinute();
    if (nextState.isFinished) {
      const result = session.finish();
      setActiveMatch((prev) =>
        prev
          ? {
              ...prev,
              sessionState: nextState,
              completedResult: result,
            }
          : null,
      );
      return;
    }

    setActiveMatch((prev) =>
      prev
        ? {
            ...prev,
            sessionState: nextState,
          }
        : null,
    );
  }, []);

  const applyLiveSubstitution = useCallback(
    (outPlayerId: string, inPlayerId: string, newRole?: PlayerRole): boolean => {
      const session = sessionRef.current;
      if (!session || !activeMatch) return false;

      const applied = session.applySubstitution(
        activeMatch.humanSide,
        outPlayerId,
        inPlayerId,
        newRole,
      );
      if (applied) {
        const nextState = session.getState();
        setActiveMatch((prev) => (prev ? { ...prev, sessionState: nextState } : null));
        setToast({ type: 'success', message: 'Substituição realizada!' });
      } else {
        setToast({ type: 'error', message: 'Limite de 5 substituições ou atleta inválido.' });
      }
      return applied;
    },
    [activeMatch],
  );

  const updateLiveTactics = useCallback(
    (patch: Partial<TacticalSetup>) => {
      const session = sessionRef.current;
      if (!session || !activeMatch) return;
      session.updateTactics(activeMatch.humanSide, patch);
      const nextState = session.getState();
      setActiveMatch((prev) => (prev ? { ...prev, sessionState: nextState } : null));
      setToast({ type: 'info', message: 'Instrução tática atualizada em campo.' });
    },
    [activeMatch],
  );

  const finishAndCommitMatch = useCallback(() => {
    if (!activeMatch) return;

    if (activeMatch.isReplayDemo) {
      sessionRef.current = null;
      setActiveMatch(null);
      setActiveScreenRaw('hub');
      return;
    }

    const result = activeMatch.completedResult ?? sessionRef.current?.finish();
    if (!result) return;

    const draft = structuredClone(save);
    recordCompletedMatchResult(draft, activeMatch.fixture.id, result);
    const anotherMatchSameWeek = getClubFixtureForWeek(
      draft,
      humanClub.id,
      draft.season.currentWeek,
    );
    const reportsBefore = draft.scoutReports.length;
    if (!anotherMatchSameWeek) {
      advanceWeek(draft, undefined, { autoCloseSeason: false });
    }
    const newReports = draft.scoutReports.length - reportsBefore;

    setSave(draft);
    sessionRef.current = null;
    setActiveMatch(null);
    setActiveScreenRaw('hub');

    if (newReports > 0) {
      pushMessage({
        year: draft.season.year,
        week: draft.season.currentWeek,
        title: `${newReports} novo(s) relatório(s) de olheiros`,
        body: 'Novas avaliações de Habilidade (faixa estimada) chegaram do setor de olheiros.',
        category: 'olheiros',
        actionScreen: 'market',
        actionLabel: 'Abrir Olheiros',
      });
    }
  }, [activeMatch, humanClub.id, pushMessage, save]);

  const closeCurrentSeason = useCallback(() => {
    const closingYear = save.season.year;
    const draft = structuredClone(save);
    while (draft.season.currentWeek < 52) {
      advanceWeek(draft, undefined, { autoCloseSeason: false });
    }
    advanceWeek(draft, undefined, { autoCloseSeason: false });
    closeSeason(draft);

    const trophies = draft.trophyRoom.filter((t) => t.year === closingYear);
    const archives = draft.archives.filter((a) => a.year === closingYear);

    setSave(draft);
    setSeasonSummaryModal({
      year: closingYear,
      trophies,
      archives,
    });
    const humanOffers = draft.nationalTeamOffers.filter((o) =>
      draft.humanManagerIds.includes(o.managerId),
    );
    if (humanOffers.length > 0) {
      pushMessage({
        year: draft.season.year,
        week: draft.season.currentWeek,
        title: `${humanOffers.length} convite(s) de seleção disponíveis`,
        body: 'Seleções nacionais enviaram propostas para você assumir o comando no próximo ciclo internacional.',
        category: 'diretoria',
        actionScreen: 'world',
        actionLabel: 'Ver Seleções',
      });
    }
    setToast({
      type: 'success',
      message: `Temporada ${closingYear} encerrada! Confira os campeões.`,
    });
  }, [pushMessage, save]);

  const dismissSeasonSummary = useCallback(() => {
    setSeasonSummaryModal(null);
  }, []);

  const submitOffer = useCallback(
    (input: Omit<SubmitOfferInput, 'id' | 'buyerClubId'>): TransferActionResult => {
      const offerId = `off_${save.season.year}_${offerSeqRef.current++}`;
      const draft = structuredClone(save);
      const target = draft.database.players.find((p) => p.id === input.playerId);
      const outcome = submitTransferOffer(draft, {
        ...input,
        id: offerId,
        buyerClubId: humanClub.id,
      });

      if (outcome.success) {
        setSave(draft);
        if (outcome.offer?.status === 'accepted') {
          setToast({ type: 'success', message: 'Proposta aceita! Reforço integrado ao elenco.' });
          pushMessage({
            year: draft.season.year,
            week: draft.season.currentWeek,
            title: `Contratação fechada: ${target?.name ?? input.playerId}`,
            body: `Acordo fechado com sucesso e atleta já integrado ao elenco profissional.`,
            category: 'mercado',
            actionScreen: 'squad',
            actionLabel: 'Ver Elenco',
          });
        } else if (outcome.offer?.status === 'countered') {
          setToast({ type: 'info', message: 'Clube enviou contraproposta (Rodada 2/2).' });
          pushMessage({
            year: draft.season.year,
            week: draft.season.currentWeek,
            title: `Contraproposta recebida: ${target?.name ?? input.playerId}`,
            body: `O clube vendedor enviou uma contraproposta final para encerrar a negociação.`,
            category: 'mercado',
            actionScreen: 'market',
            actionLabel: 'Responder no Mercado',
          });
        } else if (outcome.offer?.status === 'rejected') {
          setToast({ type: 'error', message: 'Proposta recusada imediatamente.' });
        }
      } else {
        setToast({
          type: 'error',
          message: outcome.reason ?? 'Não foi possível enviar a proposta.',
        });
      }
      return outcome;
    },
    [humanClub.id, pushMessage, save],
  );

  const replyToCounter = useCallback(
    (offerId: string, accept: boolean, revisedAmount?: number): TransferActionResult => {
      const draft = structuredClone(save);
      const outcome = respondToCounterOffer(draft, offerId, {
        accept,
        revisedAmount,
      });
      setSave(draft);
      if (outcome.offer?.status === 'accepted') {
        setToast({ type: 'success', message: 'Contraproposta aceita! Contratação fechada.' });
      } else {
        setToast({ type: 'info', message: 'Negociação encerrada.' });
      }
      return outcome;
    },
    [save],
  );

  const proposeContractRenewal = useCallback(
    (
      playerId: string,
      durationMonths: 6 | 12 | 24,
      proposedWage: number,
    ): ContractRenewalDecision => {
      const draft = structuredClone(save);
      const club = draft.database.clubs.find((c) => c.id === humanClub.id);
      const player = draft.database.players.find((p) => p.id === playerId);
      if (!club || !player) {
        return {
          status: 'rejected',
          desiredWage: proposedWage,
          reason: 'Atleta ou clube indisponível.',
        };
      }

      const decision = evaluateContractRenewalProposal(club, player, durationMonths, proposedWage);
      if (decision.status === 'accepted') {
        recalculateClubMonthlyPayroll(
          club,
          draft.database.players.filter((p) => p.clubId === club.id),
        );
        setSave(draft);
        setToast({ type: 'success', message: decision.reason });
      } else if (decision.status === 'countered') {
        setToast({ type: 'info', message: decision.reason });
      } else {
        setToast({ type: 'error', message: decision.reason });
      }
      return decision;
    },
    [humanClub.id, save],
  );

  const acceptRenewalCounter = useCallback(
    (playerId: string, durationMonths: 6 | 12 | 24, wage: number): boolean => {
      const draft = structuredClone(save);
      const club = draft.database.clubs.find((c) => c.id === humanClub.id);
      const player = draft.database.players.find((p) => p.id === playerId);
      if (!club || !player) return false;

      const ok = renewPlayerContract(club, player, durationMonths, wage);
      if (ok) {
        recalculateClubMonthlyPayroll(
          club,
          draft.database.players.filter((p) => p.clubId === club.id),
        );
        setSave(draft);
        setToast({
          type: 'success',
          message: `Contraproposta aceita! ${player.name} renovou por ${durationMonths} meses.`,
        });
      }
      return ok;
    },
    [humanClub.id, save],
  );

  const assignScout = useCallback(
    (region: ScoutRegion, targetPosition?: PrimaryPosition, maxAge?: number): boolean => {
      const draft = structuredClone(save);
      const id = `sct_${save.season.year}_${scoutSeqRef.current++}`;
      const res = createScoutAssignment(draft, {
        id,
        clubId: humanClub.id,
        region,
        targetPosition,
        maxAge,
      });
      if (res.success) {
        setSave(draft);
        setToast({ type: 'success', message: `Olheiro enviado para ${region}.` });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível enviar o olheiro.' });
      return false;
    },
    [humanClub.id, save],
  );

  const setInfraInvestment = useCallback(
    (pillar: InfrastructurePillar, monthlyAmount: number) => {
      mutateSave((draft) => {
        const club = draft.database.clubs.find((c) => c.id === humanClub.id);
        if (club) {
          setInfrastructureInvestment(club, pillar, monthlyAmount);
        }
      });
    },
    [humanClub.id, mutateSave],
  );

  const setTrainingFocus = useCallback(
    (focus: MonthlyTrainingFocus) => {
      mutateSave((draft) => {
        const club = draft.database.clubs.find((c) => c.id === humanClub.id);
        if (club) {
          club.monthlyTrainingFocus = focus;
        }
      });
      setToast({ type: 'info', message: 'Foco mensal de treinamento atualizado.' });
    },
    [humanClub.id, mutateSave],
  );

  const toggleYouthIndividualFocus = useCallback(
    (playerId: string) => {
      mutateSave((draft) => {
        const club = draft.database.clubs.find((c) => c.id === humanClub.id);
        if (!club) return;
        const idx = club.individualYouthFocusIds.indexOf(playerId);
        if (idx >= 0) {
          club.individualYouthFocusIds.splice(idx, 1);
        } else if (club.individualYouthFocusIds.length < 3) {
          club.individualYouthFocusIds.push(playerId);
        }
      });
    },
    [humanClub.id, mutateSave],
  );

  const promoteYouth = useCallback(
    (playerId: string): boolean => {
      const draft = structuredClone(save);
      const club = draft.database.clubs.find((c) => c.id === humanClub.id);
      const player = draft.database.players.find((p) => p.id === playerId);
      if (!club || !player) return false;

      const ok = promoteYouthPlayer(club, player);
      if (ok) {
        recalculateClubMonthlyPayroll(
          club,
          draft.database.players.filter((p) => p.clubId === club.id),
        );
        setSave(draft);
        setToast({ type: 'success', message: `${player.name} promovido ao elenco profissional!` });
      }
      return ok;
    },
    [humanClub.id, save],
  );

  const acceptNationalOffer = useCallback(
    (offerId: string): boolean => {
      if (!humanManager) return false;
      const draft = structuredClone(save);
      const ok = acceptNationalTeamOffer(draft, humanManager.id, offerId);
      if (ok) {
        const updatedMgr = draft.database.managers.find((m) => m.id === humanManager.id);
        const countryName =
          draft.database.manifest.countries.find((c) => c.id === updatedMgr?.nationalTeamId)
            ?.name ?? 'Seleção';
        setSave(draft);
        setToast({
          type: 'success',
          message: `Você assumiu o comando da seleção: ${countryName}!`,
        });
      }
      return ok;
    },
    [humanManager, save],
  );

  const resignCurrentNationalTeam = useCallback((): boolean => {
    if (!humanManager) return false;
    const draft = structuredClone(save);
    const ok = resignNationalTeam(draft, humanManager.id);
    if (ok) {
      setSave(draft);
      setToast({ type: 'info', message: 'Você deixou o comando da seleção nacional.' });
    }
    return ok;
  }, [humanManager, save]);

  const updateNationalCallUp = useCallback(
    (countryId: string, playerIds: ReadonlyArray<string> | null): boolean => {
      const draft = structuredClone(save);
      const ok = setNationalTeamCallUp(draft, countryId, playerIds);
      if (ok) {
        setSave(draft);
        setToast({
          type: 'success',
          message:
            playerIds === null
              ? 'Convocação automática (melhores do país) restaurada.'
              : 'Convocação da seleção atualizada.',
        });
      }
      return ok;
    },
    [save],
  );

  const value: GameContextValue = {
    save,
    humanClub,
    humanManager,
    clubPlayers,
    activeScreen,
    setActiveScreen,
    isMatchLocked,
    isSeasonReadyToClose,
    seasonSummaryModal,
    closeCurrentSeason,
    dismissSeasonSummary,
    lineup,
    activeMatch,
    toast,
    dismissToast,
    messages,
    unreadMessagesCount,
    markMessageRead,
    markAllMessagesRead,
    switchHumanClub,
    saveCareer,
    loadCareer,
    swapLineupPlayers,
    autoPickBestLineup,
    setSlotRole,
    setFormation,
    updateCollectiveTactics,
    startHumanMatchDay,
    startReplayDemo,
    stepLiveMinute,
    applyLiveSubstitution,
    updateLiveTactics,
    finishAndCommitMatch,
    submitOffer,
    replyToCounter,
    proposeContractRenewal,
    acceptRenewalCounter,
    assignScout,
    setInfraInvestment,
    setTrainingFocus,
    toggleYouthIndividualFocus,
    promoteYouth,
    acceptNationalOffer,
    resignCurrentNationalTeam,
    updateNationalCallUp,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGame deve ser usado dentro de <GameProvider>.');
  }
  return ctx;
}
