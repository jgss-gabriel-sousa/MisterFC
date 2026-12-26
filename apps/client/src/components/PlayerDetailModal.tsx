import { useEffect } from 'react';
import { Activity, Shield, Sparkles, X } from 'lucide-react';
import {
  calculatePlayerAbility,
  estimatePlayerAbilityRange,
  type Club,
  type Player,
  type PlayerSeasonTracker,
} from '@misterfc/world';
import {
  formatAbilityRange,
  formatCurrency,
  formatMatchRating,
  getAbilityBadgeClass,
  TRAIT_LABELS,
} from '../utils/formatters.js';
import { ClubBadge } from './ClubBadge.js';

export interface PlayerDetailModalProps {
  player: Player | null;
  club: Club | undefined;
  seasonTracker?: PlayerSeasonTracker;
  /** Quando definido, exibe faixa de incerteza em vez da habilidade exata (ex.: base/outro clube). */
  abilityRange?: { min: number; max: number };
  /** Se true, permite exibir valor exato (elenco principal do clube humano). */
  showExactAbility?: boolean;
  onClose: () => void;
  onSelectForSwap?: (playerId: string) => void;
}

const OUTFIELD_ATTR_LABELS: Readonly<
  Record<keyof Extract<Player, { isGoalkeeper: false }>['attributes'], string>
> = {
  finalizacao: 'Finalização',
  passe: 'Passe',
  drible: 'Drible',
  defesa: 'Defesa',
  velocidade: 'Velocidade',
  fisico: 'Físico',
  visaoJogo: 'Visão de Jogo',
};

const GK_ATTR_LABELS: Readonly<
  Record<keyof Extract<Player, { isGoalkeeper: true }>['attributes'], string>
> = {
  reflexos: 'Reflexos',
  jogoAereo: 'Jogo Aéreo',
  saidaComPes: 'Saída c/ os Pés',
  agilidade: 'Agilidade',
  fisico: 'Físico',
  posicionamento: 'Posicionamento',
  defesaPenaltis: 'Defesa Pênaltis',
};

export function PlayerDetailModal({
  player,
  club,
  seasonTracker,
  abilityRange,
  showExactAbility = true,
  onClose,
  onSelectForSwap,
}: PlayerDetailModalProps) {
  useEffect(() => {
    if (!player) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, player]);

  if (!player) return null;

  const avgRating =
    seasonTracker && seasonTracker.ratingCount > 0
      ? seasonTracker.ratingSum / seasonTracker.ratingCount
      : 6.5;

  const attrEntries = player.isGoalkeeper
    ? (Object.keys(GK_ATTR_LABELS) as Array<keyof typeof GK_ATTR_LABELS>).map((k) => ({
        label: GK_ATTR_LABELS[k],
        value: player.attributes[k],
      }))
    : (Object.keys(OUTFIELD_ATTR_LABELS) as Array<keyof typeof OUTFIELD_ATTR_LABELS>).map(
        (k) => ({
          label: OUTFIELD_ATTR_LABELS[k],
          value: player.attributes[k],
        }),
      );

  const computedAbility = calculatePlayerAbility(player);
  const displayRange =
    abilityRange ??
    (player.isYouth || !showExactAbility
      ? estimatePlayerAbilityRange(
          computedAbility,
          club?.infrastructure.base ?? 2,
          `modal_${player.id}`,
          { hideExactValue: computedAbility },
        )
      : null);
  const badgeMidAbility = displayRange
    ? Math.round((displayRange.min + displayRange.max) / 2)
    : computedAbility;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhes de ${player.name}`}
      data-testid="player-detail-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <ClubBadge club={club} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-300">
                  {player.position}
                </span>
                <h2 className="text-lg font-bold text-white">{player.name}</h2>
                <span
                  data-testid="player-modal-ability"
                  className={`rounded-md border px-2 py-0.5 text-xs font-black tabular-nums ${getAbilityBadgeClass(badgeMidAbility)}`}
                >
                  {displayRange
                    ? `HAB ${formatAbilityRange(displayRange.min, displayRange.max)}`
                    : `HAB ${computedAbility}`}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {player.age} anos · Pé {player.preferredFoot} · Lado {player.preferredSide} ·{' '}
                {player.traits.map((t) => TRAIT_LABELS[t]).join(', ')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ficha do jogador"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {/* Atributos Tecnicos */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Atributos ({player.isGoalkeeper ? 'Goleiro' : 'Linha'})
            </h3>
            <div className="space-y-2">
              {attrEntries.map((item) => (
                <div key={item.label} className="text-xs">
                  <div className="mb-0.5 flex justify-between">
                    <span className="text-slate-300">{item.label}</span>
                    <span className="tabular-nums font-bold text-white">{item.value}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full ${
                        item.value >= 80
                          ? 'bg-emerald-500'
                          : item.value >= 65
                            ? 'bg-sky-500'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${item.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Contrato, Condicao e Temporada */}
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
              <h3 className="mb-2 flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Temporada & Condição
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-400">Nota Média</span>
                  <div className="tabular-nums text-base font-bold text-amber-400">
                    {formatMatchRating(avgRating)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Jogos / Gols / Ast</span>
                  <div className="tabular-nums text-sm font-bold text-slate-100">
                    {seasonTracker?.matchesInNaturalPos ?? 0}J · {seasonTracker?.goals ?? 0}G ·{' '}
                    {seasonTracker?.assists ?? 0}A
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Energia</span>
                  <div className="tabular-nums font-bold text-emerald-400">
                    {Math.round(player.energy)}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Moral</span>
                  <div className="tabular-nums font-bold text-sky-400">
                    {Math.round(player.moral)}%
                  </div>
                </div>
                {seasonTracker?.xg !== undefined && (
                  <div>
                    <span className="text-slate-400">xG Acumulado</span>
                    <div className="tabular-nums font-bold text-amber-300">
                      {seasonTracker.xg.toFixed(2)}
                    </div>
                  </div>
                )}
                {seasonTracker?.lastMatchRating !== undefined && (
                  <div>
                    <span className="text-slate-400">Última Nota</span>
                    <div className="tabular-nums font-bold text-emerald-300">
                      {formatMatchRating(seasonTracker.lastMatchRating)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
              <h3 className="mb-2 flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-300">
                <Shield className="h-3.5 w-3.5 text-sky-400" />
                Dados Contratuais
              </h3>
              <div className="space-y-1.5 text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">Status</span>
                  <span className="font-semibold capitalize">{player.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Salário Mensal</span>
                  <span className="tabular-nums font-bold">
                    {formatCurrency(player.contract.monthlyWage)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Restante</span>
                  <span className="tabular-nums font-bold">
                    {player.contract.monthsRemaining} meses
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Valor de Mercado</span>
                  <span className="tabular-nums font-bold text-emerald-400">
                    {formatCurrency(player.marketValue)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Multa Rescisória</span>
                  <span className="tabular-nums font-bold">
                    {formatCurrency(player.contract.releaseClause)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          {onSelectForSwap && player.status === 'disponivel' && (
            <button
              type="button"
              onClick={() => {
                onSelectForSwap(player.id);
                onClose();
              }}
              className="min-h-[40px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500"
            >
              Selecionar para Trocar Posição
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
