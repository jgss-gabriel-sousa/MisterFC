---
name: sistemas-gestao-economia
description: >-
  Implementa e balanceia os sistemas de gestão de clube em packages/world: finanças
  transparentes, negociações enxutas (máx. 2 rodadas), olheiros com avaliação em
  1-5 estrelas, foco mensal de treino, base/newgens, curva etária (32+), aposentadoria
  e upgrades dos 4 pilares de infraestrutura. Ative na Fase 4 ou ao ajustar economia,
  mercado e evolução de elenco.
---

# Sistemas de Gestão, Economia e Evolução — MisterFC

Use esta skill na Fase 4 do `docs/ROADMAP.md` para construir o Meso-loop e o Macro-loop em `packages/world/src/management/`.

## Passo a Passo

### 1. Finanças Transparentes (Sem Contabilidade Complexa)
1. **Por partida (Micro-loop):** calcule receita de bilheteria a partir de público, reputação, fase do time e preço do ingresso (100% mandante em ligas; divisão 50/50 em copas nacionais e campo neutro).
2. **Fechamento mensal (Meso-loop):** consolide `saldoMensal = receitas (bilheteria + vendas + parcelas + amistosos) - despesas (folhaSalarial + manutencaoInfraestrutura)`.
3. **Fechamento anual (Macro-loop):** credite patrocínio anual baseado na divisão e premiações por colocação final; avalie metas da diretoria e atualize confiança/reputação usando snapshot imutável dos clubes.

### 2. Mercado e Negociações Enxutas (Máximo 2 Rodadas)
1. Implemente máquina de estados de negociação com `round: 1 | 2` estrito:
   - Rodada 1: oferta inicial do comprador → IA aceita, recusa definitivamente ou devolve **1 contraproposta**.
   - Rodada 2: resposta final do comprador → IA aceita ou encerra negociação (nunca ultrapassar 2 rodadas).
2. Suporte às 5 modalidades previstas:
   - Compra direta;
   - **Pré-contrato gratuito** (habilitado apenas quando `monthsRemaining <= 6`);
   - **Empréstimo com opção de compra** (salário dividido + cláusula opcional de compra);
   - **% de venda futura** (armazenada no contrato para repasse automático na revenda);
   - **Pagamento de multa rescisória** (liberação imediata sem recusa do clube vendedor).
3. **Valoração anti-exploit da IA:** combine `habilidadeAtual`, `potencialMaximo`, curva etária, meses restantes de contrato e profundidade da posição no clube vendedor (clubes com apenas 1 goleiro ou elenco no limite mínimo de 1+11 recusam venda sem reposição).

### 3. Olheiros e Potencial Oculto (1 a 5 Estrelas)
1. Nunca exponha `potencialMaximo` numérico no objeto de relatório entregue à UI.
2. Calcule o relatório com ruído controlado pelo `SeededRng` e pelo nível da estrutura `olheiros`:
   ```ts
   export function estimateStarRange(
     truePotential: number,
     scoutingLevel: number, // 1..5
     rng: SeededRng,
   ): { minStars: number; maxStars: number; confidence: number } {
     const trueStars = Math.max(1, Math.min(5, Math.round(truePotential / 20)));
     const maxError = Math.max(0, 2 - Math.floor((scoutingLevel - 1) / 2)); // Lv1: +-2, Lv3: +-1, Lv5: 0
     const jitter = maxError === 0 ? 0 : rng.nextInt(-maxError, maxError);
     const center = Math.max(1, Math.min(5, trueStars + jitter));
     return {
       minStars: Math.max(1, center - Math.min(1, maxError)),
       maxStars: Math.min(5, center + Math.min(1, maxError)),
       confidence: Math.min(1, 0.35 + scoutingLevel * 0.13),
     };
   }
   ```

### 4. Meso-loop Mensal, Evolução Etária, Base e 4 Infraestruturas
1. **Foco coletivo mensal + 3 jovens:** permita escolher 1 foco coletivo (`condicionamento`, `bolaParada`, `entrosamento`, `finalizacao`, `defesa`) e designar até 3 atletas sub-21 para ganho bônus mensal.
2. **Curva etária e evolução:**
   - Sub-21: taxa acelerada impulsionada pelo nível de `base` e minutagem;
   - 21–31 anos: progressão desacelerando ao se aproximar de `potencialMaximo` (atletas próximos de 90+ evoluem raramente);
   - **32+ anos:** inversão progressiva de atributos físicos e técnicos, maior risco de fadiga/lesão e gatilho de aposentadoria (com chance de gerar um novo `Manager` no mundo vivo preservando seu histórico como ex-jogador).
3. **Academia de Base:** limite de 18 juniores, safra anual de *newgens* modulada pelo nível de `base`, alerta ao completar 21 anos para promoção ou dispensa.
4. **4 Pilares de Infraestrutura (Níveis `1–5`):** `estadio` (capacidade + gramado), `base` (qualidade de *newgens* + evolução sub-21), `dm` (redução de frequência/duração de lesões e recuperação entre jogos), `olheiros` (regiões simultâneas + redução da margem de erro em estrelas).

## Checklist de Validação
- [ ] Negociações sempre terminam em `<= 2` rodadas; pré-contrato bloqueado se `monthsRemaining > 6`.
- [ ] Simulação econômica de 10 temporadas mantém solvência média dos clubes da IA sem inflação explosiva.
- [ ] Testes unitários validam curva etária (evolução sub-21 vs. declínio 32+), geração de ex-jogador como técnico e efeito real dos 4 upgrades de infraestrutura.
- [ ] Relatório de olheiros nunca vaza `potencialMaximo` bruto para a camada de UI.
