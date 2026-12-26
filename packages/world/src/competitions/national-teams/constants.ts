import type { PlayerRole, PrimaryPosition } from '@misterfc/engine';
import type { Continent } from '../../schemas/index.js';

export const NATIONAL_SQUAD_MAX_SIZE = 23;
export const WORLD_CUP_TARGET_TEAMS = 48;

export const SQUAD_POSITION_QUOTAS: Readonly<Record<PrimaryPosition, number>> = {
  GOL: 3,
  ZAG: 4,
  LAT: 4,
  MEI: 7,
  ATA: 5,
};

export const BASELINE_COUNTRY_STRENGTH: Readonly<Record<string, number>> = {
  country_bra: 84,
  country_arg: 85,
  country_fra: 85,
  country_esp: 84,
  country_eng: 83,
  country_ger: 82,
  country_por: 82,
  country_ned: 80,
  country_ita: 80,
  country_bel: 79,
  country_uru: 79,
  country_cro: 78,
  country_col: 79,
  country_sui: 76,
  country_den: 76,
  country_mar: 77,
  country_sen: 76,
  country_jpn: 76,
  country_kor: 75,
  country_mex: 76,
  country_usa: 76,
  country_ecu: 75,
  country_chi: 74,
  country_par: 74,
  country_per: 72,
  country_ven: 72,
  country_bol: 69,
  country_aut: 75,
  country_pol: 75,
  country_swe: 74,
  country_nor: 76,
  country_srb: 75,
  country_ukr: 75,
  country_tur: 76,
  country_sco: 73,
  country_cze: 74,
  country_can: 74,
  country_crc: 71,
  country_jam: 70,
  country_nga: 75,
  country_civ: 75,
  country_cmr: 74,
  country_egy: 75,
  country_gha: 73,
  country_ang: 70,
  country_aus: 73,
  country_irn: 74,
  country_ksa: 71,
  country_nzl: 69,
};

export const CONTINENTAL_CUP_META: Readonly<
  Partial<Record<Continent, { name: string; slug: string }>>
> = {
  americaSul: { name: 'Copa América', slug: 'copa_america' },
  europa: { name: 'Eurocopa', slug: 'eurocopa' },
  americaNorte: { name: 'Copa Ouro', slug: 'copa_ouro' },
  africa: { name: 'Copa Africana de Nações', slug: 'copa_africa' },
  asia: { name: 'Copa da Ásia', slug: 'copa_asia' },
};

export const NATIONS_LEAGUE_LABELS: Readonly<Partial<Record<Continent, string>>> = {
  europa: 'Liga das Nações da Europa',
  americaSul: 'Liga das Nações Sul-Americana',
  americaNorte: 'Liga das Nações Concacaf',
  africa: 'Liga das Nações Africana',
  asia: 'Liga das Nações da Ásia',
};

export const CONTINENT_WORLD_CUP_QUOTAS: Readonly<Partial<Record<Continent, number>>> = {
  europa: 16,
  africa: 9,
  asia: 8,
  americaSul: 7,
  americaNorte: 6,
  oceania: 2,
};

export const WORLD_CUP_QUOTA_PRESETS: Readonly<
  Record<16 | 24 | 32 | 48, Readonly<Partial<Record<Continent, number>>>>
> = {
  16: {
    europa: 6,
    americaSul: 4,
    africa: 2,
    asia: 2,
    americaNorte: 1,
    oceania: 1,
  },
  24: {
    europa: 10,
    americaSul: 4,
    africa: 4,
    asia: 3,
    americaNorte: 2,
    oceania: 1,
  },
  32: {
    europa: 13,
    americaSul: 5,
    africa: 5,
    asia: 4,
    americaNorte: 4,
    oceania: 1,
  },
  48: CONTINENT_WORLD_CUP_QUOTAS,
};

export const DEFAULT_NATIONAL_TACTICS = {
  formation: '4-3-3',
  postura: 'equilibrado' as const,
  estiloPasse: 'misto' as const,
  linhaDefensiva: 'media' as const,
  intensidadeMarcacao: 'media' as const,
  roleBySlot: {
    slot_1: 'goleiro' as PlayerRole,
    slot_2: 'defensivo' as PlayerRole,
    slot_3: 'rebatedor' as PlayerRole,
    slot_4: 'construtor' as PlayerRole,
    slot_5: 'alaOfensivo' as PlayerRole,
    slot_6: 'volanteMarcador' as PlayerRole,
    slot_7: 'boxToBox' as PlayerRole,
    slot_8: 'armador' as PlayerRole,
    slot_9: 'atacanteProfundidade' as PlayerRole,
    slot_10: 'pivo' as PlayerRole,
    slot_11: 'falso9' as PlayerRole,
  },
};

export const FILL_IN_TEMPLATE: ReadonlyArray<PrimaryPosition> = [
  'GOL',
  'GOL',
  'LAT',
  'ZAG',
  'ZAG',
  'LAT',
  'ZAG',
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

export function getCountryBaseRating(countryId: string): number {
  return BASELINE_COUNTRY_STRENGTH[countryId] ?? 70;
}

export function sanitizeIdPart(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_]/g, '_');
}
