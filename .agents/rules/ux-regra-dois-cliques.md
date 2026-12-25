---
description: Diretrizes de produto, UI/UX multiplataforma, Regra dos 2 Cliques e visualização 2D desacoplada do MisterFC.
---

# UX, Regra dos 2 Cliques e Visualização 2D — MisterFC

## Arquitetura de Navegação (Fixa)
- A barra de navegação principal fixa contém **exatamente 9 telas**, além da tela de **Dia de Jogo** (aberta pelo botão Jogar) e da tela inicial de **Novo Jogo / Continuar / Carregar Slots**:
  1. **Painel** (`hub`)
  2. **Mensagens** (`messages`)
  3. **Elenco & Tática** (`squad`)
  4. **Mercado & Olheiros** (`market`)
  5. **Finanças** (`finances`)
  6. **Categorias de Base** (`youth`)
  7. **Clube** (`club`)
  8. **Classificação** (`standings`)
  9. **Histórico & Troféus** (`world`)
- **Regra dos 2 Cliques**: Nenhuma ação essencial do Micro-loop ou Meso-loop pode exigir mais de 2 cliques a partir da navegação fixa. Não crie menus profundos nem telas burocráticas extras.
- **Zero Burocracia**: Remova modais de confirmação redundantes, diálogos repetitivos de protocolo e caixas de e-mail infladas. O Painel exibe no máximo **4 alertas críticos** acionáveis por vez.

## Convenções de Exibição e Escalas
- **Notas de partida / Bola de Prata e Ouro**: sempre em escala numérica **`0.0` a `10.0`** (1 casa decimal).
- **Avaliação de Habilidade Atual e Potencial (Olheiros/Base)**: sempre em **habilidade ponderada por posição com faixa numérica de incerteza** (ex.: `HAB 72–79`, sem estrelas `★/☆`), cuja margem diminui conforme o nível do setor de `Olheiros`. Nunca exiba o número bruto do `potencialMaximo` oculto fora do Editor Nativo.
- **Escalação e Tática na mesma tela**: Lista filtrável à esquerda + campinho interativo drag-and-drop à direita, destacando improvisação (amarelo) e indisponibilidade (suspenso, contundido, sem contrato).
- **Tabelas ordenáveis acessíveis**: cabeçalhos com `scope="col"`, `aria-sort`, foco visível (`:focus-visible`) e navegação por teclado (`ArrowLeft`, `ArrowRight`, `Home`, `End`, `Enter`/`Space`).

## Dia de Jogo (Match Day) e 2D Desacoplado
- O renderizador **2D ("bolinhas")** em HTML5 Canvas consome exclusivamente `MatchEvent[]` em *Key Highlights* ou *Jogo Completo*, mantendo alternância instantânea para o modo placar/narração.
- Controles obrigatórios no Dia de Jogo: barra de velocidade (`1x` a `5x`), pausa rápida (`Espaço`/`Enter`), estatísticas essenciais (`posse`, `chutes`, `xG`, `energia`) e **painel rápido de até 3 cliques** para substituições e postura tática.

## Multiplataforma (PC e Mobile)
- Toda tela deve ser projetada simultaneamente para Desktop (`1280×720+`, sidebar fixa + atalhos de teclado) e Mobile (`390×844`, bottom navigation bar + alvos de toque `>= 44px`), sem scroll horizontal quebrado.
- Negociações de mercado devem concluir em no máximo **2 rodadas de contraproposta**.
