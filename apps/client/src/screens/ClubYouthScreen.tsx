import { ArrowUpCircle, Award, Building2, Dumbbell, FileSignature, UserPlus } from 'lucide-react';
import {
  getInfrastructureMonthlyMaintenance,
  getUpgradeCost,
  type InfrastructurePillar,
  type MonthlyTrainingFocus,
} from '@misterfc/world';
import { useGame } from '../state/game-store.js';
import {
  abilityToStars,
  formatCurrency,
  renderStarsText,
  TRAINING_FOCUS_LABELS,
} from '../utils/formatters.js';

const PILLAR_META: ReadonlyArray<{
  key: InfrastructurePillar;
  label: string;
  effect: string;
}> = [
  { key: 'estadio', label: 'Estádio', effect: 'Aumenta capacidade, gramado e renda de bilheteria.' },
  { key: 'base', label: 'Academia de Base', effect: 'Acelera treino Sub-21 e melhora safra de newgens.' },
  { key: 'dm', label: 'Departamento Médico (DM)', effect: 'Reduz risco e dias de recuperação de lesões.' },
  { key: 'olheiros', label: 'Rede de Olheiros', effect: 'Desbloqueia regiões e reduz margem de incerteza.' },
];

export function ClubYouthScreen() {
  const {
    save,
    humanClub,
    clubPlayers,
    upgradePillar,
    setTrainingFocus,
    toggleYouthIndividualFocus,
    promoteYouth,
    renewContract,
  } = useGame();

  const maintenance = getInfrastructureMonthlyMaintenance(humanClub.infrastructure);
  const monthlySponsor = Math.round(humanClub.finances.annualSponsorship / 12);
  const clubFinancesHistory = save.monthlyFinances
    .filter((f) => f.clubId === humanClub.id)
    .slice(-4)
    .reverse();

  const boardGoal = save.boardGoals.find(
    (g) => g.clubId === humanClub.id && g.seasonYear === save.season.year,
  );

  const youthPlayers = clubPlayers
    .filter((p) => p.isYouth)
    .sort((a, b) => b.currentAbility - a.currentAbility);

  const sub21Candidates = clubPlayers
    .filter((p) => p.age <= 21)
    .sort((a, b) => b.currentAbility - a.currentAbility);

  const renewalQueue = clubPlayers
    .filter((p) => !p.isYouth && p.contract.monthsRemaining <= 12)
    .sort((a, b) => a.contract.monthsRemaining - b.contract.monthsRemaining)
    .slice(0, 6);

  return (
    <div className="space-y-4">
      {/* Resumo Financeiro + Meta da Diretoria */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-2">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-100">
            <Building2 className="h-4 w-4 text-emerald-400" />
            Finanças Mensais Transparentes
          </h2>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[11px] text-slate-400">Caixa Atual</div>
              <div className="mt-1 tabular-nums text-sm font-bold text-emerald-400">
                {formatCurrency(humanClub.finances.balance)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[11px] text-slate-400">Patrocínio / Mês</div>
              <div className="mt-1 tabular-nums text-sm font-bold text-sky-400">
                +{formatCurrency(monthlySponsor)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[11px] text-slate-400">Folha Salarial</div>
              <div className="mt-1 tabular-nums text-sm font-bold text-rose-400">
                -{formatCurrency(humanClub.finances.monthlyPayroll)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-[11px] text-slate-400">Manutenção Infra</div>
              <div className="mt-1 tabular-nums text-sm font-bold text-amber-400">
                -{formatCurrency(maintenance)}
              </div>
            </div>
          </div>

          {clubFinancesHistory.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {clubFinancesHistory.map((m) => (
                <div
                  key={`${m.year}-${m.month}`}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[11px]"
                >
                  Mês {m.month}/{m.year}:{' '}
                  <span
                    className={`tabular-nums font-bold ${
                      m.netBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {m.netBalance >= 0 ? '+' : ''}
                    {formatCurrency(m.netBalance)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-100">
            <Award className="h-4 w-4 text-amber-400" />
            Metas & Torcida
          </h2>
          <div className="space-y-2 text-xs text-slate-300">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="text-slate-400">Meta da Diretoria ({save.season.year})</div>
              <div className="mt-1 text-base font-bold text-amber-300">
                {boardGoal ? `Terminar no Top ${boardGoal.targetMaxPosition}` : 'Consolidação na Liga'}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <span>Confiança da Torcida</span>
              <span className="tabular-nums font-bold text-emerald-400">{humanClub.fanTrust}%</span>
            </div>
          </div>
        </div>
      </section>

      {/* Os 4 Pilares de Infraestrutura */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <h2 className="mb-3 text-sm font-bold text-slate-100">4 Pilares de Infraestrutura</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PILLAR_META.map((pillar) => {
            const level = humanClub.infrastructure[pillar.key];
            const cost = getUpgradeCost(level);
            const canAfford = cost !== null && humanClub.finances.balance >= cost;

            return (
              <div
                key={pillar.key}
                data-testid={`infra-card-${pillar.key}`}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-100">{pillar.label}</span>
                    <span className="tabular-nums rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                      Nv {level}/5
                    </span>
                  </div>
                  <div className="my-2 flex gap-1">
                    {[1, 2, 3, 4, 5].map((step) => (
                      <span
                        key={step}
                        className={`h-2 flex-1 rounded ${
                          step <= level ? 'bg-emerald-500' : 'bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-400">{pillar.effect}</p>
                </div>

                <button
                  type="button"
                  disabled={cost === null || !canAfford}
                  data-testid={`upgrade-${pillar.key}`}
                  onClick={() => upgradePillar(pillar.key)}
                  className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" />
                  <span>
                    {cost === null ? 'Nível Máximo' : `Evoluir (${formatCurrency(cost)})`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Treino Mensal + Base + Renovacao */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Treino Mensal e Foco Individual (ate 3 jovens) */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-100">
            <Dumbbell className="h-4 w-4 text-sky-400" />
            Treino Mensal & Foco Sub-21
          </h2>

          <label htmlFor="monthly-training-focus" className="mb-1 block text-xs text-slate-400">
            Foco Coletivo do Mês
          </label>
          <select
            id="monthly-training-focus"
            value={humanClub.monthlyTrainingFocus}
            onChange={(e) => setTrainingFocus(e.target.value as MonthlyTrainingFocus)}
            className="mb-4 min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-white"
          >
            {(Object.keys(TRAINING_FOCUS_LABELS) as MonthlyTrainingFocus[]).map((k) => (
              <option key={k} value={k}>
                {TRAINING_FOCUS_LABELS[k]}
              </option>
            ))}
          </select>

          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-300">Foco Individual em Jovens</span>
            <span className="tabular-nums text-emerald-400">
              {humanClub.individualYouthFocusIds.length}/3 selecionados
            </span>
          </div>

          <div className="max-h-52 space-y-1.5 overflow-y-auto">
            {sub21Candidates.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum atleta Sub-21 no momento.</p>
            ) : (
              sub21Candidates.map((p) => {
                const selected = humanClub.individualYouthFocusIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleYouthIndividualFocus(p.id)}
                    className={`flex min-h-[38px] w-full items-center justify-between rounded-lg border px-3 py-1.5 text-xs ${
                      selected
                        ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span>
                      {p.position} · {p.name} ({p.age}a)
                    </span>
                    <span className="text-amber-400">
                      {renderStarsText(abilityToStars(p.currentAbility))}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Academia de Base + Contratos */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-100">
              <UserPlus className="h-4 w-4 text-emerald-400" />
              Academia de Base ({youthPlayers.length}/18)
            </h2>
            {youthPlayers.length === 0 ? (
              <p className="text-xs text-slate-400">
                Novos atletas da base (newgens) chegam na virada de temporada conforme o nível da Base.
              </p>
            ) : (
              <div className="space-y-2">
                {youthPlayers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="mr-1.5 font-bold text-emerald-400">{p.position}</span>
                      <span className="font-semibold text-slate-100">{p.name}</span>
                      <span className="ml-2 text-slate-400">{p.age}a</span>
                      <span className="ml-2 text-amber-400">
                        {renderStarsText(abilityToStars(p.currentAbility))}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => promoteYouth(p.id)}
                      className="min-h-[36px] rounded-lg bg-emerald-600 px-3 font-bold text-white hover:bg-emerald-500"
                    >
                      Promover
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-100">
              <FileSignature className="h-4 w-4 text-amber-400" />
              Renovação Rápida de Contratos
            </h2>
            {renewalQueue.length === 0 ? (
              <p className="text-xs text-slate-400">Todos os contratos estão protegidos (&gt; 12 meses).</p>
            ) : (
              <div className="space-y-2">
                {renewalQueue.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-100">{p.name}</span>
                      <span className="ml-2 text-slate-400">
                        {p.contract.monthsRemaining}m · {formatCurrency(p.contract.monthlyWage)}/mês
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        renewContract(p.id, 24, Math.round(p.contract.monthlyWage * 1.1))
                      }
                      className="min-h-[36px] rounded-lg bg-amber-600 px-3 font-bold text-white hover:bg-amber-500"
                    >
                      Renovar +24m (+10%)
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
