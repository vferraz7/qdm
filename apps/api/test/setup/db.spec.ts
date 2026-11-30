import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { iniciarBancoDeTeste, type BancoDeTeste } from './db.js';

const pastaFixture = fileURLToPath(new URL('../fixtures/migracoes-exemplo', import.meta.url));

describe('iniciarBancoDeTeste com migrações de exemplo', () => {
  let banco: BancoDeTeste;

  beforeAll(async () => {
    banco = await iniciarBancoDeTeste({ pastaMigracoes: pastaFixture });
  });

  afterAll(async () => {
    await banco.parar();
  });

  it('aplica a migração que cria a tabela', async () => {
    const resultado = await banco.db.execute<{ table_name: string }>(
      sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    expect(resultado.rows.map((r) => r.table_name)).toContain('exemplo');
  });

  it('grava e lê da tabela dentro do container', async () => {
    const id = randomUUID();
    await banco.db.execute(sql`INSERT INTO exemplo (id, nome) VALUES (${id}, 'Quintal da Ana')`);

    const resultado = await banco.db.execute<{ id: string; nome: string }>(
      sql`SELECT id, nome FROM exemplo WHERE id = ${id}`,
    );
    expect(resultado.rows).toEqual([{ id, nome: 'Quintal da Ana' }]);
  });
});

describe('iniciarBancoDeTeste com a pasta padrão', () => {
  it('aplica as migrações do projeto sem erro', async () => {
    const banco = await iniciarBancoDeTeste();
    try {
      const resultado = await banco.db.execute<{ um: number }>(sql`SELECT 1 AS um`);
      expect(resultado.rows).toEqual([{ um: 1 }]);
    } finally {
      await banco.parar();
    }
  });
});
