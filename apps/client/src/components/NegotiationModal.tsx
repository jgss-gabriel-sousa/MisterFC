import { useEffect, useState } from 'react';
import { Check, Handshake, X } from 'lucide-react';
import type { Club, Player, TransferModality, TransferOffer } from '@misterfc/world';
import { formatCurrency } from '../utils/formatters.js';
import { ClubBadge } from './ClubBadge.js';

export type NegotiationModalMode = 'transfer' | 'renewal';

export interface NegotiationModalProps {
  isOpen: boolean;
  mode: NegotiationModalMode;
  player: Player | null;
  playerClub?: Club;
  /** Em caso de contraproposta na Rodada 2 (transferencia ou renovacao) */
  counterOffer?: TransferOffer | null;
  renewalCounter?: {
    wage: number;
    durationMonths: 6 | 12 | 24;
    reason: string;
  } | null;
  onClose: () => void;
  onSubmitTransfer?: (payload: {
    modality: TransferModality;
    amount: number;
    proposedWage: number;
    contractMonths: 6 | 12 | 24;
    sellOnPercentage: number;
  }) => void;
  onReplyTransferCounter?: (offerId: string, accept: boolean) => void;
  onSubmitRenewal?: (payload: { durationMonths: 6 | 12 | 24; proposedWage: number }) => void;
  onAcceptRenewalCounter?: (durationMonths: 6 | 12 | 24, wage: number) => void;
}

