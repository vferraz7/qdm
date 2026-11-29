# Plataforma QDM — Plano de implementação

**Data:** 2026-11-29
**Base:** `docs/plans/2026-11-29-plataforma-qdm-design.md` e o doc "Plataforma QDM — User stories"
**Como usar:** cada tarefa cabe numa sessão do Claude Code. Uma tarefa por sessão, `/clear` entre elas.

## Antes de começar

**Pré-requisito:** a revisão das user stories (coluna Revisão) está fechada. Histórias marcadas como Remover saem deste plano; as marcadas como Ajustar são atualizadas antes da tarefa que as implementa.

**Decisões técnicas assumidas (troque aqui se discordar):**

| Decisão | Escolha | Por quê | Alternativa |
|---|---|---|---|
| ORM / SQL | Drizzle | Controle de SQL para `FOR UPDATE`, papéis do banco e migrações legíveis | Prisma (mais abstração, menos controle de lock) |
| Testes | Vitest + fast-check + Testcontainers | Rápido, TypeScript nativo, Postgres real | Jest |
| Validação | Zod em `packages/domain` | Mesmo schema em API, web e app | — |
| Fila | pg-boss | Sem infraestrutura extra | SQS |
| Mobile offline | expo-sqlite + fila própria (outbox) | Controle total da sincronização | WatermelonDB |
| SMS | Provedor atrás de `SmsProvider` | Escolha final depende de preço no Brasil | — |
| Hospedagem | A definir (sugestão: AWS, pela familiaridade) | — | Render, Fly.io |

**Template de prompt para cada tarefa:**

```
Tarefa <ID> do plano docs/plans/2026-11-29-plataforma-qdm-implementacao.md.
Histórias: <US-x.y>. Leia só as seções do design citadas na tarefa.
Comece em modo de planejamento. Escreva os testes primeiro, depois implemente até passarem.
Não mexa em arquivos fora da lista da tarefa sem me perguntar.
```

**Modelo por tarefa:** indicado em cada uma. Padrão: Sonnet. Opus onde há regra crítica ou concorrência.

---

## Fase 0 — Fundação

### T0.1 — Monorepo e ferramentas · Sonnet
- **Arquivos:** `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.eslintrc`, `.prettierrc`, `apps/*/package.json`, `packages/*/package.json`
- **Passos:** pnpm workspaces → Turborepo com tarefas `build`, `test`, `lint`, `typecheck` → TypeScript estrito → ESLint + Prettier.
- **Pronto quando:** `pnpm build && pnpm test && pnpm lint` passam com pacotes vazios.
- **Commit:** `chore: monorepo base`

### T0.2 — Postgres local e Testcontainers · Sonnet
- **Arquivos:** `docker-compose.yml`, `apps/api/test/setup/db.ts`
- **Passos:** Postgres 16 no compose → helper que sobe um container por suíte e aplica migrações.
- **Pronto quando:** um teste de exemplo cria uma tabela e lê dela dentro do container.
- **Commit:** `chore: postgres local e testcontainers`

### T0.3 — CI · Sonnet
- **Arquivos:** `.github/workflows/ci.yml`
- **Passos:** cache do pnpm → `turbo run lint typecheck test --filter=...[origin/main]` → serviço Docker para Testcontainers.
- **Pronto quando:** um PR de teste roda o pipeline verde.
- **Commit:** `ci: pipeline de PR`

### T0.4 — Hook de saída de testes e CLAUDE.md · Sonnet
- **Arquivos:** `CLAUDE.md`, `.claude/settings.json`, `.claude/hooks/filtrar-testes.sh`
- **Passos:** hook `PreToolUse` que filtra a saída de `pnpm test` para mostrar só as falhas.
- **Pronto quando:** `/hooks` mostra o hook e um teste quebrado aparece resumido.
- **Commit:** `chore: configuração do claude code`

---

## Fase 1 — Domínio (`packages/domain`)

Sem banco, sem HTTP. É a fase mais importante: tudo depois usa estas regras.

### T1.1 — Valores: dinheiro e quantidade · Opus
- **Design:** seção 3 (convenções)
- **Arquivos:** `packages/domain/src/valores/{centavos,gramas,calculo}.ts` + testes
- **Testes primeiro:** propriedades com fast-check: `total(qtd, unitario)` nunca negativo; arredondamento determinístico (meio para cima); `gramas` só inteiros não negativos; conversão kg ↔ g sem perda.
- **Pronto quando:** testes de propriedade passam com 1.000 execuções.
- **Commit:** `feat(domain): valores de dinheiro e quantidade`

