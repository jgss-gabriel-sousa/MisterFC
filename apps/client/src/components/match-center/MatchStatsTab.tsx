import { useState } from 'react';
import type { MatchTelemetry, TelemetryPeriodKey } from '@misterfc/engine';
import { PERIOD_OPTIONS } from './match-center-utils.js';

export interface MatchStatsTabProps {
  telemetry: MatchTelemetry;
  homeShortName: string;
  awayShortName: string;
}

interface StatRowDef {
  label: string;
  homeVal: number;
  awayVal: number;
  displayHome: string;
  displayAway: string;
  invertBetter?: boolean;
}

function StatBarRow({ row }: { row: StatRowDef }) {
  const total = Math.abs(row.homeVal) + Math.abs(row.awayVal);
  const homeShare = total > 0 ? Math.max(4, Math.min(96, (Math.abs(row.homeVal) / total) * 100)) : 50;
  const homeLeads = row.invertBetter ? row.homeVal < row.awayVal : row.homeVal > row.awayVal;
  const awayLeads = row.invertBetter ? row.awayVal < row.homeVal : row.awayVal > row.homeVal;

  return (
    <div className="space-y-1 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`tabular-nums font-bold ${
            homeLeads ? 'text-emerald-300' : 'text-slate-300'
          }`}
        >
          {row.displayHome}
        </span>
        <span className="truncate text-[11px] text-slate-400">{row.label}</span>
        <span
          className={`tabular-nums font-bold ${
            awayLeads ? 'text-sky-300' : 'text-slate-300'
          }`}
        >
          {row.displayAway}
        </span>
      </div>
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full bg-emerald-500 transition-all"
          style={{ width: `${homeShare}%` }}
        />
        <div
          className="h-full bg-sky-500 transition-all"
          style={{ width: `${100 - homeShare}%` }}
        />
      </div>
    </div>
  );
}

export function MatchStatsTab({ telemetry, homeShortName, awayShortName }: MatchStatsTabProps) {
  const [period, setPeriod] = useState<TelemetryPeriodKey>('total');
  const slice = telemetry.byPeriod[period];
  const h = slice.home;
  const a = slice.away;

  const groups: Array<{ title: string; rows: StatRowDef[] }> = [
    {
      title: 'Ofensivas',
      rows: [
        {
          label: 'xG (Gols Esperados)',
          homeVal: h.xg,
          awayVal: a.xg,
          displayHome: h.xg.toFixed(2),
          displayAway: a.xg.toFixed(2),
        },
        {
          label: 'Finalizações',
          homeVal: h.shots,
          awayVal: a.shots,
          displayHome: String(h.shots),
          displayAway: String(a.shots),
        },
        {
          label: 'No Alvo',
          homeVal: h.shotsOnTarget,
          awayVal: a.shotsOnTarget,
          displayHome: String(h.shotsOnTarget),
          displayAway: String(a.shotsOnTarget),
        },
        {
          label: 'Grandes Chances',
          homeVal: h.bigChances,
          awayVal: a.bigChances,
          displayHome: String(h.bigChances),
          displayAway: String(a.bigChances),
        },
        {
          label: 'Dentro da Área',
          homeVal: h.shotsInsideBox,
          awayVal: a.shotsInsideBox,
          displayHome: String(h.shotsInsideBox),
          displayAway: String(a.shotsInsideBox),
        },
      ],
    },
    {
      title: 'Controle & Construção',
      rows: [
        {
          label: 'Posse de Bola',
          homeVal: h.possessionPct,
          awayVal: a.possessionPct,
          displayHome: `${h.possessionPct.toFixed(0)}%`,
          displayAway: `${a.possessionPct.toFixed(0)}%`,
        },
        {
          label: 'Passes Certos (Precisão)',
          homeVal: h.passesCompleted,
          awayVal: a.passesCompleted,
          displayHome: `${h.passesCompleted} (${h.passAccuracyPct.toFixed(0)}%)`,
          displayAway: `${a.passesCompleted} (${a.passAccuracyPct.toFixed(0)}%)`,
        },
        {
          label: 'Passes no Terço Final',
          homeVal: h.finalThirdPasses,
          awayVal: a.finalThirdPasses,
          displayHome: String(h.finalThirdPasses),
          displayAway: String(a.finalThirdPasses),
        },
        {
          label: 'Cruzamentos',
          homeVal: h.crosses,
          awayVal: a.crosses,
          displayHome: String(h.crosses),
          displayAway: String(a.crosses),
        },
        {
          label: 'PPDA (Intensidade Pressão)',
          homeVal: h.ppda,
          awayVal: a.ppda,
          displayHome: h.ppda.toFixed(1),
          displayAway: a.ppda.toFixed(1),
          invertBetter: true,
        },
      ],
    },
    {
      title: 'Defensivas & Transição',
      rows: [
        {
          label: 'Desarmes',
          homeVal: h.tackles,
          awayVal: a.tackles,
          displayHome: String(h.tackles),
          displayAway: String(a.tackles),
        },
        {
          label: 'Interceptações',
          homeVal: h.interceptions,
          awayVal: a.interceptions,
          displayHome: String(h.interceptions),
          displayAway: String(a.interceptions),
        },
        {
          label: 'Cortes',
          homeVal: h.clearances,
          awayVal: a.clearances,
          displayHome: String(h.clearances),
          displayAway: String(a.clearances),
        },
        {
          label: 'Duelos no Chão (G/T)',
          homeVal: h.groundDuelsWon,
          awayVal: a.groundDuelsWon,
          displayHome: `${h.groundDuelsWon}/${h.groundDuelsTotal}`,
          displayAway: `${a.groundDuelsWon}/${a.groundDuelsTotal}`,
        },
        {
          label: 'Duelos Aéreos (G/T)',
          homeVal: h.aerialDuelsWon,
          awayVal: a.aerialDuelsWon,
          displayHome: `${h.aerialDuelsWon}/${h.aerialDuelsTotal}`,
          displayAway: `${a.aerialDuelsWon}/${a.aerialDuelsTotal}`,
        },
        {
          label: 'Recuperações Rápidas',
          homeVal: h.quickRecoveries,
          awayVal: a.quickRecoveries,
          displayHome: String(h.quickRecoveries),
          displayAway: String(a.quickRecoveries),
        },
      ],
    },
    {
      title: 'Goleiro',
      rows: [
        {
          label: 'xGOT Sofrido',
          homeVal: h.xgotFaced,
          awayVal: a.xgotFaced,
          displayHome: h.xgotFaced.toFixed(2),
          displayAway: a.xgotFaced.toFixed(2),
          invertBetter: true,
        },
        {
          label: 'Gols Evitados',
          homeVal: h.goalsPrevented,
          awayVal: a.goalsPrevented,
          displayHome: `${h.goalsPrevented >= 0 ? '+' : ''}${h.goalsPrevented.toFixed(2)}`,
          displayAway: `${a.goalsPrevented >= 0 ? '+' : ''}${a.goalsPrevented.toFixed(2)}`,
        },
        {
          label: 'Defesas Difíceis',
          homeVal: h.difficultSaves,
          awayVal: a.difficultSaves,
          displayHome: String(h.difficultSaves),
          displayAway: String(a.difficultSaves),
        },
        {
          label: 'Saídas do Gol',
          homeVal: h.keeperSweeps,
          awayVal: a.keeperSweeps,
          displayHome: String(h.keeperSweeps),
          displayAway: String(a.keeperSweeps),
        },
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div
        data-testid="stats-period-filter"
        className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1"
      >
        {PERIOD_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            data-testid={`period-btn-${opt.key}`}
            onClick={() => setPeriod(opt.key)}
            className={`min-h-[28px] rounded-lg px-2 text-[11px] font-semibold transition ${
              period === opt.key
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between px-1 text-[11px] font-bold uppercase tracking-wider">
        <span className="text-emerald-300">{homeShortName}</span>
        <span className="text-slate-500">
          {PERIOD_OPTIONS.find((p) => p.key === period)?.label}
        </span>
        <span className="text-sky-300">{awayShortName}</span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {groups.map((group) => (
          <div
            key={group.title}
            className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3"
          >
            <h4 className="border-b border-slate-800 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-200">
              {group.title}
            </h4>
            {group.rows.map((row) => (
              <StatBarRow key={row.label} row={row} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
