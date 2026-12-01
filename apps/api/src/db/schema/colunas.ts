import { timestamp } from 'drizzle-orm/pg-core';

/** Data e hora com fuso, lida como `Date`. */
export const instante = (nome: string) => timestamp(nome, { withTimezone: true, mode: 'date' });

/** `criado_em` preenchido pelo banco. */
export const criadoEm = () => instante('criado_em').notNull().defaultNow();
