# Roadmap de Desenvolvimento — MisterFC (v0.2)

> Versão anterior (detalhamento original das Fases 0–6): [`docs/old/ROADMAP v0.1.md`](old/ROADMAP%20v0.1.md).
> Este documento foca no **que falta** e no **que precisa ser corrigido** no que já foi entregue. Fases concluídas aparecem apenas como resumo + invariantes que não podem regredir.

---

## 1. Visão e Pilares

- **High Concept:** simulador de gestão de futebol para **PC e Mobile** com a leveza do *Brasfoot* e a profundidade tática/narrativa do *Football Manager*.
- **Metas de ritmo:** temporada de 50–60 jogos em **1h30–3h**, rodada mundial (*Fast Sim*) em milissegundos e fluidez após **30+ temporadas**.
- **Pilares:** (1) **Zero Burocracia** — toda tela impacta o campo ou o futuro do clube; (2) **Complexidade sob Demanda** — jogável escolhendo só formação e titulares; (3) **Mundo Vivo e Editável** — memória histórica persistente sobre dados 100% abertos em JSON.

### Stack (Monorepo `pnpm` + TypeScript estrito)

| Camada | Diretório | Tecnologia | Responsabilidade |
| :--- | :--- | :--- | :--- |
| Match Engine | `packages/engine` | TS + Zod + Vitest | Macro minuto a minuto + Micro Markov, RNG por seed, xG, fadiga, notas, pênaltis, *Fast Sim*. Zero UI/I/O. |
| Mundo & Gestão | `packages/world` | TS + Zod + Vitest | Competições, calendário, seleções, rankings, finanças, mercado, olheiros, base, infraestrutura, histórico e compressão. |
| Cliente | `apps/client` | React 19 + Vite + Tailwind 4 + Canvas 2D (Tauri/Capacitor **pendentes**) | Telas fixas, campinho drag-and-drop, replay 2D desacoplado. |
| Dados abertos | `data/` | JSON + escudos `.png` | Ligas, copas, clubes, elencos, seleções e regras fora do executável. |

---

## 2. Status Atual (Dez/2026)

