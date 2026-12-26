import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createMatchSession,
  createSeededRng,
  simulateMatch,
  type MatchSession,
  type PlayerRole,
  type PrimaryPosition,
  type TacticalSetup,
} from '@misterfc/engine';
import {
  acceptJobOffer,
  acceptNationalTeamOffer,
  buildClubTeamSheet,
  buildFixtureMatchInput,
  buyRentedStadium,
  canClubUpgradeStadium,
  createScoutAssignment,
  evaluateContractRenewalProposal,
  fireDirector,
  generateSponsorshipOffersForClub,
  getClubStadium,
  hireDirector,
  negotiateSponsorshipOffer,
  negotiateStadiumAdSponsor,
  negotiateStadiumLease,
  negotiateStadiumNamingRights,
  promoteYouthPlayer,
  recalculateClubMonthlyPayroll,
  rejectJobOffers,
  renewPlayerContract,
  resignNationalTeam,
  respondToCounterOffer,
  setInfrastructureInvestment,
  setNationalTeamCallUp,
  startNewOwnStadiumConstruction,
  startStadiumWork,
  submitTransferOffer,
  terminateSponsorshipContract,
  updateClubDelegation,
  updateClubTicketPrice,
  type CalendarFixture,
  type ClubDelegation,
  type ContractRenewalDecision,
  type InfrastructurePillar,
  type MonthlyTrainingFocus,
  type Player,
  type SaveGame,
  type ScoutRegion,
  type StadiumLeaseModel,
  type StadiumWorkKind,
  type SubmitOfferInput,
  type TransferActionResult,
} from '@misterfc/world';
import { createInitialSave, createSaveFromPack, getBuiltInPackIds } from '../data/default-pack.js';
import {
  AUTOSAVE_SLOT_ID,
  DEFAULT_SLOT_ID,
  IndexedDbStorageAdapter,
  type SaveSlotSummary,
  type StorageAdapter,
} from '../platform/storage-adapter.js';
import { getFormationSlots, type SupportedFormation } from '../utils/formations.js';
import {
  runAdvanceToHumanMatchTask,
  runAdvanceUnemployedRoundTask,
  runCloseSeasonTask,
  runCommitAndAdvanceWeekTask,
} from '../workers/simulation-tasks.js';
import type {
  ActiveMatchContext,
  AppViewMode,
  CustomLineupState,
  GameContextValue,
  GameMessage,
  NewCareerOptions,
  ScreenId,
  SeasonSummaryData,
  SimulationProgress,
  ToastMessage,
} from './game-types.js';
import {
  buildDefaultLineupState,
  buildInitialMessages,
  computeAutoBestLineup,
  resolveHumanClub,
  swapLineupPlayersState,
  toLineupOverride,
} from './lineup-helpers.js';
import { SimulationRunner } from './simulation-runner.js';

export type {
  ActiveMatchContext,
  AppViewMode,
  CustomLineupState,
  GameContextValue,
  GameMessage,
  MessageCategory,
  NewCareerOptions,
  ScreenId,
  SeasonSummaryData,
  SimulationProgress,
  ToastMessage,
} from './game-types.js';

const GameContext = createContext<GameContextValue | null>(null);

const UNEMPLOYED_ALLOWED_SCREENS = new Set<ScreenId>([
  'hub',
  'messages',
  'standings',
  'world',
]);

function resolveDebugMode(propDebugMode?: boolean): boolean {
  if (typeof propDebugMode === 'boolean') return propDebugMode;
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('debug') === '1') return true;
      if (window.localStorage?.getItem('misterfc:debug') === '1') return true;
    }
  } catch {
    // Ambiente sem acesso a window/localStorage
  }
  return false;
}

function mergeSaveMessages(
  currentMessages: ReadonlyArray<GameMessage>,
  saveMessages: ReadonlyArray<GameMessage> | undefined,
): GameMessage[] {
  if (!saveMessages || saveMessages.length === 0) {
    return [...currentMessages];
  }
  const existingIds = new Set(currentMessages.map((m) => m.id));
  const incoming = saveMessages.filter((m) => !existingIds.has(m.id));
  if (incoming.length === 0) {
    return [...currentMessages];
  }
  return [...incoming, ...currentMessages].slice(0, 60);
}

function attachUiStateToSave(
  save: SaveGame,
  messages: ReadonlyArray<GameMessage>,
  lineupByClub: Readonly<Record<string, CustomLineupState>>,
): SaveGame {
  return {
    ...save,
    messages: [...messages],
    customLineups: structuredClone(lineupByClub),
    updatedAtIso: new Date().toISOString(),
  };
}

