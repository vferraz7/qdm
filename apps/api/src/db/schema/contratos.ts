import { sql } from 'drizzle-orm';
import { check, integer, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { itemCatalogo } from './catalogo.js';
import { instante } from './colunas.js';
import { estadoChamada, statusContaReceber } from './enums.js';

export const contrato = pgTable('contrato', {
  id: uuid('id').primaryKey(),
  orgao: text('orgao').notNull(),
  numero_licitacao: text('numero_licitacao').notNull(),
  vigencia_inicio: instante('vigencia_inicio').notNull(),
  vigencia_fim: instante('vigencia_fim').notNull(),
  // Opcional: a plataforma só registra valores entre a QDM e o quintal (decisão da T1.4).
  valor_centavos: integer('valor_centavos'),
});

export const contratoItem = pgTable(
  'contrato_item',
  {
    contrato_id: uuid('contrato_id')
      .notNull()
      .references(() => contrato.id),
    item_catalogo_id: uuid('item_catalogo_id')
      .notNull()
      .references(() => itemCatalogo.id),
    qtd_g: integer('qtd_g').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.contrato_id, t.item_catalogo_id] }),
    check('contrato_item_qtd_positiva', sql`${t.qtd_g} > 0`),
  ],
);

export const chamada = pgTable(
  'chamada',
  {
    id: uuid('id').primaryKey(),
    contrato_id: uuid('contrato_id').references(() => contrato.id),
    item_catalogo_id: uuid('item_catalogo_id')
      .notNull()
      .references(() => itemCatalogo.id),
    qtd_necessaria_g: integer('qtd_necessaria_g').notNull(),
    prazo: instante('prazo').notNull(),
    estado: estadoChamada('estado').notNull().default('ABERTA'),
  },
  (t) => [check('chamada_qtd_positiva', sql`${t.qtd_necessaria_g} > 0`)],
);

/** O essencial é o fato "a QDM recebeu deste contrato" (libera pagamentos). */
export const contaReceber = pgTable('conta_receber', {
  id: uuid('id').primaryKey(),
  contrato_id: uuid('contrato_id')
    .notNull()
    .references(() => contrato.id),
  valor_centavos: integer('valor_centavos'),
  vencimento: instante('vencimento'),
  status: statusContaReceber('status').notNull().default('PENDENTE'),
  recebido_em: instante('recebido_em'),
});
