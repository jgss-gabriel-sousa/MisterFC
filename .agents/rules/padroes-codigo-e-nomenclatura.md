---
description: Padrões de código TypeScript, convenções de nomenclatura sem acento, IDs estáveis e qualidade de entrega do MisterFC.
---

# Padrões de Código e Nomenclatura — MisterFC

## TypeScript e Validação
- `strict: true`, `noUncheckedIndexedAccess: true` e `noImplicitReturns: true` obrigatórios em todos os `tsconfig.json`.
- Proibido usar `any` sem justificativa documentada; use tipos inferidos de schemas **Zod** (`z.infer<typeof ...>`) como fonte única de verdade para contratos JSON.
- Proibido deixar `TODO`, `FIXME`, funções stub ou placeholders em entregas concluídas.

## Convenções de Nomenclatura
- **Chaves JSON e propriedades TypeScript**: `camelCase` **estritamente sem acentos** (ex.: `tatica`, `finalizacao`, `visaoJogo`, `defesaPenaltis`, `eficienciaGestao`, `confiancaTorcida`). Nunca repita inconsistências do protótipo legado como misturar `"tática"` com `"reputacao"`.
- **Arquivos e pastas de código**: `kebab-case.ts` / `PascalCase.tsx` para componentes React; testes unitários co-localizados ou em `__tests__/` com sufixo `.test.ts` (ex.: `markov-chain.test.ts`).
- **Tipos, interfaces e classes**: `PascalCase` (`MatchResult`, `SeededRng`, `CompetitionRule`).
- **Constantes globais de calibração**: `UPPER_SNAKE_CASE` (`MAX_MARKOV_STEPS`, `MIN_TRANSITION_WEIGHT`).

## Identificadores e Dados de Domínio
- Referências entre entidades (clubes, jogadores, competições, técnicos, rivalidades) devem usar **`id` estável** (ex.: `club_flamengo`, `comp_brasileirao_a`) — **nunca** strings livres de nome de exibição (evita quebra de vínculos como `"Atlético-MG"` vs. `"Atlético Mineiro"`).
- **Atributos de Jogadores (`1–100`)** seguem exatamente a lista fechada:
  - Linha (7): `finalizacao`, `passe`, `drible`, `defesa`, `velocidade`, `fisico`, `visaoJogo`.
  - Goleiro (7): `reflexos`, `jogoAereo`, `saidaComPes`, `agilidade`, `fisico`, `posicionamento`, `defesaPenaltis`.
- **Traços de personalidade**: conjunto fechado `decisivo | lider | inconsistente | vidro | racudo` (1 a 2 por atleta).

## Integridade de Dados
- Nunca sobrescreva o estado de um time no meio de um cálculo comparativo entre os dois times (ex.: calcule variações de Elo/moral/confiança usando snapshot imutável antes de aplicar as atualizações).
