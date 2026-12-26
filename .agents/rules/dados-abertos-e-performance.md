---
description: Regras de banco de dados JSON aberto, modding comunitário, validação de editor e metas de performance em saves longos.
---

# Dados Abertos, Modding e Performance — MisterFC

## Banco de Dados Aberto, Multi-Era e Modding
- Todo o universo jogável (ligas, copas, regras de pontos/mata-mata, acesso/rebaixamento, clubes, jogadores, seleções, estádios e patrocinadores) reside em arquivos **JSON legíveis** em `data/<packDir>/` fora do binário executável.
- **Separação de Pacotes (Fase 12):**
  - `data/base/` (`packId: "base"`): **Pacote Base Oficial Fake**, 100% fictício e livre de direitos, com `players.json` vazio (`[]`), `autoGenerateRoster: true` em todos os clubes e escudos heráldicos em `.svg` exibindo as iniciais (`shortName`).
  - `data/real-2026/` (`packId: "real_2026"`): Database externa **Mundo Real 2026**, com clubes/elencos reais 2026 e escudos em `.png`.
  - Pacotes adicionais/alternativos (ex.: `data/retro-1994/` e comunitários): carregados dinamicamente pelo registro multi-pacote e identificados pelo `packId` do `manifest.json`.
- Todo pacote JSON deve declarar `schemaVersion` (ex.: `"1.0.0"`) e passar por validação Zod antes de carregar um novo jogo ou salvar alterações do Editor Nativo.
- **Regras de Era no Manifesto (`manifest.json`):** cada database pode definir `startYear`, `isOfficialBase`, `badgeFormat` (`"svg" | "png" | "auto"`) e `eraRules` (`pointsSystem` com `2` ou `3` pts/vitória, `maxSubstitutions` `3` ou `5`, `awayGoalsRule`, `extraTimeInKnockout`, `foreignPlayerLimit?` e ciclo de seleções `nationalTeams` com `worldCupTeams`: `16 | 24 | 32 | 48`).
- **Competições Declarativas:** `CompetitionRule` suporta `calendarWindow` (`startWeek..endWeek`), `pointsSystem?`, `usePromedioRelegation` e pipeline de etapas `stages[]` (`roundRobin | groups | knockout | swissLeague`) com referências `qualifiersFrom` e `dropDownTo` validadas sem ciclos por `validateDatabase`.
- **Validação mínima de clube (obrigatória no Editor e no loader)**: cada clube elegível deve possuir **≥ 1 goleiro e ≥ 11 jogadores de linha** (exceto quando `autoGenerateRoster: true` ou elenco totalmente vazio a ser hidratado deterministicamente por `seed`). Clubes inválidos são sinalizados em vermelho no Editor e bloqueados de iniciar ligas.
- **Escudos e artes externas**: carregados em formato **`.svg` ou `.png`** a partir de `data/<packDir>/escudos/` (resolvidos por `packId` + `badgeFile` ou `<clubId>.svg`/`.png`), com fallback visual automático quando o arquivo não existir.

## Metas de Performance e Escalabilidade
- **Ritmo de jogo**: Temporada completa (50–60 jogos) jogável em **1h30 a 3h**, sem telas de carregamento perceptíveis entre telas ou rodadas.
- **Simulação paralela da IA**: Rodadas completas de múltiplas ligas devem usar *Fast Sim* sem visualização 2D nem alocação de histórico detalhado desnecessário, completando em poucos milissegundos.
- **Compressão automática em saves longos (30+ temporadas)**:
  - Ao avançar para a temporada `T`, qualquer temporada com idade `> 5` anos em ligas secundárias tem suas estatísticas detalhadas partida a partida comprimidas automaticamente.
  - A compressão **preserva obrigatoriamente**: campeões, vices, classificações finais resumidas, artilheiros, Bola de Ouro/Prata, Hall da Fama do Clube, confrontos diretos agregados e resumo anual de carreira dos atletas.

## Integridade de Repositório
- A pasta `referencias/` contém exclusivamente material de estudo local e protótipo legado; permanece listada no `.gitignore` e nunca deve ser importada pelo código de produção nem commitada.
