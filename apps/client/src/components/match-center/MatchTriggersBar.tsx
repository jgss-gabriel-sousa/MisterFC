import { AlertTriangle, ArrowLeftRight, Info, ShieldAlert } from 'lucide-react';
import type { MatchDecisionTrigger } from '@misterfc/engine';
import { TRIGGER_KIND_LABELS } from './match-center-utils.js';

export interface MatchTriggersBarProps {
  triggers: ReadonlyArray<MatchDecisionTrigger>;
  humanTeamId: string;
  playerNameById: Readonly<Record<string, string>>;
  isReadOnly?: boolean;
  onQuickAction: (playerId?: string) => void;
}

export function MatchTriggersBar({
  triggers,
  humanTeamId,
  playerNameById,
  isReadOnly = false,
  onQuickAction,
}: MatchTriggersBarProps) {
  const relevant = triggers.filter((t) => t.teamId === humanTeamId).slice(-3).reverse();
  if (relevant.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="match-triggers-bar"
      className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2"
    >
      {relevant.map((trg) => {
        const playerName = trg.playerId ? playerNameById[trg.playerId] : undefined;
        const isDanger = trg.severity === 'danger';
        const isWarning = trg.severity === 'warning';
        const Icon = isDanger ? ShieldAlert : isWarning ? AlertTriangle : Info;
        const pillClass = isDanger
          ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
          : isWarning
            ? 'border-amber-500/40 bg-amber-950/30 text-amber-200'
            : 'border-sky-500/40 bg-sky-950/30 text-sky-200';

        return (
          <div
            key={trg.id}
            data-testid={`trigger-item-${trg.kind}`}
            className={`flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${pillClass}`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-semibold">
              {trg.minute}&apos; {TRIGGER_KIND_LABELS[trg.kind]}
              {playerName ? `: ${playerName.split(' ').slice(-1)[0]}` : ''}
              {trg.kind === 'fadigaCritica' && trg.metricValue !== undefined
                ? ` (${Math.round(trg.metricValue)}%)`
                : ''}
            </span>
            {!isReadOnly && (trg.kind === 'fadigaCritica' || trg.kind === 'riscoExpulsao') && (
              <button
                type="button"
                onClick={() => onQuickAction(trg.playerId)}
                className="ml-1 inline-flex shrink-0 items-center gap-1 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-slate-800"
              >
                <ArrowLeftRight className="h-2.5 w-2.5" />
                <span>Trocar</span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
