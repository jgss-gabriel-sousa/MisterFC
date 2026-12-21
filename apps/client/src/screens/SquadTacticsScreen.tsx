import { useMemo, useState } from 'react';
import { ArrowLeftRight, Lock, Search, Sparkles, Wand2 } from 'lucide-react';
import {
  computeImprovisationFactor,
  type DefensiveLine,
  type MarkingIntensity,
  type PassingStyle,
  type PlayerRole,
  type Posture,
  type PrimaryPosition,
} from '@misterfc/engine';
import { calculatePlayerAbility, toPlayerMatchState, type Player } from '@misterfc/world';
import { PlayerDetailModal } from '../components/PlayerDetailModal.js';
import { useGame } from '../state/game-store.js';
import { getFormationSlots, SUPPORTED_FORMATIONS, type SupportedFormation } from '../utils/formations.js';
import {
  DEFENSIVE_LINE_LABELS,
  formatMatchRating,
  getAbilityBadgeClass,
  MARKING_INTENSITY_LABELS,
  PASSING_STYLE_LABELS,
  POSTURE_LABELS,
  ROLE_LABELS,
  ROLES_BY_POSITION,
  TRAIT_LABELS,
} from '../utils/formatters.js';

type PosFilter = 'TODOS' | PrimaryPosition;

