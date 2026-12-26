import { useMemo, useState } from 'react';
import { Binoculars, Briefcase, Search } from 'lucide-react';
import type { PrimaryPosition } from '@misterfc/engine';
import {
  calculatePlayerAbility,
  estimatePlayerAbilityRange,
  getMaxScoutAssignments,
  getUnlockedScoutRegions,
  type Player,
  type ScoutRegion,
  type TransferOffer,
} from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import { NegotiationModal } from '../components/NegotiationModal.js';
import { SortableTableHeader, type SortDirection } from '../components/SortableTableHeader.js';
import { useGame } from '../state/game-store.js';
import {
  formatAbilityRange,
  formatCurrency,
  getAbilityBadgeClass,
  SCOUT_REGION_LABELS,
} from '../utils/formatters.js';

type MarketTab = 'market' | 'scouts';
type MarketSortField =
  | 'name'
  | 'club'
  | 'position'
  | 'age'
  | 'ability'
  | 'contract'
  | 'marketValue';

const MARKET_COLUMNS: ReadonlyArray<{
  field: MarketSortField;
  label: string;
  align?: 'left' | 'right';
  className: string;
}> = [
  { field: 'name', label: 'Atleta', className: 'py-2 pr-2' },
  { field: 'club', label: 'Clube', className: 'py-2 px-2' },
  { field: 'position', label: 'Pos', className: 'py-2 px-2' },
  { field: 'age', label: 'Idade', className: 'py-2 px-2' },
  { field: 'ability', label: 'Habilidade', className: 'py-2 px-2' },
  { field: 'contract', label: 'Contrato', className: 'py-2 px-2' },
  { field: 'marketValue', label: 'Valor', align: 'right', className: 'py-2 px-2 text-right' },
];

