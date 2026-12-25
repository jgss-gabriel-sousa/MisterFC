import { describe, expect, it } from 'vitest';
import {
  calculateMatchManagerPoints,
  compressOldArchives,
  computeSeasonAwards,
  getClubTitlePoints,
  getManagerPlacementBonus,
  makeHeadToHeadKey,
  recordClubPointsMatch,
  recordHeadToHead,
  sortClubPointsRanking,
  sortManagerRanking,
  updateClubHallOfFame,
  type Club,
  type ClubPointsRankingEntry,
  type Manager,
  type Player,
  type PlayerSeasonTracker,
  type SeasonArchive,
} from '../src/index.js';

describe('rankings, premiacoes e memoria historica', () => {
  it('calcula pontuacao oficial de tecnicos, clubes e criterios de desempate', () => {
    expect(calculateMatchManagerPoints('win', 1, 'league', true)).toBe(4);
    expect(getManagerPlacementBonus('league', 1, 1)).toBe(25);
    expect(getManagerPlacementBonus('continental', 1, 1, false)).toBe(30);
    expect(getManagerPlacementBonus('continental', 1, 1, true)).toBe(20);
    expect(getClubTitlePoints('continental', 1, 1, false)).toBe(20);
    expect(getClubTitlePoints('recopa', 1, 1)).toBe(3);

    const managers: Manager[] = [
      { id: 'm1', name: 'Carlos', nationality: 'country_bra', age: 45, isHuman: false, clubId: 'c1', nationalTeamId: null, rankingPoints: 100, titlesCount: 1, isFormerPlayer: false, careerHistory: [], matchesAtCurrentClub: 0, unemployedWeeks: 0, boardWarningActive: false },
      { id: 'm2', name: 'Andre', nationality: 'country_bra', age: 50, isHuman: true, clubId: 'c2', nationalTeamId: null, rankingPoints: 100, titlesCount: 3, isFormerPlayer: false, careerHistory: [], matchesAtCurrentClub: 0, unemployedWeeks: 0, boardWarningActive: false },
    ];
    expect(sortManagerRanking(managers)[0]!.id).toBe('m2');

    const clubRanking: Record<string, ClubPointsRankingEntry> = {};
    recordClubPointsMatch(clubRanking, 'c1', 'c2', 3, 1);
    recordClubPointsMatch(clubRanking, 'c2', 'c3', 1, 1);
    const sortedClubs = sortClubPointsRanking(Object.values(clubRanking));
    expect(sortedClubs[0]!.clubId).toBe('c1');
    expect(sortedClubs[0]!.points).toBe(3);
  });

  it('calcula Bola de Prata e Ouro respeitando corte minimo de jogos na posicao natural', () => {
    const players = new Map<string, Player>([
      [
        'p_gk',
        {
          id: 'p_gk',
          name: 'Goleiro Top',
          nationality: 'country_bra',
          age: 26,
          clubId: 'c1',
          position: 'GOL',
          secondaryPositions: [],
          preferredFoot: 'direito',
          preferredSide: 'centro',
          traits: ['lider'],
          currentAbility: 84,
          hiddenPotential: 86,
          marketValue: 1000000,
          moral: 80,
          energy: 100,
          status: 'disponivel',
          injuryDaysRemaining: 0,
          suspensionGamesRemaining: 0,
          isYouth: false,
          starTier: 'nenhuma',
          contract: { clubId: 'c1', monthlyWage: 50000, monthsRemaining: 12, durationMonths: 12, releaseClause: 2000000, sellOnPercentage: 0, isOnLoan: false },
          careerHistory: [],
          isGoalkeeper: true,
          attributes: { reflexos: 85, jogoAereo: 82, saidaComPes: 75, agilidade: 80, fisico: 80, posicionamento: 86, defesaPenaltis: 85 },
        },
      ],
    ]);

    const trackers: PlayerSeasonTracker[] = [
      // Apenas 12 jogos em liga de 20 clubes -> inelegivel (corte = 16)
      { playerId: 'p_sub', clubId: 'c1', naturalPosition: 'ATA', matchesInNaturalPos: 12, goals: 14, assists: 2, ratingSum: 114, ratingCount: 12 },
      { playerId: 'p_gk', clubId: 'c1', naturalPosition: 'GOL', matchesInNaturalPos: 20, goals: 0, assists: 0, ratingSum: 158, ratingCount: 20 },
    ];

    const awards = computeSeasonAwards(trackers, players, 20);
    expect(awards.minimumMatchesRequired).toBe(16);
    expect(awards.goldenBallPlayerId).toBe('p_gk');
    expect(awards.silverBallPlayerIds.GOL).toBe('p_gk');
    expect(awards.silverBallPlayerIds.ATA).toBeUndefined();
  });

  it('registra confrontos diretos, Hall da Fama e comprime arquivos antigos preservando historico essencial', () => {
    const h2h = {};
    recordHeadToHead(h2h, 'club_b', 'club_a', 2, 1);
    const key = makeHeadToHeadKey('club_a', 'club_b');
    expect((h2h as Record<string, { clubBWins: number }>)[key]!.clubBWins).toBe(1);

    const club: Club = {
      id: 'c1',
      name: 'Clube 1',
      shortName: 'CL1',
      countryId: 'country_bra',
      primaryColor: '#111111',
      secondaryColor: '#ffffff',
      stadiumId: 'stad_c1',
      stadiumUsage: {
        leaseModel: 'fixoMensal',
        leaseValue: 0,
        ticketShare: 1,
        startYear: 2026,
        endYear: 2125,
        isLongConcession: false,
        namingRightsShare: 1,
      },
      reputation: 80,
      fanTrust: 80,
      finances: { balance: 1000000, monthlyPayroll: 100000, ticketPrice: 50 },
      sponsorships: [],
      delegation: { financas: false, estadio: false, patrocinios: false, directorId: null },
      infrastructure: { estadio: 3, base: 3, dm: 3, olheiros: 3 },
      monthlyTrainingFocus: 'entrosamento',
      individualYouthFocusIds: [],
      defaultTactics: { formation: '4-4-2', postura: 'equilibrado', estiloPasse: 'misto', linhaDefensiva: 'media', intensidadeMarcacao: 'media', roleBySlot: {} },
      youthAcademyPlayerIds: [],
      hallOfFame: [],
    };
    const playersMap = new Map<string, Player>();
    updateClubHallOfFame(
      club,
      [{ playerId: 'p_1', clubId: 'c1', naturalPosition: 'ATA', matchesInNaturalPos: 30, goals: 22, assists: 5, ratingSum: 225, ratingCount: 30 }],
      playersMap,
      true,
    );
    expect(club.hallOfFame[0]!.titles).toBe(1);

    const archives: SeasonArchive[] = [
      {
        year: 2026,
        competitionId: 'comp_serie_b',
        championClubId: 'c1',
        runnerUpClubId: 'c2',
        goldenBallPlayerId: 'p_1',
        silverBallPlayerIds: { ATA: 'p_1' },
        standings: [{ clubId: 'c1', position: 1, points: 70, played: 38, wins: 21, draws: 7, losses: 10, goalsFor: 60, goalsAgainst: 35 }],
        topScorers: [{ playerId: 'p_1', playerName: 'Art', clubId: 'c1', goals: 22 }],
        detailedFixtures: [
          { id: 'fx_1', competitionId: 'comp_serie_b', round: 1, week: 1, homeClubId: 'c1', awayClubId: 'c2', neutralVenue: false, isKnockout: false, played: true, homeGoals: 2, awayGoals: 1 },
        ],
        isPrimaryLeague: false,
        isCompressed: false,
        detailedFixtureCount: 1,
      },
    ];

    const compressed = compressOldArchives(archives, 2032, 5);
    expect(compressed[0]!.isCompressed).toBe(true);
    expect(compressed[0]!.detailedFixtures).toEqual([]);
    expect(compressed[0]!.championClubId).toBe('c1');
    expect(compressed[0]!.topScorers[0]!.goals).toBe(22);
    expect(compressed[0]!.standings).toHaveLength(1);
  });
});
