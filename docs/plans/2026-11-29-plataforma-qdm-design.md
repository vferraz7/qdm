# Plataforma QDM — Design aprovado

**Data:** 2026-11-29
**Organização:** Quintais da Mata (QDM), Bertioga (SP)
**User stories:** doc "Plataforma QDM — User stories" (78 histórias, 12 épicos). IDs no formato `US-<épico>.<n>`.

## 1. Contexto e decisões

A plataforma liga os quintais produtivos **somente à QDM**. A QDM compra dos quintais e revende para órgãos públicos, terceiro setor e licitações. O produtor nunca vê órgãos, contratos ou outros quintais.

| Tema | Decisão |
|---|---|
| Comprador | Só a QDM |
| Fluxo | Oferta espontânea + chamadas da QDM + previsão de colheita |
| Ciclo do produto | Previsão → Disponível → Comprometido → Entregue |
| Preços | Gestão cadastra cada combinação (produto + forma + logística). Igual para todos os quintais. Trava no aceite. Histórico imutável |
| Pagamento ao produtor | Regra de liberação configurável. A plataforma registra; o Pix é feito fora |
| Interfaces | App nativo (React Native + Expo) para o produtor; web (Next.js) para a equipe e produtores no notebook |
| Voz com IA | No app agora; WhatsApp na fase 2. Cartão de confirmação obrigatório. Áudio não é guardado |
| Acesso | Papéis configuráveis com modelos de fábrica; log de auditoria que ninguém apaga |
| Entrada de quintais | Só por convite, com CAF e validade |
| Recebimento | Produtor declara; QDM confirma ou ajusta com motivo |
| Contratos e contas a receber | Existem, mas só no painel da equipe |

**Fora do escopo agora:** pagamento integrado, WhatsApp, chat, multi-organização, relatórios além do épico 11.

**Dependências externas em aberto:** regra de comercialização (associação ou cooperativa), CNPJ, exigência de nota fiscal de produtor rural, percentual de CAF para o PNAE.

## 2. Arquitetura

```
monorepo (pnpm + Turborepo)
├── apps/mobile   → React Native + Expo (produtor)
├── apps/web      → Next.js (equipe + produtor no notebook)
├── apps/api      → NestJS, monólito modular
└── packages/
    ├── domain       → tipos, validações (Zod), máquinas de estado, regras de preço e pagamento
    └── api-client   → cliente tipado gerado do OpenAPI
```

**Módulos da API:** `quintais` · `acesso` · `catalogo-precos` · `ofertas-previsoes` · `chamadas-contratos` · `recebimento` · `financeiro` · `auditoria` · `ia-voz` · `notificacoes`.

**Infraestrutura:**
- PostgreSQL gerenciado, um banco. Backup contínuo com restauração para um ponto no tempo.
- Login por telefone com código SMS (provedor atrás de interface).
- Armazenamento de arquivos (ex.: S3) para fotos, notas fiscais e comprovantes. Áudio não é persistido.
- Fila de tarefas no Postgres (pg-boss) para voz e notificações.
- Push via Expo Notifications, mais caixa de avisos no app como fonte confiável.
- IA atrás de `TranscricaoProvider` e `ExtracaoProvider`. Fornecedor de transcrição com retenção zero.

`packages/domain` é a peça central: as regras são escritas uma vez. A API as aplica de forma definitiva; app e web usam as mesmas regras para validar antes de enviar, inclusive offline.

## 3. Modelo de dados