### T1.2 — Máquina de estados do lote · Opus
- **Histórias:** US-4.1, 4.2, 4.3, 4.6, 5.1, 5.2
- **Arquivos:** `packages/domain/src/lote/{estados,transicoes,schemas}.ts` + testes
- **Testes primeiro:** tabela de todas as transições (válidas passam, inválidas lançam erro tipado); `PREVISTO` sem `item_catalogo`; `DISPONIVEL` exige item e quantidade; reduzir abaixo do comprometido é recusado; expiração ao fim da janela.
- **Commit:** `feat(domain): ciclo do lote`

### T1.3 — Alocação e travamento de preço · Opus
- **Histórias:** US-5.4, 7.3, 7.4, 7.5, 7.7, 8.6
- **Arquivos:** `packages/domain/src/alocacao/*` + testes
- **Testes primeiro:** `PROPOSTA` sem preço; aceite copia `preco_id` e valor; mudar preço depois não altera; soma de alocações ativas ≤ saldo; cancelar devolve saldo; vincular compra avulsa a chamada mantém o preço.
- **Commit:** `feat(domain): alocação e travamento de preço`

### T1.4 — Recebimento e conta a pagar · Opus
- **Histórias:** US-8.1, 8.3, 8.4, 9.1, 9.4
- **Arquivos:** `packages/domain/src/recebimento/*`, `packages/domain/src/financeiro/*` + testes
- **Testes primeiro:** ajuste exige motivo quando aceita ≠ declarada; aceita + recusada ≤ declarada; valor = aceita × travado; regras de liberação (na entrega, no recebimento do contrato, parcial com percentual); ajuste e estorno nunca alteram o original.
- **Commit:** `feat(domain): recebimento e financeiro`

### T1.5 — Catálogo de permissões e papéis padrão · Sonnet
- **Histórias:** US-1.3, 1.4, 1.6
- **Arquivos:** `packages/domain/src/acesso/{permissoes,papeis-padrao,conflitos}.ts` + testes
- **Testes primeiro:** cada papel padrão tem o conjunto esperado; detector de conflito acusa papel com `preco.editar` + `pagamento.registrar`.
- **Commit:** `feat(domain): permissões e papéis padrão`

---

## Fase 2 — API base

### T2.1 — Esquema e migrações · Opus
- **Design:** seção 3 inteira
- **Arquivos:** `apps/api/src/db/schema/*.ts`, `apps/api/drizzle/*`
- **Passos:** tabelas e enums → `UNIQUE` e FKs → papel `qdm_app` sem UPDATE/DELETE em `preco` e `evento_auditoria`.
- **Testes primeiro:** com o papel `qdm_app`, UPDATE e DELETE em `preco` e `evento_auditoria` falham.
- **Commit:** `feat(api): esquema inicial`

### T2.2 — NestJS, configuração e saúde · Sonnet
- **Arquivos:** `apps/api/src/{main,app.module}.ts`, `config/`, `health/`
- **Pronto quando:** `GET /health` responde, com verificação do banco; OpenAPI publicado em `/docs`.
- **Commit:** `feat(api): base nestjs`

### T2.3 — Auditoria e idempotência · Opus
- **Arquivos:** `apps/api/src/auditoria/*`, `apps/api/src/comum/idempotencia/*`
- **Passos:** serviço que grava `evento_auditoria` na mesma transação da mudança → interceptor de idempotência pelo cabeçalho `Idempotency-Key`.
- **Testes primeiro:** mudança + evento ficam juntos ou nenhum dos dois; mesma chave 3 vezes → 1 registro e a mesma resposta.
- **Commit:** `feat(api): auditoria e idempotência`

### T2.4 — Login por SMS e sessões · Sonnet
- **Histórias:** US-1.2, 1.5
- **Arquivos:** `apps/api/src/acesso/auth/*`, `SmsProvider` + implementação falsa para testes
- **Testes primeiro:** código expira em 5 min; limite de tentativas; usuário desativado tem sessões revogadas.
- **Commit:** `feat(api): login por sms`