export function GameProvider({
  children,
  initialSave,
  storageAdapter,
  simulationRunner: injectedRunner,
  debugMode,
}: {
  children: ReactNode;
  initialSave?: SaveGame;
  storageAdapter?: StorageAdapter;
  simulationRunner?: SimulationRunner;
  debugMode?: boolean;
}) {
  const isDebugMode = useMemo(() => resolveDebugMode(debugMode), [debugMode]);
  const storageRef = useRef<StorageAdapter>(storageAdapter ?? new IndexedDbStorageAdapter());
  const runnerRef = useRef<SimulationRunner>(injectedRunner ?? new SimulationRunner());
  const ownsRunnerRef = useRef<boolean>(!injectedRunner);
  const sessionRef = useRef<MatchSession | null>(null);
  const offerSeqRef = useRef(1);
  const scoutSeqRef = useRef(1);
  const msgSeqRef = useRef(1);

  const fallbackSaveRef = useRef<SaveGame | null>(null);
  if (!fallbackSaveRef.current) {
    fallbackSaveRef.current = initialSave ?? createInitialSave();
  }

  const [viewMode, setViewMode] = useState<AppViewMode>(() =>
    initialSave ? 'playing' : 'booting',
  );
  const [saveSlots, setSaveSlots] = useState<SaveSlotSummary[]>([]);
  const [availablePacks, setAvailablePacks] = useState<string[]>(() => getBuiltInPackIds());
  const [activeSlotId, setActiveSlotId] = useState<string>(DEFAULT_SLOT_ID);
  const [simulationProgress, setSimulationProgress] = useState<SimulationProgress | null>(null);

  const [save, setSave] = useState<SaveGame>(() => fallbackSaveRef.current!);
  const [activeScreen, setActiveScreenRaw] = useState<ScreenId>('hub');
  const [lineupByClub, setLineupByClub] = useState<Record<string, CustomLineupState>>(() =>
    structuredClone(fallbackSaveRef.current!.customLineups ?? {}),
  );
  const [activeMatch, setActiveMatch] = useState<ActiveMatchContext | null>(null);
  const [seasonSummaryModal, setSeasonSummaryModal] = useState<SeasonSummaryData | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [messages, setMessages] = useState<GameMessage[]>(() => {
    const initSave = fallbackSaveRef.current!;
    return initSave.messages && initSave.messages.length > 0
      ? initSave.messages
      : buildInitialMessages(initSave, resolveHumanClub(initSave));
  });

  const isMatchLocked = activeMatch !== null;

  useEffect(() => {
    const owns = ownsRunnerRef.current;
    const runner = runnerRef.current;
    return () => {
      if (owns) {
        runner.dispose();
      }
    };
  }, []);

  const refreshSlots = useCallback(async () => {
    const [slots, packs] = await Promise.all([
      storageRef.current.listSlots(),
      storageRef.current.listPacks(),
    ]);
    setSaveSlots(slots);
    setAvailablePacks(packs);
  }, []);

  const persistAutosave = useCallback(
    async (
      nextSave: SaveGame,
      nextMessages: ReadonlyArray<GameMessage>,
      nextLineups: Readonly<Record<string, CustomLineupState>>,
    ) => {
      try {
        const snapshot = attachUiStateToSave(nextSave, nextMessages, nextLineups);
        await storageRef.current.saveSlot(AUTOSAVE_SLOT_ID, snapshot, {
          name: 'Autosave',
          isAutosave: true,
        });
        await storageRef.current.setLastPlayedSlotId(AUTOSAVE_SLOT_ID);
        await refreshSlots();
      } catch {
        // Nao bloqueia o fluxo do jogo se persistencia automatica falhar
      }
    },
    [refreshSlots],
  );

  // Boot automatico: quando initialSave nao e fornecido, retoma ultimo slot salvo ou abre StartScreen
  useEffect(() => {
    if (initialSave) {
      void refreshSlots();
      return;
    }

    let cancelled = false;
    const bootstrap = async () => {
      try {
        const [slots, packs, lastSlotId] = await Promise.all([
          storageRef.current.listSlots(),
          storageRef.current.listPacks(),
          storageRef.current.getLastPlayedSlotId(),
        ]);
        if (cancelled) return;
        setSaveSlots(slots);
        setAvailablePacks(packs);

        const targetSlotId =
          lastSlotId && slots.some((s) => s.slotId === lastSlotId)
            ? lastSlotId
            : slots[0]?.slotId;

        if (targetSlotId) {
          const loaded = await storageRef.current.loadSlot(targetSlotId);
          if (cancelled) return;
          setSave(loaded.save);
          setActiveSlotId(targetSlotId);
          setLineupByClub(structuredClone(loaded.save.customLineups ?? {}));
          setMessages(
            loaded.save.messages && loaded.save.messages.length > 0
              ? loaded.save.messages
              : buildInitialMessages(loaded.save, resolveHumanClub(loaded.save)),
          );
          if (loaded.migratedFrom) {
            setToast({
              type: 'info',
              message: `Save migrado automaticamente de v${loaded.migratedFrom} para v${loaded.save.schemaVersion}.`,
            });
          }
          setViewMode('playing');
          return;
        }
      } catch {
        if (cancelled) return;
      }
      if (!cancelled) {
        setViewMode('start');
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [initialSave, refreshSlots]);

  const humanClub = useMemo(() => resolveHumanClub(save), [save]);
  const humanManager = useMemo(
    () =>
      save.database.managers.find((m) => save.humanManagerIds.includes(m.id)) ??
      save.database.managers.find((m) => m.isHuman),
    [save.database.managers, save.humanManagerIds],
  );
  const isUnemployed = Boolean(humanManager && humanManager.clubId === null);
  const unemployedJobOffers = useMemo(() => {
    if (!humanManager || !isUnemployed) return [];
    return save.jobOffers.filter(
      (o) => o.managerId === humanManager.id && o.kind === 'desempregado',
    );
  }, [humanManager, isUnemployed, save.jobOffers]);

  const setActiveScreen = useCallback(
    (screen: ScreenId) => {
      if (isMatchLocked && screen !== 'matchday') {
        return;
      }
      if (isUnemployed && !UNEMPLOYED_ALLOWED_SCREENS.has(screen)) {
        return;
      }
      setActiveScreenRaw(screen);
    },
    [isMatchLocked, isUnemployed],
  );

  const openStartScreen = useCallback(() => {
    if (isMatchLocked) return;
    void refreshSlots();
    setViewMode('start');
  }, [isMatchLocked, refreshSlots]);

  const resumeCurrentCareer = useCallback(() => {
    setViewMode('playing');
  }, []);

  const pushMessage = useCallback((msg: Omit<GameMessage, 'id' | 'read'>) => {
    const id = `msg_${msg.year}_${msg.week}_${msgSeqRef.current++}`;
    setMessages((prev) => [{ ...msg, id, read: false }, ...prev].slice(0, 60));
  }, []);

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

  const clubPlayers = useMemo(
    () => save.database.players.filter((p) => p.clubId === humanClub.id),
    [save.database.players, humanClub.id],
  );

  const isSeasonReadyToClose = useMemo(() => {
    if (isUnemployed) {
      return (
        save.season.currentWeek >= 52 &&
        !save.season.fixtures.some((f) => !f.played && f.week === 52)
      );
    }
    return !save.season.fixtures.some(
      (f) => !f.played && (f.homeClubId === humanClub.id || f.awayClubId === humanClub.id),
    );
  }, [humanClub.id, isUnemployed, save.season.currentWeek, save.season.fixtures]);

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
      if (isMatchLocked || !isDebugMode || isUnemployed) return;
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
          careerHistory: [],
          matchesAtCurrentClub: 0,
          unemployedWeeks: 0,
          boardWarningActive: false,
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
    [isDebugMode, isMatchLocked, isUnemployed, save],
  );

  const saveCareer = useCallback(
    async (slotId?: string, slotName?: string) => {
      if (isMatchLocked) return;
      const targetSlot = slotId ?? (activeSlotId === AUTOSAVE_SLOT_ID ? DEFAULT_SLOT_ID : activeSlotId);
      try {
        const snapshot = attachUiStateToSave(save, messages, lineupByClub);
        await storageRef.current.saveSlot(targetSlot, snapshot, {
          name: slotName,
          isAutosave: targetSlot === AUTOSAVE_SLOT_ID,
        });
        await storageRef.current.setLastPlayedSlotId(targetSlot);
        setActiveSlotId(targetSlot);
        setSave(snapshot);
        await refreshSlots();
        setToast({
          type: 'success',
          message: `Carreira salva (Semana ${save.season.currentWeek}/${save.season.year}).`,
        });
      } catch {
        setToast({ type: 'error', message: 'Não foi possível salvar a carreira.' });
      }
    },
    [activeSlotId, isMatchLocked, lineupByClub, messages, refreshSlots, save],
  );

  const loadCareer = useCallback(
    async (slotId?: string) => {
      if (isMatchLocked) return;
      const targetSlot = slotId ?? activeSlotId;
      try {
        const loaded = await storageRef.current.loadSlot(targetSlot);
        sessionRef.current = null;
        setActiveMatch(null);
        setSeasonSummaryModal(null);
        setSave(loaded.save);
        setActiveSlotId(targetSlot);
        setLineupByClub(structuredClone(loaded.save.customLineups ?? {}));
        setMessages(
          loaded.save.messages && loaded.save.messages.length > 0
            ? loaded.save.messages
            : buildInitialMessages(loaded.save, resolveHumanClub(loaded.save)),
        );
        await storageRef.current.setLastPlayedSlotId(targetSlot);
        await refreshSlots();
        setActiveScreenRaw('hub');
        setViewMode('playing');
        setToast({
          type: 'success',
          message: loaded.migratedFrom
            ? `Save migrado (v${loaded.migratedFrom} → v${loaded.save.schemaVersion}) e carregado.`
            : `Save carregado (Semana ${loaded.save.season.currentWeek}/${loaded.save.season.year}).`,
        });
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Nenhum save salvo encontrado ainda.';
        setToast({ type: 'error', message: detail });
      }
    },
    [activeSlotId, isMatchLocked, refreshSlots],
  );

  const startNewCareer = useCallback(
    async (options: NewCareerOptions) => {
      const seed = options.seed ?? 20260101;
      const newSave = createSaveFromPack(options.packId, options.clubId, seed);
      const club = resolveHumanClub(newSave);
      const initMsgs = buildInitialMessages(newSave, club);
      const targetSlot = options.slotId ?? DEFAULT_SLOT_ID;
      const snapshot = attachUiStateToSave(newSave, initMsgs, {});

      sessionRef.current = null;
      setActiveMatch(null);
      setSeasonSummaryModal(null);
      setSave(snapshot);
      setMessages(initMsgs);
      setLineupByClub({});
      setActiveSlotId(targetSlot);
      setActiveScreenRaw('hub');
      setViewMode('playing');

      try {
        await storageRef.current.saveSlot(targetSlot, snapshot, {
          name: options.slotName?.trim() || `Carreira · ${club.name}`,
          isAutosave: false,
        });
        await storageRef.current.setLastPlayedSlotId(targetSlot);
        await refreshSlots();
      } catch {
        // Mantem carreira em memoria mesmo se o storage falhar
      }

      setToast({
        type: 'success',
        message: `Nova carreira iniciada no comando do ${club.name}!`,
      });
    },
    [refreshSlots],
  );

  const deleteCareerSlot = useCallback(
    async (slotId: string) => {
      await storageRef.current.deleteSlot(slotId);
      await refreshSlots();
      setToast({ type: 'info', message: 'Slot de save removido.' });
    },
    [refreshSlots],
  );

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

      setLineupByClub((prev) => ({
        ...prev,
        [humanClub.id]: swapLineupPlayersState(prev[humanClub.id] ?? lineup, playerAId, playerBId),
      }));
    },
    [clubPlayers, humanClub.id, lineup],
  );

  const autoPickBestLineup = useCallback(() => {
    setLineupByClub((prev) => ({
      ...prev,
      [humanClub.id]: computeAutoBestLineup(humanClub, clubPlayers, lineup.roleBySlot),
    }));
    setToast({ type: 'success', message: 'Escalação ideal aplicada para a formação atual.' });
  }, [clubPlayers, humanClub, lineup.roleBySlot]);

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

  const openMatchFromResult = useCallback(
    (workingSave: SaveGame, fixture: CalendarFixture | null) => {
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
    },
    [humanClub, lineup],
  );

  const startHumanMatchDay = useCallback(() => {
    const runner = runnerRef.current;
    if (!runner.supportsWorker()) {
      const outcome = runAdvanceToHumanMatchTask(save, humanClub.id);
      openMatchFromResult(outcome.save, outcome.fixture);
      return;
    }

    setSimulationProgress({
      percent: 10,
      label: 'Preparando próxima partida...',
      currentWeek: save.season.currentWeek,
    });
    void runner
      .advanceToHumanMatch(save, humanClub.id, setSimulationProgress)
      .then((outcome) => {
        setSimulationProgress(null);
        openMatchFromResult(outcome.save, outcome.fixture);
      })
      .catch((err) => {
        setSimulationProgress(null);
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : 'Erro ao avançar até a partida.',
        });
      });
  }, [humanClub.id, openMatchFromResult, save]);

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
        ...(result.telemetry ? { telemetry: result.telemetry } : {}),
        livePlayerRatings: Object.fromEntries(
          result.playerStats.map((ps) => [
            ps.playerId,
            { rating: ps.rating, trends: ps.trends ?? [] },
          ]),
        ),
      },
      completedResult: result,
      humanSide: 'home',
      isReplayDemo: true,
    });
    setActiveScreenRaw('matchday');
  }, [clubPlayers, humanClub, lineup, save]);

  const inspectCompletedMatch = useCallback(
    (fixtureId: string): boolean => {
      if (isMatchLocked) return false;
      const report = save.recentMatchReports.find((r) => r.fixtureId === fixtureId);
      if (!report) return false;
      const fixture =
        save.season.fixtures.find((f) => f.id === fixtureId) ?? {
          id: report.fixtureId,
          competitionId: report.competitionId,
          round: report.week,
          week: report.week,
          homeClubId: report.result.homeTeamId,
          awayClubId: report.result.awayTeamId,
          neutralVenue: false,
          isKnockout: false,
          played: true,
          homeGoals: report.result.homeGoals,
          awayGoals: report.result.awayGoals,
        };
      const input = buildFixtureMatchInput(save, fixture);
      if (!input) return false;
      const result = report.result;
      sessionRef.current = null;
      setActiveMatch({
        fixture,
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
          ...(result.telemetry ? { telemetry: result.telemetry } : {}),
          livePlayerRatings: Object.fromEntries(
            result.playerStats.map((ps) => [
              ps.playerId,
              { rating: ps.rating, trends: ps.trends ?? [] },
            ]),
          ),
        },
        completedResult: result,
        humanSide: fixture.homeClubId === humanClub.id ? 'home' : 'away',
        isReplayDemo: false,
        isHistoricalInspection: true,
        returnScreen: activeScreen === 'matchday' ? 'hub' : activeScreen,
      });
      setActiveScreenRaw('matchday');
      return true;
    },
    [activeScreen, humanClub.id, isMatchLocked, save],
  );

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

  const applyCommitOutcome = useCallback(
    (draft: SaveGame, newReports: number) => {
      let nextMessages = mergeSaveMessages(messages, draft.messages);
      if (newReports > 0) {
        const id = `msg_${draft.season.year}_${draft.season.currentWeek}_${msgSeqRef.current++}`;
        const reportMsg: GameMessage = {
          id,
          year: draft.season.year,
          week: draft.season.currentWeek,
          title: `${newReports} novo(s) relatório(s) de olheiros`,
          body: 'Novas avaliações de Habilidade (faixa estimada) chegaram do setor de olheiros.',
          category: 'olheiros',
          read: false,
          actionScreen: 'market',
          actionLabel: 'Abrir Olheiros',
        };
        nextMessages = [reportMsg, ...nextMessages].slice(0, 60);
      }

      const nextHumanMgr =
        draft.database.managers.find((m) => draft.humanManagerIds.includes(m.id)) ??
        draft.database.managers.find((m) => m.isHuman);
      const nowUnemployed = Boolean(nextHumanMgr && nextHumanMgr.clubId === null);

      setMessages(nextMessages);
      setSave(draft);
      sessionRef.current = null;
      setActiveMatch(null);
      setActiveScreenRaw('hub');
      if (!isUnemployed && nowUnemployed) {
        setToast({
          type: 'error',
          message: `Você foi demitido do ${humanClub.name}. Aguarde propostas para retornar ao comando.`,
        });
      }
      void persistAutosave(draft, nextMessages, lineupByClub);
    },
    [humanClub.name, isUnemployed, lineupByClub, messages, persistAutosave],
  );

  const applyUnemployedRoundOutcome = useCallback(
    (draft: SaveGame, simulatedWeek: number) => {
      const nextMessages = mergeSaveMessages(messages, draft.messages);
      const nextHumanMgr =
        draft.database.managers.find((m) => draft.humanManagerIds.includes(m.id)) ??
        draft.database.managers.find((m) => m.isHuman);
      const newOffers = nextHumanMgr
        ? draft.jobOffers.filter(
            (o) => o.managerId === nextHumanMgr.id && o.kind === 'desempregado',
          )
        : [];

      setMessages(nextMessages);
      setSave(draft);
      if (newOffers.length > 0) {
        setToast({
          type: 'success',
          message: `${newOffers.length} proposta(s) de contrato recebida(s)!`,
        });
      } else {
        setToast({
          type: 'info',
          message: `Rodada ${simulatedWeek} simulada. Nenhuma nova proposta recebida.`,
        });
      }
      void persistAutosave(draft, nextMessages, lineupByClub);
    },
    [lineupByClub, messages, persistAutosave],
  );

  const advanceUnemployedRound = useCallback(() => {
    if (!isUnemployed || isMatchLocked) return;
    if (unemployedJobOffers.length > 0) {
      setToast({
        type: 'info',
        message: 'Aceite ou recuse as propostas pendentes antes de avançar a rodada.',
      });
      return;
    }

    const runner = runnerRef.current;
    if (!runner.supportsWorker()) {
      const outcome = runAdvanceUnemployedRoundTask(save);
      applyUnemployedRoundOutcome(outcome.save, outcome.simulatedWeek);
      return;
    }

    setSimulationProgress({
      percent: 20,
      label: `Simulando rodada ${save.season.currentWeek}/52...`,
      currentWeek: save.season.currentWeek,
    });
    void runner
      .advanceUnemployedRound(save, setSimulationProgress)
      .then((outcome) => {
        setSimulationProgress(null);
        applyUnemployedRoundOutcome(outcome.save, outcome.simulatedWeek);
      })
      .catch((err) => {
        setSimulationProgress(null);
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : 'Erro ao avançar rodada.',
        });
      });
  }, [applyUnemployedRoundOutcome, isMatchLocked, isUnemployed, save, unemployedJobOffers.length]);

  const acceptUnemployedOffer = useCallback(
    (offerId: string): boolean => {
      if (!humanManager) return false;
      const draft = structuredClone(save);
      const outcome = acceptJobOffer(draft, humanManager.id, offerId);
      if (!outcome.success || !outcome.clubId) {
        setToast({
          type: 'error',
          message: outcome.reason ?? 'Não foi possível aceitar esta proposta.',
        });
        return false;
      }

      const hiredClub = draft.database.clubs.find((c) => c.id === outcome.clubId);
      const nextMessages = mergeSaveMessages(messages, draft.messages);
      setMessages(nextMessages);
      setSave(draft);
      setActiveScreenRaw('hub');
      setToast({
        type: 'success',
        message: `Contrato assinado! Você assumiu o comando do ${hiredClub?.name ?? outcome.clubId}.`,
      });
      void persistAutosave(draft, nextMessages, lineupByClub);
      return true;
    },
    [humanManager, lineupByClub, messages, persistAutosave, save],
  );

  const rejectUnemployedOffers = useCallback(
    (offerId?: string) => {
      if (!humanManager) return;
      const draft = structuredClone(save);
      const removed = rejectJobOffers(draft, humanManager.id, offerId);
      if (removed <= 0) return;

      setSave(draft);
      const remaining = draft.jobOffers.filter(
        (o) => o.managerId === humanManager.id && o.kind === 'desempregado',
      ).length;
      setToast({
        type: 'info',
        message:
          remaining === 0
            ? 'Proposta(s) recusada(s). Avance a rodada para seguir aguardando convites.'
            : 'Proposta recusada.',
      });
      void persistAutosave(draft, messages, lineupByClub);
    },
    [humanManager, lineupByClub, messages, persistAutosave, save],
  );

  const finishAndCommitMatch = useCallback(() => {
    if (!activeMatch) return;

    if (activeMatch.isReplayDemo || activeMatch.isHistoricalInspection) {
      const targetScreen = activeMatch.returnScreen ?? 'hub';
      sessionRef.current = null;
      setActiveMatch(null);
      setActiveScreenRaw(targetScreen);
      return;
    }

    const result = activeMatch.completedResult ?? sessionRef.current?.finish();
    if (!result) return;

    const runner = runnerRef.current;
    if (!runner.supportsWorker()) {
      const outcome = runCommitAndAdvanceWeekTask(
        save,
        activeMatch.fixture.id,
        result,
        humanClub.id,
      );
      applyCommitOutcome(outcome.save, outcome.newReportsCount);
      return;
    }

    setSimulationProgress({
      percent: 20,
      label: `Avançando rodada ${save.season.currentWeek}/52...`,
      currentWeek: save.season.currentWeek,
    });
    void runner
      .commitAndAdvanceWeek(
        save,
        activeMatch.fixture.id,
        result,
        humanClub.id,
        setSimulationProgress,
      )
      .then((outcome) => {
        setSimulationProgress(null);
        applyCommitOutcome(outcome.save, outcome.newReportsCount);
      })
      .catch((err) => {
        setSimulationProgress(null);
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : 'Erro ao concluir rodada.',
        });
      });
  }, [activeMatch, applyCommitOutcome, humanClub.id, save]);

  const applyCloseSeasonOutcome = useCallback(
    (
      draft: SaveGame,
      closingYear: number,
      trophies: SeasonSummaryData['trophies'],
      archives: SeasonSummaryData['archives'],
    ) => {
      let nextMessages = messages;
      const humanOffers = draft.nationalTeamOffers.filter((o) =>
        draft.humanManagerIds.includes(o.managerId),
      );
      if (humanOffers.length > 0) {
        const id = `msg_${draft.season.year}_${draft.season.currentWeek}_${msgSeqRef.current++}`;
        const offerMsg: GameMessage = {
          id,
          year: draft.season.year,
          week: draft.season.currentWeek,
          title: `${humanOffers.length} convite(s) de seleção disponíveis`,
          body: 'Seleções nacionais enviaram propostas para você assumir o comando no próximo ciclo internacional.',
          category: 'diretoria',
          read: false,
          actionScreen: 'world',
          actionLabel: 'Ver Seleções',
        };
        nextMessages = [offerMsg, ...messages].slice(0, 60);
        setMessages(nextMessages);
      }

      setSave(draft);
      setSeasonSummaryModal({
        year: closingYear,
        trophies,
        archives,
      });
      setToast({
        type: 'success',
        message: `Temporada ${closingYear} encerrada! Confira os campeões.`,
      });
      void persistAutosave(draft, nextMessages, lineupByClub);
    },
    [lineupByClub, messages, persistAutosave],
  );

  const closeCurrentSeason = useCallback(() => {
    const runner = runnerRef.current;
    if (!runner.supportsWorker()) {
      const outcome = runCloseSeasonTask(save);
      applyCloseSeasonOutcome(outcome.save, outcome.closingYear, outcome.trophies, outcome.archives);
      return;
    }

    setSimulationProgress({
      percent: 5,
      label: `Encerrando temporada ${save.season.year}...`,
      currentWeek: save.season.currentWeek,
    });
    void runner
      .closeSeason(save, setSimulationProgress)
      .then((outcome) => {
        setSimulationProgress(null);
        applyCloseSeasonOutcome(
          outcome.save,
          outcome.closingYear,
          outcome.trophies,
          outcome.archives,
        );
      })
      .catch((err) => {
        setSimulationProgress(null);
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : 'Erro ao encerrar temporada.',
        });
      });
  }, [applyCloseSeasonOutcome, save]);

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
      const clubNow = save.database.clubs.find((c) => c.id === humanClub.id);
      if (!clubNow) return;
      if (clubNow.delegation.financas) {
        setToast({
          type: 'info',
          message: 'Área Finanças delegada ao gestor. Retome o controle para ajustar.',
        });
        return;
      }
      if (pillar === 'estadio') {
        const stad = getClubStadium(save.database, clubNow);
        if (!canClubUpgradeStadium(clubNow, stad)) {
          setToast({
            type: 'info',
            message: 'O pilar Estádio fica bloqueado quando o estádio não é próprio.',
          });
          return;
        }
      }
      mutateSave((draft) => {
        const club = draft.database.clubs.find((c) => c.id === humanClub.id);
        if (club) {
          setInfrastructureInvestment(club, pillar, monthlyAmount);
        }
      });
    },
    [humanClub.id, mutateSave, save.database],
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

  const updateTicketPrice = useCallback(
    (newPrice: number) => {
      const draft = structuredClone(save);
      const res = updateClubTicketPrice(draft, humanClub.id, newPrice);
      if (res.success) {
        setSave(draft);
        setToast({ type: 'info', message: `Preço do ingresso atualizado para R$ ${Math.max(10, Math.min(500, Math.round(newPrice)))}.` });
      }
    },
    [humanClub.id, save],
  );

  const startClubStadiumWork = useCallback(
    (kind: Exclude<StadiumWorkKind, 'construcaoNovoEstadio'>): boolean => {
      const draft = structuredClone(save);
      const res = startStadiumWork(draft, humanClub.id, kind);
      if (res.success) {
        setSave(draft);
        setToast({ type: 'success', message: 'Obra iniciada no estádio!' });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível iniciar a obra.' });
      return false;
    },
    [humanClub.id, save],
  );

  const negotiateClubStadiumLease = useCallback(
    (proposal: {
      leaseModel: StadiumLeaseModel;
      durationYears: number;
      requestLongConcession?: boolean;
    }): boolean => {
      const draft = structuredClone(save);
      const res = negotiateStadiumLease(draft, humanClub.id, proposal);
      if (res.success) {
        setSave(draft);
        setToast({ type: 'success', message: 'Contrato de uso/arrendamento atualizado!' });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível renegociar o contrato.' });
      return false;
    },
    [humanClub.id, save],
  );

  const buyClubStadium = useCallback((): boolean => {
    const draft = structuredClone(save);
    const res = buyRentedStadium(draft, humanClub.id);
    if (res.success) {
      setSave(draft);
      setToast({ type: 'success', message: 'Estádio adquirido! Agora pertence ao clube.' });
      return true;
    }
    setToast({ type: 'error', message: res.reason ?? 'Não foi possível comprar o estádio.' });
    return false;
  }, [humanClub.id, save]);

  const startNewClubStadiumProject = useCallback(
    (name: string, targetCapacity: number): boolean => {
      const draft = structuredClone(save);
      const res = startNewOwnStadiumConstruction(draft, humanClub.id, name, targetCapacity);
      if (res.success) {
        setSave(draft);
        setToast({ type: 'success', message: `Projeto do estádio '${name}' iniciado!` });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível iniciar o projeto.' });
      return false;
    },
    [humanClub.id, save],
  );

  const signClubStadiumNamingRights = useCallback(
    (proposal: { sponsorName: string; annualValue: number; durationYears: number }): boolean => {
      const draft = structuredClone(save);
      const res = negotiateStadiumNamingRights(draft, humanClub.id, proposal);
      if (res.success) {
        setSave(draft);
        setToast({ type: 'success', message: `Naming rights fechado com ${proposal.sponsorName}!` });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível fechar naming rights.' });
      return false;
    },
    [humanClub.id, save],
  );

  const signClubStadiumAdSponsor = useCallback(
    (proposal: { sponsorName: string; annualValue: number; durationYears: number }): boolean => {
      const draft = structuredClone(save);
      const res = negotiateStadiumAdSponsor(draft, humanClub.id, proposal);
      if (res.success) {
        setSave(draft);
        setToast({ type: 'success', message: `Patrocínio de estádio fechado com ${proposal.sponsorName}!` });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível fechar placas do estádio.' });
      return false;
    },
    [humanClub.id, save],
  );

  const respondSponsorshipOffer = useCallback(
    (
      offerId: string,
      decision: { action: 'accept' | 'counter' | 'reject'; requestedAnnualValue?: number },
    ): boolean => {
      const draft = structuredClone(save);
      const res = negotiateSponsorshipOffer(draft, offerId, decision);
      setSave(draft);
      if (res.contract) {
        setToast({
          type: 'success',
          message: `Patrocínio fechado com ${res.contract.sponsorName}!`,
        });
        return true;
      }
      if (res.offer?.status === 'countered') {
        setToast({
          type: 'info',
          message: 'Patrocinador enviou contraproposta final (Rodada 2/2).',
        });
        return true;
      }
      setToast({
        type: res.success ? 'info' : 'error',
        message: res.reason ?? 'Negociação de patrocínio encerrada.',
      });
      return res.success;
    },
    [save],
  );

  const terminateClubSponsorship = useCallback(
    (contractId: string): boolean => {
      const draft = structuredClone(save);
      const res = terminateSponsorshipContract(draft, humanClub.id, contractId);
      if (res.success) {
        setSave(draft);
        setToast({
          type: 'info',
          message:
            res.penaltyPaid && res.penaltyPaid > 0
              ? `Contrato rescindido com multa de R$ ${Math.round(res.penaltyPaid / 1_000)}k.`
              : 'Contrato de patrocínio encerrado.',
        });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível rescindir o contrato.' });
      return false;
    },
    [humanClub.id, save],
  );

  const requestClubSponsorshipOffers = useCallback(() => {
    const draft = structuredClone(save);
    const rng = createSeededRng(
      draft.seed + draft.season.year * 31 + draft.season.currentWeek * 17 + draft.sponsorshipOffers.length,
    );
    const created = generateSponsorshipOffersForClub(draft, humanClub.id, rng);
    if (created.length > 0) {
      setSave(draft);
      setToast({ type: 'success', message: `${created.length} nova(s) proposta(s) de patrocínio recebida(s)!` });
    } else {
      setToast({ type: 'info', message: 'Nenhum espaço livre sem proposta pendente no momento.' });
    }
  }, [humanClub.id, save]);

  const hireClubDirector = useCallback(
    (directorId: string): boolean => {
      const draft = structuredClone(save);
      const res = hireDirector(draft, humanClub.id, directorId);
      if (res.success) {
        setSave(draft);
        setToast({ type: 'success', message: 'Gestor Delegado contratado!' });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível contratar o gestor.' });
      return false;
    },
    [humanClub.id, save],
  );

  const fireClubDirector = useCallback((): boolean => {
    const draft = structuredClone(save);
    const res = fireDirector(draft, humanClub.id);
    if (res.success) {
      setSave(draft);
      setToast({ type: 'info', message: 'Gestor Delegado dispensado e controle retomado.' });
      return true;
    }
    setToast({ type: 'error', message: res.reason ?? 'Nenhum gestor para dispensar.' });
    return false;
  }, [humanClub.id, save]);

  const updateDelegationFlags = useCallback(
    (patch: Partial<Pick<ClubDelegation, 'financas' | 'estadio' | 'patrocinios'>>): boolean => {
      const draft = structuredClone(save);
      const res = updateClubDelegation(draft, humanClub.id, patch);
      if (res.success) {
        setSave(draft);
        setToast({ type: 'info', message: 'Configuração de delegação atualizada.' });
        return true;
      }
      setToast({ type: 'error', message: res.reason ?? 'Não foi possível atualizar a delegação.' });
      return false;
    },
    [humanClub.id, save],
  );

  const value: GameContextValue = {
    viewMode,
    openStartScreen,
    resumeCurrentCareer,
    saveSlots,
    activeSlotId,
    availablePacks,
    refreshSlots,
    startNewCareer,
    deleteCareerSlot,
    simulationProgress,
    save,
    humanClub,
    humanManager,
    isDebugMode,
    isUnemployed,
    unemployedJobOffers,
    advanceUnemployedRound,
    acceptUnemployedOffer,
    rejectUnemployedOffers,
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
    inspectCompletedMatch,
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
    updateTicketPrice,
    startClubStadiumWork,
    negotiateClubStadiumLease,
    buyClubStadium,
    startNewClubStadiumProject,
    signClubStadiumNamingRights,
    signClubStadiumAdSponsor,
    respondSponsorshipOffer,
    terminateClubSponsorship,
    requestClubSponsorshipOffers,
    hireClubDirector,
    fireClubDirector,
    updateDelegationFlags,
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

export function useCurrentPackId(): string | undefined {
  const ctx = useContext(GameContext);
  return ctx?.save.database.manifest.packId;
}
