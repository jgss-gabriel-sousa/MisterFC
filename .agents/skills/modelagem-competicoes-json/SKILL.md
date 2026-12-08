---
name: modelagem-competicoes-json
description: >-
  Define, valida e evolui os schemas JSON abertos do MisterFC (clubes, jogadores,
  ligas, copas, estaduais, continentais, playoffs, seleções, saves longos e
  pacotes comunitários) em packages/world e data/. Ative ao criar schemas Zod,
  regras de campeonato, gerador de calendário, compressão de histórico ou
  validador do Editor Nativo.
---

# Modelagem de Competições e Dados Abertos em JSON

Use esta skill nas Fases 0, 3 e 6 do `docs/ROADMAP.md` para garantir um banco de dados 100% aberto, editável pela comunidade e escalável para saves de 30+ temporadas.

## Passo a Passo

### 1. Modelar Schemas Zod com Chaves sem Acento e IDs Estáveis
1. Centralize os schemas em `packages/world/src/schemas/` com `schemaVersion` obrigatório em todo arquivo JSON raiz.
2. Use IDs estáveis (`clubId`, `playerId`, `competitionId`, `countryId`) em todas as relações — nunca nome de exibição.
3. Exemplo de contrato configurável de competição em `packages/world/src/schemas/competition.ts`:
   ```ts
   import { z } from 'zod';

   export const RelegationConfigSchema = z.object({
     directRelegationSlots: z.number().int().min(1),
     playoffRelegationSlots: z.number().int().min(0).default(0),
     playoffLegs: z.union([z.literal(1), z.literal(2)]).default(2),
     promotionPlayoffTeams: z.union([z.literal(0), z.literal(4)]).default(0),
     promotionPlayoffSpots: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(0),
   });

   export const QualificationZoneSchema = z.object({
     fromRank: z.number().int().min(1),
     toRank: z.number().int().min(1),
     targetCompetitionId: z.string().min(1),
     stage: z.enum(['group', 'preliminary', 'knockout']),
     colorCode: z.enum(['blue', 'lightBlue', 'yellow', 'pink', 'red', 'orange']),
   });
   ```

### 2. Suportar Toda a Matriz de Competições
Garanta suporte declarativo via JSON (sem hardcode de nomes de clubes) para:
- **Ligas Nacionais:** pontos corridos (1 ou 2 turnos), critérios de desempate configuráveis (`points`, `wins`, `goalDiff`, `goalsFor`, `headToHead`), zonas coloridas (`blue` = principal continental, `lightBlue` = pré-continental, `yellow` = Sul-Americana/Europa, `pink` = Conference), rebaixamento direto (mínimo 1 por liga), playoff interligas e mata-mata de acesso (4 times → 1 vaga em semi+final ou 2 vagas em fase única).
- **Copas Nacionais & Supercopa:** fases mistas (jogo único com vantagem do visitante na 1ª fase, pênaltis na 2ª fase, ida/volta nas seguintes) e Supercopa automática a partir da 2ª temporada.
- **Estaduais & Regionais:** regra declarativa `minClubsRequired: 6` para ativação estadual, fórmulas adaptáveis ao número de times inscritos.
- **Continentais, Recopa & Mundial:** preliminares + grupos (ex.: 8×4, avançam 2) + mata-mata ida/volta + final em jogo único + vaga automática do campeão + regra `dropDownToCompetitionId` transferindo eliminados para a competição secundária.
- **Seleções (Fase 6):** Eliminatórias (ano anterior à Copa), Copa do Mundo de 48 seleções (ciclo 4 anos), Copas Continentais (ciclo 2 anos) e Liga das Nações (divisões com acesso/descenso a cada 2 anos).

### 3. Implementar Validador de Banco Aberto (`validateDatabase`)
Valide antes de iniciar qualquer novo jogo ou salvar alterações do Editor Nativo:
1. Todos os arquivos JSON passam no `.safeParse()` do respectivo schema Zod.
2. Todas as referências (`clubId`, `playerId`, `competitionId`, `dropDownToCompetitionId`) existem.
3. **Regra mínima de elenco:** todo clube elegível possui **≥ 1 goleiro e ≥ 11 jogadores de linha** (retornar lista estruturada de erros por `clubId` para destaque em vermelho no Editor).
4. Escudos opcionais seguem `escudos/<clubId>.png` com fallback seguro.

### 4. Implementar Compressão Automática de Saves Longos (30+ Temporadas)
No fechamento de cada temporada `currentSeason`:
1. Identifique temporadas arquivadas com `currentSeason - season.year > 5` em ligas secundárias.
2. Remova arrays granulares de `MatchEvent[]` e box-scores individuais por jogo dessas ligas.
3. **Preserve intactos:** tabela final resumida, campeões/vices, artilheiros, Bola de Ouro/Prata, Hall da Fama do Clube, matriz agregada de confrontos diretos e resumo anual de carreira dos atletas.

## Checklist de Validação
- [ ] `pnpm --filter @misterfc/world typecheck` e `pnpm --filter @misterfc/world test` passam.
- [ ] `validateDatabase` aprova `data/default/` e falha corretamente para clube com `0` goleiros ou `10` jogadores de linha.
- [ ] Simulação de calendário resolve acesso, rebaixamento, playoffs e transferência continental sem clubes duplicados ou ausentes.
- [ ] Teste de 10+ temporadas comprova redução/estabilização do tamanho serializado do save após o 5º ano sem perda do Hall da Fama.
