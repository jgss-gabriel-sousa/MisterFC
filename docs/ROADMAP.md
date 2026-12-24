# Roadmap de Desenvolvimento — MisterFC

Este documento consolida a visão de produto, a arquitetura técnica da Match Engine (Cadeia de Markov em dois níveis), a referência estrutural de competições/gestão e o sequenciamento de entregas do **MisterFC**.

---

## 1. Visão Geral, Pilares e Decisões Consolidadas

- **High Concept:** Simulador de gestão de futebol multiplataforma (**PC e Mobile**) com a velocidade, leveza e acessibilidade do *Brasfoot*, combinado à profundidade tática, ao garimpo de talentos e à narrativa emergente do *Football Manager*.
- **Meta de Ritmo e Performance:**
  - Uma temporada completa (50 a 60 jogos) jogável em **1h30 a 3h**, sem telas de carregamento perceptíveis.
  - Simulação de centenas de jogos paralelos da IA em **milissegundos** (*Fast Sim*).
  - Fluidez mantida após **30+ temporadas** via compressão automática de estatísticas detalhadas de ligas secundárias após 5 temporadas.
- **Pilares de Design:**
  1. **Zero Burocracia:** Toda tela e decisão impacta o desempenho em campo ou o futuro do clube.
  2. **Complexidade sob Demanda:** Jogável em 5 minutos escolhendo apenas formação e 11 titulares; profundo o suficiente para recompensar ajustes táticos, funções, base e finanças de longo prazo.
  3. **Mundo Vivo e Editável:** Memória histórica persistente (ídolos, Hall da Fama, recordes, ex-jogadores virando técnicos) sobre banco de dados 100% aberto em **JSON** fora do executável.

### Stack Técnica Aprovada (Monorepo TypeScript)

