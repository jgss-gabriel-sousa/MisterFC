import { migrateAndValidateSaveGame, type SaveMigrationResult } from './migrations.js';
import type { SaveGame } from './save.js';

interface CompressionStreamLike {
  readonly readable: ReadableStream<Uint8Array>;
  readonly writable: WritableStream<Uint8Array>;
}

interface CompressionConstructorLike {
  new (format: 'gzip'): CompressionStreamLike;
}

interface GlobalWithStreams {
  CompressionStream?: CompressionConstructorLike;
  DecompressionStream?: CompressionConstructorLike;
}

const GZIP_MAGIC_0 = 0x1f;
const GZIP_MAGIC_1 = 0x8b;

function getStreamConstructors(): GlobalWithStreams {
  return globalThis as unknown as GlobalWithStreams;
}

async function pipeUint8Stream(
  input: Uint8Array,
  stream: CompressionStreamLike,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(input).then(() => writer.close());

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      totalLength += value.byteLength;
    }
  }

  await writePromise;

  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

/**
 * Serializa o SaveGame em JSON compacto (sem espaços supérfluos).
 */
export function serializeSaveCompact(save: SaveGame): string {
  return JSON.stringify(save);
}

/**
 * Faz o parse de uma string JSON, aplica migrações e valida com SaveGameSchema.
 */
export function deserializeSaveJson(rawJson: string): SaveMigrationResult<SaveGame> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson) as unknown;
  } catch {
    return { ok: false, error: 'Save inválido: JSON malformado.' };
  }
  return migrateAndValidateSaveGame(parsed);
}

/**
 * Comprime um SaveGame em gzip quando CompressionStream estiver disponível no runtime.
 */
export async function compressSaveBytes(
  save: SaveGame,
): Promise<{ bytes: Uint8Array; compressed: boolean }> {
  const json = serializeSaveCompact(save);
  const rawBytes = new TextEncoder().encode(json);
  const { CompressionStream: CompressionCtor } = getStreamConstructors();

  if (typeof CompressionCtor === 'function') {
    try {
      const gzBytes = await pipeUint8Stream(rawBytes, new CompressionCtor('gzip'));
      return { bytes: gzBytes, compressed: true };
    } catch {
      return { bytes: rawBytes, compressed: false };
    }
  }

  return { bytes: rawBytes, compressed: false };
}

/**
 * Descomprime bytes gzip (quando detectar magic bytes) ou lê UTF-8, migrando e validando o SaveGame.
 */
export async function decompressSaveBytes(
  bytes: Uint8Array,
): Promise<SaveMigrationResult<SaveGame>> {
  const isGzip = bytes.byteLength >= 2 && bytes[0] === GZIP_MAGIC_0 && bytes[1] === GZIP_MAGIC_1;
  let rawBytes = bytes;

  if (isGzip) {
    const { DecompressionStream: DecompressionCtor } = getStreamConstructors();
    if (typeof DecompressionCtor !== 'function') {
      return {
        ok: false,
        error: 'Runtime não suporta descompressão gzip (DecompressionStream ausente).',
      };
    }
    try {
      rawBytes = await pipeUint8Stream(bytes, new DecompressionCtor('gzip'));
    } catch {
      return { ok: false, error: 'Falha ao descomprimir arquivo de save gzip.' };
    }
  }

  const rawJson = new TextDecoder().decode(rawBytes);
  return deserializeSaveJson(rawJson);
}