export function SquadTacticsScreen() {
  const {
    save,
    humanClub,
    clubPlayers,
    lineup,
    swapLineupPlayers,
    autoPickBestLineup,
    setSlotRole,
    setFormation,
    updateCollectiveTactics,
  } = useGame();

  const [posFilter, setPosFilter] = useState<PosFilter>('TODOS');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [detailPlayer, setDetailPlayer] = useState<Player | null>(null);
  const [selectedSlotKey, setSelectedSlotKey] = useState<string>('slot_1');
  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);

  const proPlayers = useMemo(() => clubPlayers.filter((p) => !p.isYouth), [clubPlayers]);
  const playersById = useMemo(
    () => new Map(proPlayers.map((p) => [p.id, p])),
    [proPlayers],
  );

  const slots = useMemo(
    () => getFormationSlots(humanClub.defaultTactics.formation),
    [humanClub.defaultTactics.formation],
  );

  const isUnavailable = (p: Player): boolean =>
    p.status !== 'disponivel' || p.suspensionGamesRemaining > 0 || p.injuryDaysRemaining > 0;

  const getSeasonRating = (playerId: string): number => {
    const tracker = save.playerSeasonStats[playerId];
    if (!tracker || tracker.ratingCount === 0) return 6.5;
    return tracker.ratingSum / tracker.ratingCount;
  };

  const starterIdSet = useMemo(() => new Set(lineup.starterIds), [lineup.starterIds]);

  // Ordenacao obrigatoria dos melhores para os piores
  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return proPlayers
      .filter((p) => (posFilter === 'TODOS' ? true : p.position === posFilter))
      .filter((p) => (q.length === 0 ? true : p.name.toLowerCase().includes(q)))
      .sort((a, b) => calculatePlayerAbility(b) - calculatePlayerAbility(a) || b.moral - a.moral);
  }, [posFilter, proPlayers, searchQuery]);

  const handleSwapAction = (player: Player, slotKey?: string) => {
    if (slotKey) {
      setSelectedSlotKey(slotKey);
    }
    if (isUnavailable(player)) {
      return;
    }
    if (!selectedSwapId) {
      setSelectedSwapId(player.id);
      return;
    }
    if (selectedSwapId === player.id) {
      setSelectedSwapId(null);
      return;
    }
    swapLineupPlayers(selectedSwapId, player.id);
    setSelectedSwapId(null);
  };

  const handleDropOnPlayer = (targetPlayer: Player) => {
    if (!draggedPlayerId || draggedPlayerId === targetPlayer.id) {
      setDraggedPlayerId(null);
      return;
    }
    if (!isUnavailable(targetPlayer)) {
      swapLineupPlayers(draggedPlayerId, targetPlayer.id);
    }
    setDraggedPlayerId(null);
    setSelectedSwapId(null);
  };

  const activeSlotMeta = slots.find((s) => s.slotKey === selectedSlotKey) ?? slots[0]!;
  const activeRoleValue: PlayerRole =
    lineup.roleBySlot[activeSlotMeta.slotKey] ?? activeSlotMeta.defaultRole;

  return (
    <>
      <div className="grid h-full min-h-0 gap-3 lg:grid-cols-12">
        {/* Lista de Elenco Ordenada (Melhores -> Piores), clique abre Modal */}
        <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3 lg:col-span-5">
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
              Elenco Principal ({proPlayers.length})
            </h2>
            {selectedSwapId ? (
              <button
                type="button"
                onClick={() => setSelectedSwapId(null)}
                className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
              >
                Troca ativa (cancelar)
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">Clique p/ ficha</span>
            )}
          </div>

          <div className="mb-2 shrink-0 space-y-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar jogador..."
                aria-label="Buscar jogador"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(['TODOS', 'GOL', 'ZAG', 'LAT', 'MEI', 'ATA'] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className={`min-h-[28px] rounded-md px-2 text-[11px] font-semibold transition ${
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

          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
            {filteredPlayers.map((player) => {
              const blocked = isUnavailable(player);
              const isStarter = starterIdSet.has(player.id);
              const isSelected = selectedSwapId === player.id;
              const ability = calculatePlayerAbility(player);
              const avgRating = formatMatchRating(getSeasonRating(player.id));

              return (
                <div
                  key={player.id}
                  draggable={!blocked}
                  onDragStart={() => setDraggedPlayerId(player.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnPlayer(player)}
                  className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 transition ${
                    blocked
                      ? 'border-rose-500/30 bg-rose-950/20 opacity-70'
                      : isSelected
                        ? 'border-emerald-400 bg-emerald-950/40 ring-1 ring-emerald-400'
                        : isStarter
                          ? 'border-slate-700 bg-slate-950/80 hover:border-emerald-500/50'
                          : 'border-slate-800 bg-slate-950/40 hover:border-slate-600'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`squad-player-${player.id}`}
                    onClick={() => setDetailPlayer(player)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        {player.position}
                      </span>
                      <span className="truncate text-xs font-semibold text-slate-100">
                        {player.name}
                      </span>
                      {blocked && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/20 px-1 py-0.5 text-[9px] font-semibold text-rose-300">
                          <Lock className="h-2.5 w-2.5" />
                          {player.status}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                      <span
                        data-testid={`squad-ability-${player.id}`}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${getAbilityBadgeClass(ability)}`}
                      >
                        HAB {ability}
                      </span>
                      <span className="tabular-nums font-semibold text-amber-300">
                        Nota {avgRating}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-sky-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        {TRAIT_LABELS[player.traits[0]!]}
                      </span>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-[10px] font-semibold text-slate-300">
                      {Math.round(player.energy)}%
                    </span>
                    <button
                      type="button"
                      disabled={blocked}
                      title="Trocar jogador no campinho"
                      onClick={() => handleSwapAction(player)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Coluna Direita: Campinho + Banco + Comandos Taticos */}
        <section className="flex min-h-0 flex-col gap-2.5 lg:col-span-7">
          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label htmlFor="formation-select" className="text-xs font-semibold text-slate-300">
                  Formação:
                </label>
                <select
                  id="formation-select"
                  value={humanClub.defaultTactics.formation}
                  onChange={(e) => setFormation(e.target.value as SupportedFormation)}
                  className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs font-semibold text-white"
                >
                  {SUPPORTED_FORMATIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  data-testid="auto-lineup-button"
                  onClick={autoPickBestLineup}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Escalação Ideal</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="slot-role-select" className="text-xs font-semibold text-slate-300">
                  Função ({activeSlotMeta.label}):
                </label>
                <select
                  id="slot-role-select"
                  value={activeRoleValue}
                  onChange={(e) => setSlotRole(activeSlotMeta.slotKey, e.target.value as PlayerRole)}
                  className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs font-semibold text-emerald-300"
                >
                  {ROLES_BY_POSITION[activeSlotMeta.position].map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Campinho Compacto */}
            <div className="relative mt-2.5 min-h-[240px] flex-1 w-full overflow-hidden rounded-xl border border-emerald-700/50 bg-gradient-to-b from-emerald-950 via-emerald-900/90 to-emerald-950 shadow-inner">
              <div className="pointer-events-none absolute inset-2.5 rounded-lg border border-white/25" />
              <div className="pointer-events-none absolute left-2.5 right-2.5 top-1/2 border-t border-white/25" />
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />

              {slots.map((meta, idx) => {
                const playerId = lineup.starterIds[idx];
                const player = playerId ? playersById.get(playerId) : undefined;
                if (!player) return null;

                const role = lineup.roleBySlot[meta.slotKey] ?? meta.defaultRole;
                const matchState = toPlayerMatchState(player, role, meta.position, meta.side);
                const improvFactor = computeImprovisationFactor(matchState);
                const isImprovised = improvFactor < 0.99;
                const penaltyPct = Math.round((1 - improvFactor) * 100);
                const isSelected = selectedSwapId === player.id;
                const blocked = isUnavailable(player);

                return (
                  <button
                    key={meta.slotKey}
                    type="button"
                    draggable={!blocked}
                    data-testid={`pitch-slot-${meta.slotKey}`}
                    data-improvised={isImprovised ? 'true' : 'false'}
                    title={
                      isImprovised
                        ? `Improvisação (${player.position} em ${meta.label}): -${penaltyPct}%`
                        : `${player.name} · ${ROLE_LABELS[role]}`
                    }
                    onDragStart={() => setDraggedPlayerId(player.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOnPlayer(player)}
                    onClick={() => handleSwapAction(player, meta.slotKey)}
                    style={{ left: `${meta.x}%`, top: `${meta.y}%` }}
                    className={`absolute flex min-h-[38px] min-w-[66px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-lg border px-1.5 py-0.5 text-center shadow transition ${
                      blocked
                        ? 'border-rose-400 bg-rose-950/90 text-rose-100'
                        : isSelected
                          ? 'z-10 border-emerald-300 bg-emerald-600 text-white ring-2 ring-emerald-300'
                          : isImprovised
                            ? 'border-amber-400 bg-amber-950/90 text-amber-100'
                            : 'border-slate-300/40 bg-slate-900/90 text-slate-100 hover:border-emerald-400'
                    }`}
                  >
                    <span className="text-[9px] font-bold uppercase opacity-80">
                      {meta.label} {isImprovised ? `(-${penaltyPct}%)` : ''}
                    </span>
                    <span className="max-w-[74px] truncate text-[10px] font-bold">
                      {player.name.split(' ').slice(-1)[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Banco de Reservas */}
            <div className="mt-2 shrink-0">
              <div className="mb-1 text-[11px] font-semibold text-slate-400">
                Banco de Reservas ({lineup.benchIds.slice(0, 7).length})
              </div>
              <div className="flex flex-wrap gap-1">
                {lineup.benchIds.slice(0, 7).map((id) => {
                  const p = playersById.get(id);
                  if (!p) return null;
                  const blocked = isUnavailable(p);
                  const selected = selectedSwapId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      draggable={!blocked}
                      disabled={blocked}
                      data-testid={`bench-player-${p.id}`}
                      onDragStart={() => setDraggedPlayerId(p.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOnPlayer(p)}
                      onClick={() => handleSwapAction(p)}
                      className={`min-h-[30px] rounded-md border px-2 py-0.5 text-[11px] transition ${
                        selected
                          ? 'border-emerald-400 bg-emerald-900/60 text-white'
                          : blocked
                            ? 'border-rose-500/30 bg-rose-950/20 text-rose-300 opacity-60'
                            : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      <span className="mr-1 font-bold text-emerald-400">{p.position}</span>
                      <span>{p.name.split(' ').slice(-1)[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Comandos Taticos */}
          <div className="shrink-0 rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-100">
              Comandos Táticos
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div>
                <label htmlFor="tactic-postura" className="mb-0.5 block text-[10px] text-slate-400">
                  Postura
                </label>
                <select
                  id="tactic-postura"
                  value={humanClub.defaultTactics.postura}
                  onChange={(e) => updateCollectiveTactics({ postura: e.target.value as Posture })}
                  className="min-h-[36px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs font-medium text-white"
                >
                  {(Object.keys(POSTURE_LABELS) as Posture[]).map((key) => (
                    <option key={key} value={key}>
                      {POSTURE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tactic-passe" className="mb-0.5 block text-[10px] text-slate-400">
                  Estilo de Passe
                </label>
                <select
                  id="tactic-passe"
                  value={humanClub.defaultTactics.estiloPasse}
                  onChange={(e) =>
                    updateCollectiveTactics({ estiloPasse: e.target.value as PassingStyle })
                  }
                  className="min-h-[36px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs font-medium text-white"
                >
                  {(Object.keys(PASSING_STYLE_LABELS) as PassingStyle[]).map((key) => (
                    <option key={key} value={key}>
                      {PASSING_STYLE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tactic-linha" className="mb-0.5 block text-[10px] text-slate-400">
                  Linha Defensiva
                </label>
                <select
                  id="tactic-linha"
                  value={humanClub.defaultTactics.linhaDefensiva}
                  onChange={(e) =>
                    updateCollectiveTactics({ linhaDefensiva: e.target.value as DefensiveLine })
                  }
                  className="min-h-[36px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs font-medium text-white"
                >
                  {(Object.keys(DEFENSIVE_LINE_LABELS) as DefensiveLine[]).map((key) => (
                    <option key={key} value={key}>
                      {DEFENSIVE_LINE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tactic-marcacao" className="mb-0.5 block text-[10px] text-slate-400">
                  Marcação
                </label>
                <select
                  id="tactic-marcacao"
                  value={humanClub.defaultTactics.intensidadeMarcacao}
                  onChange={(e) =>
                    updateCollectiveTactics({
                      intensidadeMarcacao: e.target.value as MarkingIntensity,
                    })
                  }
                  className="min-h-[36px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs font-medium text-white"
                >
                  {(Object.keys(MARKING_INTENSITY_LABELS) as MarkingIntensity[]).map((key) => (
                    <option key={key} value={key}>
                      {MARKING_INTENSITY_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </section>
      </div>

      <PlayerDetailModal
        player={detailPlayer}
        club={humanClub}
        seasonTracker={detailPlayer ? save.playerSeasonStats[detailPlayer.id] : undefined}
        onClose={() => setDetailPlayer(null)}
        onSelectForSwap={(pid) => setSelectedSwapId(pid)}
      />
    </>
  );
}
