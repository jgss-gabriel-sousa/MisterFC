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

### 1. Arquitetura Multi-DB e Schemas de Era (Fase 12)
1. Centralize os schemas em `packages/world/src/schemas/` com `schemaVersion` obrigatório em todo arquivo JSON raiz.
2. Separe os pacotes em `data/<packDir>/`:
   - `data/base/` (`packId: "base"`): jogo base fictício, `players.json: []`, `autoGenerateRoster: true`, escudos `.svg`.
   - `data/real-2026/` (`packId: "real_2026"`): DB real 2026, elencos reais, escudos `.png`.
   - Templates multi-era (ex.: `data/retro-1994/`): provam regulamentos históricos/alternativos via JSON.
3. No `manifest.json` (`DatabaseManifestSchema`), configure regras globais da era via `eraRules` (`DatabaseEraRulesSchema`):
   - `startYear`, `isOfficialBase`, `badgeFormat` (`'svg' | 'png' | 'auto'`).
   - `pointsSystem` (`{ win: 2 | 3, draw, loss }`), `maxSubstitutions` (`3 | 5`), `awayGoalsRule`, `extraTimeInKnockout`, `foreignPlayerLimit?`.
   - `nationalTeams` (`NationalTeamCycleConfigSchema`): `worldCupTeams` (`16 | 24 | 32 | 48`), periodicidade/ano-base da Copa e das continentais, `qualifiersOffsetYears`, `nationsLeagueEnabled` e `continentQuotas?`.
4. Use IDs estáveis (`clubId`, `playerId`, `competitionId`, `countryId`, `stageId`) em todas as relações — nunca nome de exibição.
5. Exemplo de contrato configurável de competição em `packages/world/src/schemas/competition.ts`:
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

### 2. Suportar Toda a Matriz de Competições e Pipeline `stages[]`
Garanta suporte declarativo via JSON (sem hardcode de nomes de clubes) para:
- **Pipeline declarativo (`stages[]`):** cada `CompetitionStageSchema` define `id`, `name`, `kind` (`'roundRobin' | 'groups' | 'knockout' | 'swissLeague'`), `calendarWindow` (`{ startWeek, endWeek }`), `qualifiersFrom` (fontes `topN`, `range`, `groupTopN`, `bestThird`, `stageWinners`, `knockoutWinners`) e `dropDownTo` (transferência de eliminados para outra competição).
- **Formatos suportados:** pontos corridos (1, 2 ou 4 turnos), `ligaComMataMata`, `aperturaClausura` (com final opcional entre campeões), `gruposEMataMata` (grupos + mata-mata ou quadrangular/hexagonal) e `sistemaSuico` (pareamento suíço dinâmico sem repetir confrontos + playoff intermediário + mata-mata).
- **Ligas Nacionais:** critérios de desempate configuráveis (`points`, `wins`, `goalDiff`, `goalsFor`, `headToHead`), `pointsSystem?` por competição, `usePromedioRelegation` (média de pontos em temporadas recentes), zonas coloridas (`blue`, `lightBlue`, `yellow`, `pink`, `red`, `orange`), rebaixamento direto, playoff interligas e mata-mata de acesso.
- **Copas Nacionais & Supercopa:** fases mistas (jogo único com vantagem do visitante na 1ª fase, pênaltis na 2ª fase, ida/volta nas seguintes, `awayGoalsRule` opcional) e Supercopa automática a partir da 2ª temporada.
- **Estaduais & Regionais:** regra declarativa `minClubsRequired: 6` para ativação estadual, fórmulas adaptáveis ao número de times inscritos.
- **Continentais, Recopa & Mundial:** preliminares + grupos/suíço + mata-mata ida/volta + final em jogo único + vaga automática do campeão + `dropDownToCompetitionId` / `dropDownTo`.
- **Seleções:** ciclo, periodicidade, `worldCupTeams` (`16 | 24 | 32 | 48`), `nationsLeagueEnabled` e `continentQuotas` lidos de `manifest.eraRules.nationalTeams`.

### 3. Implementar Validador de Banco Aberto (`validateDatabase`)
Valide antes de iniciar qualquer novo jogo ou salvar alterações do Editor Nativo:
1. Todos os arquivos JSON passam no `.safeParse()` do respectivo schema Zod.
2. Todas as referências (`clubId`, `playerId`, `competitionId`, `stadiumId`, `dropDownToCompetitionId`, `qualifiersFrom[].fromStageId`) existem.
3. **Integridade de pipeline declarativo:** `stage.id` único por competição, ausência de ciclos em `qualifiersFrom` e `dropDownTo`, janelas `calendarWindow` válidas (`startWeek <= endWeek` e etapas dependentes não iniciando antes do fim da origem) e coerência de `groupSize`/`advancePerGroup`/`swissRounds`.
4. **Regra mínima de elenco:** todo clube elegível possui **≥ 1 goleiro e ≥ 11 jogadores de linha** (exceto `autoGenerateRoster: true` ou elenco vazio para hidratação automática determinística).
5. Escudos opcionais seguem `escudos/<clubId>.svg` ou `escudos/<clubId>.png` (respeitando `badgeFile`) com fallback seguro.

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