```text
usuario          id uuid PK · telefone UNIQUE · nome · tipo enum(produtor, equipe) · ativo · criado_em
papel            id · nome UNIQUE · descricao · padrao bool
permissao        id · codigo UNIQUE (ex.: 'preco.editar', 'pagamento.registrar', 'auditoria.ler')
papel_permissao  papel_id · permissao_id                               PK composta
usuario_papel    usuario_id · papel_id                                 PK composta
convite          id · telefone · quintal_id · criado_por · expira_em · aceito_em? · cancelado_em?

quintal          id · nome · responsavel_id → usuario · localizacao · caf_numero? · caf_validade?
                 · status enum(ativo, suspenso) · motivo_suspensao?
quintal_produto  quintal_id · produto_id                               (US-2.6, fase 2)

produto          id · nome · unidade enum(kg, unidade, maco) · ativo
forma            id · nome
logistica        id · nome
item_catalogo    id · produto_id · forma_id · logistica_id · ativo     UNIQUE(produto, forma, logistica)
preco            id · item_catalogo_id · valor_centavos · vigente_desde · criado_por   -- só INSERT

lote             id · quintal_id · produto_id · item_catalogo_id? · estado enum(PREVISTO, DISPONIVEL, ENCERRADO, CANCELADO, EXPIRADO)
                 · qtd_estimada_g? · qtd_disponivel_g? · janela_inicio · janela_fim · disponivel_ate?
                 · origem enum(app, web, voz, operador) · lancado_por · lote_previsao_id? · versao
alocacao         id · lote_id · chamada_id? · qtd_g · preco_id? · valor_unitario_centavos?
                 · estado enum(PROPOSTA, COMPROMETIDA, ENTREGUE, CANCELADA, RECUSADA) · aceita_por? · aceita_em?
recebimento      id · alocacao_id UNIQUE · qtd_declarada_g · qtd_aceita_g? · qtd_recusada_g? · motivo?
                 · estado enum(DECLARADO, CONFIRMADO, AJUSTADO) · conferido_por? · versao
contestacao      id · recebimento_id · texto · resposta? · criado_em    (US-8.7, fase 2)
anexo            id · entidade · entidade_id · tipo enum(foto, nf, comprovante) · url

contrato         id · orgao · numero_licitacao · vigencia_inicio · vigencia_fim · valor_centavos
contrato_item    contrato_id · item_catalogo_id · qtd_g
chamada          id · contrato_id? · item_catalogo_id · qtd_necessaria_g · prazo · estado enum(ABERTA, ATENDIDA, ENCERRADA)

conta_receber    id · contrato_id · valor_centavos · vencimento · status · recebido_em?
conta_pagar      id · recebimento_id UNIQUE · quintal_id · valor_centavos · regra_snapshot jsonb
                 · status enum(PENDENTE, LIBERADA, PAGA) · liberada_em? · pago_em? · pago_por?
lancamento_ajuste id · conta_pagar_id · tipo enum(ajuste, estorno) · valor_centavos (±) · motivo · criado_por
                 · estorno_de? → lancamento_ajuste (nulo em estorno = estorno do saldo da conta)
regra_pagamento  id · tipo enum(na_entrega, no_recebimento_contrato, parcial) · percentual? · vigente_desde

aviso            id · usuario_id · tipo · titulo · corpo · link · lido_em?
entrada_voz      id · usuario_id · quintal_id · transcricao? · extracao jsonb? · campos_corrigidos jsonb?
                 · status enum(PENDENTE, PROCESSADA, CONFIRMADA, DESCARTADA, ERRO) · lote_id? · alocacao_id?
evento_auditoria id bigserial · ator_id · acao · entidade · entidade_id · antes jsonb · depois jsonb · em   -- só INSERT
idempotencia     chave PK · usuario_id · resposta jsonb · criado_em
```

**Convenções:** dinheiro em centavos (inteiro); quantidade em gramas (inteiro); IDs UUID gerados no cliente quando offline.

**Decisões de 2026-12-01 (T1.4):**
- **Só kg no piloto.** Valor = `qtd_g × preço por kg ÷ 1000`. Produto `unidade`/`maco` não tem cálculo de pagamento (`UNIDADE_NAO_SUPORTADA`).
- **A plataforma só registra valores entre a QDM e o quintal.** Não guarda o que a QDM recebe de órgãos ou do terceiro setor. `no_recebimento_contrato` é só o fato "a QDM recebeu deste contrato", marcado pelo Financeiro. `contrato.valor_centavos` e `conta_receber.valor_centavos` ficam para revisão na fase 4–5.
- **Regra `parcial`:** libera `percentual`% na conferência e o resto quando a QDM recebe do contrato.
- **Aceita pode passar do comprometido** na conferência; é paga no preço travado e não mexe no saldo do lote.

