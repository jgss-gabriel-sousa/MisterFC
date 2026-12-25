import type { SeededRng } from '@misterfc/engine';
import { computeLeagueStandings } from '../competitions/league.js';
import type {
  BoardGoal,
  Club,
  JobOffer,
  Manager,
  SaveGame,
  SavedGameMessage,
} from '../schemas/index.js';
import { generateBoardGoal } from './finances.js';

export const FIRING_TRUST_THRESHOLD = 20;
export const WARNING_TRUST_THRESHOLD = 30;
export const WARNING_RESET_TRUST_THRESHOLD = 35;
export const FIRING_GRACE_MATCHES = 5;
export const HONEYMOON_MIN_FAN_TRUST = 50;
export const MAX_INTERIM_WEEKS = 4;
export const UNEMPLOYED_OFFER_BASE_CHANCE = 0.25;
export const UNEMPLOYED_OFFER_WEEKLY_STEP = 0.05;
export const UNEMPLOYED_OFFER_MAX_CHANCE = 0.7;
export const MAX_UNEMPLOYED_JOB_OFFERS = 3;
export const CRISIS_AI_TRUST_THRESHOLD = 35;

const MAX_SAVED_MESSAGES = 60;

const AI_COACH_FIRST_NAMES = [
  'Ricardo',
  'Marcos',
  'Eduardo',
  'Fabio',
  'Rafael',
  'Gustavo',
  'Paulo',
  'Sergio',
  'Leandro',
  'Rodrigo',
  'Daniel',
  'Alexandre',
  'Carlos',
  'Diego',
  'Lucas',
  'Bruno',
] as const;

const AI_COACH_LAST_NAMES = [
  'Mendes',
  'Silva',
  'Oliveira',
  'Costa',
  'Almeida',
  'Ribeiro',
  'Pereira',
  'Santos',
  'Ferreira',
  'Souza',
  'Lima',
  'Rocha',
  'Teixeira',
  'Cardoso',
  'Barbosa',
  'Nogueira',
] as const;

export interface DismissalEvent {
  managerId: string;
  managerName: string;
  clubId: string;
  clubName: string;
  fanTrust: number;
  matchesAtClub: number;
  isHuman: boolean;
}

export interface WarningEvent {
  managerId: string;
  clubId: string;
  clubName: string;
  fanTrust: number;
  isHuman: boolean;
}

export interface InterimHiringEvent {
  managerId: string;
  managerName: string;
  clubId: string;
  clubName: string;
  wasExistingFreeAgent: boolean;
}

export interface CareerEvaluationOutcome {
  dismissals: DismissalEvent[];
  warnings: WarningEvent[];
  hirings: InterimHiringEvent[];
}

export interface AcceptJobOfferResult {
  success: boolean;
  reason?: string;
  clubId?: string;
  displacedManagerId?: string | null;
  goal?: BoardGoal;
}

function pushSaveMessage(
  save: SaveGame,
  msg: Omit<SavedGameMessage, 'id' | 'read'>,
  suffix: string,
): void {
  const id = `msg_career_${msg.year}_${msg.week}_${suffix}`;
  const existingIdx = save.messages.findIndex((m) => m.id === id);
  if (existingIdx >= 0) return;
  save.messages = [{ ...msg, id, read: false }, ...save.messages].slice(0, MAX_SAVED_MESSAGES);
}

function closeOpenCareerEntry(
  manager: Manager,
  clubId: string,
  year: number,
  week: number,
  reason: 'demitido' | 'saida',
): void {
  const openEntry = [...manager.careerHistory]
    .reverse()
    .find((entry) => entry.clubId === clubId && entry.toYear === null);

  if (openEntry) {
    openEntry.toYear = year;
    openEntry.toWeek = week;
    openEntry.reason = reason;
    openEntry.matches = Math.max(openEntry.matches, manager.matchesAtCurrentClub);
    return;
  }

  manager.careerHistory.push({
    clubId,
    fromYear: year,
    fromWeek: 1,
    toYear: year,
    toWeek: week,
    reason,
    matches: manager.matchesAtCurrentClub,
  });
}

