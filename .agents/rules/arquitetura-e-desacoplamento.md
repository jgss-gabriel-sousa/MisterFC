---
description: Fronteiras arquiteturais do monorepo MisterFC, pureza da engine e desacoplamento entre simulação, mundo e UI multiplataforma.
---

# Arquitetura e Desacoplamento — MisterFC

## Fronteiras do Monorepo (`pnpm` workspaces)
- **`packages/engine`**: Match Engine 100% pura. **Proibido** importar módulos de `packages/world`, `apps/client`, `react`, APIs de DOM/Canvas, `node:fs`, `console.log`, `setTimeout` ou `Math.random()`.
- **`packages/world`**: Regras de competições, calendário, gestão, mercado, finanças, olheiros, base, infraestrutura e compressão de saves. Pode importar apenas `packages/engine` e utilitários puros (ex.: `zod`). **Proibido** importar componentes de `apps/client` ou APIs de UI.
  - **Livro-Razão Único (Fase 9):** apenas a função `postFinanceTransaction` em `packages/world/src/management/ledger.ts` pode alterar `club.finances.balance`. Nenhuma mutação direta (`=`, `+=`, `-=`, `++`, `--`) de `finances.balance` é permitida fora do módulo do razão.
- **`apps/client`**: Cliente React + Tailwind + HTML5 Canvas 2D empacotado com Tauri (PC) e Capacitor (Mobile). Toda regra de simulação, cálculo econômico ou desempate de tabela pertence aos pacotes de domínio, nunca aos componentes React.
- **`data/`**: Banco de dados aberto em JSON + escudos `.png` fora do executável. O acesso a arquivos no disco passa por uma camada adaptadora (`StorageAdapter`) em `apps/client` para funcionar igualmente em Tauri (PC) e Capacitor (Mobile).

## Pureza e Determinismo
- Toda função de simulação (`simulateMatch`, simulação de rodada, sorteio de *newgens*, negociação de IA) deve receber um **`SeededRng`** explícito e nunca depender de estado global mutável.
- Funções da engine **não podem mutar** seus argumentos de entrada (`MatchInput`, `TeamSheet`, `TacticalSetup`); devem retornar novos objetos estruturados (`MatchResult`, deltas de estado).
- A visualização 2D ("bolinhas") e a narração textual são **consumidores passivos** de `MatchEvent[]`. Nenhuma probabilidade de jogo pode ser calculada na camada de renderização.

## Escopo de Evolução
- Respeite a sequência de fases de `docs/ROADMAP.md`.
- Commite cada incremento concluído usando a skill `commitador` (commits pequenos, atômicos e semânticos).
