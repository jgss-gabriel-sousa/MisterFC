import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, createMatchSession } from '@misterfc/engine';
import {
  advanceWeek,
  buildClubTeamSheet,
  buildFixtureMatchInput,
  computeLeagueStandings,
  createSaveGame,
  getClubFixtureForWeek,
  getNextClubFixture,
  recordCompletedMatchResult,
  type Club,
  type DatabasePack,
  type Manager,
  type Player,
} from '../src/index.js';

function createMiniLeaguePack(): DatabasePack {
  const clubIds = ['club_a', 'club_b', 'club_c', 'club_d'];
  const clubs: Club[] = [];
  const players: Player[] = [];
  const managers: Manager[] = [];

  for (const clubId of clubIds) {
    clubs.push({
      id: clubId,
      name: `Clube ${clubId}`,
      shortName: `C${clubId.slice(-1).toUpperCase()}`,
      countryId: 'country_bra',
      primaryColor: '#111111',
      secondaryColor: '#ffffff',
      stadiumName: `Arena ${clubId}`,
      stadiumCapacity: 30_000,
      pitchCondition: 'muitoBom',
      reputation: 75,
      fanTrust: 70,
      finances: {
        balance: 5_000_000,
        monthlyPayroll: 180_000,
        annualSponsorship: 3_000_000,
        ticketPrice: 50,
      },
      infrastructure: { estadio: 3, base: 3, dm: 3, olheiros: 3 },
      monthlyTrainingFocus: 'entrosamento',
      individualYouthFocusIds: [],
      defaultTactics: {
        formation: '4-4-2',
        postura: 'equilibrado',
        estiloPasse: 'misto',
        linhaDefensiva: 'media',
        intensidadeMarcacao: 'media',
        roleBySlot: {},
      },
      youthAcademyPlayerIds: [],
      hallOfFame: [],
    });

    managers.push({
      id: `mgr_${clubId}`,
      name: `Tecnico ${clubId}`,
      nationality: 'country_bra',
      age: 42,
      isHuman: clubId === 'club_a',
      clubId,
      nationalTeamId: null,
      rankingPoints: 50,
      titlesCount: 0,
      isFormerPlayer: false,
    });

    const positions: Array<'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'ATA'> = [
      'GOL',
      'GOL',
      'ZAG',
      'ZAG',
      'ZAG',
      'LAT',
      'LAT',
      'MEI',
      'MEI',
      'MEI',
      'MEI',
      'MEI',
      'ATA',
      'ATA',
      'ATA',
      'ATA',
    ];

    positions.forEach((pos, idx) => {
      const id = `${clubId}_p${idx + 1}`;
      const base = {
        id,
        name: `Jogador ${id}`,
        nationality: 'country_bra',
        age: 24,
        clubId,
        position: pos,
        secondaryPositions: [],
        preferredFoot: 'direito' as const,
        preferredSide: 'centro' as const,
        traits: ['lider' as const],
        currentAbility: 75,
        hiddenPotential: 80,
        marketValue: 2_000_000,
        moral: 80,
        energy: 100,
        status: 'disponivel' as const,
        injuryDaysRemaining: 0,
        suspensionGamesRemaining: 0,
        isYouth: false,
        starTier: 'nenhuma' as const,
        contract: {
          clubId,
          monthlyWage: 12_000,
          monthsRemaining: 12,
          durationMonths: 12 as const,
          releaseClause: 4_000_000,
          sellOnPercentage: 0,
          isOnLoan: false,
        },
        careerHistory: [],
      };
      if (pos === 'GOL') {
        players.push({
          ...base,
          isGoalkeeper: true,
          attributes: {
            reflexos: 75,
            jogoAereo: 74,
            saidaComPes: 70,
            agilidade: 75,
            fisico: 74,
            posicionamento: 76,
            defesaPenaltis: 72,
          },
        });
      } else {
        players.push({
          ...base,
          isGoalkeeper: false,
          attributes: {
            finalizacao: 75,
            passe: 75,
            drible: 74,
            defesa: 74,
            velocidade: 76,
            fisico: 75,
            visaoJogo: 74,
          },
        });
      }
    });
  }

  return {
    manifest: {
      schemaVersion: SCHEMA_VERSION,
      packId: 'mini_pack',
      packName: 'Mini Pack',
      author: 'Test',
      countries: [{ id: 'country_bra', name: 'Brasil', code: 'BRA', continent: 'americaSul' }],
    },
    competitions: [
      {
        id: 'comp_league',
        name: 'Liga Mini',
        shortName: 'LM',
        countryId: 'country_bra',
        type: 'league',
        divisionLevel: 1,
        minClubsRequired: 4,
        clubIds,
        roundRobinTurns: 2,
        tiebreakers: ['points', 'wins', 'goalDiff', 'goalsFor'],
        qualificationZones: [],
        cupStages: [],
        matchWeight: 1,
      },
    ],
    clubs,
    players,
    managers,
    rivalries: [],
  };
}

