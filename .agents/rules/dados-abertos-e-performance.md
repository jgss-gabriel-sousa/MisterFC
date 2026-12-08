---
description: Regras de banco de dados JSON aberto, modding comunitário, validação de editor e metas de performance em saves longos.
---

# Dados Abertos, Modding e Performance — MisterFC

## Banco de Dados Aberto e Modding
- Todo o universo jogável (ligas, copas, regras de pontos/mata-mata, acesso/rebaixamento, clubes, jogadores, seleções) reside em arquivos **JSON legíveis** em `data/` fora do binário executável.
- Todo pacote JSON deve declarar `schemaVersion` (ex.: `"1.0.0"`) e passar por validação Zod antes de carregar um novo jogo ou salvar alterações do Editor Nativo.
- **Validação mínima de clube (obrigatória no Editor e no loader)**: cada clube elegível deve possuir **≥ 1 goleiro e ≥ 11 jogadores de linha**. Clubes inválidos são sinalizados em vermelho no Editor e bloqueados de iniciar ligas.
- **Escudos externos**: carregados em formato `.png` a partir do diretório `escudos/` do pacote, mapeados por `clubId.png`, com fallback visual automático quando o arquivo não existir.

## Metas de Performance e Escalabilidade
- **Ritmo de jogo**: Temporada completa (50–60 jogos) jogável em **1h30 a 3h**, sem telas de carregamento perceptíveis entre telas ou rodadas.
- **Simulação paralela da IA**: Rodadas completas de múltiplas ligas devem usar *Fast Sim* sem visualização 2D nem alocação de histórico detalhado desnecessário, completando em poucos milissegundos.
- **Compressão automática em saves longos (30+ temporadas)**:
  - Ao avançar para a temporada `T`, qualquer temporada com idade `> 5` anos em ligas secundárias tem suas estatísticas detalhadas partida a partida comprimidas automaticamente.
  - A compressão **preserva obrigatoriamente**: campeões, vices, classificações finais resumidas, artilheiros, Bola de Ouro/Prata, Hall da Fama do Clube, confrontos diretos agregados e resumo anual de carreira dos atletas.

## Integridade de Repositório
- A pasta `referencias/` contém exclusivamente material de estudo local e protótipo legado; permanece listada no `.gitignore` e nunca deve ser importada pelo código de produção nem commitada.
