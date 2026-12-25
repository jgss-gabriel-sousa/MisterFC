import type { SeededRng } from '@misterfc/engine';
import type {
  Club,
  ClubDelegation,
  DatabasePack,
  Director,
  DirectorProfile,
  SaveGame,
  SavedGameMessage,
} from '../schemas/index.js';
import {
  getInfrastructureNeutralUpkeep,
  getInfrastructureQuality,
  setInfrastructureInvestment,
  type InfrastructurePillar,
} from './infrastructure.js';
import { postFinanceTransaction } from './ledger.js';
import {
  autoFillClubSponsorships,
  getClubPrimaryDivisionLevel,
  negotiateSponsorshipOffer,
} from './sponsorships.js';
import {
  canClubUpgradeStadium,
  canClubUseStadiumNamingRights,
  getClubStadium,
  isClubStadiumOwner,
  negotiateStadiumLease,
  negotiateStadiumNamingRights,
  quoteStadiumWork,
  startStadiumWork,
} from './stadiums.js';

const DIRECTOR_FIRST_NAMES = [
  'Alberto',
  'Henrique',
  'Cláudio',
  'Marcelo',
  'Sérgio',
  'Fernando',
  'Renato',
  'Gustavo',
  'Rogério',
  'Maurício',
  'Eduardo',
  'André',
  'Paulo',
  'Roberto',
  'Luís',
] as const;

const DIRECTOR_LAST_NAMES = [
  'Nogueira',
  'Bastos',
  'Vasconcelos',
  'Ferreira',
  'Camargo',
  'Rezende',
  'Peixoto',
  'Moraes',
  'Tavares',
  'Mendes',
  'Azevedo',
  'Ramos',
  'Carvalho',
  'Monteiro',
  'Dantas',
] as const;

const MAX_SAVED_MESSAGES = 60;

export const DIRECTOR_PROFILE_LABELS: Readonly<Record<DirectorProfile, string>> = {
  conservador: 'Conservador',
  equilibrado: 'Equilibrado',
  agressivo: 'Agressivo',
};

export function generateInitialDirectors(
  database: Pick<DatabasePack, 'manifest'>,
  rng: SeededRng,
): Director[] {
  const profiles: DirectorProfile[] = ['conservador', 'equilibrado', 'agressivo'];
  const defaultCountry = database.manifest.countries[0]?.id ?? 'country_bra';
  const directors: Director[] = [];

  for (let i = 0; i < 15; i++) {
    const profile = profiles[i % profiles.length]!;
    const competence = 52 + ((i * 7) % 40) + rng.nextInt(0, 3);
    const clampedComp = Math.max(50, Math.min(95, competence));
    const monthlySalary = Math.round(35_000 + (clampedComp - 50) * 3_200);
    const first = DIRECTOR_FIRST_NAMES[i % DIRECTOR_FIRST_NAMES.length]!;
    const last = DIRECTOR_LAST_NAMES[(i * 3) % DIRECTOR_LAST_NAMES.length]!;

    directors.push({
      id: `dir_${String(i + 1).padStart(2, '0')}`,
      name: `${first} ${last}`,
      nationality: defaultCountry,
      age: rng.nextInt(34, 62),
      profile,
      competence: clampedComp,
      monthlySalary,
      clubId: null,
    });
  }

  return directors;
}

/**
 * Reserva minima de caixa que o Gestor Delegado jamais fura com gastos discricionarios.
 */
export function getDirectorMinCashReserve(club: Club, profile: DirectorProfile): number {
  const payroll = Math.max(200_000, club.finances.monthlyPayroll);
  if (profile === 'conservador') {
    return Math.round(Math.max(1_500_000, payroll * 4.5));
  }
  if (profile === 'agressivo') {
    return Math.round(Math.max(500_000, payroll * 1.2));
  }
  return Math.round(Math.max(1_000_000, payroll * 2.5));
}

export function hireDirector(
  save: SaveGame,
  clubId: string,
  directorId: string,
): { success: boolean; reason?: string } {
  const club = save.database.clubs.find((c) => c.id === clubId);
  const director = save.directors.find((d) => d.id === directorId);
  if (!club || !director) {
    return { success: false, reason: 'Clube ou diretor não encontrado.' };
  }
  if (director.clubId && director.clubId !== clubId) {
    return { success: false, reason: 'Este diretor já está empregado em outro clube.' };
  }

  // Dispensa eventual diretor anterior
  if (club.delegation.directorId && club.delegation.directorId !== directorId) {
    const prev = save.directors.find((d) => d.id === club.delegation.directorId);
    if (prev) prev.clubId = null;
  }

  director.clubId = clubId;
  club.delegation.directorId = directorId;
  return { success: true };
}

