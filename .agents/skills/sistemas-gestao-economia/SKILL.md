---
name: sistemas-gestao-economia
description: >-
  Implementa e balanceia os sistemas de gestão de clube em packages/world: finanças
  finanças transparentes, negociações enxutas (máx. 2 rodadas), olheiros com
  avaliação de habilidade ponderada e faixa de incerteza, foco mensal de treino,
  base/newgens, curva etária (32+), aposentadoria e upgrades dos 4 pilares de
  infraestrutura. Ative ao ajustar economia, mercado e evolução de elenco.
---

# Sistemas de Gestão, Economia e Evolução — MisterFC

Use esta skill na Fase 4 do `docs/ROADMAP.md` para construir o Meso-loop e o Macro-loop em `packages/world/src/management/`.

## Passo a Passo

### 1. Finanças 2.0 (Livro-Razão Único, DRE, Estádios, Patrocínios e Gestor Delegado)
1. **Livro-razão único:** `postFinanceTransaction(save, clubId, category, amount, meta)` em `packages/world/src/management/ledger.ts` é a **única** função autorizada a alterar `club.finances.balance`. Regra auditada via ESLint e teste estático.
2. **DRE categorizada (3 colunas):** consolide lançamentos por 17 categorias (receitas e despesas) com comparação real (`Mês Atual`, `Mês Anterior`, `Temporada`) e *drill-down* até os lançamentos. Compacte lançamentos de temporadas anteriores em `annualFinances` no fechamento anual para preservar fluidez em 30+ temporadas.
3. **Estádio independente (`stadiums.json`):** posse `proprio | publico | alugado`, suporte a estádios compartilhados, obras com redução temporária de capacidade, arrendamento (`fixoMensal | percentualBilheteria | porJogo`), *naming rights* e concessão longa. Não proprietários não acessam o pilar `estadio` de infraestrutura nem obras estruturais (exceto modernização limitada em concessão longa).
4. **Patrocínios de camisa:** 6 espaços (`master`, `fornecedorMaterial`, `costas`, `manga`, `ombro`, `calcao`) com catálogo em `sponsors.json`, bônus por metas, multa de rescisão e negociação em no máximo **2 rodadas**.
5. **Gestor Delegado:** entidade `Director` (`conservador | equilibrado | agressivo`, competência `1–100`, salário mensal em `salarioGestor`). `runAutoFinanceManagement` é compartilhado com os clubes da IA, mantém reserva mínima de caixa, nunca compra ou vende atletas e emite relatório mensal na Caixa de Mensagens.
6. **Fechamento anual (Macro-loop):** credite premiações via `premiacoes`, pague bônus de patrocínio, compacte o razão, avalie metas da diretoria e atualize confiança/reputação usando snapshot imutável dos clubes.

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

### 3. Olheiros e Potencial Oculto (Habilidade Ponderada com Incerteza)
1. Nunca exponha `potencialMaximo` numérico no objeto de relatório entregue à UI nem use escala de estrelas (`★/☆`).
2. Calcule a habilidade atual ponderada por posição (`calculatePlayerAbility`) e produza uma faixa numérica de incerteza (`estimatePlayerAbilityRange`) com ruído determinístico controlado por `seed` e pelo nível da estrutura `olheiros`:
   - Quanto maior o nível de `olheiros` (`1..5`), menor a largura da faixa (`min..max`) e maior a confiança (`confidence`).
   - Em `packages/world`, `generateScoutReport` retorna apenas `currentMinAbility`, `currentMaxAbility`, `potentialMinAbility`, `potentialMaxAbility` e `confidence`.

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
