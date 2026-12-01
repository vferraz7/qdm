import { jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { usuario } from './acesso.js';
import { criadoEm } from './colunas.js';
import { statusEntradaVoz } from './enums.js';
import { alocacao, lote } from './ofertas.js';
import { quintal } from './quintais.js';

/** Só a transcrição: o áudio nunca é persistido. */
export const entradaVoz = pgTable('entrada_voz', {
  id: uuid('id').primaryKey(),
  usuario_id: uuid('usuario_id')
    .notNull()
    .references(() => usuario.id),
  quintal_id: uuid('quintal_id')
    .notNull()
    .references(() => quintal.id),
  transcricao: text('transcricao'),
  extracao: jsonb('extracao'),
  campos_corrigidos: jsonb('campos_corrigidos'),
  status: statusEntradaVoz('status').notNull().default('PENDENTE'),
  lote_id: uuid('lote_id').references(() => lote.id),
  alocacao_id: uuid('alocacao_id').references(() => alocacao.id),
  criado_em: criadoEm(),
});
