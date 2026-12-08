import { useMemo, useState } from 'react';
import { Binoculars, Briefcase, Check, Search, X } from 'lucide-react';
import type { PrimaryPosition } from '@misterfc/engine';
import {
  getMaxScoutAssignments,
  getUnlockedScoutRegions,
  type Player,
  type ScoutRegion,
  type TransferModality,
} from '@misterfc/world';
import { useGame } from '../state/game-store.js';
import {
  abilityToStars,
  formatCurrency,
  renderStarsText,
  SCOUT_REGION_LABELS,
} from '../utils/formatters.js';

type MarketTab = 'market' | 'scouts';

export function MarketScoutingScreen() {
  const { save, humanClub, submitOffer, replyToCounter, assignScout } = useGame();

  const [tab, setTab] = useState<MarketTab>('market');
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<'TODOS' | PrimaryPosition>('TODOS');
  const [maxAge, setMaxAge] = useState<number>(36);
  const [maxValueMillions, setMaxValueMillions] = useState<number>(80);
  const [expiringOnly, setExpiringOnly] = useState(false);

  // Estado de negociacao (max. 2 rodadas)
  const [targetPlayer, setTargetPlayer] = useState<Player | null>(null);
  const [modality, setModality] = useState<TransferModality>('direct');
  const [offerAmount, setOfferAmount] = useState<number>(1_000_000);
  const [proposedWage, setProposedWage] = useState<number>(40_000);
  const [contractMonths, setContractMonths] = useState<6 | 12 | 24>(12);
  const [sellOnPct, setSellOnPct] = useState<number>(0);

  // Estado de olheiros
  const unlockedRegions = getUnlockedScoutRegions(humanClub.infrastructure.olheiros);
  const [scoutRegion, setScoutRegion] = useState<ScoutRegion>(unlockedRegions[0] ?? 'brasil');
  const [scoutPos, setScoutPos] = useState<'' | PrimaryPosition>('');
  const [scoutMaxAge, setScoutMaxAge] = useState<number>(23);

  const clubNameById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c.shortName])),
    [save.database.clubs],
  );
  const playerById = useMemo(
    () => new Map(save.database.players.map((p) => [p.id, p])),
    [save.database.players],
  );
  const reportByPlayerId = useMemo(() => {
    const map = new Map<string, (typeof save.scoutReports)[number]>();
    for (const r of save.scoutReports) {
      if (r.clubId === humanClub.id) {
        map.set(r.playerId, r);
      }
    }
    return map;
  }, [humanClub.id, save.scoutReports]);

  const marketPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const maxVal = maxValueMillions * 1_000_000;
    return save.database.players
      .filter((p) => p.clubId !== humanClub.id && !p.isYouth)
      .filter((p) => (posFilter === 'TODOS' ? true : p.position === posFilter))
      .filter((p) => p.age <= maxAge)
      .filter((p) => p.marketValue <= maxVal)
      .filter((p) => (!expiringOnly ? true : p.contract.monthsRemaining <= 6))
      .filter((p) => (q.length === 0 ? true : p.name.toLowerCase().includes(q)))
      .sort((a, b) => b.marketValue - a.marketValue)
      .slice(0, 40);
  }, [expiringOnly, humanClub.id, maxAge, maxValueMillions, posFilter, save.database.players, search]);

  const myOffers = useMemo(
    () => save.activeOffers.filter((o) => o.buyerClubId === humanClub.id).slice(-8).reverse(),
    [humanClub.id, save.activeOffers],
  );

  const myAssignments = useMemo(
    () => save.scoutAssignments.filter((a) => a.clubId === humanClub.id),
    [humanClub.id, save.scoutAssignments],
  );
  const myReports = useMemo(
    () => save.scoutReports.filter((r) => r.clubId === humanClub.id).slice(-20).reverse(),
    [humanClub.id, save.scoutReports],
  );

  const startNegotiation = (p: Player) => {
    setTargetPlayer(p);
    setModality(p.contract.monthsRemaining <= 6 ? 'preContract' : 'direct');
    setOfferAmount(p.marketValue);
    setProposedWage(Math.max(15_000, Math.round(p.contract.monthlyWage * 1.15)));
    setContractMonths(12);
    setSellOnPct(0);
  };

  const handleSubmitOffer = () => {
    if (!targetPlayer) return;
    const res = submitOffer({
      playerId: targetPlayer.id,
      modality,
      amount: modality === 'preContract' ? 0 : offerAmount,
      proposedWage,
      contractMonths,
      sellOnPercentage: sellOnPct,
      buyOptionValue: modality === 'loanWithOption' ? targetPlayer.marketValue : undefined,
    });
    if (res.success) {
      setTargetPlayer(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navegacao 1 clique */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setTab('market')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-bold ${
              tab === 'market' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Briefcase className="h-4 w-4" />
            <span>Mercado de Transferências</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('scouts')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-bold ${
              tab === 'scouts' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Binoculars className="h-4 w-4" />
            <span>Olheiros ({myReports.length})</span>
          </button>
        </div>

        <div className="text-xs text-slate-400">
          Saldo disponível:{' '}
          <span className="tabular-nums font-bold text-emerald-400">
            {formatCurrency(humanClub.finances.balance)}
          </span>
        </div>
      </div>

      {tab === 'market' ? (
        <div className="space-y-4">
          {/* Negociacoes em Andamento (Rodada 2/2) */}
          {myOffers.length > 0 && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
              <h2 className="mb-2.5 text-sm font-bold text-slate-100">
                Negociações Ativas (Máx. 2 Rodadas)
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {myOffers.map((offer) => {
                  const p = playerById.get(offer.playerId);
                  return (
                    <div
                      key={offer.id}
                      data-testid={`offer-card-${offer.id}`}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-100">
                          {p?.name ?? offer.playerId}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            offer.status === 'accepted'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : offer.status === 'countered'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {offer.status} · Rodada {offer.round}/2
                        </span>
                      </div>

                      <div className="tabular-nums text-slate-400">
                        Valor: {formatCurrency(offer.amount)} · Salário:{' '}
                        {formatCurrency(offer.proposedWage)}/mês · {offer.contractMonths}m
                      </div>

                      {offer.status === 'countered' && offer.round === 2 && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => replyToCounter(offer.id, true)}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 font-bold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Aceitar Contraproposta</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => replyToCounter(offer.id, false)}
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-slate-800 px-3 font-semibold text-slate-200 hover:bg-rose-700"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Recusar</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Formulario Inline de Proposta (Rodada 1) */}
          {targetPlayer && (
            <section
              data-testid="negotiation-panel"
              className="rounded-xl border border-emerald-500/40 bg-slate-900 p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-emerald-300">
                  Negociar {targetPlayer.name} ({targetPlayer.position}) — Rodada 1/2
                </h3>
                <button
                  type="button"
                  onClick={() => setTargetPlayer(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Fechar
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label htmlFor="offer-modality" className="mb-1 block text-xs text-slate-400">
                    Modalidade
                  </label>
                  <select
                    id="offer-modality"
                    value={modality}
                    onChange={(e) => setModality(e.target.value as TransferModality)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                  >
                    <option value="direct">Compra Direta</option>
                    <option value="loanWithOption">Empréstimo c/ Opção</option>
                    <option value="releaseClause">Pagar Multa ({formatCurrency(targetPlayer.contract.releaseClause)})</option>
                    <option value="preContract" disabled={targetPlayer.contract.monthsRemaining > 6}>
                      Pré-Contrato (≤ 6 meses)
                    </option>
                  </select>
                </div>

                <div>
                  <label htmlFor="offer-amount" className="mb-1 block text-xs text-slate-400">
                    Valor (R$)
                  </label>
                  <input
                    id="offer-amount"
                    type="number"
                    min={0}
                    step={100000}
                    disabled={modality === 'preContract'}
                    value={offerAmount}
                    onChange={(e) => setOfferAmount(Number(e.target.value))}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="offer-wage" className="mb-1 block text-xs text-slate-400">
                    Salário Mensal
                  </label>
                  <input
                    id="offer-wage"
                    type="number"
                    min={5000}
                    step={5000}
                    value={proposedWage}
                    onChange={(e) => setProposedWage(Number(e.target.value))}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="offer-months" className="mb-1 block text-xs text-slate-400">
                    Duração
                  </label>
                  <select
                    id="offer-months"
                    value={contractMonths}
                    onChange={(e) => setContractMonths(Number(e.target.value) as 6 | 12 | 24)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                  >
                    <option value={6}>6 meses</option>
                    <option value={12}>12 meses</option>
                    <option value={24}>24 meses</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="offer-sellon" className="mb-1 block text-xs text-slate-400">
                    % Revenda Futura
                  </label>
                  <input
                    id="offer-sellon"
                    type="number"
                    min={0}
                    max={50}
                    value={sellOnPct}
                    onChange={(e) => setSellOnPct(Number(e.target.value))}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={handleSubmitOffer}
                  className="min-h-[42px] rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  Enviar Proposta
                </button>
              </div>
            </section>
          )}

          {/* Filtros Diretos + Lista de Mercado */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <div className="mb-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nome do atleta..."
                  className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3 text-xs text-white"
                />
              </div>

              <select
                aria-label="Filtrar posição no mercado"
                value={posFilter}
                onChange={(e) => setPosFilter(e.target.value as 'TODOS' | PrimaryPosition)}
                className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
              >
                <option value="TODOS">Todas Posições</option>
                <option value="GOL">GOL</option>
                <option value="ZAG">ZAG</option>
                <option value="LAT">LAT</option>
                <option value="MEI">MEI</option>
                <option value="ATA">ATA</option>
              </select>

              <label className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-300">
                <span>Idade ≤ {maxAge}</span>
                <input
                  type="range"
                  min={18}
                  max={38}
                  value={maxAge}
                  onChange={(e) => setMaxAge(Number(e.target.value))}
                  className="w-20"
                />
              </label>

              <label className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-300">
                <span>Valor ≤ {maxValueMillions}M</span>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={maxValueMillions}
                  onChange={(e) => setMaxValueMillions(Number(e.target.value))}
                  className="w-20"
                />
              </label>

              <label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={expiringOnly}
                  onChange={(e) => setExpiringOnly(e.target.checked)}
                />
                <span>Fim de contrato (≤ 6m)</span>
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-2">Atleta</th>
                    <th className="py-2 px-2">Clube</th>
                    <th className="py-2 px-2">Pos</th>
                    <th className="py-2 px-2">Idade</th>
                    <th className="py-2 px-2">Avaliação</th>
                    <th className="py-2 px-2">Contrato</th>
                    <th className="py-2 px-2 text-right">Valor</th>
                    <th className="py-2 pl-2 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {marketPlayers.map((p) => {
                    const report = reportByPlayerId.get(p.id);
                    const starsText = report
                      ? `${report.currentMinStars}–${report.currentMaxStars}★ (Pot ${report.potentialMinStars}–${report.potentialMaxStars}★)`
                      : renderStarsText(abilityToStars(p.currentAbility));
                    return (
                      <tr key={p.id} className="hover:bg-slate-950/50">
                        <td className="py-2.5 pr-2 font-semibold text-slate-100">{p.name}</td>
                        <td className="py-2.5 px-2 text-slate-300">
                          {p.clubId ? clubNameById.get(p.clubId) ?? p.clubId : 'Livre'}
                        </td>
                        <td className="py-2.5 px-2 font-bold text-emerald-400">{p.position}</td>
                        <td className="py-2.5 px-2 tabular-nums text-slate-300">{p.age}</td>
                        <td className="py-2.5 px-2 text-amber-400">{starsText}</td>
                        <td className="py-2.5 px-2 tabular-nums text-slate-300">
                          {p.contract.monthsRemaining}m
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-slate-200">
                          {formatCurrency(p.marketValue)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => startNegotiation(p)}
                            className="min-h-[36px] rounded-lg bg-slate-800 px-3 font-semibold text-emerald-300 hover:bg-emerald-600 hover:text-white"
                          >
                            Negociar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Alocar Olheiros */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5">
            <h2 className="mb-1 text-sm font-bold text-slate-100">Alocar Olheiro por Região</h2>
            <p className="mb-3 text-xs text-slate-400">
              Setor Nível {humanClub.infrastructure.olheiros}/5 · Missões ativas:{' '}
              {myAssignments.length}/{getMaxScoutAssignments(humanClub.infrastructure.olheiros)}
            </p>

            <div className="space-y-3">
              <div>
                <label htmlFor="scout-region" className="mb-1 block text-xs text-slate-400">
                  Região (desbloqueadas pelo nível de Olheiros)
                </label>
                <select
                  id="scout-region"
                  value={scoutRegion}
                  onChange={(e) => setScoutRegion(e.target.value as ScoutRegion)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                >
                  {unlockedRegions.map((reg) => (
                    <option key={reg} value={reg}>
                      {SCOUT_REGION_LABELS[reg]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="scout-pos" className="mb-1 block text-xs text-slate-400">
                    Posição Alvo
                  </label>
                  <select
                    id="scout-pos"
                    value={scoutPos}
                    onChange={(e) => setScoutPos(e.target.value as '' | PrimaryPosition)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                  >
                    <option value="">Qualquer</option>
                    <option value="GOL">GOL</option>
                    <option value="ZAG">ZAG</option>
                    <option value="LAT">LAT</option>
                    <option value="MEI">MEI</option>
                    <option value="ATA">ATA</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="scout-age" className="mb-1 block text-xs text-slate-400">
                    Idade Máx. ({scoutMaxAge})
                  </label>
                  <input
                    id="scout-age"
                    type="number"
                    min={16}
                    max={35}
                    value={scoutMaxAge}
                    onChange={(e) => setScoutMaxAge(Number(e.target.value))}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white tabular-nums"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => assignScout(scoutRegion, scoutPos || undefined, scoutMaxAge)}
                className="min-h-[44px] w-full rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Enviar Olheiro (4 semanas)
              </button>
            </div>

            {myAssignments.length > 0 && (
              <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-3">
                <div className="text-xs font-semibold text-slate-300">Em Missão</div>
                {myAssignments.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded bg-slate-950/70 px-2.5 py-1.5 text-xs"
                  >
                    <span>
                      {SCOUT_REGION_LABELS[a.region]} {a.targetPosition ? `(${a.targetPosition})` : ''}
                    </span>
                    <span className="tabular-nums text-slate-400">{a.weeksRemaining} sem</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Relatorios em 1-5 Estrelas (Nunca numero bruto de potencial) */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-7">
            <h2 className="mb-3 text-sm font-bold text-slate-100">
              Relatórios de Observação (Escala 1–5★)
            </h2>
            {myReports.length === 0 ? (
              <p className="text-xs text-slate-400">
                Envie um olheiro e avance a semana para receber avaliações com faixa de incerteza em estrelas.
              </p>
            ) : (
              <div className="space-y-2">
                {myReports.map((r) => {
                  const p = playerById.get(r.playerId);
                  if (!p) return null;
                  return (
                    <div
                      key={`${r.clubId}-${r.playerId}`}
                      data-testid={`scout-report-${r.playerId}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-xs"
                    >
                      <div>
                        <span className="mr-1.5 font-bold text-emerald-400">{p.position}</span>
                        <span className="font-semibold text-slate-100">{p.name}</span>
                        <span className="ml-2 text-slate-400">{p.age} anos</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-amber-400">
                        <span>
                          Atual: {r.currentMinStars}–{r.currentMaxStars}★
                        </span>
                        <span>
                          Potencial: {r.potentialMinStars}–{r.potentialMaxStars}★
                        </span>
                        <span className="text-slate-400">
                          Confiança {Math.round(r.confidence * 100)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
