import type {
  DefensiveLine,
  MarkingIntensity,
  MatchEventType,
  PassingStyle,
  PersonalityTrait,
  PlayerRole,
  Posture,
  PrimaryPosition,
} from '@misterfc/engine';
import type { MonthlyTrainingFocus, ScoutRegion } from '@misterfc/world';

export function formatCurrency(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(2).replace('.', ',')}M`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${Math.round(abs / 1_000)}k`;
  }
  return `${sign}R$ ${Math.round(abs).toLocaleString('pt-BR')}`;
}

export function formatMatchRating(rating: number): string {
  const clamped = Math.max(0, Math.min(10, rating));
  return clamped.toFixed(1);
}

export function formatAbilityRange(min: number, max: number): string {
  const safeMin = Math.max(1, Math.min(100, Math.round(min)));
  const safeMax = Math.max(safeMin, Math.min(100, Math.round(max)));
  return safeMin === safeMax ? `${safeMin}` : `${safeMin}–${safeMax}`;
}

export function getAbilityBadgeClass(ability: number): string {
  if (ability >= 82) {
    return 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300';
  }
  if (ability >= 74) {
    return 'border-sky-500/40 bg-sky-500/20 text-sky-300';
  }
  if (ability >= 65) {
    return 'border-amber-500/40 bg-amber-500/20 text-amber-300';
  }
  return 'border-slate-600/60 bg-slate-800 text-slate-200';
}

export const ROLE_LABELS: Readonly<Record<PlayerRole, string>> = {
  goleiro: 'Goleiro',
  rebatedor: 'Zagueiro Rebatedor',
  construtor: 'Zagueiro Construtor',
  defensivo: 'Lateral Defensivo',
  alaOfensivo: 'Ala Ofensivo',
  volanteMarcador: 'Volante Marcador',
  boxToBox: 'Box-to-Box',
  armador: 'Armador Clássico',
  pivo: 'Centroavante Pivô',
  falso9: 'Falso 9',
  atacanteProfundidade: 'Atacante de Profundidade',
};

export const ROLES_BY_POSITION: Readonly<Record<PrimaryPosition, ReadonlyArray<PlayerRole>>> = {
  GOL: ['goleiro'],
  ZAG: ['rebatedor', 'construtor'],
  LAT: ['defensivo', 'alaOfensivo'],
  MEI: ['volanteMarcador', 'boxToBox', 'armador'],
  ATA: ['pivo', 'falso9', 'atacanteProfundidade'],
};

export const POSTURE_LABELS: Readonly<Record<Posture, string>> = {
  retranca: 'Retranca',
  defensivo: 'Defensivo',
  equilibrado: 'Equilibrado',
  ofensivo: 'Ofensivo',
  tudoOuNada: 'Tudo ou Nada',
};

export const PASSING_STYLE_LABELS: Readonly<Record<PassingStyle, string>> = {
  curto: 'Toque Curto',
  misto: 'Misto',
  direto: 'Jogo Direto',
};

export const DEFENSIVE_LINE_LABELS: Readonly<Record<DefensiveLine, string>> = {
  baixa: 'Linha Baixa',
  media: 'Linha Média',
  alta: 'Linha Alta',
};

export const MARKING_INTENSITY_LABELS: Readonly<Record<MarkingIntensity, string>> = {
  baixa: 'Marcação Baixa',
  media: 'Marcação Média',
  pressaoAlta: 'Pressão Alta',
};

export const TRAINING_FOCUS_LABELS: Readonly<Record<MonthlyTrainingFocus, string>> = {
  condicionamento: 'Condicionamento Físico',
  finalizacao: 'Finalização & Drible',
  defesa: 'Organização Defensiva',
  bolaParada: 'Bolas Paradas',
  entrosamento: 'Entrosamento & Passe',
};

export const TRAIT_LABELS: Readonly<Record<PersonalityTrait, string>> = {
  decisivo: 'Decisivo',
  lider: 'Líder',
  inconsistente: 'Inconsistente',
  vidro: 'Frágil (Vidro)',
  racudo: 'Raçudo',
};

export const SCOUT_REGION_LABELS: Readonly<Record<ScoutRegion, string>> = {
  brasil: 'Brasil',
  americaSul: 'América do Sul',
  europa: 'Europa',
  africa: 'África',
  asia: 'Ásia',
};

export const EVENT_TYPE_LABELS: Readonly<Record<MatchEventType, string>> = {
  inicioPartida: 'Início de Partida',
  inicioSegundoTempo: 'Início do 2º Tempo',
  gol: 'GOL!',
  defesaGoleiro: 'Defesa do Goleiro',
  finalizacaoFora: 'Finalização para Fora',
  desarme: 'Desarme Decisivo',
  falta: 'Falta Marcada',
  contraAtaque: 'Contra-Ataque',
  escanteio: 'Escanteio',
  penalti: 'Pênalti Marcado!',
  rebote: 'Rebote na Área!',
  encaixe: 'Goleiro Encaixa',
  sobra: 'Sobra Ofensiva',
  cartaoAmarelo: 'Cartão Amarelo',
  cartaoVermelho: 'Cartão Vermelho',
  lesao: 'Lesão em Campo',
  substituicao: 'Substituição',
  fimPartida: 'Fim de Jogo',
};

export const ZONE_COLOR_STYLES: Readonly<
  Record<
    'blue' | 'lightBlue' | 'yellow' | 'pink' | 'red' | 'orange',
    { barClass: string; badgeClass: string; label: string }
  >
> = {
  blue: {
    barClass: 'border-l-4 border-l-blue-500',
    badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    label: 'Fase de Grupos Continental',
  },
  lightBlue: {
    barClass: 'border-l-4 border-l-sky-400',
    badgeClass: 'bg-sky-400/20 text-sky-300 border-sky-400/40',
    label: 'Pré-Continental / Playoff',
  },
  yellow: {
    barClass: 'border-l-4 border-l-amber-400',
    badgeClass: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
    label: 'Copa Secundária Continental',
  },
  pink: {
    barClass: 'border-l-4 border-l-pink-400',
    badgeClass: 'bg-pink-400/20 text-pink-300 border-pink-400/40',
    label: 'Playoff de Acesso',
  },
  orange: {
    barClass: 'border-l-4 border-l-orange-500',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    label: 'Playoff de Rebaixamento',
  },
  red: {
    barClass: 'border-l-4 border-l-rose-500',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    label: 'Rebaixamento Direto',
  },
};
