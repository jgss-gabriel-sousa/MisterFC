import { HOME_ATTENDANCE_FACTOR_DIVISOR } from './constants.js';
import type { MatchConfig, TeamSheet } from './schemas.js';

export interface AttendanceResult {
  attendance: number;
  homeFactor: number;
}

/**
 * Calcula publico presente e fator de mandante sem vantagens ocultas em campo neutro.
 */
export function calculateAttendanceAndHomeFactor(
  home: TeamSheet,
  away: TeamSheet,
  config: MatchConfig,
): AttendanceResult {
  const capacity = Math.max(0, config.stadiumCapacity);
  if (capacity === 0) {
    return { attendance: 0, homeFactor: 1 };
  }

  let rawAttendance: number;

  if (config.neutralVenue) {
    const homeBase = ((home.reputation * home.fanTrust) / 10_000) * capacity;
    const awayBase = ((away.reputation * away.fanTrust) / 10_000) * capacity;
    rawAttendance = (homeBase + awayBase) / 2;
  } else {
    const homeBase = ((home.reputation * home.fanTrust) / 10_000) * capacity;
    const repDiff = away.reputation - home.reputation;
    const awayAppeal =
      repDiff > 0 ? 1 + Math.pow(repDiff, 1.5) / 100 : 1 - (home.reputation - away.reputation) / 100;
    const weightFactor = (Math.pow(config.matchWeight / 2.5, 2) + 1) / 2;
    rawAttendance = homeBase * Math.max(0.25, awayAppeal) * Math.max(0.5, weightFactor);
  }

  if (config.isFinal) {
    rawAttendance = (capacity + Math.min(capacity, rawAttendance)) / 2;
  }

  const attendance = Math.max(0, Math.min(capacity, Math.round(rawAttendance)));
  const homeFactor = config.neutralVenue ? 1 : 1 + attendance / HOME_ATTENDANCE_FACTOR_DIVISOR;

  return { attendance, homeFactor };
}
