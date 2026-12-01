import { date, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { usuario } from './acesso.js';
import { produto } from './catalogo.js';
import { statusQuintal } from './enums.js';

export const quintal = pgTable('quintal', {
  id: uuid('id').primaryKey(),
  nome: text('nome').notNull(),
  responsavel_id: uuid('responsavel_id')
    .notNull()
    .references(() => usuario.id),
  localizacao: text('localizacao').notNull(),
  caf_numero: text('caf_numero'),
  caf_validade: date('caf_validade', { mode: 'date' }),
  status: statusQuintal('status').notNull().default('ativo'),
  motivo_suspensao: text('motivo_suspensao'),
});

/** US-2.6, fase 2. */
export const quintalProduto = pgTable(
  'quintal_produto',
  {
    quintal_id: uuid('quintal_id')
      .notNull()
      .references(() => quintal.id),
    produto_id: uuid('produto_id')
      .notNull()
      .references(() => produto.id),
  },
  (t) => [primaryKey({ columns: [t.quintal_id, t.produto_id] })],
);
