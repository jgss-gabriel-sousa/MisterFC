import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleDatabasePack, validateDatabase } from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataDir = resolve(__dirname, '../../../data/default');

function readJson(fileName: string): unknown {
  const filePath = resolve(dataDir, fileName);
  return JSON.parse(readFileSync(filePath, 'utf-8')) as unknown;
}

const rawPack = assembleDatabasePack({
  manifest: readJson('manifest.json') as Parameters<typeof assembleDatabasePack>[0]['manifest'],
  competitions: readJson('competitions.json') as Parameters<
    typeof assembleDatabasePack
  >[0]['competitions'],
  clubs: readJson('clubs.json') as Parameters<typeof assembleDatabasePack>[0]['clubs'],
  stadiums: readJson('stadiums.json') as Parameters<typeof assembleDatabasePack>[0]['stadiums'],
  sponsors: readJson('sponsors.json') as Parameters<typeof assembleDatabasePack>[0]['sponsors'],
  players: readJson('players.json') as Parameters<typeof assembleDatabasePack>[0]['players'],
  managers: readJson('managers.json') as Parameters<typeof assembleDatabasePack>[0]['managers'],
  rivalries: readJson('rivalries.json') as Parameters<typeof assembleDatabasePack>[0]['rivalries'],
});

const result = validateDatabase(rawPack);

if (!result.valid || !result.data) {
  console.error('Falha ao validar data/default:');
  for (const err of result.errors) {
    console.error(`- [${err.code}] ${err.path ? `(${err.path}) ` : ''}${err.message}`);
  }
  process.exit(1);
}

const totalRosterEntries = result.data.clubs.reduce((acc, c) => acc + (c.roster?.length ?? 0), 0);
console.log(
  `Pacote '${result.data.manifest.packId}' válido: ${result.data.clubs.length} clubes, ${result.data.players.length} jogadores principais, ${totalRosterEntries} entradas de elenco (roster), ${result.data.competitions.length} competições, ${result.data.managers.length} técnicos, ${result.data.rivalries.length} rivalidades.`,
);
