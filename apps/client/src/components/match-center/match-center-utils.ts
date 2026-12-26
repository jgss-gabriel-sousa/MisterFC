import type {
  MatchDecisionTriggerKind,
  PlayerTrendBadge,
  TelemetryPeriodKey,
} from '@misterfc/engine';

export const PERIOD_OPTIONS: ReadonlyArray<{ key: TelemetryPeriodKey; label: string; shortLabel: string }> = [
  { key: 'total', label: 'Total', shortLabel: 'Total' },
  { key: 'firstHalf', label: '1º Tempo', shortLabel: '1ºT' },
  { key: 'secondHalf', label: '2º Tempo', shortLabel: '2ºT' },
  { key: '0_15', label: "0–15'", shortLabel: "0–15'" },
  { key: '16_30', label: "16–30'", shortLabel: "16–30'" },
  { key: '31_45', label: "31–45'", shortLabel: "31–45'" },
  { key: '46_60', label: "46–60'", shortLabel: "46–60'" },
  { key: '61_75', label: "61–75'", shortLabel: "61–75'" },
  { key: '76_90', label: "76–90+'", shortLabel: "76–90+'" },
];

export const TRIGGER_KIND_LABELS: Readonly<Record<MatchDecisionTriggerKind, string>> = {
  fadigaCritica: 'Fadiga crítica',
  riscoExpulsao: 'Risco de expulsão',
  quedaXg: 'Queda de xG',
  pressaoAdversaria: 'Pressão adversária',
  substituicaoImpacto: 'Impacto do banco',
};

export const TREND_BADGE_META: Readonly<
  Record<PlayerTrendBadge, { label: string; className: string }>
> = {
  emAlta: {
    label: 'Em alta',
    className: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  decisivo: {
    label: 'Decisivo',
    className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  quedaFisica: {
    label: 'Queda física',
    className: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  riscoCartao: {
    label: 'Risco cartão',
    className: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  abaixoEsperado: {
    label: 'Abaixo do esperado',
    className: 'bg-slate-700/70 text-slate-300 border-slate-600',
  },
};

export function getRatingBadgeClass(rating: number): string {
  if (rating >= 7.8) return 'bg-emerald-500 text-slate-950';
  if (rating >= 7.0) return 'bg-emerald-600/80 text-white';
  if (rating >= 6.4) return 'bg-sky-600/80 text-white';
  if (rating >= 5.7) return 'bg-amber-500/90 text-slate-950';
  return 'bg-rose-600 text-white';
}

export function getMinuteWindowLabel(minute: number): string {
  if (minute <= 15) return "0–15'";
  if (minute <= 30) return "16–30'";
  if (minute <= 45) return "31–45'";
  if (minute <= 60) return "46–60'";
  if (minute <= 75) return "61–75'";
  return "76–90+'";
}

export function shortPlayerName(fullName: string | undefined): string {
  if (!fullName) return '—';
  const parts = fullName.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1]! : parts[0]!;
}
