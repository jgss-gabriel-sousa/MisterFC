import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleDatabasePack, validateDatabase } from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataRootDir = resolve(__dirname, '../../../data');

function readJson(dir: string, fileName: string): unknown {
  const filePath = resolve(dir, fileName);
  return JSON.parse(readFileSync(filePath, 'utf-8')) as unknown;
}

const packFolders = readdirSync(dataRootDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(resolve(dataRootDir, entry.name, 'manifest.json')))
  .map((entry) => entry.name)
  .sort();

if (packFolders.length === 0) {
  console.error(`Nenhum pacote encontrado em ${dataRootDir}`);
  process.exit(1);
}

let hasError = false;

for (const folder of packFolders) {
  const packDir = resolve(dataRootDir, folder);
  const rawPack = assembleDatabasePack({
    manifest: readJson(packDir, 'manifest.json') as Parameters<typeof assembleDatabasePack>[0]['manifest'],
    competitions: readJson(packDir, 'competitions.json') as Parameters<
      typeof assembleDatabasePack
    >[0]['competitions'],
    clubs: readJson(packDir, 'clubs.json') as Parameters<typeof assembleDatabasePack>[0]['clubs'],
    stadiums: readJson(packDir, 'stadiums.json') as Parameters<
      typeof assembleDatabasePack
    >[0]['stadiums'],
    sponsors: readJson(packDir, 'sponsors.json') as Parameters<
      typeof assembleDatabasePack
    >[0]['sponsors'],
    players: readJson(packDir, 'players.json') as Parameters<
      typeof assembleDatabasePack
    >[0]['players'],
    managers: readJson(packDir, 'managers.json') as Parameters<
      typeof assembleDatabasePack
    >[0]['managers'],
    rivalries: readJson(packDir, 'rivalries.json') as Parameters<
      typeof assembleDatabasePack
    >[0]['rivalries'],
  });

  const result = validateDatabase(rawPack);
  if (!result.valid || !result.data) {
    hasError = true;
    console.error(`Falha ao validar data/${folder}:`);
    for (const err of result.errors) {
      console.error(`- [${err.code}] ${err.path ? `(${err.path}) ` : ''}${err.message}`);
    }
    continue;
  }

  const totalRosterEntries = result.data.clubs.reduce((acc, c) => acc + (c.roster?.length ?? 0), 0);
  const era = result.data.manifest.eraRules;
  console.log(
    `[OK] data/${folder} (packId='${result.data.manifest.packId}', ano=${result.data.manifest.startYear}, ${era.pointsSystem.win}V/${era.maxSubstitutions}sub/WC${era.nationalTeams.worldCupTeams}): ${result.data.clubs.length} clubes, ${result.data.players.length} jogadores principais, ${totalRosterEntries} roster, ${result.data.competitions.length} competições, ${result.data.managers.length} técnicos, ${result.data.rivalries.length} rivalidades.`,
  );
}

if (hasError) {
  process.exit(1);
}