function openCareerEntry(manager: Manager, clubId: string, year: number, week: number): void {
  manager.careerHistory.push({
    clubId,
    fromYear: year,
    fromWeek: week,
    toYear: null,
    toWeek: null,
    reason: 'contratado',
    matches: 0,
  });
}

export function calculateUnemployedOfferChance(unemployedWeeks: number): number {
  return Math.min(
    UNEMPLOYED_OFFER_MAX_CHANCE,
    UNEMPLOYED_OFFER_BASE_CHANCE + UNEMPLOYED_OFFER_WEEKLY_STEP * Math.max(0, unemployedWeeks),
  );
}

export function getMaxCompatibleClubReputation(rankingPoints: number): number {
  return Math.min(100, Math.round(70 + Math.min(30, Math.max(0, rankingPoints) * 0.16)));
}

/**
 * Garante entrada inicial aberta em careerHistory para todos os tecnicos empregados no inicio do save.
 */
export function initializeManagerCareerHistories(save: SaveGame): void {
  for (const mgr of save.database.managers) {
    if (!Array.isArray(mgr.careerHistory)) {
      mgr.careerHistory = [];
    }
    if (mgr.clubId && mgr.careerHistory.length === 0) {
      openCareerEntry(mgr, mgr.clubId, save.season.year, save.season.currentWeek);
    }
  }
}

/**
 * Contabiliza uma partida oficial disputada pelo tecnico no clube atual.
 */
export function recordOfficialMatchForManager(manager: Manager, clubId: string): void {
  if (manager.clubId !== clubId) return;
  manager.matchesAtCurrentClub += 1;
  const openEntry = [...manager.careerHistory]
    .reverse()
    .find((entry) => entry.clubId === clubId && entry.toYear === null);
  if (openEntry) {
    openEntry.matches = manager.matchesAtCurrentClub;
  }
}

/**
 * Gera e registra meta da diretoria proporcional ao restante da temporada ao assumir um clube.
 */
export function generateProportionalBoardGoal(save: SaveGame, club: Club): BoardGoal {
  const year = save.season.year;
  const league = save.database.competitions.find(
    (c) => c.type === 'league' && c.clubIds.includes(club.id),
  );

  let targetMaxPosition: number;
  if (league && league.clubIds.length >= 2) {
    const baseGoal = generateBoardGoal(club, league.clubIds.length, year).targetMaxPosition;
    const standings = computeLeagueStandings(league, save.season.fixtures);
    const row = standings.find((r) => r.clubId === club.id);
    const played = row?.played ?? 0;
    const totalRounds = Math.max(1, (league.clubIds.length - 1) * (league.roundRobinTurns ?? 2));
    const remainingRatio = Math.max(0, Math.min(1, (totalRounds - played) / totalRounds));

    if (row && played > 0 && row.position > baseGoal) {
      targetMaxPosition = Math.max(
        baseGoal,
        Math.min(
          league.clubIds.length,
          Math.round(row.position - (row.position - baseGoal) * remainingRatio),
        ),
      );
    } else {
      targetMaxPosition = baseGoal;
    }
  } else {
    targetMaxPosition = generateBoardGoal(club, 20, year).targetMaxPosition;
  }

  const goal: BoardGoal = {
    clubId: club.id,
    seasonYear: year,
    targetMaxPosition,
  };

  const existingIdx = save.boardGoals.findIndex(
    (g) => g.clubId === club.id && g.seasonYear === year,
  );
  if (existingIdx >= 0) {
    save.boardGoals[existingIdx] = goal;
  } else {
    save.boardGoals.push(goal);
  }

  return goal;
}

