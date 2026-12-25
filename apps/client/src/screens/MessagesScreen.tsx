import { useMemo, useState } from 'react';
import { CheckCheck, Mail, MailOpen } from 'lucide-react';
import { useGame, type MessageCategory } from '../state/game-store.js';

const CATEGORY_LABELS: Readonly<Record<'todas' | MessageCategory, string>> = {
  todas: 'Todas',
  diretoria: 'Diretoria',
  mercado: 'Mercado',
  olheiros: 'Olheiros',
  clube: 'Clube',
};

export function MessagesScreen() {
  const {
    isUnemployed,
    messages,
    unreadMessagesCount,
    markMessageRead,
    markAllMessagesRead,
    setActiveScreen,
  } = useGame();

  const [categoryFilter, setCategoryFilter] = useState<'todas' | MessageCategory>('todas');
  const [selectedId, setSelectedId] = useState<string>(() => messages[0]?.id ?? '');

  const filtered = useMemo(
    () =>
      categoryFilter === 'todas'
        ? messages
        : messages.filter((m) => m.category === categoryFilter),
    [categoryFilter, messages],
  );

  const selectedMessage =
    filtered.find((m) => m.id === selectedId) ?? filtered[0] ?? null;

  const handleSelect = (id: string) => {
    setSelectedId(id);
    if (!isUnemployed) {
      markMessageRead(id);
    }
  };

  return (
    <div className="grid h-full min-h-0 gap-3 lg:grid-cols-12">
      {/* Caixa de Entrada */}
      <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-5">
        <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Mail className="h-4 w-4 text-emerald-400" />
            <span>Mensagens ({unreadMessagesCount} não lidas)</span>
            {isUnemployed && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                Somente leitura
              </span>
            )}
          </h2>
          {!isUnemployed && unreadMessagesCount > 0 && (
            <button
              type="button"
              onClick={markAllMessagesRead}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Marcar lidas</span>
            </button>
          )}
        </div>

        <div className="mb-2.5 flex shrink-0 flex-wrap gap-1">
          {(Object.keys(CATEGORY_LABELS) as Array<'todas' | MessageCategory>).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[30px] rounded-md px-2.5 text-[11px] font-semibold ${
                categoryFilter === cat
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-400">
              Nenhuma mensagem nesta categoria.
            </p>
          ) : (
            filtered.map((msg) => {
              const active = selectedMessage?.id === msg.id;
              return (
                <button
                  key={msg.id}
                  type="button"
                  data-testid={`message-item-${msg.id}`}
                  onClick={() => handleSelect(msg.id)}
                  className={`flex w-full flex-col gap-1 rounded-lg border px-3 py-2 text-left transition ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-950/35'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-semibold text-sky-300">
                      {CATEGORY_LABELS[msg.category]}
                    </span>
                    <span className="tabular-nums text-slate-400">
                      Sem {msg.week}/{msg.year}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!msg.read && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                    )}
                    <span
                      className={`truncate text-xs ${
                        msg.read ? 'font-medium text-slate-300' : 'font-bold text-white'
                      }`}
                    >
                      {msg.title}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Leitor de Mensagem */}
      <section className="flex min-h-0 flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-7">
        {selectedMessage ? (
          <>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-xs text-emerald-400">
                  <MailOpen className="h-4 w-4" />
                  <span className="font-semibold uppercase tracking-wider">
                    {CATEGORY_LABELS[selectedMessage.category]}
                  </span>
                </div>
                <span className="tabular-nums text-xs text-slate-400">
                  Semana {selectedMessage.week} · Temporada {selectedMessage.year}
                </span>
              </div>

              <h3 className="mt-4 text-lg font-bold text-white">{selectedMessage.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                {selectedMessage.body}
              </p>
            </div>

            {selectedMessage.actionScreen &&
              (!isUnemployed ||
                selectedMessage.actionScreen === 'hub' ||
                selectedMessage.actionScreen === 'messages' ||
                selectedMessage.actionScreen === 'standings' ||
                selectedMessage.actionScreen === 'world') && (
              <div className="mt-4 flex justify-end border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setActiveScreen(selectedMessage.actionScreen!)}
                  className="min-h-[42px] rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  {selectedMessage.actionLabel ?? 'Ir para Tela'}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            Selecione uma mensagem à esquerda para visualizar.
          </div>
        )}
      </section>
    </div>
  );
}
