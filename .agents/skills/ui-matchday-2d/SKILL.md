---
name: ui-matchday-2d
description: >-
  Constrói e evolui a interface multiplataforma (PC e Mobile) em apps/client:
  navegação fixa de 6 telas (Regra dos 2 Cliques), campinho interativo drag-and-drop,
  renderizador 2D ("bolinhas") desacoplado em HTML5 Canvas, Editor Nativo e Hotseat.
  Ative nas Fases 5 e 6 ou ao trabalhar em componentes React/Tailwind/Canvas.
---

# UI Multiplataforma (6 Telas) e Visualização 2D — MisterFC

Use esta skill nas Fases 5 e 6 do `docs/ROADMAP.md` ao desenvolver em `apps/client/`.

## Passo a Passo

### 1. Respeitar o Shell Fixo de 6 Telas (Regra dos 2 Cliques)
Configure a navegação principal fixa (sidebar compacta no Desktop `>= 1024px`, bottom navigation bar no Mobile `< 1024px`) contendo **exclusivamente**:
1. `/hub` — **Painel (Hub)**: card do próximo adversário, caixa atual, no máximo **4 alertas críticos** acionáveis e CTA primário **Jogar / Avançar**.
2. `/squad` — **Elenco & Tática**: lista filtrável à esquerda (nota `0.0–10.0`, energia, moral, função, estrelas `1–5`) + campinho visual drag-and-drop à direita (titulares, reservas, seletor de função por posição e os 4 Controles Coletivos).
3. `/matchday` — **Dia de Jogo**: campo 2D ("bolinhas") ou modo placar/narração, barra de velocidade (`1x–5x`), pausa rápida (`Espaço`/`Enter`), estatísticas (`posse`, `chutes`, `xG`, `energia`) e **painel de 3 cliques** para substituições e postura tática.
4. `/market` — **Mercado & Olheiros**: filtros diretos (posição, idade, valor, fim de contrato), negociação em no máximo 2 rodadas e alocação de olheiros por região.
5. `/club` — **Clube & Base**: resumo financeiro mensal, metas da diretoria, upgrades das 4 estruturas (`Estádio`, `Base`, `DM`, `Olheiros`) e promoção da base.
6. `/world` — **Mundo & Histórico**: tabelas com zonas coloridas, mata-mata, artilheiros, rankings, **Hall da Fama**, confrontos diretos e mural de técnicos.

### 2. Construir o Campinho Interativo (Elenco & Tática)
1. Implemente drag-and-drop compatível com mouse e toque (Pointer Events / `@dnd-kit/core`), com clique alternativo para acessibilidade mobile.
2. Indique visualmente:
   - Improvisação de posição/lado (destaque em amarelo com tooltip da penalidade);
   - Indisponibilidade (bloqueado se suspenso, contundido ou sem contrato);
   - Barra de energia e ícone de traço de personalidade.
3. Mantenha os **4 Controles Coletivos** visíveis sem trocar de tela (`Postura`, `Estilo de Passe`, `Linha Defensiva`, `Intensidade de Marcação`).

### 3. Implementar o Renderizador 2D ("Bolinhas") Desacoplado
1. O componente `PitchCanvas2D` recebe apenas `events: MatchEvent[]`, `playbackSpeed: 1 | 2 | 3 | 4 | 5`, `mode: 'highlights' | 'full' | 'scoreboard'` e `isPaused: boolean`.
2. Traduza cada estado da Cadeia de Markov em âncoras normalizadas de campo `(x: 0..100, y: 0..100)` e interpole suavemente via `requestAnimationFrame`:
   ```ts
   const STATE_ZONES: Record<MarkovState, { x: number; spreadY: number }> = {
     posseDefensiva: { x: 22, spreadY: 28 },
     posseIntermediaria: { x: 50, spreadY: 32 },
     posseOfensiva: { x: 76, spreadY: 24 },
     contraAtaque: { x: 70, spreadY: 20 },
     finalizacao: { x: 90, spreadY: 14 },
     bolaParada: { x: 82, spreadY: 18 },
     escanteio: { x: 98, spreadY: 46 },
     gol: { x: 99, spreadY: 4 },
     defesaGoleiro: { x: 96, spreadY: 6 },
     finalizacaoFora: { x: 99, spreadY: 18 },
     desarme: { x: 50, spreadY: 26 },
     falta: { x: 64, spreadY: 22 },
   };
   ```
3. **Regra estrita:** nenhuma fórmula de probabilidade ou sorteio de gol pode existir dentro de `apps/client`. Reproduzir o mesmo `MatchResult` em JSON deve exibir exatamente a mesma sequência visual.
4. No painel rápido do Dia de Jogo, garanta fluxo em **≤ 3 cliques**: `[1] Pausar/Substituir` → `[2] Selecionar titular + reserva ou nova postura` → `[3] Confirmar e retomar`.

### 4. Adaptar I/O para PC (Tauri) e Mobile (Capacitor)
- Encapsule leitura/escrita de pacotes JSON, saves e escudos `.png` em `apps/client/src/platform/storage-adapter.ts` com implementações específicas para Web (dev), Tauri FS (PC) e Capacitor Filesystem (Mobile).

## Checklist de Validação
- [ ] `pnpm --filter @misterfc/client typecheck`, `lint` e `build` passam sem erros.
- [ ] Auditoria manual/E2E confirma que todas as ações essenciais respeitam a **Regra dos 2 Cliques** e substituições em **≤ 3 cliques**.
- [ ] Layout testado em Desktop (`1280×720`) e Mobile (`390×844`) sem overflow horizontal nem alvos de toque `< 44px`.
- [ ] `PitchCanvas2D` renderiza a 60fps apenas a partir de `MatchResult` gravado em fixture JSON, sem importar a engine de simulação.
- [ ] Notas exibidas em `0.0–10.0` e avaliações de olheiros em `1–5` estrelas (sem expor `potencialMaximo` fora do Editor).