### T2.5 — Guarda de permissões · Opus
- **Histórias:** US-1.3, 1.4
- **Arquivos:** `apps/api/src/acesso/permissoes/*`, `apps/api/test/matriz-permissoes.spec.ts`
- **Passos:** decorator `@Requer('preco.editar')` → guarda que consulta permissões no banco a cada requisição (com cache curto por requisição).
- **Testes primeiro:** matriz papel padrão × endpoint em tabela; o teste cresce a cada endpoint novo.
- **Commit:** `feat(api): guarda de permissões`

---

## Fase 3 — Cadastros (épicos 1, 2 e 3)

| Tarefa | Histórias | Modelo | Pronto quando |
|---|---|---|---|
| T3.1 Papéis e atribuições | US-1.3, 1.4, 1.6 | Sonnet | CRUD de papéis; aviso de conflito; mudanças auditadas |
| T3.2 Convites | US-1.1 | Sonnet | Criar, reenviar, cancelar; expira em 7 dias; aceite vincula ao quintal |
| T3.3 Quintais e CAF | US-2.1, 2.4, 2.5 | Sonnet | CRUD; suspensão com motivo bloqueia lançamentos |
| T3.4 Painel e alertas de CAF | US-2.2, 2.3 | Sonnet | Contagem por situação; tarefa diária gera aviso 60 dias antes |
| T3.5 Catálogo | US-3.1, 3.2, 3.7 | Sonnet | Produto, forma, logística, item único; desativação |
| T3.6 Preços e histórico | US-3.3, 3.4, 3.6 | Opus | Só INSERT; vigente = último ≤ agora; histórico exportável |

Commit por tarefa: `feat(api): <assunto>`.

## Fase 4 — Ciclo do produto (épicos 4, 5, 7 e 8)

| Tarefa | Histórias | Modelo | Pronto quando |
|---|---|---|---|
| T4.1 Previsões | US-4.1, 4.2, 4.6 | Sonnet | CRUD; tarefa diária expira previsões vencidas |
| T4.2 Lotes disponíveis | US-4.3, 5.1, 5.2, 5.3, 5.6 | Sonnet | "Já tenho" liga à previsão; saldo livre correto |
| T4.3 Aceite e recusa de oferta | US-5.4, 5.5 | **Opus** | Teste com 20 aceites concorrentes nunca passa do saldo |
| T4.4 Contratos | US-7.1, 7.8 | Sonnet | Contrato com itens; acompanhamento contratado × comprometido × entregue |
| T4.5 Chamadas e propostas | US-7.2, 7.3, 7.4, 7.5, 7.6, 7.7 | **Opus** | Destinatários corretos; `ATENDIDA` automática; encerramento recusa pendentes |
| T4.6 Recebimento | US-8.1, 8.2, 8.3, 8.4, 8.5, 8.6 | **Opus** | Controle por versão; ajuste exige motivo; gera `conta_pagar` na mesma transação |
| T4.7 Fluxo completo | — | Sonnet | Teste de integração: convite → previsão → disponível → chamada → proposta → aceite → recebimento ajustado → conta a pagar com valor exato |

## Fase 5 — Financeiro (épico 9)

| Tarefa | Histórias | Modelo | Pronto quando |
|---|---|---|---|
| T5.1 Regras e liberação | US-9.1 | Opus | Snapshot da regra; liberação por evento (recebimento, conta a receber paga) |
| T5.2 Contas a pagar e Pix | US-9.2, 9.3, 9.6 | Sonnet | Baixa com comprovante; visão do produtor |
| T5.3 Ajustes e estornos | US-9.4 | Opus | Original intocado; saldo = original + ajustes |
| T5.4 Contas a receber e resultado | US-9.5, 9.7 | Sonnet | Atraso sinalizado; resultado por contrato |
| T5.5 Exportação | US-9.8 | Sonnet | CSV por período |

## Fase 6 — Avisos e painéis (épicos 10 e 11)

