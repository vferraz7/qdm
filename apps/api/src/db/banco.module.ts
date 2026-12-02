import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { CONFIG, type Config } from '../config/config.js';
import * as schema from './schema/index.js';
import { DB, POOL, type Banco } from './tokens.js';
import { TransacaoService } from './transacao.js';

export { DB, POOL, type Banco };

/**
 * Toda conexão da API age como `qdm_app` (regra 2: sem UPDATE/DELETE em `preco` e
 * `evento_auditoria`), mesmo que a URL seja de um usuário com mais direitos. O papel vai como
 * parâmetro de abertura da conexão: se o usuário não puder assumi-lo, a conexão falha.
 */
export function criarPool(databaseUrl: string): Pool {
  const pool = new Pool({
    connectionString: databaseUrl,
    options: '-c role=qdm_app',
    connectionTimeoutMillis: 5_000,
  });
  // Erro numa conexão ociosa não deve derrubar o processo; a próxima consulta reconecta.
  pool.on('error', () => undefined);
  return pool;
}

@Global()
@Module({
  providers: [
    { provide: POOL, inject: [CONFIG], useFactory: (c: Config) => criarPool(c.DATABASE_URL) },
    { provide: DB, inject: [POOL], useFactory: (pool: Pool): Banco => drizzle(pool, { schema }) },
    TransacaoService,
  ],
  exports: [POOL, DB, TransacaoService],
})
export class BancoModule implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