export function fireDirector(
  save: SaveGame,
  clubId: string,
): { success: boolean; reason?: string } {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }
  if (!club.delegation.directorId) {
    return { success: false, reason: 'Nenhum diretor contratado neste clube.' };
  }
  const director = save.directors.find((d) => d.id === club.delegation.directorId);
  if (director) {
    const severance = Math.round(director.monthlySalary * 1.5);
    if (severance > 0) {
      postFinanceTransaction(save, club.id, 'multasRescisorias', -severance, {
        refId: director.id,
        description: `Rescisão diretor ${director.name}`,
      });
    }
    director.clubId = null;
  }

  club.delegation = {
    financas: false,
    estadio: false,
    patrocinios: false,
    directorId: null,
  };
  return { success: true };
}

export function updateClubDelegation(
  save: SaveGame,
  clubId: string,
  patch: Partial<Pick<ClubDelegation, 'financas' | 'estadio' | 'patrocinios'>>,
): { success: boolean; reason?: string } {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { success: false, reason: 'Clube não encontrado.' };
  }

  const wantsAny =
    patch.financas === true ||
    patch.estadio === true ||
    patch.patrocinios === true;
  if (wantsAny && !club.delegation.directorId) {
    return {
      success: false,
      reason: 'Contrate um Gestor Delegado antes de ativar a delegação automática.',
    };
  }

  club.delegation = {
    ...club.delegation,
    ...patch,
  };
  return { success: true };
}

function pushDirectorReportMessage(
  save: SaveGame,
  club: Club,
  year: number,
  month: number,
  actions: ReadonlyArray<string>,
  reserveFloor: number,
): void {
  const week = save.season.currentWeek;
  const id = `msg_dir_${year}_${month}_${club.id}`;
  if (save.messages.some((m) => m.id === id)) return;

  const summary =
    actions.length > 0
      ? actions.join(' · ')
      : 'Operação mantida estável dentro da reserva mínima de caixa.';
  const msg: SavedGameMessage = {
    id,
    year,
    week,
    title: `Relatório Mensal do Gestor (${club.name})`,
    body: `${summary} Reserva mínima protegida: R$ ${(reserveFloor / 1_000_000).toFixed(2)}M.`,
    category: 'clube',
    read: false,
    actionScreen: 'finances',
    actionLabel: 'Ver Finanças',
  };
  save.messages = [msg, ...save.messages].slice(0, MAX_SAVED_MESSAGES);
}

/**
 * Funcao pura compartilhada entre clubes da IA e clubes humanos com delegacao ativa.
 * TRAVAS ABSOLUTAS:
 * - Nunca compra, vende ou renova atletas.
 * - Nunca inicia gasto discricionario que derrube o caixa abaixo de `getDirectorMinCashReserve`.
 */
