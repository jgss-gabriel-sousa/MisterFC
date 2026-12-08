---
name: commitador
description: >-
  Organiza e realiza commits Git em pequenos incrementos atômicos com títulos curtos
  e semânticos (Conventional Commits). Ative sempre que concluir uma unidade lógica
  de trabalho, antes de trocar de tarefa/subfase ou quando o usuário pedir para
  commitar alterações no repositório MisterFC.
---

# Commitador Incremental e Semântico — MisterFC

Use esta skill para manter o histórico Git do **MisterFC** limpo, rastreável e composto por commits pequenos, atômicos e fáceis de reverter.

## Padrão de Mensagem (Conventional Commits Curto)

Formato obrigatório do título (primeira linha):
```text
<tipo>(<escopo>): <título curto no imperativo>
```

- **Tamanho máximo do título:** até **60 caracteres**, sem ponto final, em português claro no imperativo (ex.: `corrige`, `adiciona`, `implementa`, `remove`, `refatora`).
- **Tipos permitidos:**
  - `feat`: nova funcionalidade ou mecânica de jogo.
  - `fix`: correção de bug ou regressão.
  - `refactor`: reorganização de código sem alterar comportamento.
  - `test`: adição ou ajuste de testes unitários, E2E ou Monte Carlo.
  - `perf`: melhoria de desempenho (ex.: *Fast Sim*, compressão de saves).
  - `docs`: documentação (`README.md`, `docs/ROADMAP.md`, guias).
  - `chore`: configuração de monorepo, `.gitignore`, tooling e arquivos `.agents/`.
- **Escopos padronizados do MisterFC:** `engine`, `markov`, `world`, `competitions`, `management`, `client`, `ui`, `canvas2d`, `editor`, `data`, `agents`, `roadmap`, `repo`.

### Bons Exemplos
- `chore(repo): adiciona gitignore e ignora referencias`
- `docs(roadmap): cria roteiro de fases do misterfc`
- `chore(agents): define rules do workspace`
- `feat(markov): garante piso minimo nos pesos de transicao`
- `fix(engine): atribui defesa do goleiro ao time defensor`
- `test(engine): adiciona calibracao monte carlo de 10k jogos`
- `feat(ui): implementa painel de substituicoes em 3 cliques`

### Exemplos Proibidos
- `update files` / `wip` / `ajustes gerais` (vago e sem semântica).
- Misturar criação de schemas, implementação de UI e alteração de `.agents/` no mesmo commit.

## Passo a Passo de Execução

### 1. Inspecionar o Estado Atual
```powershell
git status --short
git diff --stat
```
Verifique que nenhum arquivo proibido está sendo incluído (`referencias/`, `.env`, `node_modules/`, arquivos temporários ou segredos).

### 2. Planejar Incrementos Atômicos
Agrupe os arquivos modificados/criados por **unidade lógica independente**. Cada commit deve responder a uma única intenção clara:
- Exemplo de fatiamento ideal:
  1. Commit 1: `chore(repo): configura gitignore e readme`
  2. Commit 2: `docs(roadmap): consolida roteiro de desenvolvimento`
  3. Commit 3: `chore(agents): cria rules de arquitetura e dominio`
  4. Commit 4: `chore(agents): cria skills do projeto`
  5. Commit 5: `chore(agents): cria subagentes especializados`

### 3. Validar Antes de Commitar (Quando Houver Código)
Se o incremento incluir alterações em `packages/` ou `apps/`, execute a validação rápida do pacote afetado antes do commit (ex.: `pnpm --filter @misterfc/engine typecheck` e `pnpm --filter @misterfc/engine test`). Nunca commite código quebrado.

### 4. Preparar o Stage e Executar Cada Commit
Repita para cada incremento planejado:
```powershell
git add <caminho-1> <caminho-2>
git diff --cached --stat
git commit -m "<tipo>(<escopo>): <título curto>"
```
- Se um único arquivo contiver duas mudanças independentes, divida com cuidado ou faça commits menores logo ao concluir cada micro-etapa.
- Só adicione corpo de mensagem (linha em branco + breve explicação) quando o *porquê* não for óbvio pelo título.

### 5. Conferir o Histórico Gerado
```powershell
git status --short
git log --oneline -n 10
```

## Regras de Segurança Git
- **Nunca** execute `git add -A` cegamente sem conferir `git status --short` antes.
- **Nunca** commite arquivos de `referencias/` ou credenciais (`.env`).
- **Nunca** execute `git push`, `git push --force`, `git reset --hard` ou `git commit --amend` em commits já publicados sem solicitação explícita do usuário.

## Checklist de Validação
- [ ] Cada commit representa exatamente um incremento lógico pequeno e autocontido.
- [ ] Todos os títulos seguem `<tipo>(<escopo>): <título curto>` com `<= 60` caracteres.
- [ ] `git status --short` está limpo ao final (ou contém apenas alterações intencionalmente fora do escopo).
- [ ] Nenhum arquivo de `referencias/` ou `.env` entrou no histórico.
