import { useMemo, useState } from 'react';
import { Dumbbell, GraduationCap, UserPlus } from 'lucide-react';
import type { PrimaryPosition } from '@misterfc/engine';
import {
  calculatePlayerAbility,
  estimatePlayerAbilityRange,
  getInfrastructureQuality,
  type MonthlyTrainingFocus,
  type Player,
} from '@misterfc/world';
import { PlayerDetailModal } from '../components/PlayerDetailModal.js';
import { useGame } from '../state/game-store.js';
import {
  formatAbilityRange,
  getAbilityBadgeClass,
  TRAIT_LABELS,
  TRAINING_FOCUS_LABELS,
} from '../utils/formatters.js';

type PosFilter = 'TODOS' | PrimaryPosition;

const POS_FILTERS: ReadonlyArray<PosFilter> = ['TODOS', 'GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];

export function YouthAcademyScreen() {
  const {
    save,
    humanClub,
    clubPlayers,
    setTrainingFocus,
    toggleYouthIndividualFocus,
    promoteYouth,
  } = useGame();

  const [posFilter, setPosFilter] = useState<PosFilter>('TODOS');
  const [selectedYouth, setSelectedYouth] = useState<Player | null>(null);

  const academyQuality = Math.round(getInfrastructureQuality(humanClub).base);

  const youthPlayers = useMemo(
    () =>
      clubPlayers
        .filter((p) => p.isYouth)
        .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a)),
    [clubPlayers],
  );

  const filteredYouth = useMemo(
    () =>
      posFilter === 'TODOS'
        ? youthPlayers
        : youthPlayers.filter((p) => p.position === posFilter),
    [posFilter, youthPlayers],
  );

  const sub21Candidates = useMemo(
    () =>
      clubPlayers
        .filter((p) => p.age <= 21)
        .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a)),
    [clubPlayers],
  );

  const selectedYouthRange = useMemo(() => {
    if (!selectedYouth) return undefined;
    const ability = calculatePlayerAbility(selectedYouth);
    return estimatePlayerAbilityRange(
      ability,
      humanClub.infrastructure.base,
      `${save.seed}_youth_${selectedYouth.id}`,
      { hideExactValue: ability },
    );
  }, [humanClub.infrastructure.base, save.seed, selectedYouth]);

  return (
    <>
      <div className="flex h-full min-h-0 flex-col gap-3">
        {/* Resumo Compacto da Base */}
        <section className="grid shrink-0 grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="text-[11px] text-slate-400">Atletas na Base</div>
            <div className="tabular-nums text-lg font-bold text-emerald-400">
              {youthPlayers.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="text-[11px] text-slate-400">Qualidade da Academia</div>
            <div className="tabular-nums text-lg font-bold text-sky-400">{academyQuality}%</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="text-[11px] text-slate-400">Foco Individual Sub-21</div>
            <div className="tabular-nums text-lg font-bold text-amber-400">
              {humanClub.individualYouthFocusIds.length}/3
            </div>
          </div>
        </section>

        {/* Corpo Principal: Elenco da Base + Treino Mensal & Sub-21 */}
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-7">
            <div className="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <GraduationCap className="h-4 w-4 text-emerald-400" />
                Elenco das Categorias de Base ({filteredYouth.length})
              </h2>

              <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar base por posição">
                {POS_FILTERS.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setPosFilter(pos)}
                    className={`min-h-[28px] rounded-md px-2 text-[10px] font-bold transition ${
                      posFilter === pos
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {filteredYouth.length === 0 ? (
                <div className="flex h-full min-h-[120px] items-center justify-center rounded-lg border border-slate-800 bg-slate-950/40 p-4 text-center text-xs text-slate-400">
                  {youthPlayers.length === 0
                    ? 'Nenhum atleta disponível nas categorias de base no momento.'
                    : 'Nenhum atleta da base encontrado nesta posição.'}
                </div>
              ) : (
                filteredYouth.map((y) => {
                  const yAbility = calculatePlayerAbility(y);
                  const yRange = estimatePlayerAbilityRange(
                    yAbility,
                    humanClub.infrastructure.base,
                    `${save.seed}_youth_${y.id}`,
                    { hideExactValue: yAbility },
                  );
                  const mid = Math.round((yRange.min + yRange.max) / 2);

                  return (
                    <div
                      key={y.id}
                      data-testid={`youth-row-${y.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedYouth(y)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left hover:opacity-90"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-100">
                            <span className="mr-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              {y.position}
                            </span>
                            {y.name}
                            <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                              ({y.age}a)
                            </span>
                          </div>
                          {y.traits.length > 0 && (
                            <div className="mt-0.5 truncate text-[10px] text-slate-400">
                              {y.traits.map((t) => TRAIT_LABELS[t]).join(' · ')}
                            </div>
                          )}
                        </div>

                        <span
                          data-testid={`youth-ability-${y.id}`}
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${getAbilityBadgeClass(mid)}`}
                        >
                          {formatAbilityRange(yRange.min, yRange.max)}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid={`promote-youth-${y.id}`}
                        onClick={() => promoteYouth(y.id)}
                        className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Promover</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-5">
            <h2 className="mb-2 flex shrink-0 items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-100">
              <Dumbbell className="h-4 w-4 text-sky-400" />
              Treino Mensal & Sub-21 ({humanClub.individualYouthFocusIds.length}/3)
            </h2>

            <select
              aria-label="Foco Coletivo do Mês"
              id="monthly-training-focus"
              value={humanClub.monthlyTrainingFocus}
              onChange={(e) => setTrainingFocus(e.target.value as MonthlyTrainingFocus)}
              className="mb-2 min-h-[36px] w-full shrink-0 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs font-semibold text-white"
            >
              {(Object.keys(TRAINING_FOCUS_LABELS) as MonthlyTrainingFocus[]).map((k) => (
                <option key={k} value={k}>
                  {TRAINING_FOCUS_LABELS[k]}
                </option>
              ))}
            </select>

            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
              {sub21Candidates.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhum atleta Sub-21 disponível.</p>
              ) : (
                sub21Candidates.map((p) => {
                  const selected = humanClub.individualYouthFocusIds.includes(p.id);
                  const ability = calculatePlayerAbility(p);
                  const youthRange = p.isYouth
                    ? estimatePlayerAbilityRange(
                        ability,
                        humanClub.infrastructure.base,
                        `${save.seed}_youth_${p.id}`,
                        { hideExactValue: ability },
                      )
                    : null;
                  const badgeMid = youthRange
                    ? Math.round((youthRange.min + youthRange.max) / 2)
                    : ability;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleYouthIndividualFocus(p.id)}
                      className={`flex min-h-[34px] w-full items-center justify-between rounded-lg border px-2.5 py-1 text-xs ${
                        selected
                          ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span>
                        {p.position} · {p.name} ({p.age}a)
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${getAbilityBadgeClass(badgeMid)}`}
                      >
                        {youthRange
                          ? formatAbilityRange(youthRange.min, youthRange.max)
                          : `HAB ${ability}`}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      <PlayerDetailModal
        player={selectedYouth}
        club={humanClub}
        abilityRange={selectedYouthRange}
        showExactAbility={false}
        onClose={() => setSelectedYouth(null)}
      />
    </>
  );
}
