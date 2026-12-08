import type { PlayerRole, PreferredSide, PrimaryPosition } from '@misterfc/engine';

export type SupportedFormation = '4-4-2' | '4-3-3' | '3-5-2' | '4-2-3-1' | '5-3-2';

export interface TacticalSlotMeta {
  slotIndex: number;
  slotKey: string;
  label: string;
  position: PrimaryPosition;
  side: PreferredSide;
  defaultRole: PlayerRole;
  /** Coordenada horizontal (0 esquerda .. 100 direita) no campinho vertical */
  x: number;
  /** Coordenada vertical (0 ataque .. 100 goleiro) no campinho vertical */
  y: number;
}

export const SUPPORTED_FORMATIONS: ReadonlyArray<SupportedFormation> = [
  '4-4-2',
  '4-3-3',
  '3-5-2',
  '4-2-3-1',
  '5-3-2',
];

const GK_SLOT: TacticalSlotMeta = {
  slotIndex: 0,
  slotKey: 'slot_1',
  label: 'GOL',
  position: 'GOL',
  side: 'centro',
  defaultRole: 'goleiro',
  x: 50,
  y: 90,
};

export const FORMATION_SLOTS: Readonly<Record<SupportedFormation, ReadonlyArray<TacticalSlotMeta>>> = {
  '4-4-2': [
    GK_SLOT,
    { slotIndex: 1, slotKey: 'slot_2', label: 'LD', position: 'LAT', side: 'direito', defaultRole: 'defensivo', x: 82, y: 72 },
    { slotIndex: 2, slotKey: 'slot_3', label: 'ZAG', position: 'ZAG', side: 'centro', defaultRole: 'rebatedor', x: 62, y: 74 },
    { slotIndex: 3, slotKey: 'slot_4', label: 'ZAG', position: 'ZAG', side: 'centro', defaultRole: 'construtor', x: 38, y: 74 },
    { slotIndex: 4, slotKey: 'slot_5', label: 'LE', position: 'LAT', side: 'esquerdo', defaultRole: 'alaOfensivo', x: 18, y: 72 },
    { slotIndex: 5, slotKey: 'slot_6', label: 'MD', position: 'MEI', side: 'direito', defaultRole: 'boxToBox', x: 80, y: 46 },
    { slotIndex: 6, slotKey: 'slot_7', label: 'MC', position: 'MEI', side: 'centro', defaultRole: 'volanteMarcador', x: 60, y: 50 },
    { slotIndex: 7, slotKey: 'slot_8', label: 'MC', position: 'MEI', side: 'centro', defaultRole: 'armador', x: 40, y: 50 },
    { slotIndex: 8, slotKey: 'slot_9', label: 'ME', position: 'MEI', side: 'esquerdo', defaultRole: 'boxToBox', x: 20, y: 46 },
    { slotIndex: 9, slotKey: 'slot_10', label: 'ATA', position: 'ATA', side: 'centro', defaultRole: 'pivo', x: 62, y: 20 },
    { slotIndex: 10, slotKey: 'slot_11', label: 'ATA', position: 'ATA', side: 'centro', defaultRole: 'atacanteProfundidade', x: 38, y: 20 },
  ],
  '4-3-3': [
    GK_SLOT,
    { slotIndex: 1, slotKey: 'slot_2', label: 'LD', position: 'LAT', side: 'direito', defaultRole: 'alaOfensivo', x: 82, y: 72 },
    { slotIndex: 2, slotKey: 'slot_3', label: 'ZAG', position: 'ZAG', side: 'centro', defaultRole: 'rebatedor', x: 62, y: 74 },
    { slotIndex: 3, slotKey: 'slot_4', label: 'ZAG', position: 'ZAG', side: 'centro', defaultRole: 'construtor', x: 38, y: 74 },
    { slotIndex: 4, slotKey: 'slot_5', label: 'LE', position: 'LAT', side: 'esquerdo', defaultRole: 'alaOfensivo', x: 18, y: 72 },
    { slotIndex: 5, slotKey: 'slot_6', label: 'VOL', position: 'MEI', side: 'centro', defaultRole: 'volanteMarcador', x: 50, y: 55 },
    { slotIndex: 6, slotKey: 'slot_7', label: 'MC', position: 'MEI', side: 'direito', defaultRole: 'boxToBox', x: 70, y: 45 },
    { slotIndex: 7, slotKey: 'slot_8', label: 'MC', position: 'MEI', side: 'esquerdo', defaultRole: 'armador', x: 30, y: 45 },
    { slotIndex: 8, slotKey: 'slot_9', label: 'PD', position: 'ATA', side: 'direito', defaultRole: 'atacanteProfundidade', x: 78, y: 22 },
    { slotIndex: 9, slotKey: 'slot_10', label: 'CA', position: 'ATA', side: 'centro', defaultRole: 'pivo', x: 50, y: 16 },
    { slotIndex: 10, slotKey: 'slot_11', label: 'PE', position: 'ATA', side: 'esquerdo', defaultRole: 'atacanteProfundidade', x: 22, y: 22 },
  ],
  '3-5-2': [
    GK_SLOT,
    { slotIndex: 1, slotKey: 'slot_2', label: 'ZAG', position: 'ZAG', side: 'direito', defaultRole: 'rebatedor', x: 70, y: 74 },
    { slotIndex: 2, slotKey: 'slot_3', label: 'ZAG', position: 'ZAG', side: 'centro', defaultRole: 'construtor', x: 50, y: 76 },
    { slotIndex: 3, slotKey: 'slot_4', label: 'ZAG', position: 'ZAG', side: 'esquerdo', defaultRole: 'rebatedor', x: 30, y: 74 },
    { slotIndex: 4, slotKey: 'slot_5', label: 'AD', position: 'LAT', side: 'direito', defaultRole: 'alaOfensivo', x: 84, y: 50 },
    { slotIndex: 5, slotKey: 'slot_6', label: 'VOL', position: 'MEI', side: 'centro', defaultRole: 'volanteMarcador', x: 64, y: 54 },
    { slotIndex: 6, slotKey: 'slot_7', label: 'MEI', position: 'MEI', side: 'centro', defaultRole: 'armador', x: 50, y: 40 },
    { slotIndex: 7, slotKey: 'slot_8', label: 'VOL', position: 'MEI', side: 'centro', defaultRole: 'boxToBox', x: 36, y: 54 },
    { slotIndex: 8, slotKey: 'slot_9', label: 'AE', position: 'LAT', side: 'esquerdo', defaultRole: 'alaOfensivo', x: 16, y: 50 },
    { slotIndex: 9, slotKey: 'slot_10', label: 'ATA', position: 'ATA', side: 'centro', defaultRole: 'pivo', x: 62, y: 19 },
    { slotIndex: 10, slotKey: 'slot_11', label: 'ATA', position: 'ATA', side: 'centro', defaultRole: 'falso9', x: 38, y: 19 },
  ],
  '4-2-3-1': [
    GK_SLOT,
    { slotIndex: 1, slotKey: 'slot_2', label: 'LD', position: 'LAT', side: 'direito', defaultRole: 'defensivo', x: 82, y: 73 },
    { slotIndex: 2, slotKey: 'slot_3', label: 'ZAG', position: 'ZAG', side: 'centro', defaultRole: 'rebatedor', x: 62, y: 75 },
    { slotIndex: 3, slotKey: 'slot_4', label: 'ZAG', position: 'ZAG', side: 'centro', defaultRole: 'construtor', x: 38, y: 75 },
    { slotIndex: 4, slotKey: 'slot_5', label: 'LE', position: 'LAT', side: 'esquerdo', defaultRole: 'defensivo', x: 18, y: 73 },
    { slotIndex: 5, slotKey: 'slot_6', label: 'VOL', position: 'MEI', side: 'centro', defaultRole: 'volanteMarcador', x: 62, y: 56 },
    { slotIndex: 6, slotKey: 'slot_7', label: 'VOL', position: 'MEI', side: 'centro', defaultRole: 'boxToBox', x: 38, y: 56 },
    { slotIndex: 7, slotKey: 'slot_8', label: 'MD', position: 'MEI', side: 'direito', defaultRole: 'atacanteProfundidade', x: 78, y: 36 },
    { slotIndex: 8, slotKey: 'slot_9', label: 'MEI', position: 'MEI', side: 'centro', defaultRole: 'armador', x: 50, y: 35 },
    { slotIndex: 9, slotKey: 'slot_10', label: 'ME', position: 'MEI', side: 'esquerdo', defaultRole: 'atacanteProfundidade', x: 22, y: 36 },
    { slotIndex: 10, slotKey: 'slot_11', label: 'CA', position: 'ATA', side: 'centro', defaultRole: 'pivo', x: 50, y: 16 },
  ],
  '5-3-2': [
    GK_SLOT,
    { slotIndex: 1, slotKey: 'slot_2', label: 'AD', position: 'LAT', side: 'direito', defaultRole: 'alaOfensivo', x: 84, y: 66 },
    { slotIndex: 2, slotKey: 'slot_3', label: 'ZAG', position: 'ZAG', side: 'direito', defaultRole: 'rebatedor', x: 68, y: 75 },
    { slotIndex: 3, slotKey: 'slot_4', label: 'ZAG', position: 'ZAG', side: 'centro', defaultRole: 'construtor', x: 50, y: 77 },
    { slotIndex: 4, slotKey: 'slot_5', label: 'ZAG', position: 'ZAG', side: 'esquerdo', defaultRole: 'rebatedor', x: 32, y: 75 },
    { slotIndex: 5, slotKey: 'slot_6', label: 'AE', position: 'LAT', side: 'esquerdo', defaultRole: 'alaOfensivo', x: 16, y: 66 },
    { slotIndex: 6, slotKey: 'slot_7', label: 'MC', position: 'MEI', side: 'direito', defaultRole: 'boxToBox', x: 68, y: 48 },
    { slotIndex: 7, slotKey: 'slot_8', label: 'VOL', position: 'MEI', side: 'centro', defaultRole: 'volanteMarcador', x: 50, y: 52 },
    { slotIndex: 8, slotKey: 'slot_9', label: 'MC', position: 'MEI', side: 'esquerdo', defaultRole: 'armador', x: 32, y: 48 },
    { slotIndex: 9, slotKey: 'slot_10', label: 'ATA', position: 'ATA', side: 'centro', defaultRole: 'pivo', x: 62, y: 20 },
    { slotIndex: 10, slotKey: 'slot_11', label: 'ATA', position: 'ATA', side: 'centro', defaultRole: 'atacanteProfundidade', x: 38, y: 20 },
  ],
};

export function getFormationSlots(formation: string): ReadonlyArray<TacticalSlotMeta> {
  if (formation in FORMATION_SLOTS) {
    return FORMATION_SLOTS[formation as SupportedFormation];
  }
  return FORMATION_SLOTS['4-4-2'];
}
