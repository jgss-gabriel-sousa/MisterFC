import { useMemo, useState } from 'react';
import { FolderOpen, Play, Plus, Save, Trash2, Trophy } from 'lucide-react';
import { getClubStadium } from '@misterfc/world';
import { ClubBadge } from '../components/ClubBadge.js';
import {
  DEFAULT_PACK_ID,
  getDatabasePack,
  listBuiltInPacks,
} from '../data/pack-registry.js';
import { AUTOSAVE_SLOT_ID } from '../platform/storage-adapter.js';
import { useGame } from '../state/game-store.js';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUpdatedAt(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function StartScreen() {
  const {
    save,
    humanClub,
    isUnemployed,
    saveSlots,
    availablePacks,
    startNewCareer,
    loadCareer,
    saveCareer,
    deleteCareerSlot,
    resumeCurrentCareer,
  } = useGame();

  const builtInPacks = useMemo(() => listBuiltInPacks(), []);
  const packOptions = useMemo(() => {
    const builtInIds = new Set(builtInPacks.map((p) => p.packId));
    const extras = availablePacks
      .filter((id) => !builtInIds.has(id))
      .map((id) => ({
        packId: id,
        label: id,
      }));
    return [
      ...builtInPacks.map((p) => ({
        packId: p.packId,
        label: `${p.packName} (${p.startYear} · ${p.clubCount} clubes · ${p.badgeFormat.toUpperCase()})`,
      })),
      ...extras,
    ];
  }, [availablePacks, builtInPacks]);

  const [selectedPackId, setSelectedPackId] = useState<string>(
    builtInPacks[0]?.packId ?? DEFAULT_PACK_ID,
  );
  const activePack = useMemo(() => getDatabasePack(selectedPackId), [selectedPackId]);
  const activePackMeta = useMemo(
    () => builtInPacks.find((p) => p.packId === selectedPackId) ?? builtInPacks[0],
    [builtInPacks, selectedPackId],
  );

  const playableCountries = useMemo(() => {
    const withClubs = new Set(activePack.clubs.map((c) => c.countryId));
    return activePack.manifest.countries
      .filter((c) => withClubs.has(c.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [activePack]);

  const [selectedCountryId, setSelectedCountryId] = useState<string>(() => {
    const bra = playableCountries.find((c) => c.id === 'country_bra');
    return bra?.id ?? playableCountries[0]?.id ?? 'country_bra';
  });

  const effectiveCountryId = playableCountries.some((c) => c.id === selectedCountryId)
    ? selectedCountryId
    : (playableCountries.find((c) => c.id === 'country_bra')?.id ??
      playableCountries[0]?.id ??
      'country_bra');

  const clubsInCountry = useMemo(
    () =>
      activePack.clubs
        .filter((c) => c.countryId === effectiveCountryId)
        .sort((a, b) => b.reputation - a.reputation || a.name.localeCompare(b.name)),
    [activePack, effectiveCountryId],
  );

  const [selectedClubId, setSelectedClubId] = useState<string>(
    () => clubsInCountry[0]?.id ?? activePack.clubs[0]?.id ?? '',
  );
  const [seedInput, setSeedInput] = useState<string>(() => String(activePack.manifest.startYear * 10000 + 101));
  const [newSlotName, setNewSlotName] = useState<string>('');
  const [manualSlotName, setManualSlotName] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const activeClubInPack =
    clubsInCountry.find((c) => c.id === selectedClubId) ??
    clubsInCountry[0] ??
    activePack.clubs[0]!;

  const latestSlot = saveSlots[0] ?? null;
  const latestSlotPack = useMemo(
    () => (latestSlot ? getDatabasePack(latestSlot.packId) : null),
    [latestSlot],
  );

  const handlePackChange = (nextPackId: string) => {
    setSelectedPackId(nextPackId);
    const nextPack = getDatabasePack(nextPackId);
    const nextWithClubs = new Set(nextPack.clubs.map((c) => c.countryId));
    const nextCountry =
      nextPack.manifest.countries.find((c) => c.id === 'country_bra' && nextWithClubs.has(c.id)) ??
      nextPack.manifest.countries.find((c) => nextWithClubs.has(c.id));
    if (nextCountry) {
      setSelectedCountryId(nextCountry.id);
      const firstClub = nextPack.clubs
        .filter((c) => c.countryId === nextCountry.id)
        .sort((a, b) => b.reputation - a.reputation || a.name.localeCompare(b.name))[0];
      if (firstClub) {
        setSelectedClubId(firstClub.id);
      }
    }
    setSeedInput(String(nextPack.manifest.startYear * 10000 + 101));
  };

  const handleStartNew = async () => {
    setBusy(true);
    try {
      const parsedSeed = Number(seedInput);
      const safeSeed = Number.isInteger(parsedSeed) && parsedSeed > 0 ? parsedSeed : 20260101;
      const customSlotId = `slot_${Date.now()}`;
      await startNewCareer({
        packId: selectedPackId,
        clubId: activeClubInPack.id,
        slotId: saveSlots.some((s) => !s.isAutosave) ? customSlotId : 'slot_1',
        slotName: newSlotName.trim() || `Carreira · ${activeClubInPack.name}`,
        seed: safeSeed,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewSlot = async () => {
    setBusy(true);
    try {
      const slotId = `slot_${Date.now()}`;
      await saveCareer(
        slotId,
        manualSlotName.trim() || `Save · ${isUnemployed ? 'Desempregado' : humanClub.name}`,
      );
      setManualSlotName('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="start-screen"
      className="min-h-screen bg-slate-950 text-slate-100 overflow-x-hidden"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 lg:py-8">
        {/* Cabecalho */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600/20 ring-1 ring-emerald-500/40">
              <Trophy className="h-6 w-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-white sm:text-2xl">MisterFC</h1>
              <p className="text-xs text-slate-400">
                Simulador de gestão de futebol · Novo Jogo, Continuar e Carregar Slots
              </p>
            </div>
          </div>
          {saveSlots.length > 0 && (
            <button
              type="button"
              onClick={resumeCurrentCareer}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Play className="h-3.5 w-3.5 text-emerald-400" />
              <span>Voltar ao Painel</span>
            </button>
          )}
        </header>

        {/* Continuar */}
        {latestSlot && (
          <section
            aria-label="Continuar carreira"
            className="rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-950/50 to-slate-900 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <ClubBadge
                  club={
                    latestSlot.clubId === 'unemployed'
                      ? undefined
                      : (latestSlotPack?.clubs.find((c) => c.id === latestSlot.clubId) ?? humanClub)
                  }
                  packId={latestSlot.packId}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      Continuar Carreira
                    </span>
                    {latestSlot.isAutosave && (
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        Autosave
                      </span>
                    )}
                  </div>
                  <h2 className="truncate text-lg font-bold text-white">{latestSlot.clubName}</h2>
                  <p className="text-xs text-slate-300 tabular-nums">
                    {latestSlot.name} · Temporada {latestSlot.year} · Semana {latestSlot.week}/52 ·{' '}
                    {formatBytes(latestSlot.sizeBytes)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                data-testid="continue-career-btn"
                onClick={() => void loadCareer(latestSlot.slotId)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                <span>Continuar</span>
              </button>
            </div>
          </section>
        )}

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Novo Jogo */}
          <section
            aria-label="Novo Jogo"
            className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-7"
          >
            <div className="mb-3 flex items-center gap-2">
              <Plus className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Novo Jogo
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs text-slate-300 sm:col-span-2">
                <span>Pacote de Dados</span>
                <select
                  aria-label="Pacote de Dados"
                  value={selectedPackId}
                  onChange={(e) => handlePackChange(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100"
                >
                  {packOptions.map((opt) => (
                    <option key={opt.packId} value={opt.packId}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              {activePackMeta && (
                <div
                  data-testid="pack-era-summary"
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300 sm:col-span-2"
                >
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-300">
                    Ano {activePackMeta.startYear}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5">
                    {activePackMeta.pointsPerWin} pts/V
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5">
                    {activePackMeta.maxSubstitutions} subs
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5">
                    Copa {activePackMeta.worldCupTeams} seleções
                  </span>
                  <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">
                    Escudos {activePackMeta.badgeFormat.toUpperCase()}
                  </span>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-200">
                    {activePackMeta.hasRealPlayers ? 'Elencos reais' : 'Elencos gerados'}
                  </span>
                </div>
              )}

              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>País</span>
                <select
                  aria-label="País do novo jogo"
                  value={effectiveCountryId}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    setSelectedCountryId(nextCountry);
                    const firstClub = activePack.clubs
                      .filter((c) => c.countryId === nextCountry)
                      .sort((a, b) => b.reputation - a.reputation || a.name.localeCompare(b.name))[0];
                    if (firstClub) {
                      setSelectedClubId(firstClub.id);
                    }
                  }}
                  className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100"
                >
                  {playableCountries.map((country) => (
                    <option key={country.id} value={country.id}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>Clube</span>
                <select
                  aria-label="Clube do novo jogo"
                  value={activeClubInPack.id}
                  onChange={(e) => setSelectedClubId(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100"
                >
                  {clubsInCountry.map((club) => (
                    <option key={club.id} value={club.id}>
                      {club.name} (Rep {club.reputation})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>Nome do Slot (opcional)</span>
                <input
                  type="text"
                  value={newSlotName}
                  onChange={(e) => setNewSlotName(e.target.value)}
                  placeholder={`Carreira · ${activeClubInPack.name}`}
                  className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>Seed Determinística (opcional)</span>
                <input
                  type="number"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 tabular-nums"
                />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center gap-3 min-w-0">
                <ClubBadge club={activeClubInPack} packId={selectedPackId} size="md" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">
                    {activeClubInPack.name}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Estádio: {getClubStadium(activePack, activeClubInPack).name} · Rep{' '}
                    {activeClubInPack.reputation}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                data-testid="start-new-career-btn"
                onClick={() => void handleStartNew()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                <span>Iniciar Carreira</span>
              </button>
            </div>
          </section>

          {/* Carregar / Slots */}
          <section
            aria-label="Slots salvos"
            className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                  Carregar / Slots ({saveSlots.length})
                </h2>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={manualSlotName}
                onChange={(e) => setManualSlotName(e.target.value)}
                placeholder="Nome para novo slot da carreira atual..."
                aria-label="Nome do novo slot"
                className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                disabled={busy}
                data-testid="save-new-slot-btn"
                onClick={() => void handleSaveNewSlot()}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5 text-emerald-400" />
                <span>Salvar Slot</span>
              </button>
            </div>

            {saveSlots.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 bg-slate-950/50 p-5 text-center text-xs text-slate-400">
                Nenhum save encontrado ainda. Inicie uma nova carreira ao lado.
              </div>
            ) : (
              <ul className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                {saveSlots.map((slot) => (
                  <li
                    key={slot.slotId}
                    data-testid={`save-slot-${slot.slotId}`}
                    className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">{slot.name}</span>
                          {slot.isAutosave && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                              Auto
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {slot.clubName} · {slot.year} Sem {slot.week}/52 ·{' '}
                          {formatBytes(slot.sizeBytes)}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {formatUpdatedAt(slot.updatedAtIso)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void loadCareer(slot.slotId)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded bg-sky-600/20 px-2.5 text-[11px] font-semibold text-sky-300 ring-1 ring-sky-500/40 hover:bg-sky-600/30"
                      >
                        <FolderOpen className="h-3 w-3" />
                        <span>Carregar</span>
                      </button>
                      {slot.slotId !== AUTOSAVE_SLOT_ID && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void saveCareer(slot.slotId, slot.name)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <Save className="h-3 w-3 text-emerald-400" />
                          <span>Sobrescrever</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Excluir slot ${slot.name}`}
                        onClick={() => void deleteCareerSlot(slot.slotId)}
                        className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded bg-rose-950/50 px-2 text-[11px] font-semibold text-rose-300 hover:bg-rose-900/50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Excluir</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[10px] text-slate-500">
              Carreira atual em memória: {isUnemployed ? 'Desempregado' : humanClub.name} ({save.season.year} · Sem{' '}
              {save.season.currentWeek}/52).
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
