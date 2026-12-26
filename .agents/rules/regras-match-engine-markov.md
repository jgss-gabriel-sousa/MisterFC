---
description: Invariantes matemáticos, regras anti-regressão e requisitos de performance da Match Engine baseada em Cadeia de Markov.
---

# Regras da Match Engine (Cadeia de Markov) — MisterFC

## Invariantes Obrigatórios (Anti-Regressão dos 8 Bugs Legados + Markov v3)
1. **Transições normalizadas (soma = `1.0`) e pesos sempre positivos**: Todo estado não terminal (e de reinício) da Cadeia de Markov deve retornar transições com clamps bilaterais `[min, max]` estritamente positivos (`>= MIN_TRANSITION_WEIGHT`, exceto aresta rara `penalti` com piso `MIN_PENALTY_WEIGHT = 0.001`), estado residual estritamente positivo (`manutencao`/`corte`/`finalizacaoFora` = `1 - soma`) e soma total igual a `1.0` (± `1e-9`) em todos os extremos de atributos/tática (e com entradas sanitizadas contra `NaN`/`Infinity`). Pesos negativos são terminantemente proibidos.
2. **Tratamento completo e bifurcação pós-`defesaGoleiro`**:
   - O `authorTeamId` e o jogador autor de `defesaGoleiro` pertencem ao time **defensor** (nunca ao atacante).
   - O evento **sempre** contabiliza `+1` finalização no gol para o atacante e `+1` defesa para o goleiro defensor.
   - O desfecho **sempre** resolve explicitamente dentro da própria Markov: **encaixe** (`60%` → `posseDefensiva`, inverte posse), **escanteio** (`25%` → `bolaParada`, mantém posse) ou **rebote** (`15%` → retorna para `finalizacao` no mesmo minuto).
3. **Campo neutro estritamente simétrico**: Quando `neutralVenue === true`, **nenhum** bônus de mandante (`homeBonusPoints = 0`, `homeFactor = 1`) pode ser aplicado ao `homeTeam`.
4. **Loop de minutos inclusivo e reset oficial do 2º tempo**: O loop principal executa de `1` até `duration` inclusive (`minute <= duration`, mínimo 90 minutos plenos + acréscimos). No minuto `46`, a posse inverte em relação a `kickoffSide`, `currentZone` reinicia em `posseIntermediaria`, `afterDefensiveTackle` é zerado e o evento estruturado `inicioSegundoTempo` é emitido em `mode: 'full'`.
5. **Proteção contra divisão por zero e `NaN`**: Proteja todas as razões (`attendance / stadiumCapacity`, `attackerControl / totalControl`, médias de elenco, diferenciais normalizados `[-1, +1]` e cálculo de `xG`) contra denominadores `0`. Valide que nenhuma saída contenha `NaN` ou `Infinity`.
6. **Pênaltis realistas e desacoplados**:
   - **Disputa de pênaltis pós-jogo (`penalties.ts`)**: nunca derive da taxa de gols/finalizações da partida. Use probabilidade base `0.75–0.80` modulada por `finalizacao`/compostura vs. `defesaPenaltis` (5 cobranças + alternadas).
   - **Pênalti no tempo normal (`penalti`)**: acessível a partir de `posseOfensiva` (com peso `MIN_PENALTY_WEIGHT = 0.001` e modulação por drible/marcação/`defenderFoulMultiplier`), resolvido por batedor vs. `defesaPenaltis` do goleiro (~76% gol, ~16% defesa, ~8% fora).
7. **Continuidade espacial, `sobra` e proteção contra ciclos**: Persista `currentZone` (`posseDefensiva` | `posseIntermediaria` | `posseOfensiva` | `bolaParada`) entre minutos e aplique `mirrorZone` em trocas de posse sem lance. `bolaParada`/`escanteio` oferecem 3ª saída `sobra` (`~20%` → `posseOfensiva`). Cada lance possui teto explícito (`MAX_MARKOV_STEPS = 15`); ao atingir o limite sem estado terminal, encerra de forma limpa em `desarme` com troca de posse e `mirrorZone`.
8. **Zero I/O e zero mutação**: Nenhum `console.log`, `sleep`, prompt, texto hardcoded de narração na engine ou mutação dos objetos recebidos.

## Requisitos de Evolução e Performance
- **Pedra-Papel-Tesoura Tático**: Todo ganho tático deve possuir contrapartida real (ex.: `linhaDefensiva: alta` aumenta roubadas ofensivas mas eleva risco de bola nas costas contra `atacanteProfundidade`; `pressaoAlta` eleva desarmes/faltas/cartões e drena `energia` fortemente após os 65' em elencos com baixo `fisico`).
- **Modo *Fast Sim***: Partidas da IA devem executar em caminho rápido sem gerar trilhas de interpolação 2D, suportando **500 partidas em `< 500ms`**.
- **Calibração obrigatória**: Qualquer alteração nas fórmulas de transição ou pesos táticos exige reexecução da suíte Monte Carlo (10.000 jogos) para confirmar médias realistas antes do merge.