| Tarefa | Histórias | Modelo | Pronto quando |
|---|---|---|---|
| T6.1 Caixa de avisos e push | US-10.1, 10.2, 10.3 | Sonnet | Todo evento relevante gera aviso; push via Expo pela fila |
| T6.2 Aviso geral | US-10.4 | Sonnet | Envio para todos, por produto ou seleção |
| T6.3 Painel de pendências | US-11.1 | Sonnet | Contadores e links corretos |
| T6.4 Indicadores e relatórios | US-4.5, 11.2, 11.3 | Sonnet | Previsto × disponível × entregue; produção e renda exportáveis |
| T6.5 Consulta de auditoria | US-11.4, 11.5 | Sonnet | Filtros; antes/depois; destaque de permissões |

## Fase 7 — Web (`apps/web`)

Antes da T7.1: gerar `packages/api-client` a partir do OpenAPI.

| Tarefa | Escopo | Modelo |
|---|---|---|
| T7.1 Base | Next.js, login SMS, layout, guarda por permissão no cliente | Sonnet |
| T7.2 Cadastros | Papéis, convites, quintais, catálogo, preços | Sonnet |
| T7.3 Operação | Lotes, chamadas, propostas, recebimentos | Sonnet |
| T7.4 Financeiro | Contas a pagar e a receber, Pix, ajustes | Sonnet |
| T7.5 Painéis e auditoria | Pendências, indicadores, auditoria | Sonnet |
| T7.6 Produtor no notebook | Previsão, lote, resposta a chamada, entrega, recebíveis | Sonnet |
| T7.7 E2E | Playwright: chamada → aceite → recebimento ajustado → Pix | Sonnet |

## Fase 8 — Mobile (`apps/mobile`) e offline (épico 12)

| Tarefa | Histórias | Modelo | Pronto quando |
|---|---|---|---|
| T8.1 Base Expo | US-1.2 | Sonnet | Login SMS, navegação, botões grandes, tema |
| T8.2 Fila offline (outbox) | US-12.1, 12.2, 12.3 | **Opus** | Ações em SQLite com UUID + chave; envio ao reconectar; status por item |
| T8.3 Cache de leitura | US-12.4, 3.4 | Sonnet | Preços, lotes, chamadas com data da última atualização |
| T8.4 Telas do produtor | US-4.x, 5.x, 7.3, 7.4, 8.1, 9.6 | Sonnet | Fluxos completos, online e offline |
| T8.5 Operador de campo | US-12.5 | Sonnet | Seletor de quintal; origem registrada |
| T8.6 Push e avisos | US-10.1, 10.2 | Sonnet | Toque no push abre a tela certa |
| T8.7 E2E | — | Sonnet | Maestro: lançar em modo avião → reconectar → sincronizado |

## Fase 9 — Voz (épico 6)

| Tarefa | Histórias | Modelo | Pronto quando |
|---|---|---|---|
| T9.1 Conjunto de referência | — | Sonnet | ~50 frases reais gravadas com a QDM, transcritas e anotadas por campo |
| T9.2 Providers e extração | US-6.5 | **Opus** | Interfaces + implementação real; extração em JSON validado por Zod contra o catálogo; áudio nunca persistido |
| T9.3 Fluxo na API | US-6.4, 6.6 | Sonnet | Tarefa na fila; status; transcrição registrada; falha apaga o áudio |
| T9.4 Gravação e cartão no app | US-6.1, 6.2, 6.3 | Sonnet | Até 60 s; offline; cartão editável com campos destacados |
| T9.5 Avaliação | — | Sonnet | Script mede acerto por campo no conjunto de referência; meta combinada com a QDM |

## Fase 10 — Piloto

- Deploy de produção, backups conferidos, publicação nas lojas (contas Apple e Google).
- Cadastro do catálogo e preços reais com a Vânia.
- 2 ou 3 quintais por 4 semanas. Métricas: % de lançamentos sem ajuda, % de cartões de voz sem correção, previsto × entregue.

## Fase 2 do produto (fora deste plano)

US-1.6 (se removida do MVP), 2.6, 3.8, 6.7 (WhatsApp), 8.7, 9.9 (Pix integrado), 10.5.

## Ordem e paralelismo

```
Fase 0 → Fase 1 → Fase 2 → Fase 3 → Fase 4 → Fase 5 → Fase 6
                                         ├→ Fase 7 (web)      ┐
                                         └→ Fase 8 (mobile)   ┴→ Fase 9 → Fase 10
```

Web e mobile podem andar em paralelo (worktrees separados) depois da Fase 4, com o `api-client` gerado.
