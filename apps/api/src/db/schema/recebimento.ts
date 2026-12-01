import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { usuario } from './acesso.js';
import { criadoEm } from './colunas.js';
import { estadoRecebimento, tipoAnexo } from './enums.js';
import { alocacao } from './ofertas.js';

export const recebimento = pgTable(
  'recebimento',
  {
    id: uuid('id').primaryKey(),
    alocacao_id: uuid('alocacao_id')
      .notNull()
      .unique()
      .references(() => alocacao.id),
    qtd_declarada_g: integer('qtd_declarada_g').notNull(),
    qtd_aceita_g: integer('qtd_aceita_g'),
    qtd_recusada_g: integer('qtd_recusada_g'),
    motivo: text('motivo'),
    estado: estadoRecebimento('estado').notNull().default('DECLARADO'),
    conferido_por: uuid('conferido_por').references(() => usuario.id),
    versao: integer('versao').notNull().default(1),
  },
  (t) => [
    check('recebimento_qtd_declarada_positiva', sql`${t.qtd_declarada_g} > 0`),
    check('recebimento_qtd_aceita_nao_negativa', sql`${t.qtd_aceita_g} >= 0`),
    check('recebimento_qtd_recusada_nao_negativa', sql`${t.qtd_recusada_g} >= 0`),
    check('recebimento_versao_positiva', sql`${t.versao} > 0`),
  ],
);

/** US-8.7, fase 2. */
export const contestacao = pgTable('contestacao', {
  id: uuid('id').primaryKey(),
  recebimento_id: uuid('recebimento_id')
    .notNull()
    .references(() => recebimento.id),
  texto: text('texto').notNull(),
  resposta: text('resposta'),
  criado_em: criadoEm(),
});

/** Arquivo ligado a qualquer entidade; sem FK porque `entidade` diz a tabela. */
export const anexo = pgTable('anexo', {
  id: uuid('id').primaryKey(),
  entidade: text('entidade').notNull(),
  entidade_id: uuid('entidade_id').notNull(),
  tipo: tipoAnexo('tipo').notNull(),
  url: text('url').notNull(),
});