function createReplacementAiManager(
  save: SaveGame,
  club: Club,
  rng: SeededRng,
  seq: number,
): Manager {
  const first = AI_COACH_FIRST_NAMES[rng.nextInt(0, AI_COACH_FIRST_NAMES.length - 1)]!;
  const last = AI_COACH_LAST_NAMES[rng.nextInt(0, AI_COACH_LAST_NAMES.length - 1)]!;
  const baseId = `mgr_ai_${save.season.year}_${save.season.currentWeek}_${seq}`;
  const existingIds = new Set(save.database.managers.map((m) => m.id));
  let id = baseId;
  let extra = 1;
  while (existingIds.has(id)) {
    id = `${baseId}_${extra++}`;
  }

  const manager: Manager = {
    id,
    name: `${first} ${last}`,
    nationality: club.countryId,
    age: rng.nextInt(36, 58),
    isHuman: false,
    clubId: club.id,
    nationalTeamId: null,
    rankingPoints: Math.max(20, Math.round(club.reputation * 1.4)),
    titlesCount: 0,
    isFormerPlayer: false,
    careerHistory: [],
    matchesAtCurrentClub: 0,
    unemployedWeeks: 0,
    boardWarningActive: false,
  };
  save.database.managers.push(manager);
  return manager;
}

/**
 * Preenche vagas abertas de clubes operados por interino em ate 4 rodadas.
 * Prioriza tecnicos desempregados da IA antes de criar um novo tecnico.
 */
