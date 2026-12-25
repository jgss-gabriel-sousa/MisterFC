---
name: qa-revisao-misterfc
description: >-
  Executa revisão técnica, verificação dos critérios de aceite de cada fase do
  docs/ROADMAP.md, testes anti-regressão dos 8 bugs legados, auditoria de
  fronteiras do monorepo e benchmarks de performance. Ative antes de encerrar
  qualquer fase, revisar código de outros subagentes ou aprovar merges.
---

# QA e Revisão Técnica — MisterFC

Use esta skill como portão de qualidade obrigatório ao final de cada entrega ou fase de `docs/ROADMAP.md`.

## Passo a Passo de Auditoria

### 1. Verificação Automatizada Base
Execute no diretório raiz do monorepo:
```powershell
pnpm typecheck
pnpm lint
pnpm test
```
- Qualquer erro de tipagem, lint ou teste falha imediatamente a revisão.
- Confirme que não há arquivos temporários, `TODO`/`FIXME` preguiçosos ou importações da pasta ignorada `referencias/`.

### 2. Auditoria de Fronteiras Arquiteturais
Verifique os imports entre pacotes:
- `packages/engine`: **zero** imports de `packages/world`, `apps/client`, `react`, `node:fs`, `console.*` ou `Math.random()`.
- `packages/world`: **zero** imports de `apps/client` ou APIs de navegador/DOM.
- `apps/client`: **zero** lógica de resolução probabilística de partidas ou cálculo de regras de campeonato duplicada.

### 3. Checklist Anti-Regressão da Match Engine (Fases 1 e 2)
Confirme a existência de testes automatizados verdes para os 8 bugs catalogados do protótipo legado:
- [ ] `defesaGoleiro` contabiliza finalização no gol para o atacante, defesa para o goleiro e muda/resolve posse corretamente.
- [ ] `defesaGoleiro` atribui `authorTeamId` e `authorPlayerId` ao time **defensor**.
- [ ] Nenhum peso de transição na Cadeia de Markov é `<= 0` mesmo com atributos extremos (`100`) e tática máxima.
- [ ] `neutralVenue: true` elimina 100% dos bônus de mandante (simetria comprovada no Monte Carlo).
- [ ] Loop de minutos executa de `1` até `duration` inclusive (mínimo 90 minutos completos).
- [ ] Disputa de pênaltis mantém conversão realista (`72%–82%`) mesmo após `0x0`.
- [ ] Casos extremos (`stadiumCapacity = 0`, atributos `1`, `0` finalizações) não geram `ZeroDivisionError`, `NaN` ou `Infinity`.
- [ ] Mesmo `seed` + mesmo `MatchInput` retorna `MatchResult` rigorosamente idêntico e sem mutar os objetos de entrada.

### 4. Auditoria de Domínio, UX e Performance (Fases 3 a 7)
- **Fase 3 (Mundo):** simulação headless de 30 temporadas passa sem erros; compressão após 5 temporadas preserva Hall da Fama, campeões, artilheiros e carreira.
- **Fase 4 (Gestão):** negociações encerram em `<= 2` rodadas; pré-contrato exige `<= 6` meses; olheiros nunca vazam `potencialMaximo` bruto.
- **Fase 5 (UI/2D):** exatamente 9 telas na navegação fixa + Dia de Jogo; Regra dos 2 Cliques respeitada; substituições em `<= 3` cliques; 2D consome apenas `MatchEvent[]`; notas em `0.0–10.0`; habilidade ponderada com faixa de incerteza (sem estrelas `★/☆`); responsivo PC + Mobile.
- **Fase 6 (Seleções / Editor / Empacotamento):** seleções com convocação automática e ciclo completo; validador exige `>= 1` goleiro e `>= 11` linha; Editor Nativo e builds Tauri/Capacitor planejados para Fases 13 e 14.
- **Fase 7 (Persistência, Estabilidade e Dívida Técnica):** `IndexedDbStorageAdapter` multi-slot com autosave, `Ctrl+S`, migrações versionadas (`v1.0.0 → v1.1.0`), compressão gzip, validação Zod no load, persistência de mensagens/escalações, simulação em Web Worker não bloqueante, acessibilidade por teclado em tabelas ordenáveis, Playwright E2E Desktop (`1280×720`) e Mobile (`390×844`) e calibração no pacote completo (`data/default`).

### 5. Formato do Parecer de QA
Ao concluir, entregue um resumo objetivo contendo:
1. **Status:** `APROVADO` ou `REPROVADO` (com lista de bloqueios).
2. **Comandos executados** e resultados (`typecheck`, `lint`, `test`, Monte Carlo / benchmarks).
3. **Achados por severidade** (`Crítico`, `Médio`, `Baixo`) com arquivo e linha exatos.
