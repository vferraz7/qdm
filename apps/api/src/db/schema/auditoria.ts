import { bigserial, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { usuario } from './acesso.js';
import { criadoEm, instante } from './colunas.js';

/** Só INSERT: o papel `qdm_app` não tem UPDATE nem DELETE aqui. `ator_id` nulo = sistema. */
export const eventoAuditoria = pgTable(
  'evento_auditoria',
  {
    id: bigserial('id', { mode: 'bigint' }).primaryKey(),
    ator_id: uuid('ator_id').references(() => usuario.id),
    acao: text('acao').notNull(),
    entidade: text('entidade').notNull(),
    entidade_id: uuid('entidade_id').notNull(),
    antes: jsonb('antes'),
    depois: jsonb('depois'),
    em: instante('em').notNull().defaultNow(),
  },
  (t) => [index('evento_auditoria_entidade_idx').on(t.entidade, t.entidade_id)],
);

/** Resposta já dada a uma `Idempotency-Key`. `hash_requisicao` detecta a chave reaproveitada em outra requisição. */
export const idempotencia = pgTable('idempotencia', {
  chave: text('chave').primaryKey(),
  usuario_id: uuid('usuario_id')
    .notNull()
    .references(() => usuario.id),
  hash_requisicao: text('hash_requisicao').notNull(),
  resposta: jsonb('resposta').notNull(),
  criado_em: criadoEm(),
});