export function NegotiationModal({
  isOpen,
  mode,
  player,
  playerClub,
  counterOffer,
  renewalCounter,
  onClose,
  onSubmitTransfer,
  onReplyTransferCounter,
  onSubmitRenewal,
  onAcceptRenewalCounter,
}: NegotiationModalProps) {
  const [modality, setModality] = useState<TransferModality>('direct');
  const [amount, setAmount] = useState<number>(1_000_000);
  const [wage, setWage] = useState<number>(50_000);
  const [durationMonths, setDurationMonths] = useState<6 | 12 | 24>(12);
  const [sellOnPct, setSellOnPct] = useState<number>(0);

  useEffect(() => {
    if (!player) return;
    setModality(player.contract.monthsRemaining <= 6 ? 'preContract' : 'direct');
    setAmount(Math.max(100_000, player.marketValue));
    setWage(Math.max(12_000, Math.round(player.contract.monthlyWage * 1.1)));
    setDurationMonths(12);
    setSellOnPct(0);
  }, [player]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !player) return null;

  const maxAmount = Math.max(5_000_000, Math.round(player.marketValue * 2.5));
  const effectiveMaxAmount =
    modality === 'loanWithOption'
      ? Math.max(1_000_000, Math.round(player.marketValue * 0.5))
      : maxAmount;
  const minWage = 8_000;
  const maxWage = Math.max(400_000, Math.round(player.contract.monthlyWage * 3));

  const isTransferCounter = mode === 'transfer' && counterOffer && counterOffer.status === 'countered';
  const isRenewalCounter = mode === 'renewal' && renewalCounter !== null && renewalCounter !== undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Negociação com ${player.name}`}
      data-testid="negotiation-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-2xl border border-emerald-500/40 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div className="flex items-center gap-3">
            <ClubBadge club={playerClub} size="md" />
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Handshake className="h-3.5 w-3.5" />
                <span>
                  {isTransferCounter || isRenewalCounter
                    ? 'Contraproposta Final (Rodada 2/2)'
                    : mode === 'renewal'
                      ? 'Renovação de Contrato (Rodada 1/2)'
                      : 'Negociação de Transferência (Rodada 1/2)'}
                </span>
              </div>
              <h2 className="text-base font-bold text-white">
                {player.name} ({player.position} · {player.age}a)
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar negociação"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isTransferCounter && counterOffer ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4 text-xs">
              <p className="font-semibold text-amber-300">
                O clube vendedor enviou uma contraproposta definitiva para encerrar a negociação:
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-slate-200">
                <div>
                  <span className="text-slate-400">
                    {counterOffer.modality === 'loanWithOption' ? 'Taxa de Empréstimo' : 'Valor'}
                  </span>
                  <div className="tabular-nums text-sm font-bold text-white">
                    {formatCurrency(counterOffer.amount)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Salário/mês</span>
                  <div className="tabular-nums text-sm font-bold text-white">
                    {formatCurrency(counterOffer.proposedWage)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Duração</span>
                  <div className="tabular-nums text-sm font-bold text-white">
                    {counterOffer.contractMonths}m
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  onReplyTransferCounter?.(counterOffer.id, false);
                  onClose();
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-xs font-semibold text-slate-200 hover:bg-rose-700"
              >
                <X className="h-4 w-4" />
                <span>Recusar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onReplyTransferCounter?.(counterOffer.id, true);
                  onClose();
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <Check className="h-4 w-4" />
                <span>Aceitar Contraproposta</span>
              </button>
            </div>
          </div>
        ) : isRenewalCounter && renewalCounter ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4 text-xs">
              <p className="font-semibold text-amber-300">{renewalCounter.reason}</p>
              <div className="mt-3 grid grid-cols-2 gap-3 text-slate-200">
                <div>
                  <span className="text-slate-400">Salário Pedido</span>
                  <div className="tabular-nums text-base font-bold text-emerald-400">
                    {formatCurrency(renewalCounter.wage)}/mês
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Duração</span>
                  <div className="tabular-nums text-base font-bold text-white">
                    {renewalCounter.durationMonths} meses
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-xs font-semibold text-slate-200 hover:bg-rose-700"
              >
                <X className="h-4 w-4" />
                <span>Recusar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAcceptRenewalCounter?.(renewalCounter.durationMonths, renewalCounter.wage);
                  onClose();
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <Check className="h-4 w-4" />
                <span>Aceitar Contraproposta</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {mode === 'transfer' && (
              <div>
                <label htmlFor="modal-modality" className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Modalidade da Proposta
                </label>
                <select
                  id="modal-modality"
                  value={modality}
                  onChange={(e) => {
                    const nextModality = e.target.value as TransferModality;
                    setModality(nextModality);
                    if (nextModality === 'loanWithOption') {
                      setAmount(
                        Math.max(50_000, Math.round((player.marketValue * 0.1) / 50_000) * 50_000),
                      );
                      setSellOnPct(0);
                    } else if (nextModality === 'direct') {
                      setAmount(Math.max(100_000, player.marketValue));
                    }
                  }}
                  className="min-h-[40px] w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-white"
                >
                  <option value="direct">Compra Direta</option>
                  <option value="loanWithOption">Empréstimo</option>
                  <option value="preContract" disabled={player.contract.monthsRemaining > 6}>
                    Pré-Contrato (≤ 6 meses restantes)
                  </option>
                </select>
              </div>
            )}

            {mode === 'transfer' && player.clubId !== null && player.contract.releaseClause > 0 && (
              <div
                data-testid="release-clause-info"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-amber-300">
                    Multa Rescisória:{' '}
                    <span className="tabular-nums font-bold text-white">
                      {formatCurrency(player.contract.releaseClause)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Quita o valor integral sem contraproposta do clube vendedor.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="pay-release-clause-btn"
                  onClick={() => {
                    onSubmitTransfer?.({
                      modality: 'releaseClause',
                      amount: player.contract.releaseClause,
                      proposedWage: wage,
                      contractMonths: durationMonths,
                      sellOnPercentage: 0,
                    });
                  }}
                  className="min-h-[36px] shrink-0 rounded-lg bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-500"
                >
                  Pagar Multa
                </button>
              </div>
            )}

            {mode === 'transfer' && modality !== 'preContract' && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="modal-amount-input" className="font-semibold text-slate-300">
                    {modality === 'loanWithOption'
                      ? 'Taxa de Empréstimo (à vista ao clube de origem)'
                      : 'Valor da Oferta'}
                  </label>
                  <span className="tabular-nums font-bold text-emerald-400">
                    {formatCurrency(amount)}
                  </span>
                </div>
                {modality === 'loanWithOption' && (
                  <p className="mb-2 text-[11px] text-slate-400">
                    Valor pago à vista ao clube de origem pelo empréstimo do atleta.
                  </p>
                )}
                <div className="flex items-center gap-3">
                  <input
                    aria-label={
                      modality === 'loanWithOption'
                        ? 'Barra deslizante de taxa de empréstimo'
                        : 'Barra deslizante de valor da oferta'
                    }
                    type="range"
                    min={0}
                    max={effectiveMaxAmount}
                    step={50_000}
                    value={Math.min(effectiveMaxAmount, amount)}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="h-2 flex-1 cursor-pointer accent-emerald-500"
                  />
                  <input
                    id="modal-amount-input"
                    aria-label={modality === 'loanWithOption' ? 'Taxa de Empréstimo (R$)' : 'Valor (R$)'}
                    type="number"
                    min={0}
                    step={50_000}
                    value={amount}
                    onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
                    className="w-32 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-right text-xs font-bold text-white tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* Salario com Barra Deslizante + Input Numerico */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="modal-wage-input" className="font-semibold text-slate-300">
                  Salário Mensal Proposto
                </label>
                <span className="tabular-nums font-bold text-sky-400">
                  {formatCurrency(wage)}/mês
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  aria-label="Barra deslizante de salário mensal"
                  type="range"
                  min={minWage}
                  max={maxWage}
                  step={2_000}
                  value={Math.min(maxWage, Math.max(minWage, wage))}
                  onChange={(e) => setWage(Number(e.target.value))}
                  className="h-2 flex-1 cursor-pointer accent-sky-500"
                />
                <input
                  id="modal-wage-input"
                  aria-label="Salário Mensal"
                  type="number"
                  min={5_000}
                  step={2_000}
                  value={wage}
                  onChange={(e) => setWage(Math.max(5_000, Number(e.target.value)))}
                  className="w-32 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-right text-xs font-bold text-white tabular-nums"
                />
              </div>
            </div>

            {mode === 'transfer' && modality === 'direct' && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="modal-sellon-input" className="font-semibold text-slate-300">
                    % de Revenda Futura
                  </label>
                  <span className="tabular-nums font-bold text-amber-400">{sellOnPct}%</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    aria-label="Barra deslizante de porcentagem de revenda"
                    type="range"
                    min={0}
                    max={50}
                    step={5}
                    value={sellOnPct}
                    onChange={(e) => setSellOnPct(Number(e.target.value))}
                    className="h-2 flex-1 cursor-pointer accent-amber-500"
                  />
                  <input
                    id="modal-sellon-input"
                    aria-label="% Revenda Futura"
                    type="number"
                    min={0}
                    max={50}
                    value={sellOnPct}
                    onChange={(e) => setSellOnPct(Math.max(0, Math.min(50, Number(e.target.value))))}
                    className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-right text-xs font-bold text-white tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* Duracao */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                Duração do Contrato
              </span>
              <div className="grid grid-cols-3 gap-2">
                {([6, 12, 24] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMonths(m)}
                    className={`min-h-[38px] rounded-xl border text-xs font-bold transition ${
                      durationMonths === m
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {m} meses
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (mode === 'transfer') {
                    onSubmitTransfer?.({
                      modality,
                      amount: modality === 'preContract' ? 0 : amount,
                      proposedWage: wage,
                      contractMonths: durationMonths,
                      sellOnPercentage: modality === 'direct' ? sellOnPct : 0,
                    });
                  } else {
                    onSubmitRenewal?.({
                      durationMonths,
                      proposedWage: wage,
                    });
                  }
                }}
                className="min-h-[42px] rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Enviar Proposta
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