export function runAutoFinanceManagement(
  save: SaveGame,
  clubId: string,
  profile: DirectorProfile,
  rng: SeededRng,
  options?: {
    areas?: { financas: boolean; estadio: boolean; patrocinios: boolean };
    emitReport?: boolean;
    year?: number;
    month?: number;
  },
): string[] {
  const club = save.database.clubs.find((c) => c.id === clubId);
  if (!club) return [];

  const areas = options?.areas ?? {
    financas: true,
    estadio: true,
    patrocinios: true,
  };
  const reserveFloor = getDirectorMinCashReserve(club, profile);
  const actions: string[] = [];
  const stadium = getClubStadium(save.database, club);
  const year = options?.year ?? save.season.year;
  const month = options?.month ?? Math.max(1, Math.floor((save.season.currentWeek - 1) / 4) + 1);

  // 1) Financas: ajuste de ingresso e investimento em infraestrutura respeitando a reserva
  if (areas.financas) {
    const targetTicket = Math.max(
      25,
      Math.min(
        160,
        Math.round(
          (club.reputation * 0.9 + club.fanTrust * 0.25) *
            (profile === 'agressivo' ? 1.08 : profile === 'conservador' ? 0.95 : 1),
        ),
      ),
    );
    if (Math.abs(club.finances.ticketPrice - targetTicket) >= 5) {
      club.finances.ticketPrice = targetTicket;
      actions.push(`Ingresso ajustado para R$ ${targetTicket}`);
    }

    const surplus = Math.max(0, club.finances.balance - reserveFloor);
    const qualities = getInfrastructureQuality(club);
    const canUpgradeStad = canClubUpgradeStadium(club, stadium);
    const pillars: InfrastructurePillar[] = ['estadio', 'base', 'dm', 'olheiros'];

    const investFactor =
      profile === 'agressivo' ? 0.08 : profile === 'equilibrado' ? 0.05 : 0.025;
    const extraBudgetPerPillar = Math.floor((surplus * investFactor) / 4);

    for (const pillar of pillars) {
      if (pillar === 'estadio' && !canUpgradeStad) {
        setInfrastructureInvestment(club, pillar, 0);
        continue;
      }
      const neutral = getInfrastructureNeutralUpkeep(qualities[pillar]);
      if (club.finances.balance <= reserveFloor) {
        setInfrastructureInvestment(club, pillar, Math.round(neutral * 0.85));
      } else {
        setInfrastructureInvestment(club, pillar, neutral + extraBudgetPerPillar);
      }
    }
  }

  // 2) Patrocinios de camisa: aceita ofertas pendentes ou preenche espacos livres
  if (areas.patrocinios) {
    const pending = save.sponsorshipOffers.filter(
      (o) =>
        o.clubId === club.id && (o.status === 'pending' || o.status === 'countered'),
    );
    let signedCount = 0;
    for (const offer of pending) {
      const res = negotiateSponsorshipOffer(save, offer.id, { action: 'accept' });
      if (res.success && res.contract) {
        signedCount += 1;
      }
    }
    const divLevel = getClubPrimaryDivisionLevel(save, club.id);
    const filled = autoFillClubSponsorships(save, club, divLevel, rng);
    if (signedCount + filled > 0) {
      actions.push(`${signedCount + filled} espaço(s) de patrocínio preenchido(s)`);
    }
  }

  // 3) Estadio: renegocia arrendamento vencendo, naming rights em estadio proprio e obras seguras
  if (areas.estadio) {
    if (!isClubStadiumOwner(club, stadium) && club.stadiumUsage.endYear <= year) {
      const leaseRes = negotiateStadiumLease(save, club.id, {
        leaseModel: profile === 'conservador' ? 'percentualBilheteria' : 'fixoMensal',
        durationYears: 3,
        requestLongConcession: false,
      });
      if (leaseRes.success) {
        actions.push(`Arrendamento de ${stadium.name} renovado`);
      }
    }

    if (canClubUseStadiumNamingRights(club, stadium) && !stadium.namingRights && club.reputation >= 74) {
      const nrVal = Math.round(club.reputation * 35_000);
      const nrRes = negotiateStadiumNamingRights(save, club.id, {
        sponsorName: 'Solaris Arena',
        annualValue: nrVal,
        durationYears: 5,
      });
      if (nrRes.success) {
        actions.push(`Naming rights assinado para ${stadium.name}`);
      }
    }

    // D8: clubes com caixa bem acima da reserva reinvestem em modernizacao/expansao do estadio proprio
    if (
      isClubStadiumOwner(club, stadium) &&
      !stadium.activeWork &&
      club.finances.balance > reserveFloor + 18_000_000
    ) {
      const preferredKind =
        stadium.structureQuality < 82
          ? 'modernizacao'
          : !stadium.hasRoof
            ? 'cobertura'
            : stadium.capacity < 65_000 && profile !== 'conservador'
              ? 'expansaoCapacidade'
              : null;
      if (preferredKind) {
        const quote = quoteStadiumWork(stadium, preferredKind);
        if (club.finances.balance - quote.downPayment > reserveFloor + 5_000_000) {
          const started = startStadiumWork(save, club.id, preferredKind);
          if (started.success) {
            actions.push(`Obra iniciada: ${quote.description}`);
          }
        }
      }
    }
  }

  if (options?.emitReport) {
    pushDirectorReportMessage(save, club, year, month, actions, reserveFloor);
  }

  return actions;
}
