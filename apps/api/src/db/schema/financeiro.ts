import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { usuario } from './acesso.js';
import { criadoEm, instante } from './colunas.js';
import { statusContaPagar, tipoLancamento, tipoRegraPagamento } from './enums.js';
import { quintal } from './quintais.js';
import { recebimento } from './recebimento.js';

/** `valor_centavos` é o valor original e nunca muda; correções são lançamentos. */
export const contaPagar = pgTable(
  'conta_pagar',
  {
    id: uuid('id').primaryKey(),
    recebimento_id: uuid('recebimento_id')
      .notNull()
      .unique()
      .references(() => recebimento.id),
    quintal_id: uuid('quintal_id')
      .notNull()
      .references(() => quintal.id),
    valor_centavos: integer('valor_centavos').notNull(),
    regra_snapshot: jsonb('regra_snapshot').notNull(),
    status: statusContaPagar('status').notNull().default('PENDENTE'),
    liberada_em: instante('liberada_em'),
    pago_em: instante('pago_em'),
    pago_por: uuid('pago_por').references(() => usuario.id),
  },
  (t) => [
    check('conta_pagar_valor_nao_negativo', sql`${t.valor_centavos} >= 0`),
    index('conta_pagar_quintal_idx').on(t.quintal_id),
  ],
);

/**
 * Correção de conta a pagar, nunca editada. Num estorno, `estorno_de` nulo = estorno do saldo
 * da conta inteira.
 */
export const lancamentoAjuste = pgTable(
  'lancamento_ajuste',
  {
    id: uuid('id').primaryKey(),
    conta_pagar_id: uuid('conta_pagar_id')
      .notNull()
      .references(() => contaPagar.id),
    tipo: tipoLancamento('tipo').notNull(),
    valor_centavos: integer('valor_centavos').notNull(),
    motivo: text('motivo').notNull(),
    criado_por: uuid('criado_por')
      .notNull()
      .references(() => usuario.id),
    estorno_de: uuid('estorno_de').references((): AnyPgColumn => lancamentoAjuste.id),
    criado_em: criadoEm(),
  },
  (t) => [
    check('lancamento_valor_nao_zero', sql`${t.valor_centavos} <> 0`),
    check(
      'lancamento_estorno_de_so_em_estorno',
      sql`${t.tipo} = 'estorno' OR ${t.estorno_de} IS NULL`,
    ),
    index('lancamento_conta_idx').on(t.conta_pagar_id),
  ],
);

export const regraPagamento = pgTable(
  'regra_pagamento',
  {
    id: uuid('id').primaryKey(),
    tipo: tipoRegraPagamento('tipo').notNull(),
    percentual: integer('percentual'),
    vigente_desde: instante('vigente_desde').notNull(),
  },
  (t) => [
    check(
      'regra_percentual_so_em_parcial',
      // `IS NOT NULL` explícito: CHECK que resulta em NULL passa.
      sql`(${t.tipo} = 'parcial' AND ${t.percentual} IS NOT NULL AND ${t.percentual} BETWEEN 1 AND 99) OR (${t.tipo} <> 'parcial' AND ${t.percentual} IS NULL)`,
    ),
  ],
);
