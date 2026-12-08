import { createMatchSession } from './match-session.js';
import type { SeededRng } from './rng.js';
import type { MatchInput, MatchResult } from './schemas.js';

/**
 * Simula uma partida completa de forma pura e deterministica (sem I/O nem mutacao dos inputs).
 */
export function simulateMatch(input: MatchInput, injectedRng?: SeededRng): MatchResult {
  return createMatchSession(input, injectedRng).finish();
}
