import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { usuario } from './acesso.js';
import { itemCatalogo, preco, produto } from './catalogo.js';
import { instante } from './colunas.js';
import { chamada } from './contratos.js';
import { estadoAlocacao, estadoLote, origemLote } from './enums.js';
import { quintal } from './quintais.js';

export const lote = pgTable(
  'lote',
  {
    id: uuid('id').primaryKey(),
    quintal_id: uuid('quintal_id')
      .notNull()
      .references(() => quintal.id),
    produto_id: uuid('produto_id')
      .notNull()
      .references(() => produto.id),
    item_catalogo_id: uuid('item_catalogo_id').references(() => itemCatalogo.id),
    estado: estadoLote('estado').notNull(),
    qtd_estimada_g: integer('qtd_estimada_g'),
    qtd_disponivel_g: integer('qtd_disponivel_g'),
    janela_inicio: instante('janela_inicio').notNull(),
    janela_fim: instante('janela_fim').notNull(),
    disponivel_ate: instante('disponivel_ate'),
    origem: origemLote('origem').notNull(),
    lancado_por: uuid('lancado_por')
      .notNull()
      .references(() => usuario.id),
    lote_previsao_id: uuid('lote_previsao_id').references((): AnyPgColumn => lote.id),
    versao: integer('versao').notNull().default(1),
  },
  (t) => [
    check('lote_qtd_estimada_positiva', sql`${t.qtd_estimada_g} > 0`),
    check('lote_qtd_disponivel_positiva', sql`${t.qtd_disponivel_g} > 0`),
    check('lote_janela_valida', sql`${t.janela_inicio} <= ${t.janela_fim}`),
    check('lote_versao_positiva', sql`${t.versao} > 0`),
    index('lote_quintal_idx').on(t.quintal_id),
  ],
);

export const alocacao = pgTable(
  'alocacao',
  {
    id: uuid('id').primaryKey(),
    lote_id: uuid('lote_id')
      .notNull()
      .references(() => lote.id),
    chamada_id: uuid('chamada_id').references(() => chamada.id),
    qtd_g: integer('qtd_g').notNull(),
    // Preço travado no aceite: cópia do `preco` vigente, nunca recalculada.
    preco_id: uuid('preco_id').references(() => preco.id),
    valor_unitario_centavos: integer('valor_unitario_centavos'),
    estado: estadoAlocacao('estado').notNull(),
    aceita_por: uuid('aceita_por').references(() => usuario.id),
    aceita_em: instante('aceita_em'),
  },
  (t) => [
    check('alocacao_qtd_positiva', sql`${t.qtd_g} > 0`),
    check('alocacao_valor_nao_negativo', sql`${t.valor_unitario_centavos} >= 0`),
    index('alocacao_lote_idx').on(t.lote_id),
  ],
);
