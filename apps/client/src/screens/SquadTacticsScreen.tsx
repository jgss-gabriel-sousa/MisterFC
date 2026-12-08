import { useMemo, useState } from 'react';
import { Lock, Search, Sparkles } from 'lucide-react';
import {
  computeImprovisationFactor,
  type DefensiveLine,
  type MarkingIntensity,
  type PassingStyle,
  type PlayerRole,
  type Posture,
  type PrimaryPosition,
} from '@misterfc/engine';
import { toPlayerMatchState, type Player } from '@misterfc/world';
import { useGame } from '../state/game-store.js';
import { getFormationSlots, SUPPORTED_FORMATIONS, type SupportedFormation } from '../utils/formations.js';
import {
  abilityToStars,
  DEFENSIVE_LINE_LABELS,
  formatMatchRating,
  MARKING_INTENSITY_LABELS,
  PASSING_STYLE_LABELS,
  POSTURE_LABELS,
  renderStarsText,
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
    setSlotRole,
    setFormation,
    updateCollectiveTactics,
  } = useGame();

  const [posFilter, setPosFilter] = useState<PosFilter>('TODOS');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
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

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return proPlayers
      .filter((p) => (posFilter === 'TODOS' ? true : p.position === posFilter))
      .filter((p) => (q.length === 0 ? true : p.name.toLowerCase().includes(q)))
      .sort((a, b) => b.currentAbility - a.currentAbility);
  }, [posFilter, proPlayers, searchQuery]);

  const handlePlayerClick = (player: Player, slotKey?: string) => {
    if (slotKey) {
      setSelectedSlotKey(slotKey);
    }
    if (isUnavailable(player)) {
      return;
    }
    if (!selectedPlayerId) {
      setSelectedPlayerId(player.id);
      return;
    }
    if (selectedPlayerId === player.id) {
      setSelectedPlayerId(null);
      return;
    }
    swapLineupPlayers(selectedPlayerId, player.id);
    setSelectedPlayerId(null);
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
    setSelectedPlayerId(null);
  };

  const activeSlotMeta = slots.find((s) => s.slotKey === selectedSlotKey) ?? slots[0]!;
  const activeRoleValue: PlayerRole =
    lineup.roleBySlot[activeSlotMeta.slotKey] ?? activeSlotMeta.defaultRole;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Coluna Esquerda: Lista Filtravel do Elenco */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-100">
            Elenco Principal ({proPlayers.length})
          </h2>
          {selectedPlayerId && (
            <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
              Selecione outro jogador para trocar
            </span>
          )}
        </div>

        <div className="mb-3 space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar jogador..."
              aria-label="Buscar jogador"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(['TODOS', 'GOL', 'ZAG', 'LAT', 'MEI', 'ATA'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setPosFilter(pos)}
                className={`min-h-[34px] rounded-md px-2.5 text-[11px] font-semibold transition ${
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

        <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-1">
          {filteredPlayers.map((player) => {
            const blocked = isUnavailable(player);
            const isStarter = starterIdSet.has(player.id);
            const isSelected = selectedPlayerId === player.id;
            const stars = abilityToStars(player.currentAbility);
            const avgRating = formatMatchRating(getSeasonRating(player.id));
            const slotIdx = lineup.starterIds.indexOf(player.id);
            const slotMeta = slotIdx >= 0 ? slots[slotIdx] : undefined;
            const roleLabel = slotMeta
              ? ROLE_LABELS[lineup.roleBySlot[slotMeta.slotKey] ?? slotMeta.defaultRole]
              : player.position;

            return (
              <button
                key={player.id}
                type="button"
                draggable={!blocked}
                disabled={blocked}
                data-testid={`squad-player-${player.id}`}
                onDragStart={() => setDraggedPlayerId(player.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnPlayer(player)}
                onClick={() => handlePlayerClick(player, slotMeta?.slotKey)}
                className={`flex min-h-[52px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition ${
                  blocked
                    ? 'cursor-not-allowed border-rose-500/30 bg-rose-950/20 opacity-65'
                    : isSelected
                      ? 'border-emerald-400 bg-emerald-950/40 ring-1 ring-emerald-400'
                      : isStarter
                        ? 'border-slate-700 bg-slate-950/80 hover:border-emerald-500/50'
                        : 'border-slate-800 bg-slate-950/40 hover:border-slate-600'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      {player.position}
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-100">
                      {player.name}
                    </span>
                    {blocked && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                        <Lock className="h-2.5 w-2.5" />
                        {player.status}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                    <span className="text-amber-400">{renderStarsText(stars)}</span>
                    <span>{roleLabel}</span>
                    <span className="inline-flex items-center gap-0.5 text-sky-300">
                      <Sparkles className="h-2.5 w-2.5" />
                      {TRAIT_LABELS[player.traits[0]!]}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="tabular-nums text-xs font-bold text-slate-100">{avgRating}</div>
                  <div className="mt-1 flex items-center justify-end gap-1.5">
                    <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full ${
                          player.energy >= 70
                            ? 'bg-emerald-500'
                            : player.energy >= 45
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.round(player.energy)}%` }}
                      />
                    </div>
                    <span className="tabular-nums text-[10px] text-slate-400">
                      {Math.round(player.energy)}%
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Coluna Direita: Campinho Drag-and-Drop + Banco + 4 Controles Coletivos */}
      <section className="space-y-4 lg:col-span-7">
        {/* Cabecalho de Formacao e Funcao do Slot */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="formation-select" className="text-xs font-semibold text-slate-300">
                Formação:
              </label>
              <select
                id="formation-select"
                value={humanClub.defaultTactics.formation}
                onChange={(e) => setFormation(e.target.value as SupportedFormation)}
                className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-white"
              >
                {SUPPORTED_FORMATIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="slot-role-select" className="text-xs font-semibold text-slate-300">
                Função ({activeSlotMeta.label}):
              </label>
              <select
                id="slot-role-select"
                value={activeRoleValue}
                onChange={(e) => setSlotRole(activeSlotMeta.slotKey, e.target.value as PlayerRole)}
                className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-emerald-300"
              >
                {ROLES_BY_POSITION[activeSlotMeta.position].map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Campinho Visual Interativo */}
          <div className="relative mt-4 h-[380px] w-full overflow-hidden rounded-xl border border-emerald-700/50 bg-gradient-to-b from-emerald-950 via-emerald-900/90 to-emerald-950 shadow-inner">
            {/* Linhas taticas do campinho */}
            <div className="pointer-events-none absolute inset-3 rounded-lg border border-white/25" />
            <div className="pointer-events-none absolute left-3 right-3 top-1/2 border-t border-white/25" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />

            {slots.map((meta, idx) => {
              const playerId = lineup.starterIds[idx];
              const player = playerId ? playersById.get(playerId) : undefined;
              if (!player) return null;

              const role = lineup.roleBySlot[meta.slotKey] ?? meta.defaultRole;
              const matchState = toPlayerMatchState(player, role, meta.position, meta.side);
              const improvFactor = computeImprovisationFactor(matchState);
              const isImprovised = improvFactor < 0.99;
              const penaltyPct = Math.round((1 - improvFactor) * 100);
              const isSelected = selectedPlayerId === player.id;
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
                      ? `Improvisação (${player.position} em ${meta.label}): -${penaltyPct}% de eficiência`
                      : `${player.name} · ${ROLE_LABELS[role]}`
                  }
                  onDragStart={() => setDraggedPlayerId(player.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnPlayer(player)}
                  onClick={() => handlePlayerClick(player, meta.slotKey)}
                  style={{ left: `${meta.x}%`, top: `${meta.y}%` }}
                  className={`absolute flex min-h-[44px] min-w-[72px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-lg border px-2 py-1 text-center shadow-md transition ${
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
                  <span className="max-w-[82px] truncate text-[11px] font-bold">
                    {player.name.split(' ').slice(-1)[0]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Banco de Reservas */}
          <div className="mt-3">
            <div className="mb-1.5 text-xs font-semibold text-slate-400">
              Banco de Reservas ({lineup.benchIds.length}) — clique ou arraste para trocar
            </div>
            <div className="flex flex-wrap gap-1.5">
              {lineup.benchIds.slice(0, 7).map((id) => {
                const p = playersById.get(id);
                if (!p) return null;
                const blocked = isUnavailable(p);
                const selected = selectedPlayerId === p.id;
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
                    onClick={() => handlePlayerClick(p)}
                    className={`min-h-[38px] rounded-lg border px-2.5 py-1 text-xs transition ${
                      selected
                        ? 'border-emerald-400 bg-emerald-900/60 text-white'
                        : blocked
                          ? 'border-rose-500/30 bg-rose-950/20 text-rose-300 opacity-60'
                          : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <span className="mr-1 font-bold text-emerald-400">{p.position}</span>
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Os 4 Controles Coletivos */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <h3 className="mb-3 text-sm font-bold text-slate-100">4 Controles Táticos Coletivos</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="tactic-postura" className="mb-1 block text-xs text-slate-400">
                Postura da Equipe
              </label>
              <select
                id="tactic-postura"
                value={humanClub.defaultTactics.postura}
                onChange={(e) => updateCollectiveTactics({ postura: e.target.value as Posture })}
                className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-white"
              >
                {(Object.keys(POSTURE_LABELS) as Posture[]).map((key) => (
                  <option key={key} value={key}>
                    {POSTURE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tactic-passe" className="mb-1 block text-xs text-slate-400">
                Estilo de Passe
              </label>
              <select
                id="tactic-passe"
                value={humanClub.defaultTactics.estiloPasse}
                onChange={(e) =>
                  updateCollectiveTactics({ estiloPasse: e.target.value as PassingStyle })
                }
                className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-white"
              >
                {(Object.keys(PASSING_STYLE_LABELS) as PassingStyle[]).map((key) => (
                  <option key={key} value={key}>
                    {PASSING_STYLE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tactic-linha" className="mb-1 block text-xs text-slate-400">
                Linha Defensiva
              </label>
              <select
                id="tactic-linha"
                value={humanClub.defaultTactics.linhaDefensiva}
                onChange={(e) =>
                  updateCollectiveTactics({ linhaDefensiva: e.target.value as DefensiveLine })
                }
                className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-white"
              >
                {(Object.keys(DEFENSIVE_LINE_LABELS) as DefensiveLine[]).map((key) => (
                  <option key={key} value={key}>
                    {DEFENSIVE_LINE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tactic-marcacao" className="mb-1 block text-xs text-slate-400">
                Intensidade de Marcação
              </label>
              <select
                id="tactic-marcacao"
                value={humanClub.defaultTactics.intensidadeMarcacao}
                onChange={(e) =>
                  updateCollectiveTactics({ intensidadeMarcacao: e.target.value as MarkingIntensity })
                }
                className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-white"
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
  );
}
