---
name: match-engine-markov
description: >-
  Guia passo a passo para projetar, implementar, corrigir e estender a Match Engine
  em dois níveis do MisterFC (Macro minuto a minuto + Micro Cadeia de Markov) em
  packages/engine. Ative esta skill ao criar ou alterar simulação de partidas,
  transições de Markov, táticas (funções + 4 controles coletivos), fadiga, xG,
  disputa de pênaltis ou modo Fast Sim.
---

# Match Engine (Cadeia de Markov em Dois Níveis)

Use este procedimento ao trabalhar em `packages/engine/` nas Fases 1 e 2 do `docs/ROADMAP.md`.

## Passo a Passo de Implementação

### 1. Definir Contratos Puros e PRNG Determinístico
1. Implemente `SeededRng` (ex.: algoritmo `Mulberry32`) em `packages/engine/src/rng.ts` expondo `next(): number` em `[0, 1)`, `nextInt(min, max)` e `pickWeighted<T>(items, rng)`.
2. Modele `MatchInput`, `MatchConfig`, `TeamSheet`, `TacticalSetup`, `MatchEvent`, `MatchStats` e `MatchResult` com schemas Zod em `packages/engine/src/schemas.ts`.
3. Nunca mute o objeto `MatchInput`: clone o estado transitório (`MatchRuntimeState`: placar, posse, energia por atleta, cartões, substituições) no início de `simulateMatch`.

### 2. Implementar o Nível Macro (Loop Minuto a Minuto)
1. **Duração e acréscimos**: some rolagens `rng.nextInt(0, 6)` enquanto o resultado for `6` (iniciando em `1`) e sorteie `duration = rng.nextInt(90, 90 + addedTime)`. Execute o loop inclusivo `for (let minute = 1; minute <= duration; minute++)`.
2. **Fator mandante**: calcule `homeFactor = config.neutralVenue ? 1 : 1 + (attendance / 200_000)`. Aplique `homeFactor` apenas quando o atacante for o mandante e `config.neutralVenue === false`.
3. **Derivação de força setorial (Fase 2)**: agregue os 11 titulares ativos aplicando penalidade de improvisação de posição (forte) vs. lado preferido (leve), multiplicador de `energia`, `moral`, condição do gramado e impacto de expulsões.
4. **Decisão do minuto**:
   - `attackPower = 1.5 * attack + midfield` (`* homeFactor` se mandante fora de campo neutro).
   - `defensePower = 1.5 * defense + midfield`.
   - `playChance = clamp((attackPower - defensePower + 100) / 500, 0.05, 0.30)`.
   - Contabilize o minuto de posse para quem detém a bola.
   - Se `rng.next() < playChance`, invoque `simulatePlay(...)`; caso contrário, execute disputa de posse com guarda contra `totalControl === 0`.

### 3. Implementar o Nível Micro (Cadeia de Markov Blindada)
1. Estados base:
   - Não-terminais: `posseIntermediaria` (inicial), `posseOfensiva`, `posseDefensiva`, `finalizacao` (e na Fase 2: `contraAtaque`, `bolaParada`, `escanteio`).
   - Terminais: `gol`, `defesaGoleiro`, `finalizacaoFora`, `desarme` (e na Fase 2: `falta`).
2. **Blindagem de pesos**: toda transição dinâmica deve aplicar piso mínimo positivo antes da roleta:
   ```ts
   const MIN_TRANSITION_WEIGHT = 0.01;

   export function resolveTransitions(
     state: MarkovState,
     ctx: PlayContext,
   ): Array<{ to: MarkovState; weight: number }> {
     const raw = transitionTable[state](ctx);
     return raw.map(({ to, weight }) => ({
       to,
       weight: Math.max(MIN_TRANSITION_WEIGHT, weight),
     }));
   }
   ```
3. **Resolução obrigatória de desfechos**:
   - `gol`: `+1` gol e `+1` finalização no gol para o atacante; posse passa ao defensor.
   - `defesaGoleiro`: `authorTeamId = defender.id` e `authorPlayerId = defenderGoalkeeper.id`; `+1` finalização no gol para o atacante; `+1` defesa para o goleiro; posse muda para o defensor (ou transita para `escanteio`/rebote na Fase 2).
   - `finalizacaoFora`: `+1` finalização para o atacante; posse passa ao defensor.
   - `desarme`: `authorTeamId = defender.id`; posse passa ao defensor (com chance de `contraAtaque` na Fase 2).
   - Limite de `MAX_MARKOV_STEPS = 15`: ao exceder, encerra em `desarme` sem emitir loop infinito.

### 4. Mapear Táticas, Fadiga, xG e Pênaltis
1. Traduza os **4 Controles Coletivos** + **Funções por Posição** em deltas de `PlayContext` com trade-offs simétricos (ex.: `linhaDefensiva: 'alta'` aumenta `pressaoAdversaria`, mas adiciona peso de `contraAtaque` quando o adversário tem `atacanteProfundidade` com `velocidade` alta).
2. Aplique dreno de `energia` por minuto modulado por `intensidadeMarcacao` (`pressaoAlta` acelera queda após o minuto 65 em atletas com baixo `fisico`; traço `racudo` reduz o dreno).
3. Calcule `xG` diretamente da probabilidade real de `gol` no estado `finalizacao` (evitando divergência entre xG exibido e gols esperados).
4. **Disputa de pênaltis**: use base `0.77` ajustada por `(taker.finalizacao - gk.defesaPenaltis) / 400`, clamped em `[0.55, 0.92]`, com 5 cobranças iniciais + alternadas.
5. Forneça flag `mode: 'full' | 'fast'` onde `'fast'` pula metadados de interpolação 2D mantendo a mesma distribuição probabilística.

## Checklist de Validação
- [ ] `pnpm --filter @misterfc/engine typecheck` e `pnpm --filter @misterfc/engine test` passam sem erros.
- [ ] Teste determinístico confirma que a mesma `seed` gera exatamente o mesmo `MatchResult`.
- [ ] Testes cobrem explicitamente os 8 bugs legados (incluindo `defesaGoleiro`, pesos positivos, `neutralVenue: true`, minuto 90 incluso, estádio `0`, atributos extremos `1` e `100`).
- [ ] Nenhuma importação de `packages/world`, `apps/client`, `fs`, `console` ou `Math.random()`.
- [ ] Após concluir ajustes de fórmula, execute a skill `calibracao-monte-carlo`.
