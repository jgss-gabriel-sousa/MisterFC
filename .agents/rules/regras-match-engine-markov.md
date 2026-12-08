---
description: Invariantes matemáticos, regras anti-regressão e requisitos de performance da Match Engine baseada em Cadeia de Markov.
---

# Regras da Match Engine (Cadeia de Markov) — MisterFC

## Invariantes Obrigatórios (Anti-Regressão dos 8 Bugs Legados)
1. **Pesos de transição sempre positivos**: Todo peso calculado dinamicamente na Cadeia de Markov deve passar por `Math.max(MIN_TRANSITION_WEIGHT, weight)` (com `MIN_TRANSITION_WEIGHT = 0.01`) antes de somar o total da roleta. Pesos negativos (como `0.2 - agressividade` do protótipo legado) são terminantemente proibidos.
2. **Tratamento completo de `defesaGoleiro`**:
   - O `authorTeamId` e o jogador autor de `defesaGoleiro` pertencem ao time **defensor** (nunca ao atacante).
   - O evento **sempre** contabiliza `+1` finalização no gol para o atacante e `+1` defesa para o goleiro defensor.
   - O desfecho **sempre** resolve explicitamente a transição de posse (posse para o defensor ou transição controlada para rebote/`escanteio`).
3. **Campo neutro estritamente simétrico**: Quando `neutralVenue === true`, **nenhum** bônus de mandante (nem fator de público na `forcaAtaque`, nem multiplicador `1.1x` no contexto de ataque) pode ser aplicado ao `homeTeam`.
4. **Loop de minutos inclusivo**: O loop principal deve executar de `1` até `duration` inclusive (`minute <= duration`), garantindo no mínimo 90 minutos plenos simulados mais acréscimos.
5. **Proteção contra divisão por zero e `NaN`**: Proteja todas as razões (`attendance / stadiumCapacity`, `attackerControl / totalControl`, médias de elenco e cálculo de `xG`) contra denominadores `0`. Valide que nenhuma saída contenha `NaN` ou `Infinity`.
6. **Disputa de pênaltis realista**: Nunca derive a precisão de pênaltis da taxa de gols/finalizações da partida. Use probabilidade base de **`0.75–0.80`** modulada por `finalizacao`/compostura do batedor vs. `defesaPenaltis` do goleiro (5 cobranças + alternadas).
7. **Proteção contra ciclos**: Cada lance possui teto explícito de passos (`MAX_MARKOV_STEPS = 15`); ao atingir o limite sem estado terminal, encerra de forma limpa em `desarme` com troca de posse.
8. **Zero I/O e zero mutação**: Nenhum `console.log`, `sleep`, prompt ou mutação dos objetos recebidos.

## Requisitos de Evolução e Performance
- **Pedra-Papel-Tesoura Tático**: Todo ganho tático deve possuir contrapartida real (ex.: `linhaDefensiva: alta` aumenta roubadas ofensivas mas eleva risco de bola nas costas contra `atacanteProfundidade`; `pressaoAlta` eleva desarmes/faltas/cartões e drena `energia` fortemente após os 65' em elencos com baixo `fisico`).
- **Modo *Fast Sim***: Partidas da IA devem executar em caminho rápido sem gerar trilhas de interpolação 2D, suportando **500 partidas em `< 500ms`**.
- **Calibração obrigatória**: Qualquer alteração nas fórmulas de transição ou pesos táticos exige reexecução da suíte Monte Carlo (10.000 jogos) para confirmar médias realistas antes do merge.
