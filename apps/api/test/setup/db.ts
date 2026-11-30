import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

// Mesma imagem do docker-compose.yml.
const IMAGEM_POSTGRES = 'postgres:16-alpine';
const PASTA_MIGRACOES_PADRAO = fileURLToPath(new URL('../../drizzle', import.meta.url));

export interface BancoDeTeste {
  db: NodePgDatabase;
  pool: Pool;
  url: string;
  parar(): Promise<void>;
}

/** Sobe um Postgres isolado para a suíte e aplica as migrações. Chame em `beforeAll`. */
export async function iniciarBancoDeTeste(
  opcoes: { pastaMigracoes?: string } = {},
): Promise<BancoDeTeste> {
  const container = await new PostgreSqlContainer(IMAGEM_POSTGRES).start();
  const url = container.getConnectionUri();
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);

  try {
    await migrate(db, { migrationsFolder: opcoes.pastaMigracoes ?? PASTA_MIGRACOES_PADRAO });
  } catch (erro) {
    await pool.end();
    await container.stop();
    throw erro;
  }

  return {
    db,
    pool,
    url,
    async parar() {
      await pool.end();
      await container.stop();
    },
  };
}