export function fillClubManagerVacancies(
  save: SaveGame,
  rng: SeededRng,
  options?: { forceFillAll?: boolean; skipClubIds?: ReadonlySet<string> },
): InterimHiringEvent[] {
  const hirings: InterimHiringEvent[] = [];
  const employedClubIds = new Set<string>();
  for (const mgr of save.database.managers) {
    if (mgr.clubId) {
      employedClubIds.add(mgr.clubId);
    }
  }

  for (const trackedClubId of Object.keys(save.clubVacancyWeeks)) {
    if (employedClubIds.has(trackedClubId)) {
      delete save.clubVacancyWeeks[trackedClubId];
    }
  }

  const vacantClubs = save.database.clubs
    .filter((club) => !employedClubIds.has(club.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  let createdSeq = 1;
  const year = save.season.year;
  const week = save.season.currentWeek;

  for (const club of vacantClubs) {
    if (!options?.forceFillAll && options?.skipClubIds?.has(club.id)) {
      continue;
    }

    const nextVacancyWeeks = (save.clubVacancyWeeks[club.id] ?? 0) + 1;
    save.clubVacancyWeeks[club.id] = nextVacancyWeeks;

    const hireChance = options?.forceFillAll
      ? 1
      : nextVacancyWeeks >= MAX_INTERIM_WEEKS
        ? 1
        : nextVacancyWeeks / MAX_INTERIM_WEEKS;

    if (rng.next() >= hireChance) {
      continue;
    }

    const freeAiManagers = save.database.managers.filter((m) => {
      if (m.isHuman || m.clubId !== null) return false;
      const recentlyFiredHere = m.careerHistory.some(
        (entry) =>
          entry.clubId === club.id && entry.reason === 'demitido' && entry.toYear === year,
      );
      return !recentlyFiredHere;
    });

    let chosenManager: Manager;
    let wasExistingFreeAgent = false;

    if (freeAiManagers.length > 0) {
      chosenManager = rng.pickWeighted(
        freeAiManagers.map((mgr) => {
          const repGap = Math.abs(getMaxCompatibleClubReputation(mgr.rankingPoints) - club.reputation);
          const countryBonus = mgr.nationality === club.countryId ? 1.8 : 1;
          return {
            item: mgr,
            weight: Math.max(1, (45 - repGap) * countryBonus),
          };
        }),
      );
      wasExistingFreeAgent = true;
    } else {
      chosenManager = createReplacementAiManager(save, club, rng, createdSeq++);
    }

    chosenManager.clubId = club.id;
    chosenManager.matchesAtCurrentClub = 0;
    chosenManager.unemployedWeeks = 0;
    chosenManager.boardWarningActive = false;
    openCareerEntry(chosenManager, club.id, year, week);

    club.fanTrust = Math.max(club.fanTrust, HONEYMOON_MIN_FAN_TRUST);
    delete save.clubVacancyWeeks[club.id];
    employedClubIds.add(club.id);

    hirings.push({
      managerId: chosenManager.id,
      managerName: chosenManager.name,
      clubId: club.id,
      clubName: club.name,
      wasExistingFreeAgent,
    });
  }

  return hirings;
}

/**
 * Avalia avisos de cargo ameacado (<30) e demissoes (<20 apos carencia de 5 jogos oficiais)
 * para tecnicos humanos e da IA apos cada rodada oficial, preenchendo vagas interinas em <= 4 rodadas.
 */
export function evaluateManagerDismissals(
  save: SaveGame,
  rng: SeededRng,
): CareerEvaluationOutcome {
  const dismissals: DismissalEvent[] = [];
  const warnings: WarningEvent[] = [];
  const justVacatedClubIds = new Set<string>();

  const year = save.season.year;
  const week = save.season.currentWeek;

  const compById = new Map(save.database.competitions.map((c) => [c.id, c]));
  const clubsById = new Map(save.database.clubs.map((c) => [c.id, c]));

  const playedOfficialClubIds = new Set<string>();
  for (const fixture of save.season.fixtures) {
    if (!fixture.played || fixture.week !== week) continue;
    const comp = compById.get(fixture.competitionId);
    if (!comp || comp.type === 'friendly') continue;
    playedOfficialClubIds.add(fixture.homeClubId);
    playedOfficialClubIds.add(fixture.awayClubId);
  }

  const orderedManagers = [...save.database.managers].sort((a, b) => a.id.localeCompare(b.id));

  for (const mgr of orderedManagers) {
    if (!mgr.clubId) continue;
    if (!playedOfficialClubIds.has(mgr.clubId)) continue;

    const club = clubsById.get(mgr.clubId);
    if (!club) continue;

    if (
      club.fanTrust < FIRING_TRUST_THRESHOLD &&
      mgr.matchesAtCurrentClub >= FIRING_GRACE_MATCHES
    ) {
      const firedClubId = club.id;
      const matchesPlayed = mgr.matchesAtCurrentClub;

      closeOpenCareerEntry(mgr, firedClubId, year, week, 'demitido');
      mgr.clubId = null;
      mgr.matchesAtCurrentClub = 0;
      mgr.unemployedWeeks = 0;
      mgr.boardWarningActive = false;
      // Vinculo com selecao nacional (mgr.nationalTeamId) permanece intacto.

      save.clubVacancyWeeks[firedClubId] = 0;
      justVacatedClubIds.add(firedClubId);
      save.jobOffers = save.jobOffers.filter((offer) => offer.managerId !== mgr.id);

      dismissals.push({
        managerId: mgr.id,
        managerName: mgr.name,
        clubId: firedClubId,
        clubName: club.name,
        fanTrust: club.fanTrust,
        matchesAtClub: matchesPlayed,
        isHuman: mgr.isHuman,
      });

      if (mgr.isHuman) {
        pushSaveMessage(
          save,
          {
            year,
            week,
            title: `Demissão confirmada: ${club.name}`,
            body: `Após ${matchesPlayed} partidas oficiais, a confiança da torcida caiu para ${club.fanTrust}% e a diretoria decidiu encerrar seu contrato. Aguarde novas propostas para retornar ao comando de um clube.`,
            category: 'diretoria',
            actionScreen: 'hub',
            actionLabel: 'Carreira Livre',
          },
          `fired_${firedClubId}`,
        );
      }
      continue;
    }

    if (club.fanTrust < WARNING_TRUST_THRESHOLD) {
      if (!mgr.boardWarningActive) {
        mgr.boardWarningActive = true;
        warnings.push({
          managerId: mgr.id,
          clubId: club.id,
          clubName: club.name,
          fanTrust: club.fanTrust,
          isHuman: mgr.isHuman,
        });
        if (mgr.isHuman) {
          pushSaveMessage(
            save,
            {
              year,
              week,
              title: 'Cargo ameaçado pela diretoria',
              body: `A confiança da torcida do ${club.name} caiu para ${club.fanTrust}%. Resultados imediatos são necessários para evitar sua demissão (limite: ${FIRING_TRUST_THRESHOLD}%).`,
              category: 'diretoria',
              actionScreen: 'hub',
              actionLabel: 'Ver Painel',
            },
            `warn_${club.id}`,
          );
        }
      }
    } else if (club.fanTrust >= WARNING_RESET_TRUST_THRESHOLD && mgr.boardWarningActive) {
      mgr.boardWarningActive = false;
    }
  }

  const hirings = fillClubManagerVacancies(save, rng, {
    skipClubIds: justVacatedClubIds,
  });

  return { dismissals, warnings, hirings };
}

/**
 * Gera ate 3 propostas simultaneas para um tecnico desempregado.
 * Chance por rodada: 25% + 5% * rodadas desempregado (teto 70%), expirando na rodada seguinte.
 */
export function generateUnemployedJobOffers(
  save: SaveGame,
  managerId: string,
  rng: SeededRng,
): JobOffer[] {
  const currentWeek = save.season.currentWeek;
  const currentYear = save.season.year;

  // Expira ofertas vencidas do tecnico
  save.jobOffers = save.jobOffers.filter(
    (offer) =>
      !(
        offer.managerId === managerId &&
        offer.kind === 'desempregado' &&
        offer.expiresWeek <= currentWeek
      ),
  );

  const manager = save.database.managers.find((m) => m.id === managerId);
  if (!manager || manager.clubId !== null) {
    return [];
  }

  const activeOffers = save.jobOffers.filter(
    (offer) => offer.managerId === managerId && offer.kind === 'desempregado',
  );
  if (activeOffers.length >= MAX_UNEMPLOYED_JOB_OFFERS) {
    return [];
  }

  const chance = calculateUnemployedOfferChance(manager.unemployedWeeks);
  if (rng.next() >= chance) {
    return [];
  }

  const managerByClubId = new Map<string, Manager>();
  for (const mgr of save.database.managers) {
    if (mgr.clubId) {
      managerByClubId.set(mgr.clubId, mgr);
    }
  }

  const activeOfferClubIds = new Set(activeOffers.map((o) => o.clubId));
  const maxRep = getMaxCompatibleClubReputation(manager.rankingPoints);

  const eligibleClubs = save.database.clubs.filter((club) => {
    if (activeOfferClubIds.has(club.id)) return false;
    if (club.reputation > maxRep) return false;

    const firedFromHereThisYear = manager.careerHistory.some(
      (entry) =>
        entry.clubId === club.id &&
        entry.reason === 'demitido' &&
        entry.toYear === currentYear,
    );
    if (firedFromHereThisYear) return false;

    const currentMgr = managerByClubId.get(club.id);
    if (!currentMgr) return true;
    return !currentMgr.isHuman && club.fanTrust < CRISIS_AI_TRUST_THRESHOLD;
  });

  if (eligibleClubs.length === 0) {
    return [];
  }

  const slotsAvailable = MAX_UNEMPLOYED_JOB_OFFERS - activeOffers.length;
  const targetCount = Math.min(
    slotsAvailable,
    eligibleClubs.length,
    Math.max(1, rng.nextInt(1, Math.min(3, eligibleClubs.length))),
  );

  const pool = [...eligibleClubs];
  const created: JobOffer[] = [];
  const expiresWeek = Math.min(52, currentWeek + 1);
  let seq = 1;

  for (let i = 0; i < targetCount && pool.length > 0; i++) {
    const chosen = rng.pickWeighted(
      pool.map((club) => {
        const isVacant = !managerByClubId.has(club.id);
        const sameCountry = club.countryId === manager.nationality;
        const weight = (isVacant ? 2 : 1) * (sameCountry ? 1.8 : 1) * Math.max(0.5, 1 + (club.reputation - 60) / 100);
        return { item: club, weight };
      }),
    );

    const idx = pool.findIndex((c) => c.id === chosen.id);
    if (idx >= 0) {
      pool.splice(idx, 1);
    }

    const offerId = `job_unemp_${currentYear}_${currentWeek}_${seq++}_${chosen.id}`;
    const offer: JobOffer = {
      id: offerId,
      clubId: chosen.id,
      managerId: manager.id,
      offeredClubReputation: chosen.reputation,
      kind: 'desempregado',
      expiresWeek,
    };
    save.jobOffers.push(offer);
    created.push(offer);
  }

  return created;
}

/**
 * Aceita uma proposta de contrato: assume o clube, desloca eventual tecnico da IA,
 * aplica lua de mel (>= 50%), gera meta proporcional e preserva eventual selecao nacional.
 */
export function acceptJobOffer(
  save: SaveGame,
  managerId: string,
  offerId: string,
): AcceptJobOfferResult {
  const offer = save.jobOffers.find((o) => o.id === offerId && o.managerId === managerId);
  if (!offer) {
    return { success: false, reason: 'Proposta não encontrada ou expirada.' };
  }

  const manager = save.database.managers.find((m) => m.id === managerId);
  if (!manager) {
    return { success: false, reason: 'Técnico não encontrado.' };
  }

  const targetClub = save.database.clubs.find((c) => c.id === offer.clubId);
  if (!targetClub) {
    return { success: false, reason: 'Clube da proposta não encontrado.' };
  }

  const year = save.season.year;
  const week = save.season.currentWeek;

  // Desloca o tecnico anterior da IA (se houver)
  let displacedManagerId: string | null = null;
  for (const other of save.database.managers) {
    if (other.id !== manager.id && other.clubId === targetClub.id) {
      closeOpenCareerEntry(other, targetClub.id, year, week, 'demitido');
      other.clubId = null;
      other.matchesAtCurrentClub = 0;
      other.unemployedWeeks = 0;
      other.boardWarningActive = false;
      displacedManagerId = other.id;
    }
  }

  // Se o tecnico aceitante estava empregado em outro clube, registra saida e vaga
  if (manager.clubId && manager.clubId !== targetClub.id) {
    const oldClubId = manager.clubId;
    closeOpenCareerEntry(manager, oldClubId, year, week, 'saida');
    save.clubVacancyWeeks[oldClubId] = 0;
  }

  manager.clubId = targetClub.id;
  manager.matchesAtCurrentClub = 0;
  manager.unemployedWeeks = 0;
  manager.boardWarningActive = false;
  openCareerEntry(manager, targetClub.id, year, week);

  targetClub.fanTrust = Math.max(targetClub.fanTrust, HONEYMOON_MIN_FAN_TRUST);
  delete save.clubVacancyWeeks[targetClub.id];

  const goal = generateProportionalBoardGoal(save, targetClub);

  // Remove ofertas do tecnico e outras ofertas apontando para o mesmo clube
  save.jobOffers = save.jobOffers.filter(
    (o) => o.managerId !== manager.id && o.clubId !== targetClub.id,
  );

  if (manager.isHuman) {
    pushSaveMessage(
      save,
      {
        year,
        week,
        title: `Novo desafio: ${targetClub.name}`,
        body: `Você assumiu o comando do ${targetClub.name}. A confiança da torcida está em ${targetClub.fanTrust}% (lua de mel) e a meta proporcional da diretoria para ${year} é terminar no Top ${goal.targetMaxPosition}.`,
        category: 'diretoria',
        actionScreen: 'hub',
        actionLabel: 'Ir ao Painel',
      },
      `hired_${targetClub.id}`,
    );
  }

  return {
    success: true,
    clubId: targetClub.id,
    displacedManagerId,
    goal,
  };
}

/**
 * Recusa uma proposta especifica ou descarta todas as propostas de desempregado do tecnico.
 */
export function rejectJobOffers(
  save: SaveGame,
  managerId: string,
  offerId?: string,
): number {
  const before = save.jobOffers.length;
  save.jobOffers = save.jobOffers.filter((offer) => {
    if (offer.managerId !== managerId || offer.kind !== 'desempregado') {
      return true;
    }
    if (offerId) {
      return offer.id !== offerId;
    }
    return false;
  });
  return before - save.jobOffers.length;
}