describe('Fluxo de partida humana interativa', () => {
  it('respeita CustomLineupOverride e registra partida humana sem duplicar no advanceWeek', () => {
    const save = createSaveGame(createMiniLeaguePack(), {
      saveId: 'save_human_flow',
      seed: 101,
      humanManagerIds: ['mgr_club_a'],
    });

    const clubA = save.database.clubs.find((c) => c.id === 'club_a')!;
    const clubAPlayers = save.database.players.filter((p) => p.clubId === 'club_a');
    const customStarters = [
      'club_a_p2',
      'club_a_p3',
      'club_a_p4',
      'club_a_p6',
      'club_a_p7',
      'club_a_p8',
      'club_a_p9',
      'club_a_p10',
      'club_a_p11',
      'club_a_p13',
      'club_a_p16',
    ];
    const customSheet = buildClubTeamSheet(clubA, clubAPlayers, {
      starterIds: customStarters,
      benchIds: ['club_a_p1', 'club_a_p5', 'club_a_p12', 'club_a_p14', 'club_a_p15'],
      roles: { club_a_p16: 'atacanteProfundidade' },
    });

    expect(customSheet.starters.map((s) => s.id)).toEqual(customStarters);
    expect(customSheet.starters[10]?.role).toBe('atacanteProfundidade');

    const fixture = getClubFixtureForWeek(save, 'club_a', 1);
    expect(fixture).toBeDefined();
    expect(getNextClubFixture(save, 'club_a')?.id).toBe(fixture!.id);

    const input = buildFixtureMatchInput(save, fixture!, { club_a: customSheet });
    expect(input).not.toBeNull();
    expect(input!.config.mode).toBe('full');

    const session = createMatchSession(input!);
    while (!session.getState().isFinished) {
      session.stepMinute();
    }
    const result = session.finish();

    const homeClubBefore = save.database.clubs.find((c) => c.id === fixture!.homeClubId)!;
    const balanceBefore = homeClubBefore.finances.balance;

    const recorded = recordCompletedMatchResult(save, fixture!.id, result);
    expect(recorded).toBe(true);
    expect(recordCompletedMatchResult(save, fixture!.id, result)).toBe(false);
    expect(fixture!.played).toBe(true);
    expect(fixture!.homeGoals).toBe(result.homeGoals);
    expect(fixture!.awayGoals).toBe(result.awayGoals);
    expect(homeClubBefore.finances.balance).toBeGreaterThan(balanceBefore);

    const trackerEntries = Object.values(save.playerSeasonStats).filter((t) => t.clubId === 'club_a');
    expect(trackerEntries.length).toBeGreaterThanOrEqual(11);

    // Avancar semana 1 deve manter o resultado exato da partida humana e simular o outro jogo da semana
    advanceWeek(save);
    expect(save.season.currentWeek).toBe(2);
    expect(fixture!.homeGoals).toBe(result.homeGoals);
    expect(fixture!.awayGoals).toBe(result.awayGoals);

    const comp = save.database.competitions[0]!;
    const standings = computeLeagueStandings(comp, save.season.fixtures);
    const totalPlayed = standings.reduce((sum, r) => sum + r.played, 0);
    expect(totalPlayed).toBe(4);
  });
});
