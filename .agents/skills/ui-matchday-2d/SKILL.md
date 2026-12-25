---
name: ui-matchday-2d
description: >-
  Constrói e evolui a interface multiplataforma (PC e Mobile) em apps/client:
  navegação fixa de 9 telas (Regra dos 2 Cliques) + Dia de Jogo + tela de saves,
  campinho interativo drag-and-drop, renderizador 2D ("bolinhas") desacoplado em
  HTML5 Canvas, persistência IndexedDB multi-slot e simulação em Web Worker.
  Ative ao trabalhar em componentes React/Tailwind/Canvas ou fluxos de cliente.
---

# UI Multiplataforma (9 Telas) e Visualização 2D — MisterFC

Use esta skill ao desenvolver em `apps/client/`.

## Passo a Passo

### 1. Respeitar o Shell Fixo de 9 Telas (Regra dos 2 Cliques)
Configure a navegação principal fixa (sidebar compacta no Desktop `>= 1024px`, bottom navigation bar no Mobile `< 1024px`) contendo **exclusivamente**:
1. `hub` — **Painel**: próximo adversário, posição/meta dinâmica, no máximo **4 alertas críticos**, resumo da temporada, últimos jogos e CTA primário **Jogar**.
2. `messages` — **Mensagens**: avisos categorizados (`mercado`, `clube`, `diretoria`, `olheiros`) com leitura individual/em lote persistida no save.
3. `squad` — **Elenco & Tática**: lista filtrável à esquerda + campinho interativo drag-and-drop à direita (titulares, reservas, funções e 4 Controles Coletivos).
4. `market` — **Mercado & Olheiros**: tabela ordenável acessível, filtros diretos, negociação em no máximo 2 rodadas e olheiros por região.
5. `finances` — **Finanças**: resumo financeiro mensal, renovação de contratos e investimento mensal nos 4 pilares de infraestrutura.
6. `youth` — **Categorias de Base**: elenco sub-21, treino mensal coletivo/individual e promoção ao profissional.
7. `club` — **Clube**: informações institucionais e estádio (capacidade e gramado).
8. `standings` — **Classificação**: 2 `<select>` encadeados (País / Internacional → Campeonato), tabelas ordenáveis, grupos/chaves, artilharia e rodadas.
9. `world` — **Histórico & Troféus**: galeria de troféus, Hall da Fama, melhores notas (`0.0–10.0`), rankings e aba de **Seleções**.

Além do shell fixo, existem:
- **Dia de Jogo (`matchday`)**: aberto pelo CTA **Jogar** (bloqueia navegação enquanto a partida está ao vivo).
- **Tela Inicial (`StartScreen`)**: fluxos de **Continuar**, **Carregar / Slots** (incluindo `Autosave` e slots manuais) e **Novo Jogo** (pacote, país, clube, seed).

### 2. Construir o Campinho Interativo (Elenco & Tática)
1. Implemente drag-and-drop compatível com mouse e toque, com clique alternativo para acessibilidade mobile.
2. Indique visualmente:
   - Improvisação de posição/lado (destaque em amarelo com tooltip da penalidade);
   - Indisponibilidade (bloqueado se suspenso, contundido ou sem contrato);
   - Barra de energia e ícone de traço de personalidade.
3. Mantenha os **4 Controles Coletivos** visíveis sem trocar de tela (`Postura`, `Estilo de Passe`, `Linha Defensiva`, `Intensidade de Marcação`).

### 3. Implementar o Renderizador 2D ("Bolinhas") Desacoplado
1. O componente `PitchCanvas2D` recebe apenas `events: MatchEvent[]`, `playbackSpeed: 1 | 2 | 3 | 4 | 5`, `mode: 'highlights' | 'full' | 'scoreboard'` e `isPaused: boolean`.
2. **Regra estrita:** nenhuma fórmula de probabilidade ou sorteio de gol pode existir dentro de `apps/client`. Reproduzir o mesmo `MatchResult` em JSON deve exibir exatamente a mesma sequência visual.
3. No painel rápido do Dia de Jogo, garanta fluxo em **≤ 3 cliques**: `[1] Pausar/Substituir` → `[2] Selecionar titular + reserva ou nova postura` → `[3] Confirmar e retomar`.

### 4. Persistência, Web Worker e Acessibilidade
- **Storage multi-slot:** `IndexedDbStorageAdapter` (`apps/client/src/platform/storage-adapter.ts`) com compressão gzip, validação `SaveGameSchema`, migrações versionadas (`v1.0.0 → v1.1.0`), autosave por rodada e atalho **`Ctrl+S`** (`F2`).
- **Simulação fora da UI:** avance semanas e encerre temporadas via **Web Worker** (`apps/client/src/workers/simulation.worker.ts` + `SimulationRunner`) com indicador `role="progressbar"` não bloqueante e fallback síncrono automático em jsdom.
- **Tabelas acessíveis:** utilize `SortableTableHeader` (`scope="col"`, `aria-sort`, `:focus-visible`, navegação `ArrowLeft`/`ArrowRight`/`Home`/`End` + `Enter`/`Space`).
- **E2E real:** valide fluxos Desktop (`1280×720`) e Mobile (`390×844`) via Playwright (`pnpm --filter @misterfc/client test:e2e`).

## Checklist de Validação
- [ ] `pnpm --filter @misterfc/client typecheck`, `lint`, `test` e `build` passam sem erros.
- [ ] `pnpm --filter @misterfc/client test:e2e` passa em Desktop (`1280×720`) e Mobile (`390×844`) sem overflow horizontal.
- [ ] `PitchCanvas2D` renderiza apenas a partir de `MatchEvent[]`, sem importar a engine de simulação.
- [ ] Notas exibidas em `0.0–10.0` e avaliações de olheiros/base em habilidade ponderada com faixa de incerteza (sem estrelas `★/☆` e sem expor `potencialMaximo` fora do Editor).