| Fase (v0.1) | Status | Entregue |
| :--- | :--- | :--- |
| 0 — Fundação & Schemas | ✅ | Monorepo, scripts `typecheck/lint/test/build`, schemas Zod, `validateDatabase`. |
| 1 — Engine v1 (Markov) | ✅ | `SeededRng`, `simulateMatch`, Markov blindada, pênaltis calibrados, xG, 8 bugs legados com testes, Monte Carlo 10k. |
| 2 — Engine v2 | ✅ | Jogadores individuais, funções + 4 controles (RPS), fadiga, cartões/lesões/traços, gramado, `MatchSession` interativa, *Fast Sim*. |
| 3 — Mundo & Competições | ✅ | Ligas multi-divisão, copas dinâmicas, estaduais/regionais, continentais, amistosos, calendário unificado, rankings, prêmios, Hall da Fama, compressão, 30 temporadas headless. |
| 4 — Gestão | ✅ | Finanças/DRE, mercado ≤ 2 rodadas (5 modalidades), olheiros, treino mensal, curva etária, base/*newgens*, 4 estruturas progressivas, renovação. |
| 5 — Interface & 2D | ✅ | Shell com navegação fixa, campinho, Dia de Jogo (highlights/completo, velocidades, pausa), Canvas 2D por `MatchEvent`, modais de negociação/jogador/fim de temporada, escudos, save manual em `localStorage` (1 slot). |
| 6 — Editor, Seleções, Release | 🟡 Parcial | **Seleções concluídas** (convocação automática, ciclo de torneios, convites, ranking, aba na UI). **Editor Nativo** e **builds Tauri/Capacitor** pendentes. |

**Extras entregues fora do roteiro original:** elencos reais 2026 de 30 clubes brasileiros, 49 países jogáveis, ligas europeias e sul-americanas (118 clubes / 27 competições / 119 escudos), hidratação híbrida de elencos (`players.json` enxuto + geração automática), **habilidade ponderada com incerteza** no lugar de estrelas, Caixa de Mensagens, telas dedicadas de Finanças, Base e Classificação.

### Refinamentos de UI (lote Dez/2026) ✅

Os 5 refinamentos de UI, filtros e feedback visual solicitados já estão implementados e verificados no código:

| # | Item | Status | Evidência no código |
| :--- | :--- | :--- | :--- |
| 1 | Classificação: 2 `<select>` encadeados (País / "Internacional" → Campeonato) | ✅ | `apps/client/src/screens/StandingsScreen.tsx` (L188–L231, `INTERNATIONAL_OPTION_ID`) |
| 2 | Alertas Críticos e Posição & Meta dinâmicos pela competição da próxima partida | ✅ | `apps/client/src/screens/HubScreen.tsx` (`contextComp = matchComp ?? primaryLeague`, `positionGoalLabel`, `compAlert`) |
| 3 | Histórico & Troféus: clube atual nas "Melhores Notas Médias (Bola de Ouro & Prata · 0.0–10.0)" | ✅ | `apps/client/src/screens/WorldHistoryScreen.tsx` (L210–L245, `ClubBadge` + `currentClubLabel`) |
| 4 | Mercado de Transferências: ordenação asc/desc em todas as colunas da tabela | ✅ | `apps/client/src/screens/MarketScoutingScreen.tsx` (`MARKET_COLUMNS`, `sortField`/`sortDir`, `aria-sort` já presente na L352) |
| 5 | Avisos `role="status"` fecham automaticamente com limpeza de timer ao trocar aviso | ✅ | `apps/client/src/components/AppShell.tsx` (`TOAST_AUTO_DISMISS_MS = 4500`, `useEffect` com `clearTimeout` no cleanup) |

### Invariantes Permanentes (não podem regredir)

1. Mesma `seed` + mesmo input ⇒ resultado idêntico; nenhum `Math.random()` na engine/world.
2. Os 8 bugs legados seguem cobertos por testes (`.agents/rules/regras-match-engine-markov.md`).
3. Monte Carlo: gols `2.2–2.9`/jogo, pênaltis `72–82%`, simetria em campo neutro.
4. *Fast Sim*: 500 partidas `< 500ms`; 30 temporadas headless sem clubes perdidos/duplicados e save estável após a 5ª temporada.
5. Clube válido: **≥ 1 goleiro e ≥ 11 jogadores de linha**; `packages/engine` não importa `world`, `client`, `fs` ou timers.
6. Negociações em no máximo **2 rodadas**; replay 2D consome apenas `MatchEvent`.

---

## 3. Débitos e Melhorias no que já foi Concluído

| # | Débito | Impacto | Ação |
| :--- | :--- | :--- | :--- |
| D1 | **Persistência básica apenas** — existe save manual em 1 slot no `localStorage` | ✅ Resolvido (Fase 7) | `IndexedDbStorageAdapter` multi-slot, gzip, autosave, `Ctrl+S`, validação Zod, persistência de mensagens/escalações e `StartScreen`. |
| D2 | `SaveGame.schemaVersion` é `z.literal` sem migração. | ✅ Resolvido (Fase 7) | `SAVE_SCHEMA_VERSION = '1.1.0'` + pipeline `vN → vN+1` em `migrations.ts` (`migrateAndValidateSaveGame`). |
| D3 | Documentação desalinhada: a regra `ux-regra-dois-cliques.md` e o README falam em **6 telas**... | ✅ Resolvido (Fase 7) | Rules, skills (`ui-matchday-2d`, `sistemas-gestao-economia`, `qa-revisao-misterfc`) e `README.md` alinhados. |
| D4 | Arquivos monolíticos: `national-teams.ts`, `season-engine.ts`, `game-store.tsx`, `match-session.ts`. | ✅ Resolvido (Fase 7) | Todos modularizados por responsabilidade sem alteração de comportamento. |
| D5 | Simulação roda na thread da UI. | ✅ Resolvido (Fase 7) | Movida para Web Worker (`simulation.worker.ts` + `SimulationRunner`) com barra de progresso não bloqueante. |
| D6 | Responsividade validada só em jsdom (sem E2E real). | ✅ Resolvido (Fase 7) | Suíte Playwright (`apps/client/e2e/smoke.spec.ts`) validada em Desktop (`1280×720`) e Mobile (`390×844`) com screenshots. |
| D7 | Calibração feita com dataset sintético; agora há elencos reais e geração automática. | ✅ Resolvido (Fase 7) | `calibrate-default-pack.ts` e teste de paridade/simetria no pacote `data/default/` concluídos. |
| D8 | Economia validada em 10 temporadas com 20 clubes. | ✅ Resolvido (Fase 9) | Calibrada no pacote completo (118 clubes): margem líquida de bilheteria (`0.35`), escala realista de premiações e tributos progressivos no livro-razão (`116/118` solventes, mediana `R$ 74.7M`, teto `R$ 412.3M`, save gzip `986 KB` em 10 anos). |
| D9 | Seletor de clube ativo (`club-switcher` / `switchHumanClub` no `AppShell`) permite trocar de clube a qualquer momento. | ✅ Resolvido (Fase 8) | Restrito a modo debug (`debugMode` / `?debug=1` / `localStorage['misterfc:debug']`) e desabilitado no modo desempregado; fora de debug exibe indicador somente leitura. |
| D10 | `club.finances.balance` é alterado diretamente em **15 pontos** de 4 arquivos (`season-engine.ts` 8, `transfers.ts` 5, `finances.ts` 1, `infrastructure.ts` 1); premiações não são registradas; `MonthlyFinanceSummary` tem só 5 categorias; a DRE da UI é projeção. | ✅ Resolvido (Fase 9) | Livro-razão único `postFinanceTransaction` (`ledger.ts`) protegido por ESLint + teste estático, DRE real em 3 colunas com *drill-down* e compactação anual em `annualFinances`. |
| D11 | Cadeia de Markov v2 reinicia todo lance em `posseIntermediaria` (sem memória de zona entre minutos nem reset no minuto 46), tem desarme quase plano por zona, pesos sem normalização `1.0`/teto, e não possui pênalti no tempo normal nem rebote pós-defesa. | ✅ Resolvido (Fase 10) | Markov v3 em ciclo fechado (`currentZone` + `mirrorZone`, reset 46' + `inicioSegundoTempo`, transições soma = `1.0`, desarme progressivo `6%/14%/24%`, rebote/encaixe/escanteio, `sobra` e `penalti` no tempo normal); *Fast Sim* `500 jogos = 172.6ms`. |
| D12 | `default-pack.ts` e `badges.ts` carregam estaticamente apenas `data/default/` (misturando dados reais 2026 com jogo base e aceitando só `.png`); regulamentos de campeonatos/seleções (pontuação `3V`, semanas fixas, Copa do Mundo `48` seleções, ausência de liga+mata-mata/Apertura-Clausura/Sistema Suíço) estão parcialmente hardcoded em `season-engine.ts`, `live-tournaments.ts` e `national-teams.ts`. | ✅ Resolvido (Fase 12) | Separados `data/base/` (`packId: 'base'`, 118 clubes fictícios, `players.json: []`, escudos `.svg`), `data/real-2026/` (`real_2026`, 118 clubes/elencos reais 2026, `.png`) e `data/retro-1994/` (2V, 3 subs, Copa 32, `stages[]`); carregador multi-pacote (`pack-registry.ts`) + motor declarativo (`eraRules` + `stage-pipeline.ts`). |

---

## 4. Próximas Fases

### Fase 7 — Persistência, Estabilidade e Dívida Técnica ✅

- **Status:** Concluída (Dez/2026).

- **Objetivo:** tornar a carreira persistente e o código sustentável antes de evoluir carreira do técnico, modding e release.
- **Entregas:**
  1. Evoluir o `WebStorageAdapter` para `IndexedDbStorageAdapter` com **múltiplos slots**, **autosave por rodada**, salvar rápido (`Ctrl+S`), validação `SaveGameSchema` no load, persistência de mensagens/escalações e tela de **Novo Jogo / Continuar / Carregar** (escolha de pacote e clube) (D1).
  2. Serialização compacta (opcional: compressão gzip) e **migrações de schema** versionadas (D2).
  3. Simulação em **Web Worker** com indicador de progresso não bloqueante (D5).
  4. Refatoração dos arquivos monolíticos (D4) e alinhamento de rules/skills/README (D3).
  5. E2E Playwright para fluxos essenciais em Desktop e Mobile (D6).
  6. Recalibração Monte Carlo e teste econômico com o pacote completo (D7, D8).
  7. Acessibilidade geral das tabelas ordenáveis (foco visível e navegação por teclado; `aria-sort` já implementado no Mercado).
- **Aceite:** recarregar a página retoma a carreira exatamente do ponto salvo (incluindo mensagens e escalações); save de versão anterior migra sem perda; avançar semana não congela a UI (> 50fps durante simulação); invariantes da seção 2 verdes com o pacote completo.
- **Skills:** `qa-revisao-misterfc`, `calibracao-monte-carlo`, `sistemas-gestao-economia`, `ui-matchday-2d`, `commitador`.

### Fase 8 — Carreira do Técnico: Demissão e Modo Desempregado ✅

- **Status:** Concluída (Dez/2026).

- **Objetivo:** dar consequência real aos resultados em campo: demissão por baixa confiança da torcida, período desempregado enxuto e retorno ao comando via propostas de contrato.
- **Dependências:** Fase 7 (persistência confiável em IndexedDB e migração de schema, para o estado desempregado sobreviver ao reload).
- **Entregas:**
  1. **Gatilho de Demissão (`packages/world/src/management/career.ts`):** função pura `evaluateManagerDismissals(save, rng)` chamada no `season-engine` após cada rodada oficial. Demite quando `club.fanTrust < 20` (`FIRING_TRUST_THRESHOLD = 20`) após uma partida oficial, respeitando carência de **5 partidas oficiais** desde a contratação (`FIRING_GRACE_MATCHES = 5`). Ao assumir um clube, aplicar lua de mel (`fanTrust = max(fanTrust, 50)`). Aviso prévio com alerta crítico **"Cargo ameaçado"** e mensagem da diretoria quando `fanTrust < 30`. A regra também se aplica aos técnicos da IA, gerando vagas reais no mercado.
  2. **Schema, Histórico e Interinos:** `Manager.clubId = null` ao demitir; novo `Manager.careerHistory[]` (`clubId`, desde, até, motivo `demitido | contratado | saida`, jogos); `JobOffer` ganha `kind: 'fimTemporada' | 'desempregado'` e `expiresWeek` (com migração de schema da Fase 7). Clubes sem técnico operam com interino da IA até a vaga ser preenchida (máximo de **4 rodadas**, priorizando técnicos desempregados da IA).
  3. **Modo Desempregado (`apps/client`):** nova tela central `UnemployedScreen`. Enquanto `manager.clubId === null`, a navegação oculta Elenco & Tática, Mercado, Finanças, Base e Clube; permanecem acessíveis apenas **Classificação**, **Histórico & Troféus** e **Mensagens** (somente leitura). Sem Dia de Jogo nem Canvas 2D — a rodada é resolvida 100% via *Fast Sim*. Exibe os resultados da rodada das principais competições (1ª divisão do país do técnico, copa nacional, continentais ativos e demais ligas de 1ª divisão) e o botão **Avançar Rodada**. O `club-switcher` fica desabilitado/restrito a modo debug (D9).
  4. **Propostas de Novo Clube:** ao final de cada rodada no modo desempregado, `generateUnemployedJobOffers(save, managerId, rng)` busca vagas abertas e clubes com técnico da IA em crise (`fanTrust < 35`), filtrados por reputação compatível com o `rankingPoints` do técnico. Chance base por rodada de **25% + 5% por rodada desempregado** (teto de **70%**), máximo de **3 ofertas simultâneas**, expirando na rodada seguinte. UI com botões **Aceitar** (`acceptJobOffer`: assume o novo clube, o técnico da IA deslocado fica desempregado, aplica a lua de mel, gera meta da diretoria proporcional ao restante da temporada e restaura a navegação completa no Painel) e **Recusar / Continuar esperando** (descarta e libera **Avançar Rodada**).
  5. **Independência de Seleções:** o vínculo com seleção (`nationalTeamId`) permanece independente e é mantido caso o técnico seja demitido do clube.
- **Aceite:**
  - Testes determinísticos em `packages/world`: `fanTrust` 19 após partida oficial com carência cumprida ⇒ demitido; dentro da carência de 5 jogos ⇒ não demitido; técnico da IA demitido ⇒ vaga preenchida em ≤ 4 rodadas; 30 temporadas headless sem nenhum clube sem técnico ao final da temporada e invariantes da seção 2 verdes; mesma `seed` ⇒ mesmas demissões e ofertas.
  - Testes de UI em `apps/client`: navegação reduzida e ausência de Dia de Jogo enquanto desempregado; **Aceitar** retorna ao Painel do novo clube; **Recusar / Continuar esperando** avança a rodada; estado desempregado sobrevive a salvar/carregar; `club-switcher` bloqueado fora de debug.
- **Skills:** `sistemas-gestao-economia`, `ui-matchday-2d`, `modelagem-competicoes-json`, `qa-revisao-misterfc`, `commitador`.

### Fase 9 — Finanças 2.0: DRE, Estádios, Patrocínios e Gestor Delegado ✅

- **Status:** Concluída (Dez/2026).

- **Objetivo:** tornar as finanças auditáveis e estratégicas (DRE real por categoria, estádio como ativo independente, contratos de patrocínio de camisa) sem criar burocracia, com opção de delegar tudo a um gestor automático.
- **Dependências:** Fase 7 (migrações de schema e IndexedDB). Fase 8 recomendada (o gestor reutiliza o conceito de staff/contrato).
- **Entregas:**
  1. **Livro-razão e DRE Categorizada:**
     - Nova entidade `FinanceTransaction` (`id`, `clubId`, `year`, `week`, `category`, `amount` com sinal, `refId?`).
     - `postFinanceTransaction(save, clubId, category, amount, meta)` passa a ser a **única** função que altera `finances.balance`, refatorando os 15 pontos atuais (`season-engine.ts`, `transfers.ts`, `finances.ts`, `infrastructure.ts`).
     - **Receitas:** `bilheteria`, `patrocinioCamisa`, `namingRights`, `patrocinioEstadio`, `premiacoes`, `vendaJogadores`, `amistosos`, `outrasReceitas`.
     - **Despesas:** `salarios`, `compraJogadores`, `multasRescisorias`, `manutencaoInfraestrutura`, `investimentoInfraestrutura`, `obrasEstadio`, `arrendamentoEstadio`, `salarioGestor`, `extraordinarias`.
     - `MonthlyFinanceSummary` passa a incluir `byCategory`. Lançamentos brutos ficam mantidos apenas para a temporada atual e a anterior; temporadas mais antigas são compactadas em agregados anuais (preserva o invariante de 30+ temporadas).
     - Migração de schema converte campos legados (`gateRevenue` → `bilheteria`, `transferRevenue` → `vendaJogadores`/`compraJogadores` pelo sinal, `sponsorAndPrizeRevenue`, `payrollExpense`, `maintenanceExpense`).
     - UI (`FinancesScreen`): DRE real em **3 colunas** (mês atual, mês anterior, acumulado da temporada), agrupada em Receitas Operacionais, Receitas com Atletas, Despesas Operacionais e Despesas Extraordinárias, com *drill-down* por categoria até os lançamentos — substituindo a projeção atual.
  2. **Estádio como Entidade Independente:**
     - Novo `data/<pack>/stadiums.json` + `StadiumSchema`: `id`, `name`, `countryId`, `city`, `capacity`, `pitchCondition`, `structureQuality` (`0–100`), `ownership` (`proprio` | `publico` | `alugado`), `ownerClubId?` ou `ownerEntity` (prefeitura, governo, empresa), `namingRights?`, `illustrationFile?`.
     - `Club` passa a referenciar `stadiumId` + `stadiumUsage` (`leaseModel`: `fixoMensal` | `percentualBilheteria` | `porJogo`, `leaseValue`, `ticketShare`, `startYear`, `endYear`). Suporta estádio compartilhado por mais de um clube (ex.: estádio público usado por dois rivais).
     - Migração remove `stadiumName`, `stadiumCapacity` e `pitchCondition` do `Club` e move a qualidade de `infrastructure.estadio` para o estádio. `validateDatabase` valida referências e coerência (`proprio` ⇒ `ownerClubId === club.id`). Engine e `team-sheet-builder` passam a ler capacidade e gramado via estádio.
     - **Próprio:** 100% da bilheteria e manutenção paga pelo clube; libera *naming rights*, placas/patrocínio de estádio e melhorias estruturais (obras de capacidade/cobertura com custo e duração em meses, com capacidade reduzida durante a obra).
     - **Público:** contrato de arrendamento/concessão negociável (modelo, valor, `ticketShare` tipicamente 70–90%, duração); sem *naming rights* nem obras estruturais. Opção de concessão longa (10–35 anos) que libera melhorias limitadas e parcela dos *naming rights*.
     - **Alugado (privado de terceiros):** aluguel mensal ou por jogo, cota menor e renegociação no vencimento; opção de compra do estádio ou construção de estádio próprio (projeto longo do macro-loop). O pilar `estadio` de infraestrutura fica bloqueado quando o estádio não é próprio.
     - `calculateMatchGateRevenue` aplica `ticketShare` e debita arrendamento por jogo. Dados iniciais: posse curada para os clubes reais brasileiros; demais clubes iniciam como `proprio` por padrão.
  3. **Tela/Aba Estádio:**
     - Nova aba dentro de **Clube**, preservando a navegação fixa e a Regra dos 2 Cliques.
     - Miniatura do estádio gerada proceduralmente em SVG/Canvas de forma determinística (capacidade, `structureQuality`, cobertura e cores do clube), com suporte opcional a imagem do pacote em `data/<pack>/estadios/<id>.png` (mesmo padrão dos escudos).
     - Exibe posse, capacidade, ocupação média, gramado, contratos (arrendamento/*naming rights*), obras em andamento e ações permitidas conforme o modelo de posse.
  4. **Patrocínio de Camisas:**
     - `SponsorshipContract`: `slot` (`master` | `costas` | `manga` | `ombro` | `calcao` | `fornecedorMaterial`), `sponsorName` (lista fictícia em `data/<pack>/sponsors.json`), `annualValue`, bônus por metas (título, vaga continental), `startYear`, `endYear` e multa de rescisão.
     - Ofertas por espaço no início da temporada e nas janelas, precificadas por reputação, divisão, `fanTrust` e resultados recentes; negociação em no máximo **2 rodadas** (mesma regra do mercado).
     - Substitui `annualSponsorship` (migração converte o valor atual em contrato `master`). Clubes da IA preenchem os espaços automaticamente. Prévia visual da camisa exibindo os nomes dos patrocinadores nos espaços ocupados.
  5. **Gestor Delegado (Modo Automático):**
     - Nova entidade staff `Director`: `perfil` (`conservador` | `equilibrado` | `agressivo`), `competencia` (`1–100`) e salário mensal (lançado em `salarioGestor`), contratável a partir de um pool.
     - `Club.delegation`: flags `financas`, `estadio`, `patrocinios` + `directorId`.
     - `runAutoFinanceManagement(save, clubId, profile, rng)` como função pura **compartilhada com os clubes da IA**: decide preço do ingresso, investimento em infraestrutura, aceite de patrocínios e renegociação de arrendamento.
     - **Travas:** mantém reserva mínima de caixa conforme o perfil e **nunca** compra ou vende atletas (decisão exclusiva do técnico). Emite relatório mensal na Caixa de Mensagens; áreas delegadas ficam somente leitura com botão **Retomar controle**.
- **Aceite:**
  - Em 10 temporadas headless com todos os clubes, a soma dos lançamentos de cada mês iguala exatamente a variação de `finances.balance`.
  - Zero escritas diretas em `finances.balance` fora do módulo do razão (verificado por teste/lint de fronteira).
  - Save de versão anterior migra preservando saldo, capacidade e total anual de patrocínio.
  - Regras de posse: não proprietário não acessa *naming rights* nem obras; arrendamento debita conforme o modelo; estádio compartilhado funciona sem conflito; obra reduz a capacidade durante a execução.
  - Economia estável em 10–30 temporadas com o pacote completo e receita de patrocínio da IA na mesma faixa do sistema atual (endereça também D8); tamanho do save estabiliza após a 5ª temporada mesmo com o razão.
  - Clube médio com tudo delegado por 5 temporadas não quebra e nunca fura a reserva mínima; mesma `seed` ⇒ mesmas decisões.
  - UI: DRE com *drill-down* e aba Estádio com miniatura sem sobreposição em `1280×720` e `390×844`, acessíveis em ≤ 2 cliques.
- **Skills:** `sistemas-gestao-economia`, `modelagem-competicoes-json`, `ui-matchday-2d`, `calibracao-monte-carlo`, `qa-revisao-misterfc`, `commitador`.

### Fase 10 — Match Engine v3: Cadeia de Markov em Ciclo Fechado ✅

- **Status:** Concluída (Dez/2026).

- **Objetivo:** evoluir `packages/engine` para uma Cadeia de Markov de ciclo fechado com continuidade espacial, pênalti no tempo normal, rebotes e probabilidades normalizadas (inspirada nas mecânicas de Markov de `referencias/simulador-futebol-web`), preservando 100% o modelo individual, tático e determinístico do MisterFC.
- **Dependências:** Fase 7 (modularização de `match-session.ts` em D4). Pode ser desenvolvida em paralelo às Fases 8–9 e é pré-requisito da Fase 11 (Central de Partida).
- **Entregas:**
  1. **Ciclo Fechado com Memória de Zona e Reset do 2º Tempo:** persistir `currentZone` (`posseDefensiva` | `posseIntermediaria` | `posseOfensiva` | `bolaParada`) ao longo dos minutos + `mirrorZone` na troca de posse (com ou sem lance); `gol` reinicia em `posseIntermediaria` (saída de centro), `finalizacaoFora` reinicia em `posseDefensiva` (tiro de meta); guardar `kickoffSide` e no minuto `46` inverter a posse em `posseIntermediaria` zerando flags transitórias (emitindo evento estruturado de intervalo/`inicioSegundoTempo` em `mode: 'full'`).
  2. **Transições Normalizadas (Soma = 1.0) e Desarme Progressivo por Zona:** refatorar `TRANSITION_TABLE` para arestas com clamps bilaterais `[min, max]`, estado residual (`manutencao`/`corte`/`finalizacaoFora` = `1 - soma`) e metadados `{ to, event, flipPossession, weight }`, mantendo caminho *fast* sem alocações para `mode: 'fast'`. Calibrar desarme progressivo: baixo em `posseDefensiva` (~6%, erro fatal que entrega `posseOfensiva`), médio em `posseIntermediaria` (~14%) e alto em `posseOfensiva` (~24%, ativando `afterDefensiveTackle` para contra-ataque).
  3. **Novos Estados e Sub-eventos (Rebote, Pênalti no Tempo Normal e Sobra):**
     - Bifurcação pós-`defesaGoleiro` dentro da Markov: **encaixe** (~60% → `posseDefensiva`, inverte posse), **escanteio** (~25% → `bolaParada`, mantém posse) e **rebote na área** (~15% → volta para `finalizacao` no mesmo minuto).
     - Novo estado `penalti` acessível a partir de `posseOfensiva` (falta na área modulada por drible, marcação e `defenderFoulMultiplier`), resolvido por `finalizacao` do batedor vs. `defesaPenaltis` do goleiro (~76% gol, ~16% defesa, ~8% fora).
     - 3ª saída em `bolaParada`/`escanteio`: **sobra ofensiva** (~20% → `posseOfensiva`) além de finalização e corte.
     - Emitir sub-eventos estruturados (`penalti`, `rebote`, `encaixe`, `sobra`, `inicioSegundoTempo`) em `mode: 'full'` sem texto hardcoded na engine (consumidos pelo Canvas 2D e pela narração/Central de Partida em `apps/client`).
  4. **Diferenciais Normalizados `[-1, +1]` e Recalibração de Volume:** migrar `PlayContext` para diferenciais normalizados (`deltaAtk`, `deltaCtrl`, `deltaFin` em `[-1, +1]`) + `qualidadeMedia` mantendo integração com os 11 jogadores, funções, 4 controles coletivos (RPS), fadiga, traços e gramado; ajustar mando de campo simétrico (0 em neutro) e calibrar volume de lances para súmula realista (~22–24 finalizações e ~30 desarmes/jogo mantendo gols em `2.2–2.9`/jogo).
  5. **Salvaguardas (o que NÃO importar da referência):** manter `SeededRng` (zero `Math.random()`), manter disputa de pênaltis pós-jogo desacoplada da taxa de gols da partida (`penalties.ts`), preservar os 8 testes anti-regressão e o modelo de 11 jogadores + tática 4 controles.
- **Aceite:**
  - Calibração Monte Carlo (10.000 partidas): média de gols `2.2–2.9`/jogo, finalizações `~20–26`/jogo, desarmes `~25–35`/jogo, conversão de pênaltis no tempo normal e pós-jogo `72%–82%`, simetria `~50/50` em campo neutro para `50×50`, `70×70` e `90×90`.
  - Soma das transições de todo estado não terminal igual a `1.0` (±`1e-9`) em todos os extremos de atributos/tática; zero `NaN`/pesos negativos; mesma `seed` ⇒ resultado byte a byte idêntico.
  - Testes unitários comprovam continuidade de zona, `mirrorZone`, reset oficial no minuto 46, rebote pós-defesa, pênalti no tempo normal e preservação do RPS tático.
  - Benchmark *Fast Sim* segue em `500 partidas < 500ms`.
- **Skills:** `match-engine-markov`, `calibracao-monte-carlo`, `qa-revisao-misterfc`, `commitador`.

### Fase 11 — Central de Partida (Estilo Sofascore) ✅

- **Status:** Concluída (Dez/2026).

- **Objetivo:** oferecer um painel denso, escaneável e orientado a decisões para leitura de dados, diagnóstico tático ao vivo e análise pós-jogo — reduzindo a dependência de assistir à partida inteira.
- **Dependências:** Fase 10 concluída (memória de zona, reset no minuto 46, pênaltis no tempo normal, rebotes e volume calibrado) e Fase 7 (migrações de schema).
- **Entregas:**
  1. **Telemetria Avançada e Espacial (`packages/engine`, apenas em `mode: 'full'`):**
     - **Ofensivas:** `xG`, chutes totais, chutes no alvo, grandes chances criadas e finalizações dentro da área.
     - **Controle e Construção:** posse de bola, passes certos/precisão, passes no terço final, cruzamentos e `PPDA` (intensidade de pressão).
     - **Defensivas e Transição:** desarmes, interceptações, cortes, duelos ganhos (chão e aéreo) e recuperações rápidas.
     - **Goleiro:** `xGOT` sofrido, gols evitados, defesas difíceis e saídas do gol.
     - Série temporal de **momentum/pressão** minuto a minuto, fatiamento por **1º tempo, 2º tempo, total e janelas de 15 minutos**, e coordenadas/zonas determinísticas (por `seed`) para mapas — desabilitadas em `mode: 'fast'` para preservar o benchmark do *Fast Sim*.
  2. **Sistema de Notas por Posição e Tendências:**
     - Evolução do cálculo de nota (`0.0–10.0`): base neutra (`6.0`/`6.5`) + ajustes ponderados por ações de alto impacto (conversão acima/abaixo do `xG`, erros que geram finalização, cartões).
     - **Contexto de posição:** criação pesa mais para meias; duelos e bloqueios para zagueiros; gols evitados/`xGOT` para goleiros.
     - **Indicadores de tendência:** setas/badges de pico de desempenho, queda física e risco de cartão.
  3. **Interface da Central de Partida (5 Abas + Modos Compacto/Detalhado):**
     - Integrada à tela **Dia de Jogo** (e acessível no histórico para jogos concluídos), preservando a navegação fixa e alternando entre **modo compacto** (simulações rápidas) e **modo detalhado** (finais e análise de elenco).
     - **Resumo (Overview):** placar, linha do tempo de eventos críticos (gols, cartões, substituições, pênaltis perdidos), gráfico de momentum/pressão ao longo dos minutos e destaques automáticos.
     - **Estatísticas:** comparativo lado a lado com barras de proporção e filtros por tempo (`1º tempo`, `2º tempo`, `Total` e janelas de `15 min`).
     - **Escalações & Notas:** campo tático com formação, setas de movimentação/conexão e nota dinâmica (`0.0–10.0`) com badges de tendência por atleta.
     - **Mapas:** alternância entre mapa de calor, zonas de ação, mapa de chutes e rede de passes (SVG/Canvas desacoplado consumindo apenas telemetria da engine).
     - **H2H / Contexto:** histórico recente de confrontos, forma atual, desfalques e impacto na tabela ou chave de mata-mata.
  4. **Ferramentas Interativas e Gatilhos de Decisão:**
     - **Cliques cruzados:** selecionar um jogador destaca seus passes e chutes no mapa; clicar em um evento da linha do tempo abre o recorte estatístico do lance.
     - **Comparador de desempenho:** cruza jogador vs. média da liga ou partida anterior para identificar *overperformance* ou fadiga.
     - **Gatilhos de decisão:** alertas discretos ao vivo e no intervalo (ex.: lateral estourado fisicamente, queda de `xG` após substituição, risco de expulsão).
  5. **Integração com Gestão (`packages/world`):**
     - **Olheiro e Mercado:** histórico agregado de notas e `xG` alimenta relatórios de contratação e negociação (sem persistir telemetria espacial bruta em saves antigos, preservando compressão de 30+ temporadas).
     - **Treino e Vestiário:** atuações abaixo/acima do esperado geram cobrança, bônus de moral ou sugestão de ajuste de foco de treino.
- **Aceite:**
  - Mesma `seed` gera exatamente as mesmas métricas, mapas, momentum e notas; `Fast Sim` segue em `500 partidas < 500ms` e tamanho do save estabiliza após a 5ª temporada.
  - Calibração Monte Carlo confirma distribuição equilibrada das notas por posição (sem viés sistêmico contra zagueiros ou goleiros).
  - Testes de UI validam as 5 abas, filtros temporais (`1ºT`/`2ºT`/`15'`), cliques cruzados, modos compacto/detalhado e responsividade em `1280×720` e `390×844`.
- **Skills:** `match-engine-markov`, `calibracao-monte-carlo`, `sistemas-gestao-economia`, `ui-matchday-2d`, `qa-revisao-misterfc`, `commitador`.

### Fase 12 — Arquitetura de Databases Multi-Era, Pacote Base Fake e DB Real 2026 ✅

- **Status:** Concluída (Dez/2026).

- **Objetivo:** separar o jogo base (100% fictício, escudos SVG e elencos gerados pelo motor) da Database real atual (2026) e evoluir o schema de Databases para que cada pacote defina o ano inicial, as regras de era e a estrutura completa de seus campeonatos.
- **Dependências:** Fase 7 (tela de Novo Jogo com escolha de pacote e migrações de schema) e Fase 9 (se já incluir `stadiums.json`/`sponsors.json`). Pré-requisito direto da Fase 13 (Editor Nativo).
- **Entregas:**
  1. **Pacote Base Oficial Fake (`data/base/`):**
     - Clubes com **nomes fictícios**, cores próprias e **`shortName` (sigla) preservando as iniciais do clube real correspondente**.
     - **Escudos em SVG (`data/base/escudos/*.svg`)** exibindo as iniciais do clube real com formatos heráldicos/padrões visuais (listras, faixas, dividido, sólido); atualizar `badges.ts` e `ClubBadge.tsx` para resolver `.svg` e `.png` por `packId`.
     - **`players.json` vazio (`[]`) e `autoGenerateRoster: true` em todos os clubes**, utilizando o gerador determinístico já existente (`hydrateDatabasePlayers` + `SeededRng`) — ampliando os bancos de nomes fictícios em `roster-hydrator.ts` para boa variedade nos 49 países.
  2. **Database "Mundo Real 2026" (`data/real-2026/`):**
     - Extrair e versionar o estado atual de `data/default/` (os 118 clubes reais, elencos reais 2026, 119 escudos `.png`, técnicos e rivalidades) como um pacote independente (`packId: 'real_2026'`), carregável pelo seletor de Databases sem misturar com o jogo base.
     - Remover importações estáticas exclusivas de `data/default/` em `default-pack.ts` e `badges.ts`, adotando um carregador dinâmico multi-pacote (`StorageAdapter.listPacks()` + manifesto).
  3. **Motor Declarativo de Regulamentos por Database (Multi-Era):**
     - Evoluir `manifest.json` (`DatabaseManifestSchema`) com metadados de era e regras globais da DB: `startYear`, `pointsSystem` (`win: 2 | 3`, `draw: 1`, `loss: 0`), `maxSubstitutions` (`3` | `5`), `awayGoalsRule`, `extraTimeInKnockout`, `foreignPlayerLimit?` e configuração do ciclo de seleções (`worldCupTeams`: `16` | `24` | `32` | `48`, periodicidade e cotas continentais — removendo os hardcodes de `national-teams.ts`).
     - Evoluir `CompetitionRuleSchema` para um **pipeline declarativo de etapas (`stages[]`)** e janelas de calendário configuráveis (`calendarWindow: { startWeek, endWeek }`), suportando via JSON sem alterar código:
       - Pontos corridos (1, 2 ou 4 turnos) com regras customizáveis de classificação/acesso/rebaixamento (inclusive promédio/média de pontos).
       - **Liga + Mata-mata final / Playoffs de título** (ex.: Brasileirão anos 90/2000, MLS, Estaduais com semifinais/finais).
       - **Apertura & Clausura** (dois torneios curtos independentes na mesma temporada, com final opcional entre campeões).
       - **Fase de grupos + quadrangular/hexagonal ou mata-mata** (ex.: Libertadores histórica, Copa João Havelange, Série C).
       - **Fase de Liga / Sistema Suíço** (ex.: Champions League 2024+ com tabela única, `N` rodadas sorteadas e playoffs intermediários).
     - Regras de transferência/rebaixamento entre etapas e entre competições (`qualifiersFrom`, `dropDownTo`) validadas por `validateDatabase` (garantindo ausência de ciclos, número de classificados compatível e janelas de semanas válidas).
  4. **Templates de Referência e Validação Multi-DB:**
     - Incluir ao menos 1 template/DB de exemplo com regulamento alternativo (ex.: liga com 2 pontos por vitória + mata-mata de 8 clubes ou Copa do Mundo de 32 seleções) como prova de conceito nos testes.
- **Aceite:**
  - `data/base/` inicia novo jogo com `players.json === []`, gera elencos válidos para todos os clubes (`≥ 1` goleiro e `≥ 11` linha) de forma determinística por `seed` e renderiza escudos `.svg` com as iniciais dos clubes reais.
  - `data/real-2026/` preserva integralmente todos os clubes, elencos reais 2026 e escudos `.png` atuais e passa por `validateDatabase` + 30 temporadas headless sem regressão.
  - Testes unitários e de temporada completa em `packages/world` validam todos os formatos declarativos (`pontosCorridos`, `ligaComMataMata`, `aperturaClausura`, `gruposEMataMata`, `sistemaSuico`), pontuação `2V` vs `3V`, `startYear` customizado e Copa do Mundo de `32` vs `48` seleções definidos apenas em JSON.
  - Alternar entre `base` e `real-2026` no Novo Jogo carrega corretamente clubes, escudos e regulamentos de cada DB.
  - **Evidências verificadas (Dez/2026):** `pnpm validate:data` OK para `base` (`118` clubes, `0` jogadores em `players.json`, `118` SVGs), `real_2026` (`118` clubes, `218` principais / `1888` roster, `119` PNGs) e `retro_1994` (`28` clubes, `1994`, `2V`, `3` subs, Copa `32`); `SAVE_SCHEMA_VERSION = '1.5.0'` com migração `1.4.0 → 1.5.0`; `pnpm typecheck`, `pnpm lint`, `pnpm build` e `pnpm -r --workspace-concurrency=1 test` (`engine` `35/35`, `world` `72/72`, `client` `38/38` = `145/145`); Fast Sim `500 jogos = 425ms`; Playwright E2E Desktop (`24.6s`) e Mobile (`17.1s`) verdes; auditoria de fronteiras com `0` violações.
- **Skills:** `modelagem-competicoes-json`, `sistemas-gestao-economia`, `ui-matchday-2d`, `qa-revisao-misterfc`, `commitador`.

### Fase 13 — Editor Nativo e Pacotes Comunitários

- **Objetivo:** permitir criar/editar o mundo sem tocar em código.
- **Dependências:** Fase 12 concluída (arquitetura multi-DB, regulamentos declarativos e schemas de estádios/patrocinadores estáveis).
- **Entregas:**
  1. Editor visual de clubes, jogadores, competições, regulamentos (pipeline de etapas `stages[]`, pontuação, regras de era e ciclo de seleções), estádios (posse/contratos) e patrocinadores sobre os JSON de `data/` (`stadiums.json`, `sponsors.json`), com validação em tempo real (`validateDatabase` destacando clubes e referências inválidas em vermelho).
  2. Importação de pastas de escudos `.svg` e `.png` e ilustrações de estádio (`estadios/*.png`), além de exportação/importação de pacotes (`manifest.json` com versão e dependências).
  3. Seleção de pacote no Novo Jogo; edição de nacionalidades refletindo automaticamente nas seleções.
- **Aceite:** pacote criado no editor inicia um novo jogo sem intervenção manual e passa por `validateDatabase`.
- **Skills:** `modelagem-competicoes-json`, `ui-matchday-2d`, `qa-revisao-misterfc`, `commitador`.

### Fase 14 — Empacotamento Multiplataforma e QA de Ritmo

- **Objetivo:** entregar instaláveis para PC e Mobile dentro das metas de performance.
- **Dependências:** Fases 11 e 13 concluídas.
- **Entregas:**
  1. **Tauri** (Desktop): `TauriStorageAdapter` distribuindo o **Pacote Base Fake/SVG** embutido e lendo/escrevendo DBs externas (como `real-2026` e comunitárias) e escudos fora do executável; saves em pasta do usuário.
  2. **Capacitor** (Android/iOS): adapter de filesystem, gestos/touch no campinho, safe areas.
  3. Auditoria final de ritmo: temporada completa em 1h30–3h, sem loadings perceptíveis, fluidez com save de 30+ temporadas em dispositivo móvel médio.
  4. Pipeline de CI (typecheck, lint, testes, build) e geração de artefatos de release.
- **Aceite:** artefatos válidos para Windows e Android (iOS quando houver ambiente) com suíte verde; benchmarks de ritmo documentados.
- **Skills:** `ui-matchday-2d`, `qa-revisao-misterfc`, `commitador`.

### Fase 15 — Profundidade e Narrativa (pós-release)

- **Objetivo:** reforçar o "mundo vivo" sem criar burocracia.
- **Candidatos (priorizar por impacto em campo):**
  1. **Ex-jogadores virando técnicos** com estilo tático próprio e impacto na identidade das equipes da IA.
  2. **Rivalidades e clássicos** (`rivalries.json`): impacto em moral, público e pressão da diretoria.
  3. **Notícias curtas** geradas por eventos (recordes, viradas, artilheiros) na Caixa de Mensagens.
  4. **Onboarding** de 1 minuto (tooltips contextuais) e acessibilidade (contraste, teclado, tamanho de fonte).
  5. Mais pacotes de dados (Ásia, África, CONCACAF) para fortalecer o ciclo de seleções.

---

## 5. Governança (`.agents/`)

- **Rules:** `arquitetura-e-desacoplamento`, `padroes-codigo-e-nomenclatura`, `regras-match-engine-markov`, `ux-regra-dois-cliques` *(atualizar — D3)*, `dados-abertos-e-performance`.
- **Skills:** `match-engine-markov`, `calibracao-monte-carlo`, `modelagem-competicoes-json`, `sistemas-gestao-economia`, `ui-matchday-2d`, `qa-revisao-misterfc`, `commitador`.
- **Subagentes:** `arquiteto-misterfc`, `engenheiro-match-engine`, `engenheiro-mundo-e-gestao`, `engenheiro-ui-e-2d`, `qa-e-balanceamento`.
- Todo incremento é commitado em passos pequenos e semânticos (`commitador`); nenhuma fase fecha sem `qa-revisao-misterfc`.
- Ao iniciar a Fase 9, atualizar a skill `sistemas-gestao-economia` e a rule `arquitetura-e-desacoplamento` com a regra: apenas o razão (`postFinanceTransaction`) pode alterar `finances.balance`.
- Ao iniciar a Fase 10, atualizar a rule `regras-match-engine-markov` e a skill `match-engine-markov` para refletir a Markov em ciclo fechado (soma = `1.0`, memória de zona, reset 46', rebote e pênalti no tempo normal).
- Ao iniciar a Fase 12, atualizar a rule `dados-abertos-e-performance` e a skill `modelagem-competicoes-json` para documentar o formato multi-DB (Pacote Base SVG vs. DBs externas) e o pipeline declarativo de etapas (`stages[]`).

---

## 6. Ideias Futuras (fora de escopo)

1. **Hotseat (até 4 humanos locais):** turnos alternados, negociações entre humanos; `humanManagerIds` (1–4) já existe em `SaveGame`.
2. **Ligas online assíncronas** entre amigos (exige backend — conflita com o foco offline atual).
3. **Modo desafio/cenários** (salvar clube da Série C em 5 temporadas, etc.).
