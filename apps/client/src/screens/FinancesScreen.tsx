import { useMemo, useState } from 'react';
import {
  Building2,
  ChevronRight,
  FileSignature,
  Lock,
  Receipt,
  ShieldCheck,
  Shirt,
  UserCheck,
  X,
} from 'lucide-react';
import {
  canClubUpgradeStadium,
  DIRECTOR_PROFILE_LABELS,
  estimateMonthlyQualityDelta,
  FINANCE_CATEGORY_LABELS,
  getClubAnnualSponsorshipTotal,
  getClubCategoryTransactions,
  getClubDreReport,
  getClubStadium,
  getDirectorMinCashReserve,
  getInfrastructureInvestment,
  getInfrastructureQuality,
  INFRASTRUCTURE_MAX_MONTHLY_INVESTMENT,
  SPONSORSHIP_SLOT_LABELS,
  type DreDrillDownScope,
  type FinanceCategory,
  type InfrastructurePillar,
  type Player,
  type SponsorshipOffer,
} from '@misterfc/world';
import { JerseyPreview } from '../components/JerseyPreview.js';
import { NegotiationModal } from '../components/NegotiationModal.js';
import { useGame } from '../state/game-store.js';
import { formatCurrency } from '../utils/formatters.js';

type FinancesTab = 'dre' | 'sponsorships' | 'director';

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

