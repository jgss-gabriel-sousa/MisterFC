import { useState } from 'react';
import { Building2, Dumbbell, FileSignature, Receipt, UserPlus } from 'lucide-react';
import {
  calculatePlayerAbility,
  estimateMonthlyQualityDelta,
  estimatePlayerAbilityRange,
  getInfrastructureInvestment,
  getInfrastructureQuality,
  INFRASTRUCTURE_MAX_MONTHLY_INVESTMENT,
  type InfrastructurePillar,
  type MonthlyTrainingFocus,
  type Player,
} from '@misterfc/world';
import { NegotiationModal } from '../components/NegotiationModal.js';
import { useGame } from '../state/game-store.js';
import {
  formatAbilityRange,
  formatCurrency,
  getAbilityBadgeClass,
  TRAINING_FOCUS_LABELS,
} from '../utils/formatters.js';

const PILLAR_META: ReadonlyArray<{
  key: InfrastructurePillar;
  label: string;
  effect: string;
}> = [
  { key: 'estadio', label: 'Estádio', effect: 'Capacidade, gramado e renda de bilheteria.' },
  { key: 'base', label: 'Academia de Base', effect: 'Evolução Sub-21 e qualidade dos newgens.' },
  { key: 'dm', label: 'Departamento Médico', effect: 'Prevenção e recuperação de lesões.' },
  { key: 'olheiros', label: 'Rede de Olheiros', effect: 'Alcance regional e precisão na Habilidade.' },
];

