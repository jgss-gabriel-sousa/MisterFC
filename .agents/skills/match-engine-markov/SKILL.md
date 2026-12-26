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

### 2. Implementar o Nível Macro (Loop Minuto a Minuto com Memória de Zona)
1. **Duração e acréscimos**: some rolagens `rng.nextInt(0, 6)` enquanto o resultado for `6` (iniciando em `1`) e sorteie `duration = rng.nextInt(90, 90 + addedTime)`. Execute o loop inclusivo `for (let minute = 1; minute <= duration; minute++)`.
2. **Fator mandante simétrico**: calcule `homeBonusPoints` (`0` quando `neutralVenue === true`; até `HOME_BONUS_MAX_POINTS = 8` conforme público fora de campo neutro) e `homeFactor` (`1` em neutro). Nunca aplique bônus quando `config.neutralVenue === true`.
3. **Estado espacial persistido**: mantenha `kickoffSide`, `possessionSide`, `currentZone` (`posseDefensiva` | `posseIntermediaria` | `posseOfensiva` | `bolaParada`) e `afterDefensiveTackle`.
   - No minuto `46`: inverta `possessionSide` em relação a `kickoffSide`, reinicie `currentZone = 'posseIntermediaria'`, zere `afterDefensiveTackle` e emita `inicioSegundoTempo` em `mode: 'full'`.
   - Em troca de posse **sem lance**, aplique `mirrorZone(currentZone)` e zere `afterDefensiveTackle`.
4. **Derivação de força setorial**: agregue os 11 titulares ativos aplicando penalidade de improvisação de posição (forte) vs. lado preferido (leve), multiplicador de `energia`, `moral`, condição do gramado e impacto de expulsões.
5. **Decisão do minuto (diferenciais normalizados)**:
   - Calcule `deltaAtk`, `deltaCtrl`, `deltaFin` e `qualidadeMedia` em `[-1, +1]`.
   - `playChance = clamp(BASE_PLAY_CHANCE + 0.20 * deltaAtk + 0.04 * qualidadeMedia + tact.playChanceOffsetDelta / 500, MIN_PLAY_CHANCE, MAX_PLAY_CHANCE)`.
   - Contabilize o minuto de posse para quem detém a bola.
   - Se `rng.next() < playChance`, invoque `simulatePlay(...)` (em `mode: 'full'`) ou `simulatePlayFast(...)` zero-allocation (em `mode: 'fast'`) partindo de `currentZone`; caso contrário, execute disputa de posse com `probManter = clamp(0.5 + 0.25 * deltaCtrl + (tact.controlDisputeMultiplier - 1) * 0.35, 0.25, 0.75)` e `mirrorZone` se inverter.

### 3. Implementar o Nível Micro (Cadeia de Markov v3 em Ciclo Fechado)
1. Estados:
   - Zonas de campo persistidas: `posseDefensiva`, `posseIntermediaria`, `posseOfensiva`, `bolaParada`.
   - Estados intermediários/de finalização: `contraAtaque`, `escanteio`, `penalti`, `finalizacao`.
   - Estados de reinício/pós-desfecho: `gol` (`saida_centro` → `posseIntermediaria`, inverte posse), `finalizacaoFora` (`tiro_de_meta` → `posseDefensiva`, inverte posse) e `defesaGoleiro` (`encaixe` 60% → `posseDefensiva` inverte posse, `escanteio` 25% → `bolaParada` mantém posse, `rebote` 15% → volta para `finalizacao` no mesmo minuto).
   - Terminais por lance: `gol`, `defesaGoleiro`, `finalizacaoFora`, `desarme`, `falta`.
2. **Transições normalizadas (soma = `1.0`)**: toda aresta retorna `{ to, event, flipPossession, weight }` com clamps bilaterais `[min, max]` estritamente positivos e estado residual (`manutencao`/`corte`/`finalizacaoFora` = `1 - soma`). Sanitize `PlayContext` contra `NaN`/`Infinity`.
   - Desarme progressivo por zona: baixo em `posseDefensiva` (~6%, entrega `posseOfensiva`), médio em `posseIntermediaria` (~14%) e alto em `posseOfensiva` (~24%, ativa `afterDefensiveTackle`).
   - 3ª saída em `bolaParada`/`escanteio`: `sobra` (~20% → `posseOfensiva`).
   - Estado `penalti` acessível de `posseOfensiva` (peso base `0.0045` com piso `MIN_PENALTY_WEIGHT = 0.001`), resolvido por `finalizacao` vs. `defesaPenaltis` (~76% gol, ~16% defesa, ~8% fora).
3. **Sub-eventos estruturados e caminho *fast***:
   - Em `mode: 'full'`, emita sub-eventos estruturados (`penalti`, `rebote`, `encaixe`, `sobra`, `inicioSegundoTempo`, etc.) sem texto hardcoded na engine.
   - Em `mode: 'fast'`, use `simulatePlayFast` com struct mutável reutilizável (zero alocações por lance) e cache de seleção `TeamSelectionCache` (`Float64Array`), preservando a mesma distribuição probabilística.
   - Limite de `MAX_MARKOV_STEPS = 15`: ao exceder, encerra em `desarme` com `mirrorZone(current)` e troca de posse.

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
