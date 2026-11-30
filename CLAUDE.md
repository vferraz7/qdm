# Plataforma QDM

Plataforma da Quintais da Mata (QDM), associação de Bertioga (SP). Liga quintais produtivos **somente à QDM**: o produtor oferece e prevê colheitas, a QDM compra e revende a órgãos públicos.

- Design: `docs/plans/2026-11-29-plataforma-qdm-design.md`
- Plano: `docs/plans/2026-11-29-plataforma-qdm-implementacao.md`
- User stories: IDs `US-<épico>.<n>` (doc externo "Plataforma QDM — User stories")

Leia só as seções do design que a tarefa cita. Não leia o design inteiro sem necessidade.

## Estrutura

```
apps/api       NestJS, monólito modular, Drizzle + PostgreSQL
apps/web       Next.js (equipe da QDM + produtor no notebook)
apps/mobile    React Native + Expo (produtor), offline com expo-sqlite
packages/domain      regras de negócio puras: Zod, máquinas de estado, cálculos
packages/api-client  gerado do OpenAPI; não edite à mão
```

## Comandos

```
pnpm install
pnpm test                       # todos
pnpm --filter domain test       # só o domínio
pnpm --filter api test          # API (sobe Postgres via Testcontainers)
pnpm lint && pnpm typecheck
pnpm --filter api db:migrate
pnpm --filter api-client generate
```

`pnpm test` pela ferramenta Bash passa pelo hook `.claude/hooks/filtrar-testes.sh`: a saída mostra só as falhas e o resumo, e o código de saída é mantido. Para ver tudo, use `QDM_TESTES_COMPLETO=1 pnpm test`. O hook não cobre a ferramenta PowerShell, então rode os testes pela Bash.

## Regras de domínio que não podem quebrar

1. **Preço trava no aceite.** `alocacao` copia `preco_id` e `valor_unitario_centavos` quando a QDM aceita. Mudança de preço posterior não afeta alocações comprometidas.
2. **`preco` e `evento_auditoria` só aceitam INSERT.** O papel do banco `qdm_app` não tem UPDATE nem DELETE nelas. Nunca contorne isso.
3. **Toda mudança de dados gera `evento_auditoria` na mesma transação.**
4. **Não alocar além do saldo do lote.** Use `SELECT … FOR UPDATE` no lote dentro da transação.
5. **Financeiro nunca edita lançamentos.** Correção = lançamento de ajuste ou estorno ligado ao original.
6. **Valores calculados no servidor.** `conta_pagar.valor = qtd_aceita_g × valor_unitario ÷ 1000`. Nunca aceite valor vindo do cliente.
7. **Áudio nunca é persistido.** Só a transcrição. Apague o áudio após transcrever, inclusive em falha.
8. **Nada da voz é salvo sem confirmação do produtor.**
9. **Permissões são checadas no servidor a cada requisição.** Não guarde permissões no token.
10. **O produtor nunca vê contratos, órgãos ou outros quintais.**

## Convenções

- Dinheiro em centavos (`integer`); quantidade em gramas (`integer`). Nunca `float` para valores.
- IDs UUID; o app gera IDs offline.
- Escritas da API aceitam o cabeçalho `Idempotency-Key`.
- Regras de negócio ficam em `packages/domain`; a API orquestra e persiste.
- Erros de domínio são tipados (`ErroDominio` com `codigo`) e viram mensagens claras em português para o usuário.
- Código, nomes de tabelas e de domínio em português; termos técnicos comuns podem ficar em inglês.
- Commits no formato Conventional Commits: `feat(api): ...`, `fix(domain): ...`.

## Como trabalhar

- Uma tarefa do plano por sessão. Comece em modo de planejamento.
- **Testes primeiro**, depois a implementação.
- Mudanças em `packages/domain`, concorrência, permissões ou financeiro: adicione ou atualize testes de propriedade ou de integração.
- Endpoint novo: adicione a linha correspondente em `apps/api/test/matriz-permissoes.spec.ts`.
- Não mexa em arquivos fora do escopo da tarefa sem perguntar.
- Não adicione dependências novas sem perguntar.

## Instruções de compactação

Ao compactar, preserve: a tarefa e as histórias em andamento, arquivos alterados, testes que falham e decisões tomadas na sessão.