export function MarketScoutingScreen() {
  const { save, humanClub, submitOffer, replyToCounter, assignScout } = useGame();

  const [tab, setTab] = useState<MarketTab>('market');
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<'TODOS' | PrimaryPosition>('TODOS');
  const [maxAge, setMaxAge] = useState<number>(36);
  const [maxValueMillions, setMaxValueMillions] = useState<number>(80);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [sortField, setSortField] = useState<MarketSortField>('marketValue');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const handleSort = (field: MarketSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDir(field === 'ability' || field === 'marketValue' ? 'desc' : 'asc');
  };

  // Modal de negociacao
  const [modalPlayer, setModalPlayer] = useState<Player | null>(null);
  const [activeCounterOffer, setActiveCounterOffer] = useState<TransferOffer | null>(null);

  // Olheiros
  const unlockedRegions = getUnlockedScoutRegions(humanClub.infrastructure.olheiros);
  const [scoutRegion, setScoutRegion] = useState<ScoutRegion>(unlockedRegions[0] ?? 'brasil');
  const [scoutPos, setScoutPos] = useState<'' | PrimaryPosition>('');
  const [scoutMaxAge, setScoutMaxAge] = useState<number>(23);

  const clubsById = useMemo(
    () => new Map(save.database.clubs.map((c) => [c.id, c])),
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

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const maxVal = maxValueMillions * 1_000_000;
    return save.database.players
      .filter((p) => p.clubId !== humanClub.id && !p.isYouth)
      .filter((p) => (posFilter === 'TODOS' ? true : p.position === posFilter))
      .filter((p) => p.age <= maxAge)
      .filter((p) => p.marketValue <= maxVal)
      .filter((p) => (!expiringOnly ? true : p.contract.monthsRemaining <= 6))
      .filter((p) => (q.length === 0 ? true : p.name.toLowerCase().includes(q)))
      .map((p) => {
        const club = p.clubId ? clubsById.get(p.clubId) : undefined;
        const report = reportByPlayerId.get(p.id);
        const computed = calculatePlayerAbility(p);
        const fallbackRange = estimatePlayerAbilityRange(
          computed,
          0,
          `${save.seed}_mkt_${p.id}`,
          { hideExactValue: computed },
        );
        const minAb = report ? report.currentMinAbility : fallbackRange.min;
        const maxAb = report ? report.currentMaxAbility : fallbackRange.max;
        const midAb = Math.round((minAb + maxAb) / 2);
        return {
          player: p,
          club,
          clubLabel: club?.shortName ?? 'Livre',
          report,
          minAb,
          maxAb,
          midAb,
        };
      });
  }, [
    clubsById,
    expiringOnly,
    humanClub.id,
    maxAge,
    maxValueMillions,
    posFilter,
    reportByPlayerId,
    save.database.players,
    save.seed,
    search,
  ]);

  const marketRows = useMemo(() => {
    const factor = sortDir === 'asc' ? 1 : -1;
    return [...filteredRows]
      .sort((a, b) => {
        let cmp = 0;
        switch (sortField) {
          case 'name':
            cmp = a.player.name.localeCompare(b.player.name, 'pt-BR');
            break;
          case 'club':
            cmp = a.clubLabel.localeCompare(b.clubLabel, 'pt-BR');
            break;
          case 'position':
            cmp = a.player.position.localeCompare(b.player.position, 'pt-BR');
            break;
          case 'age':
            cmp = a.player.age - b.player.age;
            break;
          case 'ability':
            cmp = a.midAb - b.midAb || a.minAb - b.minAb;
            break;
          case 'contract':
            cmp = a.player.contract.monthsRemaining - b.player.contract.monthsRemaining;
            break;
          case 'marketValue':
            cmp = a.player.marketValue - b.player.marketValue;
            break;
        }
        if (cmp !== 0) return cmp * factor;
        return (
          b.player.marketValue - a.player.marketValue ||
          a.player.name.localeCompare(b.player.name, 'pt-BR')
        );
      })
      .slice(0, 40);
  }, [filteredRows, sortDir, sortField]);

  const myOffers = useMemo(
    () => save.activeOffers.filter((o) => o.buyerClubId === humanClub.id).slice(-4).reverse(),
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

  const openNegotiation = (p: Player) => {
    setActiveCounterOffer(null);
    setModalPlayer(p);
  };

  return (
    <>
      <div className="flex h-full min-h-0 flex-col gap-3">
        {/* Sub-navegacao 1 clique */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setTab('market')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold ${
                tab === 'market' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Mercado de Transferências</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('scouts')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold ${
                tab === 'scouts' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Binoculars className="h-3.5 w-3.5" />
              <span>Olheiros ({myReports.length})</span>
            </button>
          </div>

          <div className="text-xs text-slate-400">
            Caixa do clube:{' '}
            <span className="tabular-nums font-bold text-emerald-400">
              {formatCurrency(humanClub.finances.balance)}
            </span>
          </div>
        </div>

        {tab === 'market' ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            {myOffers.length > 0 && (
              <section className="shrink-0 rounded-xl border border-slate-800 bg-slate-900/90 p-3">
                <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-200">
                  Negociações Recentes (Máx. 2 Rodadas)
                </h2>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {myOffers.map((offer) => {
                    const p = playerById.get(offer.playerId);
                    return (
                      <div
                        key={offer.id}
                        data-testid={`offer-card-${offer.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-100">
                            {p?.name ?? offer.playerId}
                          </div>
                          <div className="tabular-nums text-[11px] text-slate-400">
                            {formatCurrency(offer.amount)} · {offer.status} ({offer.round}/2)
                          </div>
                        </div>

                        {offer.status === 'countered' && offer.round === 2 && p && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalPlayer(p);
                              setActiveCounterOffer(offer);
                            }}
                            className="min-h-[30px] shrink-0 rounded-md bg-amber-600 px-2.5 text-[11px] font-bold text-white hover:bg-amber-500"
                          >
                            Responder
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
              <div className="mb-3 grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Nome do atleta..."
                    className="min-h-[36px] w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-2.5 text-xs text-white"
                  />
                </div>

                <select
                  aria-label="Filtrar posição no mercado"
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value as 'TODOS' | PrimaryPosition)}
                  className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                >
                  <option value="TODOS">Todas Posições</option>
                  <option value="GOL">GOL</option>
                  <option value="ZAG">ZAG</option>
                  <option value="LAT">LAT</option>
                  <option value="MEI">MEI</option>
                  <option value="ATA">ATA</option>
                </select>

                <label className="flex min-h-[36px] items-center justify-between rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-300">
                  <span>Idade ≤ {maxAge}</span>
                  <input
                    type="range"
                    min={18}
                    max={38}
                    value={maxAge}
                    onChange={(e) => setMaxAge(Number(e.target.value))}
                    className="w-20 accent-emerald-500"
                  />
                </label>

                <label className="flex min-h-[36px] items-center justify-between rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-300">
                  <span>Valor ≤ {maxValueMillions}M</span>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={maxValueMillions}
                    onChange={(e) => setMaxValueMillions(Number(e.target.value))}
                    className="w-20 accent-emerald-500"
                  />
                </label>

                <label className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={expiringOnly}
                    onChange={(e) => setExpiringOnly(e.target.checked)}
                  />
                  <span>Fim contrato (≤ 6m)</span>
                </label>
              </div>

              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">
                    Jogadores disponíveis no mercado de transferências
                  </caption>
                  <thead className="sticky top-0 bg-slate-900 text-slate-400">
                    <tr className="border-b border-slate-800">
                      {MARKET_COLUMNS.map((col) => (
                        <SortableTableHeader
                          key={col.field}
                          label={col.label}
                          isActive={sortField === col.field}
                          direction={sortDir}
                          align={col.align}
                          className={col.className}
                          testId={`sort-col-${col.field}`}
                          onSort={() => handleSort(col.field)}
                        />
                      ))}
                      <th scope="col" className="py-2 pl-2 text-right">
                        Ação
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {marketRows.map(({ player: p, club, clubLabel, report, minAb, maxAb, midAb }) => (
                        <tr
                          key={p.id}
                          data-testid={`market-row-${p.id}`}
                          className="hover:bg-slate-950/50"
                        >
                          <td className="py-2 pr-2 font-semibold text-slate-100">{p.name}</td>
                          <td className="py-2 px-2 text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                              <ClubBadge club={club} size="xs" />
                              <span>{clubLabel}</span>
                            </span>
                          </td>
                          <td className="py-2 px-2 font-bold text-emerald-400">{p.position}</td>
                          <td className="py-2 px-2 tabular-nums text-slate-300">{p.age}</td>
                          <td className="py-2 px-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                data-testid={`market-ability-${p.id}`}
                                className={`rounded border px-1.5 py-0.5 text-[11px] font-black tabular-nums ${getAbilityBadgeClass(midAb)}`}
                              >
                                {formatAbilityRange(minAb, maxAb)}
                              </span>
                              {report && (
                                <span className="text-[10px] tabular-nums text-slate-400">
                                  Pot {formatAbilityRange(report.potentialMinAbility, report.potentialMaxAbility)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 tabular-nums text-slate-300">
                            {p.contract.monthsRemaining}m
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-slate-200">
                            {formatCurrency(p.marketValue)}
                          </td>
                          <td className="py-2 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() => openNegotiation(p)}
                              className="min-h-[32px] rounded-lg bg-slate-800 px-3 font-semibold text-emerald-300 hover:bg-emerald-600 hover:text-white"
                            >
                              Negociar
                            </button>
                          </td>
                        </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
            <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5">
              <h2 className="mb-1 text-sm font-bold text-slate-100">Alocar Olheiro por Região</h2>
              <p className="mb-3 text-xs text-slate-400">
                Setor Nível {humanClub.infrastructure.olheiros}/5 · Missões ativas:{' '}
                {myAssignments.length}/{getMaxScoutAssignments(humanClub.infrastructure.olheiros)}
              </p>

              <div className="space-y-3">
                <div>
                  <label htmlFor="scout-region" className="mb-1 block text-xs text-slate-400">
                    Região desbloqueada
                  </label>
                  <select
                    id="scout-region"
                    value={scoutRegion}
                    onChange={(e) => setScoutRegion(e.target.value as ScoutRegion)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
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
                      className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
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
                      Idade Máx.
                    </label>
                    <input
                      id="scout-age"
                      type="number"
                      min={16}
                      max={35}
                      value={scoutMaxAge}
                      onChange={(e) => setScoutMaxAge(Number(e.target.value))}
                      className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => assignScout(scoutRegion, scoutPos || undefined, scoutMaxAge)}
                  className="min-h-[40px] w-full rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  Enviar Olheiro (4 semanas)
                </button>
              </div>

              {myAssignments.length > 0 && (
                <div className="mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto border-t border-slate-800 pt-3">
                  <div className="text-xs font-semibold text-slate-300">Em Missão</div>
                  {myAssignments.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded bg-slate-950/70 px-2.5 py-1.5 text-xs"
                    >
                      <span>
                        {SCOUT_REGION_LABELS[a.region]}{' '}
                        {a.targetPosition ? `(${a.targetPosition})` : ''}
                      </span>
                      <span className="tabular-nums text-slate-400">{a.weeksRemaining} sem</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-7">
              <h2 className="mb-2.5 shrink-0 text-sm font-bold text-slate-100">
                Relatórios de Observação (Habilidade 0–100)
              </h2>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {myReports.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Envie um olheiro e dispute partidas para receber faixas estimadas de Habilidade.
                  </p>
                ) : (
                  myReports.map((r) => {
                    const p = playerById.get(r.playerId);
                    if (!p) return null;
                    const midAb = Math.round((r.currentMinAbility + r.currentMaxAbility) / 2);
                    return (
                      <div
                        key={`${r.clubId}-${r.playerId}`}
                        data-testid={`scout-report-${r.playerId}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="mr-1.5 font-bold text-emerald-400">{p.position}</span>
                          <span className="font-semibold text-slate-100">{p.name}</span>
                          <span className="ml-2 text-slate-400">{p.age}a</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[11px] font-black tabular-nums ${getAbilityBadgeClass(midAb)}`}
                          >
                            HAB {formatAbilityRange(r.currentMinAbility, r.currentMaxAbility)}
                          </span>
                          <span className="tabular-nums text-sky-300">
                            Pot: {formatAbilityRange(r.potentialMinAbility, r.potentialMaxAbility)}
                          </span>
                          {r.seasonAverageRating !== undefined && (
                            <span className="tabular-nums text-amber-300">
                              Nota {r.seasonAverageRating.toFixed(1)}
                              {r.seasonXg !== undefined ? ` · xG ${r.seasonXg.toFixed(1)}` : ''}
                            </span>
                          )}
                          {r.performanceTag && r.performanceTag !== 'semAmostra' && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                r.performanceTag === 'acimaEsperado'
                                  ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                                  : r.performanceTag === 'abaixoEsperado'
                                    ? 'border-rose-500/40 bg-rose-500/20 text-rose-300'
                                    : 'border-slate-700 bg-slate-800 text-slate-300'
                              }`}
                            >
                              {r.performanceTag === 'acimaEsperado'
                                ? 'Acima do esperado'
                                : r.performanceTag === 'abaixoEsperado'
                                  ? 'Abaixo do esperado'
                                  : 'Consistente'}
                            </span>
                          )}
                          <span className="tabular-nums text-slate-400">
                            Confiança {Math.round(r.confidence * 100)}%
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      <NegotiationModal
        isOpen={modalPlayer !== null}
        mode="transfer"
        player={modalPlayer}
        playerClub={modalPlayer?.clubId ? clubsById.get(modalPlayer.clubId) : undefined}
        counterOffer={activeCounterOffer}
        onClose={() => {
          setModalPlayer(null);
          setActiveCounterOffer(null);
        }}
        onSubmitTransfer={(payload) => {
          if (!modalPlayer) return;
          const res = submitOffer({
            playerId: modalPlayer.id,
            modality: payload.modality,
            amount: payload.amount,
            proposedWage: payload.proposedWage,
            contractMonths: payload.contractMonths,
            sellOnPercentage: payload.sellOnPercentage,
            buyOptionValue:
              payload.modality === 'loanWithOption' ? modalPlayer.marketValue : undefined,
          });
          if (res.offer?.status === 'countered') {
            setActiveCounterOffer(res.offer);
          } else {
            setModalPlayer(null);
            setActiveCounterOffer(null);
          }
        }}
        onReplyTransferCounter={(offerId, accept) => {
          replyToCounter(offerId, accept);
          setModalPlayer(null);
          setActiveCounterOffer(null);
        }}
      />
    </>
  );
}
