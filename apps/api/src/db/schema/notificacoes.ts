import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { usuario } from './acesso.js';
import { criadoEm, instante } from './colunas.js';

export const aviso = pgTable('aviso', {
  id: uuid('id').primaryKey(),
  usuario_id: uuid('usuario_id')
    .notNull()
    .references(() => usuario.id),
  tipo: text('tipo').notNull(),
  titulo: text('titulo').notNull(),
  corpo: text('corpo').notNull(),
  link: text('link'),
  lido_em: instante('lido_em'),
  criado_em: criadoEm(),
});