**Invariantes garantidas no banco:**

| Regra | Garantia |
|---|---|
| Preço nunca muda | Papel do banco da aplicação sem UPDATE/DELETE em `preco` |
| Auditoria imutável | Papel da aplicação sem UPDATE/DELETE em `evento_auditoria` |
| Preço trava no aceite | `alocacao` copia `preco_id` e `valor_unitario_centavos` no aceite |
| Não alocar além do saldo | Soma das alocações ativas ≤ `qtd_disponivel_g`, com `SELECT … FOR UPDATE` no lote |
| Um pagamento por recebimento | `conta_pagar.recebimento_id UNIQUE` |
| Valor correto | `valor = qtd_aceita_g × valor_unitario ÷ 1000`, calculado no servidor |
| Regra de pagamento estável | `conta_pagar.regra_snapshot` |

## 4. Fluxos

1. **Convite:** Gestão cadastra quintal + telefone → SMS com link → login por código → convite aceito.
2. **Previsão:** produtor informa produto, quantidade estimada e janela → `lote PREVISTO` → painel de capacidade.
3. **Disponível:** "Já tenho" ou novo → escolhe forma e logística, vê preço vigente → `lote DISPONIVEL` → Gestão notificada.
4. **Voz:** grava → envia quando houver conexão → transcrição → extração contra o catálogo → push "Confere?" → cartão editável → confirma → fluxo 2 ou 3 (ou resposta a chamada).
5. **Compra avulsa:** Gestão aceita lote total ou parcialmente → `alocacao COMPROMETIDA` com preço travado.
6. **Chamada:** Gestão cria → quintais com lote ou previsão do produto recebem push → produtor responde → `alocacao PROPOSTA` → Gestão aceita → `COMPROMETIDA`. Comprometido ≥ necessário → chamada `ATENDIDA`.
7. **Recebimento:** produtor declara → `DECLARADO` → QDM confirma ou ajusta com motivo → `conta_pagar`.
8. **Pagamento:** regra libera → Financeiro registra Pix + comprovante → `PAGA`.
9. **Mudança de preço:** novo `preco` → aviso a todos → alocações comprometidas não mudam.

Toda ação que cria ou altera dados gera `evento_auditoria`.

## 5. Erros, offline e casos-limite

- **Offline:** fila local SQLite com UUID e chave de idempotência. Status pendente / sincronizado / recusado com motivo. O servidor decide conflitos; sem mesclagem automática.
- **Preço offline:** exibido com a data da última atualização. Sem risco, pois só trava no aceite.
- **Concorrência:** lock no lote nas alocações; controle por versão no recebimento.
- **Voz:** o áudio é apagado no app após confirmação de envio e no servidor logo após a transcrição, inclusive em falha. Falha → "Não consegui entender" (regravar ou lançar manualmente). Campos com baixa confiança destacados. Unidade inválida exige escolha.
- **Financeiro:** correções por lançamento de ajuste ou estorno, nunca edição.
- **Notificações:** push + caixa de avisos; SMS só para convite e código.
- **Acesso:** código SMS com limite de tentativas e expiração; desativação revoga sessões; permissões consultadas no servidor a cada requisição.

## 6. Testes

1. **Domínio:** unitários para máquinas de estado; testes de propriedade (fast-check) para valores; travamento de preço.
2. **API:** integração com Postgres real (Testcontainers): sobrealocação concorrente, idempotência, imutabilidade de `preco` e `evento_auditoria` via papel do banco, matriz papel × endpoint, fluxo completo.
3. **IA de voz:** mocks nos testes; conjunto de referência com ~50 frases reais e acerto por campo.
4. **Ponta a ponta:** Maestro (mobile, incluindo modo avião) e Playwright (web).
5. **Piloto:** Vânia + 2 ou 3 quintais por 4 semanas, com critérios combinados.

CI: GitHub Actions, Turborepo rodando só o que mudou, testes de banco a cada PR.