export function FinancesScreen() {
  const {
    save,
    humanClub,
    clubPlayers,
    setInfraInvestment,
    proposeContractRenewal,
    acceptRenewalCounter,
    respondSponsorshipOffer,
    terminateClubSponsorship,
    requestClubSponsorshipOffers,
    hireClubDirector,
    fireClubDirector,
    updateDelegationFlags,
  } = useGame();

  const [activeTab, setActiveTab] = useState<FinancesTab>('dre');
  const [drillDown, setDrillDown] = useState<{
    category: FinanceCategory;
    scope: DreDrillDownScope;
  } | null>(null);
  const [counterDrafts, setCounterDrafts] = useState<Record<string, number>>({});

  // Modal de renovacao/contraproposta
  const [renewalPlayer, setRenewalPlayer] = useState<Player | null>(null);
  const [renewalCounter, setRenewalCounter] = useState<{
    wage: number;
    durationMonths: 6 | 12 | 24;
    reason: string;
  } | null>(null);

  const stadium = getClubStadium(save.database, humanClub);
  const canUpgradeStadium = canClubUpgradeStadium(humanClub, stadium);
  const qualities = getInfrastructureQuality(humanClub);
  const investments = getInfrastructureInvestment(humanClub);

  const dre = useMemo(
    () => getClubDreReport(save, humanClub.id),
    [save, humanClub.id],
  );

  const drillDownTransactions = useMemo(() => {
    if (!drillDown) return [];
    return getClubCategoryTransactions(
      save,
      humanClub.id,
      drillDown.category,
      drillDown.scope,
    );
  }, [drillDown, humanClub.id, save]);

  const renewalQueue = clubPlayers
    .filter((p) => !p.isYouth && p.contract.monthsRemaining <= 18)
    .sort((a, b) => a.contract.monthsRemaining - b.contract.monthsRemaining);

  const activeDirector = humanClub.delegation.directorId
    ? save.directors.find((d) => d.id === humanClub.delegation.directorId) ?? null
    : null;
  const availableDirectors = save.directors.filter(
    (d) => d.clubId === null || d.clubId === humanClub.id,
  );

  const annualSponsorshipTotal = getClubAnnualSponsorshipTotal(humanClub, save.season.year);
  const clubSponsorshipOffers = save.sponsorshipOffers.filter(
    (o) =>
      o.clubId === humanClub.id && (o.status === 'pending' || o.status === 'countered'),
  );
  const activeContracts = humanClub.sponsorships.filter((c) => c.endYear >= save.season.year);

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

  const handleCounterOffer = (offer: SponsorshipOffer) => {
    const requested = counterDrafts[offer.id] ?? Math.round(offer.annualValue * 1.15);
    respondSponsorshipOffer(offer.id, {
      action: 'counter',
      requestedAnnualValue: requested,
    });
  };

  const isFinancesDelegated = humanClub.delegation.financas;
  const isSponsorshipsDelegated = humanClub.delegation.patrocinios;

  return (
    <>
      <div className="flex h-full min-h-0 flex-col gap-3">
        {/* Sub-abas da tela de Finanças */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Seções de Finanças">
            {(
              [
                { id: 'dre', label: 'DRE & Caixa', icon: Receipt },
                { id: 'sponsorships', label: 'Patrocínios', icon: Shirt },
                { id: 'director', label: 'Gestor Delegado', icon: UserCheck },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`finances-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                    selected
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-1 text-right">
            <span className="mr-2 text-[10px] uppercase tracking-wider text-emerald-300">
              Saldo
            </span>
            <span className="tabular-nums text-sm font-black text-emerald-400">
              {formatCurrency(humanClub.finances.balance)}
            </span>
          </div>
        </div>

        {/* ABA 1: DRE REAL (3 COLUNAS) + INFRAESTRUTURA + RENOVAÇÕES */}
        {activeTab === 'dre' && (
          <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
            <section className="flex min-h-0 flex-col gap-3 lg:col-span-7 lg:overflow-y-auto lg:pr-1">
              {/* DRE Real em 3 Colunas */}
              <div
                data-testid="monthly-dre"
                className="shrink-0 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5"
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                      <Receipt className="h-4 w-4 text-emerald-400" />
                      Finanças Mensais
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      DRE real do livro-razão · clique em uma categoria para ver os lançamentos
                    </p>
                  </div>
                  {isFinancesDelegated && (
                    <button
                      type="button"
                      data-testid="resume-control-financas"
                      onClick={() => updateDelegationFlags({ financas: false })}
                      className="min-h-[32px] rounded-lg border border-amber-500/50 bg-amber-950/60 px-2.5 text-[11px] font-bold text-amber-300 hover:bg-amber-900/60"
                    >
                      Retomar controle
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/70">
                  <table className="w-full min-w-[440px] text-left text-[11px]">
                    <thead className="border-b border-slate-800 bg-slate-900/80 text-slate-400">
                      <tr>
                        <th className="px-2.5 py-2 font-semibold">Categoria</th>
                        <th className="px-2 py-2 text-right font-semibold tabular-nums">
                          Mês Atual (M{dre.currentMonth})
                        </th>
                        <th className="px-2 py-2 text-right font-semibold tabular-nums">
                          Mês Anterior (M{dre.previousMonth})
                        </th>
                        <th className="px-2.5 py-2 text-right font-semibold tabular-nums">
                          Temporada ({dre.year})
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {dre.groups.map((group) => (
                        <FragmentGroup
                          key={group.id}
                          groupLabel={group.label}
                          currentMonthTotal={group.currentMonthTotal}
                          previousMonthTotal={group.previousMonthTotal}
                          seasonTotal={group.seasonTotal}
                          rows={group.rows}
                          onSelectCategory={(category, scope) =>
                            setDrillDown({ category, scope })
                          }
                        />
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-700 bg-slate-900/90 font-bold text-white">
                      <tr>
                        <td className="px-2.5 py-2">(=) Resultado Líquido Real</td>
                        <td
                          className={`px-2 py-2 text-right tabular-nums ${
                            dre.netResult.currentMonth >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatCurrency(dre.netResult.currentMonth)}
                        </td>
                        <td
                          className={`px-2 py-2 text-right tabular-nums ${
                            dre.netResult.previousMonth >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatCurrency(dre.netResult.previousMonth)}
                        </td>
                        <td
                          className={`px-2.5 py-2 text-right tabular-nums ${
                            dre.netResult.seasonTotal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatCurrency(dre.netResult.seasonTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Painel Drill-down */}
                {drillDown && (
                  <div
                    data-testid="dre-drilldown"
                    className="mt-2.5 rounded-lg border border-sky-500/40 bg-slate-950 p-3 text-xs"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-sky-300">
                          {FINANCE_CATEGORY_LABELS[drillDown.category]}
                        </span>
                        <span className="ml-2 text-[11px] text-slate-400">
                          ({drillDown.scope === 'currentMonth'
                            ? `Mês ${dre.currentMonth}`
                            : drillDown.scope === 'previousMonth'
                              ? `Mês ${dre.previousMonth}`
                              : `Temporada ${dre.year}`})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrillDown(null)}
                        aria-label="Fechar detalhamento"
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {drillDownTransactions.length === 0 ? (
                      <p className="text-[11px] text-slate-400">
                        Nenhum lançamento bruto registrado nesta categoria para o período.
                      </p>
                    ) : (
                      <ul className="max-h-36 space-y-1 overflow-y-auto pr-1 text-[11px]">
                        {drillDownTransactions.map((tx) => (
                          <li
                            key={tx.id}
                            className="flex items-center justify-between gap-2 rounded bg-slate-900/80 px-2 py-1"
                          >
                            <span className="truncate text-slate-300">
                              <strong className="mr-1.5 text-slate-400 tabular-nums">
                                S{tx.week}
                              </strong>
                              {tx.description ?? FINANCE_CATEGORY_LABELS[tx.category]}
                            </span>
                            <span
                              className={`shrink-0 font-bold tabular-nums ${
                                tx.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {tx.amount >= 0 ? '+' : ''}
                              {formatCurrency(tx.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Infraestrutura Progressiva (0-100%) */}
              <div className="shrink-0 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <h2 className="mb-2.5 flex items-center gap-2 text-sm font-bold text-slate-100">
                  <Building2 className="h-4 w-4 text-sky-400" />
                  Infraestrutura (Investimento Mensal Progressivo)
                </h2>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {PILLAR_META.map((pillar) => {
                    const isStadiumLocked = pillar.key === 'estadio' && !canUpgradeStadium;
                    const isLocked = isStadiumLocked || isFinancesDelegated;
                    const quality =
                      pillar.key === 'estadio' ? stadium.structureQuality : qualities[pillar.key];
                    const investment = isStadiumLocked ? 0 : investments[pillar.key];
                    const monthlyDelta = isStadiumLocked
                      ? 0
                      : estimateMonthlyQualityDelta(quality, investment);

                    return (
                      <div
                        key={pillar.key}
                        data-testid={`infra-card-${pillar.key}`}
                        className={`flex flex-col justify-between rounded-xl border p-3 ${
                          isStadiumLocked
                            ? 'border-slate-800/60 bg-slate-950/40 opacity-80'
                            : 'border-slate-800 bg-slate-950/70'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1 text-xs font-bold text-slate-100">
                              {isLocked && <Lock className="h-3 w-3 text-amber-400" />}
                              {pillar.label}
                            </span>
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

                          <p className="text-[11px] text-slate-400">
                            {isStadiumLocked
                              ? 'Bloqueado: o estádio não pertence ao clube.'
                              : pillar.effect}
                          </p>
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
                              {isStadiumLocked
                                ? 'Bloqueado'
                                : monthlyDelta > 0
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
                            disabled={isLocked}
                            min={0}
                            max={INFRASTRUCTURE_MAX_MONTHLY_INVESTMENT}
                            step={10_000}
                            value={investment}
                            onChange={(e) =>
                              setInfraInvestment(pillar.key, Number(e.target.value))
                            }
                            className="h-2 w-full cursor-pointer accent-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Coluna Direita: Renovação de Contratos */}
            <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-5">
              <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
                  <FileSignature className="h-4 w-4 text-amber-400" />
                  Renovação de Contratos
                </h2>
                <span className="tabular-nums rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                  {renewalQueue.length} pendente(s)
                </span>
              </div>

              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
                {renewalQueue.length === 0 ? (
                  <p className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 text-center text-xs text-slate-400">
                    Nenhum contrato com vencimento próximo no elenco.
                  </p>
                ) : (
                  renewalQueue.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-100">
                          <span className="mr-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            {p.position}
                          </span>
                          {p.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {p.contract.monthsRemaining}m · {formatCurrency(p.contract.monthlyWage)}/mês
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          data-testid={`renew-btn-${p.id}`}
                          onClick={() => handleQuickRenewalAttempt(p)}
                          className="min-h-[32px] rounded-md bg-amber-600 px-2.5 text-[11px] font-bold text-white hover:bg-amber-500"
                        >
                          Renovar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenewalPlayer(p);
                            setRenewalCounter(null);
                          }}
                          className="min-h-[32px] rounded-md border border-slate-700 bg-slate-900 px-2 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
                        >
                          Negociar
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* ABA 2: PATROCÍNIOS DE CAMISA */}
        {activeTab === 'sponsorships' && (
          <div
            data-testid="sponsorships-panel"
            className="grid min-h-0 flex-1 gap-3 overflow-y-auto lg:grid-cols-12"
          >
            <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
                    <Shirt className="h-4 w-4 text-emerald-400" />
                    Camisa & Contratos Ativos
                  </h2>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    Total anual: <strong className="text-emerald-400">{formatCurrency(annualSponsorshipTotal)}</strong>
                  </p>
                </div>
                {isSponsorshipsDelegated && (
                  <button
                    type="button"
                    data-testid="resume-control-patrocinios"
                    onClick={() => updateDelegationFlags({ patrocinios: false })}
                    className="min-h-[32px] rounded-lg border border-amber-500/50 bg-amber-950/60 px-2.5 text-[11px] font-bold text-amber-300"
                  >
                    Retomar controle
                  </button>
                )}
              </div>

              <JerseyPreview club={humanClub} currentYear={save.season.year} />

              <div className="space-y-1.5 text-xs">
                {activeContracts.length === 0 ? (
                  <p className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-center text-slate-400">
                    Nenhum contrato ativo na camisa.
                  </p>
                ) : (
                  activeContracts.map((contract) => (
                    <div
                      key={contract.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-white">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-emerald-300">
                            {SPONSORSHIP_SLOT_LABELS[contract.slot]}
                          </span>
                          <span className="truncate">{contract.sponsorName}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {formatCurrency(contract.annualValue)}/ano · até {contract.endYear} · Multa:{' '}
                          {formatCurrency(contract.terminationPenalty)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isSponsorshipsDelegated}
                        onClick={() => terminateClubSponsorship(contract.id)}
                        className="shrink-0 min-h-[32px] rounded-md border border-rose-500/40 bg-rose-950/40 px-2.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-900/50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Rescindir
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-100">
                    Propostas de Patrocínio (máx. 2 rodadas)
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Precificadas por reputação, divisão, confiança da torcida e desempenho recente
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSponsorshipsDelegated}
                  onClick={requestClubSponsorshipOffers}
                  className="min-h-[36px] rounded-lg bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Buscar Ofertas
                </button>
              </div>

              {isSponsorshipsDelegated && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-2.5 text-xs text-amber-200">
                  Patrocínios delegados ao gestor automático (modo somente leitura).
                </div>
              )}

              <div className="space-y-2.5">
                {clubSponsorshipOffers.length === 0 ? (
                  <p className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 text-center text-xs text-slate-400">
                    Sem propostas pendentes no momento. Clique em &ldquo;Buscar Ofertas&rdquo; se
                    houver espaços vagos.
                  </p>
                ) : (
                  clubSponsorshipOffers.map((offer) => {
                    const draftVal =
                      counterDrafts[offer.id] ?? Math.round(offer.annualValue * 1.15);
                    return (
                      <div
                        key={offer.id}
                        data-testid={`sponsorship-offer-${offer.slot}`}
                        className="rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="mr-2 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              {SPONSORSHIP_SLOT_LABELS[offer.slot]}
                            </span>
                            <strong className="text-white">{offer.sponsorName}</strong>
                            <span className="ml-2 text-[10px] text-slate-400">
                              Rodada {offer.round}/2
                            </span>
                          </div>
                          <span className="tabular-nums text-sm font-black text-emerald-400">
                            {formatCurrency(offer.annualValue)}/ano
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                          <span>Duração: {offer.durationYears} ano(s)</span>
                          <span>Multa: {formatCurrency(offer.terminationPenalty)}</span>
                          <span>Bônus título: {formatCurrency(offer.bonuses.leagueTitle)}</span>
                        </div>

                        {offer.round === 1 && !isSponsorshipsDelegated && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-2">
                            <label className="text-[11px] text-slate-400" htmlFor={`cnt-${offer.id}`}>
                              Contraproposta:
                            </label>
                            <input
                              id={`cnt-${offer.id}`}
                              type="number"
                              min={offer.annualValue}
                              step={50_000}
                              value={draftVal}
                              onChange={(e) =>
                                setCounterDrafts((prev) => ({
                                  ...prev,
                                  [offer.id]: Number(e.target.value),
                                }))
                              }
                              className="h-8 w-36 rounded-md border border-slate-700 bg-slate-900 px-2 text-xs text-white tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => handleCounterOffer(offer)}
                              className="min-h-[32px] rounded-md border border-sky-500/40 bg-sky-950/60 px-2.5 text-[11px] font-bold text-sky-300 hover:bg-sky-900/60"
                            >
                              Contrapropor
                            </button>
                          </div>
                        )}

                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isSponsorshipsDelegated}
                            onClick={() =>
                              respondSponsorshipOffer(offer.id, { action: 'accept' })
                            }
                            className="min-h-[34px] rounded-md bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Aceitar
                          </button>
                          <button
                            type="button"
                            disabled={isSponsorshipsDelegated}
                            onClick={() =>
                              respondSponsorshipOffer(offer.id, { action: 'reject' })
                            }
                            className="min-h-[34px] rounded-md border border-slate-700 bg-slate-900 px-3 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Recusar
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        )}

        {/* ABA 3: GESTOR DELEGADO */}
        {activeTab === 'director' && (
          <div
            data-testid="director-panel"
            className="grid min-h-0 flex-1 gap-3 overflow-y-auto lg:grid-cols-12"
          >
            <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Gestor Atual & Delegação
              </h2>

              {activeDirector ? (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{activeDirector.name}</div>
                      <div className="mt-0.5 text-[11px] text-emerald-300">
                        Perfil {DIRECTOR_PROFILE_LABELS[activeDirector.profile]} · Competência{' '}
                        {activeDirector.competence}/100
                      </div>
                      <div className="mt-1 text-[11px] text-slate-300 tabular-nums">
                        Salário: {formatCurrency(activeDirector.monthlySalary)}/mês
                      </div>
                      <div className="mt-1 text-[11px] text-amber-300 tabular-nums">
                        Reserva mínima protegida:{' '}
                        {formatCurrency(
                          getDirectorMinCashReserve(humanClub, activeDirector.profile),
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="fire-director-btn"
                      onClick={fireClubDirector}
                      className="min-h-[32px] rounded-md border border-rose-500/40 bg-rose-950/50 px-2.5 text-[11px] font-bold text-rose-300 hover:bg-rose-900/50"
                    >
                      Dispensar
                    </button>
                  </div>

                  <div className="mt-3 space-y-2 border-t border-emerald-500/20 pt-3">
                    {(
                      [
                        {
                          key: 'financas',
                          label: 'Delegar Finanças',
                          desc: 'Preço do ingresso e investimento em infraestrutura.',
                        },
                        {
                          key: 'estadio',
                          label: 'Delegar Estádio',
                          desc: 'Renovação de arrendamento, naming rights e obras seguras.',
                        },
                        {
                          key: 'patrocinios',
                          label: 'Delegar Patrocínios',
                          desc: 'Assinatura e preenchimento dos espaços da camisa.',
                        },
                      ] as const
                    ).map((item) => {
                      const active = humanClub.delegation[item.key];
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
                        >
                          <div>
                            <div className="font-semibold text-white">{item.label}</div>
                            <div className="text-[10px] text-slate-400">{item.desc}</div>
                          </div>
                          <button
                            type="button"
                            data-testid={`toggle-delegation-${item.key}`}
                            aria-pressed={active}
                            onClick={() => updateDelegationFlags({ [item.key]: !active })}
                            className={`min-h-[32px] shrink-0 rounded-md px-3 text-[11px] font-bold ${
                              active
                                ? 'bg-amber-600 text-white hover:bg-amber-500'
                                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {active ? 'Retomar controle' : 'Delegar'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs text-slate-300">
                  <p className="font-semibold text-white">Nenhum Gestor Delegado contratado.</p>
                  <p className="mt-1 text-slate-400">
                    Contrate um diretor ao lado para automatizar finanças, estádio e/ou patrocínios.
                    Trava de segurança: ele nunca compra, vende ou renova atletas.
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-[11px] text-slate-400">
                <strong className="text-slate-200">Regras de segurança:</strong> o gestor emite
                relatório mensal na Caixa de Mensagens, mantém reserva mínima conforme o perfil e{' '}
                <strong>nunca</strong> mexe no elenco de atletas.
              </div>
            </section>

            <section className="flex flex-col gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-7">
              <h2 className="text-sm font-bold text-slate-100">
                Diretores Disponíveis no Mercado ({availableDirectors.length})
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {availableDirectors.map((director) => {
                  const isCurrent = activeDirector?.id === director.id;
                  const reserve = getDirectorMinCashReserve(humanClub, director.profile);
                  return (
                    <div
                      key={director.id}
                      className={`flex flex-col justify-between rounded-xl border p-3 text-xs ${
                        isCurrent
                          ? 'border-emerald-500/50 bg-emerald-950/20'
                          : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <strong className="truncate text-white">{director.name}</strong>
                          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                            {DIRECTOR_PROFILE_LABELS[director.profile]}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-slate-400 tabular-nums">
                          <span>Competência: <strong className="text-slate-200">{director.competence}</strong></span>
                          <span>Idade: {director.age}a</span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          Salário: <strong className="text-emerald-400">{formatCurrency(director.monthlySalary)}/mês</strong>
                        </div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          Reserva mín.: {formatCurrency(reserve)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent}
                        data-testid={`hire-director-${director.id}`}
                        onClick={() => hireClubDirector(director.id)}
                        className="mt-2.5 min-h-[34px] w-full rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:cursor-default disabled:bg-slate-800 disabled:text-emerald-400"
                      >
                        {isCurrent ? 'Contratado' : 'Contratar'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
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

function FragmentGroup({
  groupLabel,
  currentMonthTotal,
  previousMonthTotal,
  seasonTotal,
  rows,
  onSelectCategory,
}: {
  groupLabel: string;
  currentMonthTotal: number;
  previousMonthTotal: number;
  seasonTotal: number;
  rows: ReadonlyArray<{
    category: FinanceCategory;
    label: string;
    currentMonth: number;
    previousMonth: number;
    seasonTotal: number;
  }>;
  onSelectCategory: (category: FinanceCategory, scope: DreDrillDownScope) => void;
}) {
  return (
    <>
      <tr className="border-t border-slate-800 bg-slate-900/60 font-bold text-slate-200">
        <td className="px-2.5 py-1.5">{groupLabel}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          {formatCurrency(currentMonthTotal)}
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          {formatCurrency(previousMonthTotal)}
        </td>
        <td className="px-2.5 py-1.5 text-right tabular-nums">
          {formatCurrency(seasonTotal)}
        </td>
      </tr>
      {rows.map((row) => (
        <tr
          key={row.category}
          className="border-t border-slate-800/40 text-slate-300 hover:bg-slate-900/50"
        >
          <td className="px-2.5 py-1 pl-4">
            <button
              type="button"
              data-testid={`dre-cat-${row.category}`}
              onClick={() => onSelectCategory(row.category, 'seasonTotal')}
              className="inline-flex items-center gap-1 text-left text-slate-300 hover:text-sky-300"
            >
              <span>{row.label}</span>
              <ChevronRight className="h-3 w-3 opacity-60" />
            </button>
          </td>
          <td className="px-2 py-1 text-right tabular-nums">
            <button
              type="button"
              onClick={() => onSelectCategory(row.category, 'currentMonth')}
              className={`hover:underline ${
                row.currentMonth > 0
                  ? 'text-emerald-400'
                  : row.currentMonth < 0
                    ? 'text-rose-400'
                    : 'text-slate-500'
              }`}
            >
              {row.currentMonth === 0 ? '—' : formatCurrency(row.currentMonth)}
            </button>
          </td>
          <td className="px-2 py-1 text-right tabular-nums">
            <button
              type="button"
              onClick={() => onSelectCategory(row.category, 'previousMonth')}
              className={`hover:underline ${
                row.previousMonth > 0
                  ? 'text-emerald-400'
                  : row.previousMonth < 0
                    ? 'text-rose-400'
                    : 'text-slate-500'
              }`}
            >
              {row.previousMonth === 0 ? '—' : formatCurrency(row.previousMonth)}
            </button>
          </td>
          <td className="px-2.5 py-1 text-right tabular-nums">
            <button
              type="button"
              onClick={() => onSelectCategory(row.category, 'seasonTotal')}
              className={`hover:underline ${
                row.seasonTotal > 0
                  ? 'text-emerald-400'
                  : row.seasonTotal < 0
                    ? 'text-rose-400'
                    : 'text-slate-500'
              }`}
            >
              {row.seasonTotal === 0 ? '—' : formatCurrency(row.seasonTotal)}
            </button>
          </td>
        </tr>
      ))}
    </>
  );
}
