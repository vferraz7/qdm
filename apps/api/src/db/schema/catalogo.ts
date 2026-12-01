import { sql } from 'drizzle-orm';
import { boolean, check, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { usuario } from './acesso.js';
import { instante } from './colunas.js';
import { unidade } from './enums.js';

export const produto = pgTable('produto', {
  id: uuid('id').primaryKey(),
  nome: text('nome').notNull(),
  unidade: unidade('unidade').notNull(),
  ativo: boolean('ativo').notNull().default(true),
});

export const forma = pgTable('forma', {
  id: uuid('id').primaryKey(),
  nome: text('nome').notNull(),
});

export const logistica = pgTable('logistica', {
  id: uuid('id').primaryKey(),
  nome: text('nome').notNull(),
});

export const itemCatalogo = pgTable(
  'item_catalogo',
  {
    id: uuid('id').primaryKey(),
    produto_id: uuid('produto_id')
      .notNull()
      .references(() => produto.id),
    forma_id: uuid('forma_id')
      .notNull()
      .references(() => forma.id),
    logistica_id: uuid('logistica_id')
      .notNull()
      .references(() => logistica.id),
    ativo: boolean('ativo').notNull().default(true),
  },
  (t) => [unique('item_catalogo_combinacao_unica').on(t.produto_id, t.forma_id, t.logistica_id)],
);

/** Só INSERT: o papel `qdm_app` não tem UPDATE nem DELETE aqui. Mudar preço = nova linha. */
export const preco = pgTable(
  'preco',
  {
    id: uuid('id').primaryKey(),
    item_catalogo_id: uuid('item_catalogo_id')
      .notNull()
      .references(() => itemCatalogo.id),
    valor_centavos: integer('valor_centavos').notNull(),
    vigente_desde: instante('vigente_desde').notNull(),
    criado_por: uuid('criado_por')
      .notNull()
      .references(() => usuario.id),
  },
  (t) => [check('preco_valor_nao_negativo', sql`${t.valor_centavos} >= 0`)],
);