| Camada | Diretório | Tecnologia | Responsabilidade |
| :--- | :--- | :--- | :--- |
| **Match Engine Pura** | `packages/engine` | TypeScript estrito + Zod + Vitest | Motor de simulação de partidas em 2 níveis (Macro minuto a minuto + Micro Cadeia de Markov), RNG injetável por seed, `xG`, fadiga, notas `0.0–10.0`, pênaltis e *Fast Sim*. Zero dependências de UI ou I/O. |
| **Domínio de Mundo & Gestão** | `packages/world` | TypeScript estrito + Zod + Vitest | Competições, calendário, acesso/rebaixamento, seleções, rankings, finanças, mercado (≤ 2 rodadas), olheiros, treino mensal, base/*newgens*, infraestrutura (4 pilares), memória histórica e compressão de saves. |
| **Cliente Multiplataforma** | `apps/client` | React + TypeScript + Tailwind CSS + HTML5 Canvas 2D + Tauri (PC) + Capacitor (Mobile) | As **9 telas da Regra dos 2 Cliques**, campinho visual drag-and-drop, visualização 2D ("bolinhas") desacoplada, painel de Seleções e Editor Nativo integrado. |
| **Dados Abertos** | `data/` | JSON versionado + escudos `.png` | Pacotes abertos de ligas, copas, clubes, jogadores, seleções e templates de regras fora do binário executável. |

### Decisões de Consolidação de Domínio

1. **Modelo de Jogadores (7 Atributos `1–100` + Personalidade + Potencial Oculto):**
   - **Jogadores de Linha (7):** `finalizacao`, `passe`, `drible`, `defesa`, `velocidade`, `fisico`, `visaoJogo`.
   - **Goleiros (7):** `reflexos`, `jogoAereo`, `saidaComPes`, `agilidade`, `fisico`, `posicionamento`, `defesaPenaltis` *(7º atributo padronizado para fechar simetria e calibrar disputas de pênaltis)*.
   - **Metadados:** `id` único imutável, `idade`, `pePreferido` (`direito` | `esquerdo` | `ambidestro`), `posicaoNatural`, `posicoesSecundarias`, `habilidadeAtual` (interna), `potencialMaximo` (oculto), `moral` (`0–100`), `energia` (`0–100`) e 1 a 2 **traços de personalidade** (`decisivo`, `lider`, `inconsistente`, `vidro`, `racudo`).
2. **Separação de Escalas:**
   - **Desempenho em partida e Bola de Ouro/Prata:** nota numérica `0.0 a 10.0`.
   - **Avaliação de Habilidade Atual e Potencial (Olheiros/Base):** `1 a 5 estrelas` com margem de erro dinâmica que encolhe conforme o nível do setor de `Olheiros`.
3. **Camada Tática em Dois Níveis:**
   - **Funções por Posição:** Zagueiro (`rebatedor`, `construtor`), Lateral (`defensivo`, `alaOfensivo`), Meia (`volanteMarcador`, `boxToBox`, `armador`), Atacante (`pivo`, `falso9`, `atacanteProfundidade`).
   - **4 Controles Coletivos:** `postura` (`retranca` | `defensivo` | `equilibrado` | `ofensivo` | `tudoOuNada`), `estiloPasse` (`curto` | `misto` | `direto`), `linhaDefensiva` (`baixa` | `media` | `alta`), `intensidadeMarcacao` (`baixa` | `media` | `pressaoAlta`).
4. **Ciclos de Jogo:**
   - **Micro-loop (Rodada — 2 a 4 min):** preparação → escalação/tática → partida → feedback imediato (notas, moral, bilheteria, tabela).
   - **Meso-loop (Mensal / Janelas):** avaliação de elenco → mercado/olheiros → foco coletivo mensal (`condicionamento`, `bolaParada`, `entrosamento`, etc.) + desenvolvimento individual de até 3 jovens + balanço financeiro mensal.
   - **Macro-loop (Temporada / Carreira):** metas da diretoria, premiações, rankings, *newgens*, aposentadorias (32+ gerando novos técnicos), Hall da Fama, upgrades dos 4 pilares de infraestrutura (`estadio`, `base`, `dm`, `olheiros`) e convites de clubes/seleções.
5. **Versionamento Incremental:** Todo incremento concluído dentro de cada fase deve ser commitado em passos pequenos e semânticos utilizando a skill `commitador`.

---

## 2. Fases de Desenvolvimento

### Fase 0 — Fundação, Arquitetura e Schemas JSON

- **Objetivo:** Estruturar o monorepo TypeScript (`pnpm`), estabelecer os contratos de dados abertos em JSON validados por Zod e preparar o ambiente de build/testes para todas as fases seguintes.
- **Dependências:** Nenhuma.
- **Entregas Concretas:**
  1. Configuração do monorepo com workspaces `packages/engine`, `packages/world`, `apps/client` e pasta de pacotes abertos `data/`.
  2. Configuração de TypeScript (`strict: true`), ESLint/Prettier, Vitest e scripts raiz (`pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`).
  3. Schemas Zod e tipos exportados com chaves sem acento e IDs estáveis:
     - `packages/engine`: `MatchInput`, `MatchConfig`, `TeamSheet`, `PlayerMatchState`, `TacticalSetup`, `MatchEvent`, `MatchStats`, `MatchResult`.
     - `packages/world`: `Player`, `Club`, `Manager`, `CompetitionRule`, `CalendarSeason`, `TransferOffer`, `ScoutAssignment`, `SaveGame`.
  4. Validador de integridade de banco aberto (`validateDatabase`): garante referências válidas por ID, atributos em `1–100` e regra mínima de clube (**≥ 1 goleiro e ≥ 11 jogadores de linha**).
  5. Dataset inicial mínimo em `data/default/` (1 liga nacional de 20 clubes com elencos válidos + 1 copa nacional + estrutura `data/default/escudos/`).
- **Critérios de Aceite:**
  - `pnpm typecheck`, `pnpm lint` e `pnpm test` executam com código de saída `0`.
  - `packages/engine` não importa nada de `packages/world`, `apps/client`, `fs`, `console` ou timers.
  - Validador aprova `data/default/` e rejeita com erro claro clubes com `< 1` goleiro ou `< 11` jogadores de linha.
- **Subagentes e Skills Acionados:**
  - **Subagente principal:** `arquiteto-misterfc` (revisão por `qa-e-balanceamento`).
  - **Skills:** `modelagem-competicoes-json`, `qa-revisao-misterfc`, `commitador`.

---

### Fase 1 — Match Engine Pura v1 (Cadeia de Markov + Correção de Bugs Legados)

- **Objetivo:** Implementar a base pura e determinística do motor em dois níveis (Macro minuto a minuto + Micro Cadeia de Markov), eliminando todos os 8 bugs catalogados do protótipo legado e calibrando a distribuição estatística via Monte Carlo.
- **Dependências:** Fase 0 concluída.
- **Entregas Concretas:**
  1. PRNG determinístico injetável (`SeededRng` baseado em `Mulberry32`) sem uso de `Math.random()`.
  2. **Nível Macro (`simulateMatch`):**
     - Duração de 90 minutos + acréscimos (dado explosivo `0..6`) com loop inclusivo exato `for (let minute = 1; minute <= duration; minute++)` (elimina bug off-by-one).
     - Cálculo de público e fator mandante `1 + (attendance / 200_000)` aplicado **exclusivamente** fora de `neutralVenue` (elimina bug de bônus oculto em campo neutro e protege contra `stadiumCapacity === 0`).
     - Chance de lance clamped em `[0.05, 0.30]` e disputa de posse com guarda contra `totalControl === 0`.
  3. **Nível Micro (Cadeia de Markov de Lances):**
     - Estados: `posseIntermediaria`, `posseOfensiva`, `posseDefensiva`, `finalizacao` → terminais `gol`, `defesaGoleiro`, `finalizacaoFora`, `desarme` (limite `maxSteps = 15`).
     - **Correção crítica de pesos negativos:** todo peso dinâmico passa por `Math.max(0.01, rawWeight)` antes da roleta ponderada.
     - **Correção crítica de `defesaGoleiro`:** autor atribuído ao time **defensor**, contabilizado como finalização no gol para o atacante e transição explícita de posse (posse do defensor ou chance de rebote/escanteio).
  4. **Disputa de Pênaltis Calibrada:** desacoplada da taxa de gols da partida, com taxa base realista (`0.75–0.80`) modulada por finalização/batedor vs. `defesaPenaltis` do goleiro, 5 cobranças + alternadas.
  5. **Métricas e Saída Estruturada:** cálculo de `xG` por finalização, notas base de partida (`0.0–10.0`), linha do tempo completa de `MatchEvent` e estatísticas agregadas sem qualquer mutação dos objetos de entrada.
  6. Suíte de testes unitários anti-regressão dos 8 bugs + script de calibração Monte Carlo (10.000 partidas).
- **Critérios de Aceite:**
  - Mesma `seed` + mesmo `MatchInput` produz `MatchResult` byte a byte idêntico.
  - Zero ocorrências de pesos `≤ 0`, `NaN`, `Infinity` ou `ZeroDivisionError` em casos extremos (atributos `1` ou `100`, estádio `0`, `neutralVenue: true`).
  - Calibração Monte Carlo em 10.000 jogos equilibrados dentro das faixas-alvo: média de gols `2.2–2.9`/jogo, taxa de conversão em pênaltis `72%–82%`, mando de campo produzindo vantagem realista em jogos não neutros e simetria estatística (`~50/50`) em campo neutro.
- **Subagentes e Skills Acionados:**
  - **Subagente principal:** `engenheiro-match-engine` (portão de aceite por `qa-e-balanceamento`).
  - **Skills:** `match-engine-markov`, `calibracao-monte-carlo`, `qa-revisao-misterfc`, `commitador`.

---

### Fase 2 — Match Engine v2 (Jogadores Individuais, Tática 4 Controles, Fadiga e Fast Sim)

- **Objetivo:** Evoluir a Match Engine para simular 11 titulares + reservas com atributos individuais, funções por posição, 4 controles coletivos com interações Pedra-Papel-Tesoura, fadiga real, novos estados de Markov e modo *Fast Sim* para jogos de IA.
- **Dependências:** Fase 1 concluída e calibrada.
- **Entregas Concretas:**
  1. **Escalação e Improvisação:** cálculo da força efetiva dos 11 titulares considerando posição natural, secundária e lado preferido (improvisação de posição penaliza significativamente mais que improvisação de lado; posições centrais ignoram pé/lado).
  2. **Participação Individual na Cadeia de Markov:** seleção ponderada de jogadores por estado (armador/meias na `posseIntermediaria`, finalizador na `finalizacao`, zagueiros/volantes no `desarme`, goleiro na `defesaGoleiro`), gerando estatísticas individuais (gols, assistências, finalizações, desarmes, defesas, nota `0.0–10.0`).
  3. **Funções por Posição + 4 Controles Coletivos (Pedra-Papel-Tesoura Suave):**
     - `linhaDefensiva: alta` amplia roubadas ofensivas, mas multiplica chances de bola nas costas contra `atacanteProfundidade` velozes.
     - `intensidadeMarcacao: pressaoAlta` aumenta desarmes/faltas/cartões no 1º tempo, mas acentua a queda do **Fator Energia** após os 65' quando o elenco tem baixo `fisico`.
     - `estiloPasse` (`curto` | `misto` | `direto`) e `postura` (`retranca` .. `tudoOuNada`) ajustam retenção, velocidade de transição e exposição defensiva.
  4. **Expansão do Grafo de Markov e Fatores de Campo:** novos estados `contraAtaque` (pós-desarme), `falta` / `bolaParada`, `escanteio`, cartões (amarelo/vermelho com impacto numérico real em campo), lesões em jogo (moduladas pelo traço `vidro`), traços de personalidade (`decisivo` em mata-mata, `lider` estabilizando moral, `inconsistente`, `racudo` reduzindo fadiga) e condição do gramado em 4 níveis (`excelente`, `muitoBom`, `ruim`, `pessimo`).
  5. **Motor Interativo Step-by-Step + Modo *Fast Sim*:** API para pausar/aplicar substituições e mudanças táticas em qualquer minuto (jogos humanos) e caminho otimizado *Fast Sim* sem alocação de trilhas visuais (jogos da IA).
- **Critérios de Aceite:**
  - Simulação de **500 partidas em modo *Fast Sim*** executa em `< 500ms` (meta de milissegundos por rodada mundial).
  - Testes comparativos Monte Carlo comprovam o Pedra-Papel-Tesoura tático (ex.: `linhaDefensiva: alta` sofre mais gols em contra-ataque contra atacantes de profundidade velozes; `pressaoAlta` eleva perda de energia pós-65' e aumenta cartões).
  - Substituições e expulsões no minuto `N` alteram imediatamente a composição efetiva nos minutos `N+1..duracao`.
- **Subagentes e Skills Acionados:**
  - **Subagente principal:** `engenheiro-match-engine` (portão de aceite por `qa-e-balanceamento`).
  - **Skills:** `match-engine-markov`, `calibracao-monte-carlo`, `qa-revisao-misterfc`, `commitador`.

---

### Fase 3 — Motor de Mundo, Competições, Calendário e Memória Histórica

- **Objetivo:** Construir o simulador de temporadas completas em `packages/world`, suportando múltiplas competições configuráveis por JSON, acesso/rebaixamento, rankings, premiações e persistência escalável para saves de 30+ temporadas.
- **Dependências:** Fase 2 concluída.
- **Entregas Concretas:**
  1. **Motor de Competições Configurável via JSON:**
     - **Ligas Nacionais multi-divisão:** pontos corridos, critérios de desempate configuráveis, sinalização de zonas na tabela (`continentalPrincipal`, `preContinental`, `continentalSecundaria`, `conference`, `rebaixamento`, `playoff`), rebaixamento direto (mínimo 1 por liga), playoff interligas (1 ou 2 jogos) e mata-mata de acesso (4 times para 1 ou 2 vagas).
     - **Copas Nacionais & Supercopa:** mata-mata configurável (suportando jogo único com vantagem de empate do visitante na 1ª fase, pênaltis na 2ª fase e ida/volta nas demais; Supercopa a partir da 2ª temporada).
     - **Estaduais (≥ 6 clubes) e Regionais:** ativação dinâmica por estado e fórmulas configuráveis.
     - **Continentais, Recopa e Mundial:** preliminares + fase de grupos (ex.: 8 grupos de 4) + mata-mata ida/volta + final única + vaga automática do campeão + transferência de eliminados para a liga secundária.
     - **Amistosos e Torneios Amistosos:** agendamento em datas livres e pré-temporada.
  2. **Calendário Unificado & Core Loop de Avanço:** progressão de datas/rodadas com resolução automática de jogos de IA via *Fast Sim*, controle de indisponibilidade (suspensos por cartões, contundidos, sem contrato).
  3. **Rankings e Premiações:**
     - **Ranking de Técnicos** (pontos por partida `1–5` + tabela oficial de bônus por colocação; desempate por títulos).
     - **Ranking de Equipes** (Pontos Corridos acumulados `3V/1E` + Ranking de Títulos).
     - **Bola de Prata e Bola de Ouro** (mínimo de jogos por formato, apenas na posição natural) + artilharia + evolução de status (`estrela`, `topMundial`).
  4. **Memória Histórica & Compressão de Saves:**
     - **Hall da Fama do Clube** (mais jogos, gols, títulos), histórico de confrontos diretos, sala de troféus e mural de técnicos.
     - **Compressão automática após 5 temporadas:** descarta estatísticas granulares de ligas secundárias mantendo históricos de campeões, artilheiros e carreira dos atletas.
- **Critérios de Aceite:**
  - Simulação headless de **30 temporadas consecutivas** conclui sem vazamento de memória, erros de calendário ou clubes duplicados/perdidos entre divisões.
  - Tamanho do JSON de save estabiliza após a 5ª temporada graças à compressão automática.
  - Regras de classificação continental, transferência de eliminados, rebaixamento direto e playoffs validadas por testes unitários determinísticos.
- **Subagentes e Skills Acionados:**
  - **Subagente principal:** `engenheiro-mundo-e-gestao` (revisão por `qa-e-balanceamento`).
  - **Skills:** `modelagem-competicoes-json`, `qa-revisao-misterfc`, `commitador`.

---

### Fase 4 — Gestão de Clube, Mercado Enxuto, Finanças, Base e Evolução

- **Objetivo:** Implementar o Meso-loop e o Macro-loop completos de gestão esportiva e financeira: finanças transparentes, negociações rápidas (máx. 2 rodadas), olheiros com incerteza em estrelas, treino mensal, base/*newgens*, envelhecimento e upgrades de infraestrutura.
- **Dependências:** Fase 3 concluída.
- **Entregas Concretas:**
  1. **Finanças Transparentes:**
     - Receitas: bilheteria por jogo (ajustada por reputação/fase/preço; 100% mandante em ligas e 50/50 em copas/campo neutro), patrocínio anual por divisão, premiações de competições, amistosos e vendas de atletas.
     - Despesas: folha salarial mensal, manutenção de infraestrutura e multas rescisórias proporcionais.
     - Metas da diretoria e avaliação de confiança/demissão + convites de clubes maiores.
  2. **Mercado e Negociações Enxutas (Máximo 2 Rodadas de Contraproposta):**
     - Modalidades: compra direta, **pré-contrato gratuito** (últimos 6 meses de contrato), **empréstimo com opção de compra**, **% de venda futura** e pagamento de **multa rescisória**.
     - IA vendedora avaliando idade, potencial, tempo de contrato e carência da posição no elenco (anti-exploit).
     - Gestão de contratos (`6 meses`, `1 ano`, `2 anos`), alertas de vencimento (≤ 6 meses / ≤ 3 semanas / expirado) e impacto na moral.
  3. **Sistema de Olheiros e Potencial Oculto:**
     - Alocação de olheiros por região com relatórios curtos.
     - Cálculo da avaliação exibida (**1 a 5 estrelas**) com margem de erro inversamente proporcional ao nível de infraestrutura `olheiros`.
  4. **Meso-loop Mensal, Evolução Etária, Base e 4 Estruturas:**
     - Foco coletivo mensal (ex.: `condicionamento`, `bolaParada`, `entrosamento`) + desenvolvimento individual de até **3 jovens**.
     - Curva etária: evolução acelerada até sub-21/maturação pós-20, platô próximo ao potencial oculto e declínio progressivo a partir dos **32 anos**; aposentadorias gerando novos técnicos no mundo vivo.
     - Academia de Base (até 18 juniores, peneira anual com *newgens* e promoção ao profissional até os 21 anos).
     - Upgrades por níveis dos 4 pilares: **Estádio** (capacidade + qualidade do gramado), **Base** (qualidade de *newgens* + taxa sub-21), **DM** (menos lesões + recuperação rápida), **Olheiros** (mais regiões + menor erro nas estrelas).
- **Critérios de Aceite:**
  - Simulação de 10 temporadas com clubes da IA mantendo economia estável (sem hiperinflação nem falência generalizada).
  - Toda negociação encerra em no máximo **2 rodadas** de contraproposta; pré-contratos só são liberados nos últimos 6 meses de vínculo.
  - Testes garantem que nível maior de `olheiros` reduz comprovadamente o erro médio entre estrelas exibidas e potencial real, e que `dm` reduz duração média de lesões.
- **Subagentes e Skills Acionados:**
  - **Subagente principal:** `engenheiro-mundo-e-gestao` (revisão por `qa-e-balanceamento`).
  - **Skills:** `sistemas-gestao-economia`, `qa-revisao-misterfc`, `commitador`.

---

### Fase 5 — Interface Multiplataforma (As 6 Telas — Regra dos 2 Cliques) e Visualização 2D

- **Objetivo:** Construir a interface responsiva PC + Mobile respeitando estritamente as 6 telas fixas da Regra dos 2 Cliques e implementar o renderizador 2D ("bolinhas") completamente desacoplado da Match Engine.
- **Dependências:** Fases 2, 3 e 4 concluídas (com contratos estáveis de `packages/engine` e `packages/world`).
- **Entregas Concretas:**
  1. **Shell de Navegação Fixa (6 Telas — Regra dos 2 Cliques):**
     - `1. Painel (Hub)`: card do próximo adversário (força + esquema), caixa atual, até 4 alertas críticos acionáveis (propostas, lesões, contratos, metas) e botão **Jogar / Avançar**.
     - `2. Elenco & Tática`: lista filtrável à esquerda (nota, energia, moral, função, estrelas) + campinho interativo à direita com **drag-and-drop** de titulares/reservas, seletor de função por posição e os **4 Controles Coletivos** (com destaque visual para improvisação e indisponibilidade).
     - `3. Dia de Jogo (Match Day)`: visualização 2D ("bolinhas") ou modo placar/narração, barra de velocidade (`1x` a `5x`), pausa rápida (`Espaço`/`Enter`), estatísticas ao vivo (posse, finalizações, `xG`, energia) e **painel de 3 cliques** para substituições e postura tática em tempo real.
     - `4. Mercado & Olheiros`: busca com filtros diretos (posição, idade, valor, fim de contrato), fluxo de negociação em no máximo 2 rodadas e aba de olheiros por região.
     - `5. Clube & Base`: resumo financeiro mensal, metas da diretoria, painel de upgrade das 4 estruturas (**Estádio, Base, DM, Olheiros**) e promoção/desenvolvimento da base.
     - `6. Mundo & Histórico`: tabelas com código de cores de classificação, chaves de mata-mata, artilheiros, rankings, **Hall da Fama do Clube**, histórico de confrontos diretos e mural de técnicos.
  2. **Visualização 2D Desacoplada (HTML5 Canvas 2D):**
     - Consome exclusivamente o stream de `MatchEvent` emitido por `packages/engine` (zero cálculo de probabilidade no componente visual).
     - Suporta modos *Key Highlights* (interpolando apenas lances-chave) e *Jogo Completo*, mantendo 60fps tanto em desktop quanto em mobile.
  3. **Ergonomia PC + Mobile:** layout adaptativo (sidebar fixa no PC / bottom bar fixa no Mobile) + atalhos de teclado no PC (incluindo velocidades `1–5` / `F1–F5`, pausa `Espaço`/`Enter` e salvar rápido).
- **Critérios de Aceite:**
  - Todas as ações essenciais do Micro-loop e Meso-loop são alcançáveis em **≤ 2 cliques** a partir da navegação fixa; substituições no Dia de Jogo em **≤ 3 cliques**.
  - Componente 2D funciona de forma determinística reproduzindo qualquer JSON de `MatchResult` gravado (replay independente da engine).
  - Testes E2E/componentes validam responsividade em viewports Desktop (`1280×720`) e Mobile (`390×844`) sem sobreposição ou scroll horizontal quebrado.
- **Subagentes e Skills Acionados:**
  - **Subagente principal:** `engenheiro-ui-e-2d` (revisão por `qa-e-balanceamento`).
  - **Skills:** `ui-matchday-2d`, `qa-revisao-misterfc`, `commitador`.

---

### Fase 6 — Editor Nativo, Seleções e Release Multiplataforma

- **Objetivo:** Completar os diferenciais de longevidade e comunidade (Editor Nativo e ciclo completo de Seleções) e entregar os pacotes instaláveis para PC e Mobile dentro das metas de performance.
- **Dependências:** Fase 5 concluída.
- **Entregas Concretas:**
  1. **Editor Nativo Integrado:**
     - Criação e edição visual de clubes, jogadores, competições e regras diretamente nos arquivos JSON abertos em `data/`.
     - Validação em tempo real (clubes com `< 1` goleiro ou `< 11` jogadores de linha destacados em vermelho) e importação de pastas de escudos `.png`.
  2. **Ciclo de Seleções (Convocação Dinâmica Automática):**
     - As seleções são montadas **automaticamente** com os melhores jogadores de cada país presentes no banco global (`player.nationality`), sem necessidade de cadastrar elencos separados como nos clubes.
     - Eliminatórias continentais (1 ano antes da Copa), **Copa do Mundo** (a cada 4 anos, formato de **48 seleções**), Copas Continentais (Copa América, Eurocopa, Copa Ouro, Ásia, África — a cada 2 anos) e **Liga das Nações** (divisões com acesso/descenso).
     - Convites de seleções baseados no ranking do técnico, opção de convocação manual (escolhendo jogadores elegíveis do país) ou restauração automática, e Ranking Mundial/Continental de Seleções.
  3. **Empacotamento Multiplataforma & QA Final:**
     - Build Desktop via **Tauri** (leitura/escrita de pacotes JSON e escudos externos fora do executável) e build Mobile via **Capacitor** (Android/iOS).
     - Auditoria final de performance e ritmo: validar temporada completa em 1h30–3h, ausência de loadings perceptíveis e fluidez após 30+ temporadas salvas.
- **Critérios de Aceite:**
  - Pacote criado no Editor Nativo carrega como novo jogo sem intervenção manual em código e passa por `validateDatabase`.
  - Ciclo de seleções (Liga das Nações, Copas Continentais, Eliminatórias e Copa do Mundo de 48 seleções) opera dinamicamente com os melhores atletas de cada país, sem exigir cadastro separado de elencos.
  - Builds de produção geram artefatos válidos para PC (Tauri) e Mobile (Capacitor) com suíte completa de testes verdes.
- **Subagentes e Skills Acionados:**
  - **Subagentes:** `engenheiro-ui-e-2d` (Editor, UI de Seleções, Tauri/Capacitor) + `engenheiro-mundo-e-gestao` (Seleções) + `qa-e-balanceamento` (QA final e benchmarks).
  - **Skills:** `modelagem-competicoes-json`, `ui-matchday-2d`, `qa-revisao-misterfc`, `commitador`.

---

## 3. Mapa Rápido de Governança (`.agents/`)

| Tipo | Arquivo | Uso Principal |
| :--- | :--- | :--- |
| **Rule** | `.agents/rules/arquitetura-e-desacoplamento.md` | Fronteiras entre pacotes, pureza da engine e PC/Mobile. |
| **Rule** | `.agents/rules/padroes-codigo-e-nomenclatura.md` | Tipagem estrita, chaves sem acento, IDs estáveis, zero placeholders. |
| **Rule** | `.agents/rules/regras-match-engine-markov.md` | Invariantes de Markov, anti-regressão dos 8 bugs e *Fast Sim*. |
| **Rule** | `.agents/rules/ux-regra-dois-cliques.md` | 6 telas fixas, Regra dos 2 Cliques, 2D desacoplado e escalas. |
| **Rule** | `.agents/rules/dados-abertos-e-performance.md` | JSON aberto, validação de clubes, escudos PNG e saves 30+ temporadas. |
| **Skill** | `.agents/skills/match-engine-markov/SKILL.md` | Fases 1 e 2 — implementação da engine Macro + Markov. |
| **Skill** | `.agents/skills/calibracao-monte-carlo/SKILL.md` | Fases 1 e 2 — calibração estatística e benchmark *Fast Sim*. |
| **Skill** | `.agents/skills/modelagem-competicoes-json/SKILL.md` | Fases 0, 3 e 6 — schemas Zod/JSON, competições e modding. |
| **Skill** | `.agents/skills/sistemas-gestao-economia/SKILL.md` | Fase 4 — finanças, mercado, olheiros, base, treino e estruturas. |
| **Skill** | `.agents/skills/ui-matchday-2d/SKILL.md` | Fases 5 e 6 — 6 telas, drag-and-drop e Canvas 2D "bolinhas". |
| **Skill** | `.agents/skills/qa-revisao-misterfc/SKILL.md` | Todas as fases — revisão de critérios de aceite e regressão. |
| **Skill** | `.agents/skills/commitador/SKILL.md` | Todas as fases — commits pequenos, incrementais e semânticos. |
| **Subagent** | `.agents/subagents/arquiteto-misterfc.md` | Fase 0 e decisões estruturais de contratos/monorepo. |
| **Subagent** | `.agents/subagents/engenheiro-match-engine.md` | Fases 1 e 2 (`packages/engine`). |
| **Subagent** | `.agents/subagents/engenheiro-mundo-e-gestao.md` | Fases 3, 4 e Seleções na Fase 6 (`packages/world`). |
| **Subagent** | `.agents/subagents/engenheiro-ui-e-2d.md` | Fase 5 e Editor/Hotseat/Builds na Fase 6 (`apps/client`). |
| **Subagent** | `.agents/subagents/qa-e-balanceamento.md` | Revisão transversal, testes, Monte Carlo e benchmarks. |

---

## 4. Ideias Futuras

Itens adiados deliberadamente para evolução posterior, fora do escopo imediato da Fase 6:

1. **Modo Multitreinador Local (Hotseat — até 4 Humanos):**
   - Alternância fluida de turno na preparação de rodada, negociações entre técnicos humanos e exibição simultânea ou sequencial dos jogos da rodada.
   - Adiado para manter o foco atual em Editor Nativo, Seleções e empacotamento multiplataforma; o schema `humanManagerIds` (1–4) já permanece preparado em `SaveGame`.
