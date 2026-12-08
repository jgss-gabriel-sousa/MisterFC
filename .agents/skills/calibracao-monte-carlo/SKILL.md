---
name: calibracao-monte-carlo
description: >-
  Executa simulações em lote (10.000 partidas determinísticas) e benchmarks de
  performance do modo Fast Sim em packages/engine para validar realismo estatístico,
  simetria em campo neutro e trade-offs táticos. Ative sempre que alterar pesos de
  Markov, fórmulas de xG, fadiga, táticas ou pênaltis.
---

# Calibração Monte Carlo e Benchmark de Performance

Use esta skill após qualquer alteração matemática em `packages/engine` para garantir que a distribuição estatística permaneça realista e dentro da meta de performance.

## Faixas-Alvo de Referência (Times Equilibrados — Overall ~75)

| Métrica | Mando Normal | Campo Neutro |
| :--- | :--- | :--- |
| Média de gols / jogo | `2.20 – 2.90` | `2.15 – 2.85` |
| Vitória Mandante (`homeWin%`) | `42% – 52%` | `35% – 40%` (simétrico) |
| Empate (`draw%`) | `22% – 30%` | `22% – 30%` |
| Vitória Visitante (`awayWin%`) | `22% – 32%` | `35% – 40%` (simétrico) |
| Finalizações totais / jogo | `18 – 28` | `18 – 28` |
| Diferença `|gols - xG|` (média 10k jogos) | `< 0.08` | `< 0.08` |
| Conversão em disputa de pênaltis | `72% – 82%` | `72% – 82%` |
| Benchmark *Fast Sim* (500 jogos) | `< 500ms` | `< 500ms` |

## Passo a Passo

### 1. Executar Bateria de Cenários Padrão
Crie ou execute o script de calibração `packages/engine/scripts/monte-carlo.ts` (ou suíte dedicada `pnpm --filter @misterfc/engine test:calibration`) cobrindo 5 cenários fixos com seeds sequenciais (`1..10000`):
1. **Clássico Equilibrado (Mando Normal):** Time 75 vs. Time 75, estádio 40.000, `neutralVenue: false`.
2. **Clássico Equilibrado (Campo Neutro):** Time 75 vs. Time 75, `neutralVenue: true` (valida diferença `|homeWin% - awayWin%| < 2%`).
3. **Desnível Técnico:** Time 88 vs. Time 62 (valida favoritismo forte sem placares absurdos > 10 gols frequentes).
4. **Pedra-Papel-Tesoura Tático (Fase 2):** `linhaDefensiva: 'alta'` vs. `atacanteProfundidade` veloz (`velocidade: 90`); e `pressaoAlta` com elenco `fisico: 55` vs. `fisico: 85` (valida queda de rendimento e gols sofridos após 65').
5. **Disputa de Pênaltis:** 2.000 séries de pênaltis validando taxa de conversão entre `72%` e `82%` e impacto positivo de `defesaPenaltis`.

### 2. Exemplo de Estrutura do Runner em Vitest / TSX
```ts
import { performance } from 'node:perf_hooks';
import { simulateMatch } from '../src/simulate-match';
import { createSeededRng } from '../src/rng';

export function runMonteCarlo(iterations: number, baseInput: MatchInput) {
  let totalGoals = 0;
  let totalXg = 0;
  let homeWins = 0;
  let draws = 0;
  const start = performance.now();

  for (let i = 1; i <= iterations; i++) {
    const result = simulateMatch(baseInput, createSeededRng(i));
    totalGoals += result.homeGoals + result.awayGoals;
    totalXg += result.stats.homeXg + result.stats.awayXg;
    if (result.homeGoals > result.awayGoals) homeWins++;
    else if (result.homeGoals === result.awayGoals) draws++;
  }

  return {
    elapsedMs: performance.now() - start,
    avgGoals: totalGoals / iterations,
    avgXg: totalXg / iterations,
    homeWinRate: homeWins / iterations,
    drawRate: draws / iterations,
    awayWinRate: (iterations - homeWins - draws) / iterations,
  };
}
```

### 3. Diagnóstico e Ajuste
- **Média de gols acima de 3.0:** reduza o peso base de `gol` em `finalizacao` ou aumente levemente o peso de `desarme` em `posseOfensiva`.
- **Assimetria em campo neutro (`|homeWin% - awayWin%| >= 2%`):** inspecione vazamento de `homeFactor`, ordem de sorteio de posse inicial ou viés em desempates.
- **Divergência entre `avgGoals` e `avgXg`:** verifique se `xG` usa exatamente a probabilidade normalizada `weight(gol) / sum(weights(finalizacao))`.
- ***Fast Sim* acima de 500ms para 500 jogos:** remova clonagens profundas desnecessárias no loop minuto a minuto e desative montagem de strings/trilhas detalhadas no modo `'fast'`.

## Checklist de Validação
- [ ] Todos os 5 cenários Monte Carlo executaram sem exceções, `NaN` ou `Infinity`.
- [ ] Métricas de gols, xG, mando, campo neutro e pênaltis estão dentro das faixas-alvo.
- [ ] Benchmark de 500 partidas em *Fast Sim* concluiu em `< 500ms`.
- [ ] Resultados resumidos registrados na saída da entrega ou relatório de calibração.
