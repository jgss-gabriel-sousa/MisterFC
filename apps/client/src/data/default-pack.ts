import {
  assembleDatabasePack,
  createSaveGame,
  validateDatabase,
  type Club,
  type CompetitionRule,
  type DatabaseManifest,
  type DatabasePack,
  type Manager,
  type Player,
  type Rivalry,
  type SaveGame,
  type SponsorCatalogEntry,
  type Stadium,
} from '@misterfc/world';
import rawManifest from '../../../../data/default/manifest.json';
import rawCompetitions from '../../../../data/default/competitions.json';
import rawClubs from '../../../../data/default/clubs.json';
import rawStadiums from '../../../../data/default/stadiums.json';
import rawSponsors from '../../../../data/default/sponsors.json';
import rawPlayers from '../../../../data/default/players.json';
import rawManagers from '../../../../data/default/managers.json';
import rawRivalries from '../../../../data/default/rivalries.json';

function loadAndValidateDefaultPack(): DatabasePack {
  const assembled = assembleDatabasePack({
    manifest: rawManifest as DatabaseManifest,
    competitions: rawCompetitions as CompetitionRule[],
    clubs: rawClubs as Club[],
    stadiums: rawStadiums as Stadium[],
    sponsors: rawSponsors as SponsorCatalogEntry[],
    players: rawPlayers as Player[],
    managers: rawManagers as Manager[],
    rivalries: rawRivalries as Rivalry[],
  });

  const validation = validateDatabase(assembled);
  if (!validation.valid || !validation.data) {
    const firstMsg = validation.errors[0]?.message ?? 'Erro ao validar pacote default_br.';
    throw new Error(`Pacote padrão inválido: ${firstMsg}`);
  }
  return validation.data;
}

export const DEFAULT_DATABASE_PACK: DatabasePack = loadAndValidateDefaultPack();

export function createInitialSave(clubId = 'club_flamengo', seed = 20260101): SaveGame {
  const pack = structuredClone(DEFAULT_DATABASE_PACK);
  const targetClub = pack.clubs.find((c) => c.id === clubId) ?? pack.clubs[0]!;

  let humanMgr = pack.managers.find((m) => m.clubId === targetClub.id);
  for (const mgr of pack.managers) {
    mgr.isHuman = false;
  }

  if (!humanMgr) {
    humanMgr = {
      id: `mgr_human_${targetClub.id}`,
      name: 'Você (Treinador)',
      nationality: targetClub.countryId,
      age: 36,
      isHuman: true,
      clubId: targetClub.id,
      nationalTeamId: null,
      rankingPoints: 50,
      titlesCount: 0,
      isFormerPlayer: false,
      careerHistory: [],
      matchesAtCurrentClub: 0,
      unemployedWeeks: 0,
      boardWarningActive: false,
    };
    pack.managers.push(humanMgr);
  } else {
    humanMgr.isHuman = true;
  }

  return createSaveGame(pack, {
    saveId: `save_${targetClub.id}`,
    seed,
    startYear: 2026,
    humanManagerIds: [humanMgr.id],
  });
}
