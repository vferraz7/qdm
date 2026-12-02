import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from './schema/index.js';

export const POOL = Symbol('POOL');
export const DB = Symbol('DB');

export type Banco = NodePgDatabase<typeof schema>;
