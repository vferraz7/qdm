import { boolean, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { criadoEm, instante } from './colunas.js';
import { tipoUsuario } from './enums.js';
import { quintal } from './quintais.js';

export const usuario = pgTable('usuario', {
  id: uuid('id').primaryKey(),
  telefone: text('telefone').notNull().unique(),
  nome: text('nome').notNull(),
  tipo: tipoUsuario('tipo').notNull(),
  ativo: boolean('ativo').notNull().default(true),
  criado_em: criadoEm(),
});

export const papel = pgTable('papel', {
  id: uuid('id').primaryKey(),
  nome: text('nome').notNull().unique(),
  descricao: text('descricao').notNull(),
  padrao: boolean('padrao').notNull().default(false),
});

/** Códigos do catálogo fixo `PERMISSOES` de packages/domain. */
export const permissao = pgTable('permissao', {
  id: uuid('id').primaryKey(),
  codigo: text('codigo').notNull().unique(),
});

export const papelPermissao = pgTable(
  'papel_permissao',
  {
    papel_id: uuid('papel_id')
      .notNull()
      .references(() => papel.id, { onDelete: 'cascade' }),
    permissao_id: uuid('permissao_id')
      .notNull()
      .references(() => permissao.id),
  },
  (t) => [primaryKey({ columns: [t.papel_id, t.permissao_id] })],
);

export const usuarioPapel = pgTable(
  'usuario_papel',
  {
    usuario_id: uuid('usuario_id')
      .notNull()
      .references(() => usuario.id),
    papel_id: uuid('papel_id')
      .notNull()
      .references(() => papel.id),
  },
  (t) => [primaryKey({ columns: [t.usuario_id, t.papel_id] })],
);

export const convite = pgTable('convite', {
  id: uuid('id').primaryKey(),
  telefone: text('telefone').notNull(),
  quintal_id: uuid('quintal_id')
    .notNull()
    .references(() => quintal.id),
  criado_por: uuid('criado_por')
    .notNull()
    .references(() => usuario.id),
  expira_em: instante('expira_em').notNull(),
  aceito_em: instante('aceito_em'),
  cancelado_em: instante('cancelado_em'),
});