export function ClubYouthScreen() {
  const {
    save,
    humanClub,
    clubPlayers,
    setInfraInvestment,
    setTrainingFocus,
    toggleYouthIndividualFocus,
    promoteYouth,
    proposeContractRenewal,
    acceptRenewalCounter,
  } = useGame();

  // Modal de renovacao/contraproposta
  const [renewalPlayer, setRenewalPlayer] = useState<Player | null>(null);
  const [renewalCounter, setRenewalCounter] = useState<{
    wage: number;
    durationMonths: 6 | 12 | 24;
    reason: string;
  } | null>(null);

  const qualities = getInfrastructureQuality(humanClub);
  const investments = getInfrastructureInvestment(humanClub);
  const totalInfraMonthlyCost =
    investments.estadio + investments.base + investments.dm + investments.olheiros;

  const monthlySponsor = Math.round(humanClub.finances.annualSponsorship / 12);
  const lastSummary = [...save.monthlyFinances]
    .reverse()
    .find((m) => m.clubId === humanClub.id);
  const gateEstimate = lastSummary?.gateRevenue ?? 0;
  const transferEstimate = lastSummary?.transferRevenue ?? 0;
  const projectedMonthlyNet =
    monthlySponsor +
    gateEstimate +
    transferEstimate -
    humanClub.finances.monthlyPayroll -
    totalInfraMonthlyCost;

  const youthPlayers = clubPlayers
    .filter((p) => p.isYouth)
    .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a));

  const sub21Candidates = clubPlayers
    .filter((p) => p.age <= 21)
    .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a));

  const renewalQueue = clubPlayers
    .filter((p) => !p.isYouth && p.contract.monthsRemaining <= 18)
    .sort((a, b) => a.contract.monthsRemaining - b.contract.monthsRemaining)
    .slice(0, 6);

  const handleQuickRenewalAttempt = (p: Player) => {
    const decision = proposeContractRenewal(p.id, 24, Math.round(p.contract.monthlyWage * 1.05));
    if (decision.status === 'countered' && decision.counterWage && decision.counterDuration) {
      setRenewalPlayer(p);
      setRenewalCounter({
        wage: decision.counterWage,
        durationMonths: decision.counterDuration,
        reason: decision.reason,
      });
    } else if (decision.status === 'rejected') {
      setRenewalPlayer(p);
      setRenewalCounter(null);
    }
  };

  return (
    <>
      <div className="grid h-full min-h-0 gap-3 lg:grid-cols-12">
        {/* Coluna Esquerda: Financas Mensais (DRE) + Infraestrutura Progressiva (0-100%) */}
        <section className="flex min-h-0 flex-col gap-3 lg:col-span-7">
          {/* Financas Mensais (DRE com Saldo em Destaque) */}
          <div
            data-testid="monthly-dre"
            className="shrink-0 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Receipt className="h-4 w-4 text-emerald-400" />
                Finanças Mensais
              </h2>

              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3 py-1.5 text-right">
                <span className="block text-[10px] uppercase tracking-wider text-emerald-300">
                  Saldo em Caixa
                </span>
                <span className="tabular-nums text-base font-black text-emerald-400">
                  {formatCurrency(humanClub.finances.balance)}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
              <div className="grid gap-1 sm:grid-cols-2 sm:gap-x-6">
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-300">(+) Patrocínio Mensal</span>
                  <span className="tabular-nums font-semibold text-emerald-400">
                    +{formatCurrency(monthlySponsor)}
                  </span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-300">(-) Folha Salarial</span>
                  <span className="tabular-nums font-semibold text-rose-400">
                    -{formatCurrency(humanClub.finances.monthlyPayroll)}
                  </span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-300">(+) Bilheteria Últ. Mês</span>
                  <span className="tabular-nums font-semibold text-sky-400">
                    +{formatCurrency(gateEstimate)}
                  </span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-300">(-) Invest. Infraestrutura</span>
                  <span className="tabular-nums font-semibold text-amber-400">
                    -{formatCurrency(totalInfraMonthlyCost)}
                  </span>
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between border-t border-slate-800 pt-1.5 font-bold">
                <span className="text-slate-200">(=) Resultado Líquido Projetado / Mês</span>
                <span
                  className={`tabular-nums ${
                    projectedMonthlyNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {projectedMonthlyNet >= 0 ? '+' : ''}
                  {formatCurrency(projectedMonthlyNet)}
                </span>
              </div>
            </div>
          </div>

          {/* Infraestrutura Progressiva (0-100% com Slider) */}
          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <h2 className="mb-2.5 flex shrink-0 items-center gap-2 text-sm font-bold text-slate-100">
              <Building2 className="h-4 w-4 text-sky-400" />
              Infraestrutura (Investimento Mensal Progressivo)
            </h2>

            <div className="grid min-h-0 flex-1 gap-2.5 overflow-y-auto sm:grid-cols-2">
              {PILLAR_META.map((pillar) => {
                const quality = qualities[pillar.key];
                const investment = investments[pillar.key];
                const monthlyDelta = estimateMonthlyQualityDelta(quality, investment);

                return (
                  <div
                    key={pillar.key}
                    data-testid={`infra-card-${pillar.key}`}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-100">{pillar.label}</span>
                        <span
                          data-testid={`infra-quality-${pillar.key}`}
                          className="tabular-nums rounded-md bg-emerald-500/20 px-2 py-0.5 text-sm font-black text-emerald-300"
                        >
                          {Math.round(quality)}%
                        </span>
                      </div>

                      <div className="my-2 h-2 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full transition-all ${
                            quality >= 75
                              ? 'bg-emerald-500'
                              : quality >= 45
                                ? 'bg-sky-500'
                                : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.round(quality)}%` }}
                        />
                      </div>

                      <p className="text-[11px] text-slate-400">{pillar.effect}</p>
                    </div>

                    <div className="mt-2.5 space-y-1 border-t border-slate-800/80 pt-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300">
                          <strong className="tabular-nums text-white">
                            {formatCurrency(investment)}/mês
                          </strong>
                        </span>
                        <span
                          className={`tabular-nums font-bold ${
                            monthlyDelta > 0
                              ? 'text-emerald-400'
                              : monthlyDelta < 0
                                ? 'text-rose-400'
                                : 'text-slate-400'
                          }`}
                        >
                          {monthlyDelta > 0
                            ? `+${monthlyDelta.toFixed(1)}%/mês`
                            : monthlyDelta < 0
                              ? `${monthlyDelta.toFixed(1)}%/mês`
                              : 'Estável'}
                        </span>
                      </div>

                      <input
                        aria-label={`Investimento mensal em ${pillar.label}`}
                        data-testid={`slider-infra-${pillar.key}`}
                        type="range"
                        min={0}
                        max={INFRASTRUCTURE_MAX_MONTHLY_INVESTMENT}
                        step={10_000}
                        value={investment}
                        onChange={(e) =>
                          setInfraInvestment(pillar.key, Number(e.target.value))
                        }
                        className="h-2 w-full cursor-pointer accent-emerald-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Coluna Direita: Treino Mensal, Base e Contratos */}
        <section className="flex min-h-0 flex-col gap-3 lg:col-span-5">
          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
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
          </div>

          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <div className="mb-2 flex shrink-0 items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100">
                <FileSignature className="h-4 w-4 text-amber-400" />
                Renovação Rápida de Contratos
              </h2>
              <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                <UserPlus className="h-3.5 w-3.5" />
                Base: {youthPlayers.length}
              </span>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {youthPlayers.map((y) => {
                const yAbility = calculatePlayerAbility(y);
                const yRange = estimatePlayerAbilityRange(
                  yAbility,
                  humanClub.infrastructure.base,
                  `${save.seed}_youth_${y.id}`,
                  { hideExactValue: yAbility },
                );
                return (
                  <div
                    key={y.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1.5 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">
                        <strong className="text-emerald-400">{y.position}</strong> {y.name} ({y.age}a)
                      </span>
                      <span
                        data-testid={`youth-ability-${y.id}`}
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${getAbilityBadgeClass(Math.round((yRange.min + yRange.max) / 2))}`}
                      >
                        {formatAbilityRange(yRange.min, yRange.max)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => promoteYouth(y.id)}
                      className="shrink-0 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                    >
                      Promover
                    </button>
                  </div>
                );
              })}

              {renewalQueue.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Nenhum contrato com vencimento próximo no elenco.
                </p>
              ) : (
                renewalQueue.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-100">{p.name}</div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {p.contract.monthsRemaining}m · {formatCurrency(p.contract.monthlyWage)}/mês
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        data-testid={`renew-btn-${p.id}`}
                        onClick={() => handleQuickRenewalAttempt(p)}
                        className="min-h-[30px] rounded-md bg-amber-600 px-2.5 text-[11px] font-bold text-white hover:bg-amber-500"
                      >
                        Renovar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenewalPlayer(p);
                          setRenewalCounter(null);
                        }}
                        className="min-h-[30px] rounded-md border border-slate-700 bg-slate-900 px-2 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
                      >
                        Negociar
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      <NegotiationModal
        isOpen={renewalPlayer !== null}
        mode="renewal"
        player={renewalPlayer}
        playerClub={humanClub}
        renewalCounter={renewalCounter}
        onClose={() => {
          setRenewalPlayer(null);
          setRenewalCounter(null);
        }}
        onSubmitRenewal={({ durationMonths, proposedWage }) => {
          if (!renewalPlayer) return;
          const decision = proposeContractRenewal(renewalPlayer.id, durationMonths, proposedWage);
          if (decision.status === 'countered' && decision.counterWage && decision.counterDuration) {
            setRenewalCounter({
              wage: decision.counterWage,
              durationMonths: decision.counterDuration,
              reason: decision.reason,
            });
          } else if (decision.status === 'accepted') {
            setRenewalPlayer(null);
            setRenewalCounter(null);
          }
        }}
        onAcceptRenewalCounter={(durationMonths, wage) => {
          if (!renewalPlayer) return;
          acceptRenewalCounter(renewalPlayer.id, durationMonths, wage);
          setRenewalPlayer(null);
          setRenewalCounter(null);
        }}
      />
    </>
  );
}
