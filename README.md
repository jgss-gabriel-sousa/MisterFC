# MisterFC

Simulador de gestão de futebol multiplataforma (**PC e Mobile**) que une a velocidade, leveza e acessibilidade do *Brasfoot* à profundidade tática, ao garimpo de talentos e à narrativa emergente do *Football Manager*.

---

## Pilares do Projeto

1. **Zero Burocracia:** Nenhuma tela existe por protocolo; toda ação afeta o rendimento em campo ou o futuro do clube, respeitando a **Regra dos 2 Cliques** em **6 telas principais**.
2. **Complexidade sob Demanda:** Jogável em minutos escolhendo apenas formação e titulares, mas recompensando ajustes táticos (funções + 4 controles coletivos), finanças, olheiros e base no longo prazo.
3. **Mundo Vivo e Editável:** Banco de dados 100% aberto em **JSON** fora do executável, Editor Nativo integrado, modo Hotseat (até 4 treinadores locais), Hall da Fama e compressão automática de saves após 5 temporadas para manter fluidez em carreiras de 30+ anos.

---

## Arquitetura do Monorepo (TypeScript)

```text
MisterFC/
├── docs/
│   └── ROADMAP.md              # Roteiro consolidado (Fases 0 a 6)
├── .agents/
│   ├── rules/                  # 5 regras permanentes do workspace
│   ├── skills/                 # 7 skills especializadas (SKILL.md)
│   └── subagents/              # 5 papéis especializados por domínio
├── packages/
│   ├── engine/                 # Match Engine pura (Macro + Cadeia de Markov, RNG por seed, Fast Sim)
│   └── world/                  # Competições JSON, calendário, mercado, finanças, olheiros, base e histórico
├── apps/
│   └── client/                 # React + Vite + Canvas 2D ("bolinhas") + Tauri (PC) + Capacitor (Mobile)
└── data/                       # Pacotes abertos de ligas, clubes, elencos e escudos (.png)
```

> **Nota sobre referências locais:** Materiais de estudo e o protótipo legado ficam em `referencias/`, pasta ignorada pelo `.gitignore` e isolada do código de produção.

---

## Como Rodar

### Pré-requisitos
- **Node.js** `>= 22`
- **pnpm** `>= 10` (caso não esteja instalado: `npm install -g pnpm@10`)

### Instalação e Build
```bash
pnpm install
pnpm build
```

### Executar o Cliente (Modo Desenvolvimento)
```bash
pnpm --filter @misterfc/client dev
```
O servidor Vite será iniciado localmente (padrão `http://localhost:5173`).

### Testes, Calibração e Validação
```bash
# Suíte completa de testes (@misterfc/engine, @misterfc/world incl. 30 temporadas headless, @misterfc/client)
pnpm test

# Calibração Monte Carlo (10.000 jogos, RPS tático e benchmark Fast Sim)
pnpm --filter @misterfc/engine test:calibration

# Validar os arquivos JSON abertos em data/default/
pnpm validate:data

# Verificação de tipos e lint em todo o monorepo
pnpm typecheck
pnpm lint
```

---

## Motor de Partidas (Match Engine)

O núcleo de simulação de partidas opera em **dois níveis desacoplados de I/O**:
- **Nível Macro (minuto a minuto):** controla duração/acréscimos, fator mandante, posse de bola, fadiga (queda pós-65') e probabilidade de ocorrência de lances.
- **Nível Micro (Cadeia de Markov dinâmica):** resolve cada lance desde `posseIntermediaria` até desfechos terminais (`gol`, `defesaGoleiro`, `finalizacaoFora`, `desarme`, `falta`), modulados por atributos individuais (`1–100`), funções por posição, 4 controles coletivos e traços de personalidade.
- **Visualização 2D desacoplada:** a camada Canvas 2D ("bolinhas") apenas interpola o stream `MatchEvent[]` gerado pela engine; jogos da IA executam em modo *Fast Sim* (centenas de partidas em milissegundos).

---

## Roteiro de Desenvolvimento

O plano completo com entregas, dependências e critérios de aceite está em [docs/ROADMAP.md](./docs/ROADMAP.md):

| Fase | Foco Principal | Status |
| :--- | :--- | :--- |
| **Fase 0** | Fundação do monorepo TypeScript (`pnpm`), schemas Zod/JSON abertos e validador de banco | Concluída |
| **Fase 1** | Match Engine pura v1 (Cadeia de Markov, correção dos 8 bugs legados, pênaltis, `xG` e calibração Monte Carlo) | Concluída |
| **Fase 2** | Match Engine v2 (11 titulares, funções + 4 controles táticos, fadiga pós-65', eventos expandidos e *Fast Sim*) | Concluída |
| **Fase 3** | Motor de mundo, competições JSON, calendário, acesso/rebaixamento, rankings, Hall da Fama e compressão de saves | Concluída |
| **Fase 4** | Gestão de clube: finanças transparentes, mercado em ≤ 2 rodadas, olheiros (1–5 estrelas), treino mensal, base e 4 estruturas | Pendente |
| **Fase 5** | UI multiplataforma (6 telas da Regra dos 2 Cliques), campinho drag-and-drop e visualização 2D ("bolinhas") | Pendente |
| **Fase 6** | Editor Nativo, Hotseat (até 4 humanos), ciclo de Seleções (Copa de 48) e empacotamento PC (Tauri) + Mobile (Capacitor) | Pendente |

---

## Arquitetura de Agentes (`.agents/`)

O desenvolvimento é guiado pela governança configurada em `.agents/`:
- **Rules (`.agents/rules/`):** `arquitetura-e-desacoplamento`, `padroes-codigo-e-nomenclatura`, `regras-match-engine-markov`, `ux-regra-dois-cliques`, `dados-abertos-e-performance`.
- **Skills (`.agents/skills/`):** `match-engine-markov`, `calibracao-monte-carlo`, `modelagem-competicoes-json`, `sistemas-gestao-economia`, `ui-matchday-2d`, `qa-revisao-misterfc`, `commitador`.
- **Subagentes (`.agents/subagents/`):** `arquiteto-misterfc`, `engenheiro-match-engine`, `engenheiro-mundo-e-gestao`, `engenheiro-ui-e-2d`, `qa-e-balanceamento`.

### Convenção de Commits
Todo incremento segue a skill `commitador` (`.agents/skills/commitador/SKILL.md`), utilizando commits pequenos, atômicos e títulos curtos semânticos no formato `<tipo>(<escopo>): <título curto>`.
