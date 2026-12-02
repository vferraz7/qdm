import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../../src/app.js';
import { POOL } from '../../src/db/banco.module.js';
import { iniciarBancoDeTeste, type BancoDeTeste } from '../setup/db.js';

async function subir(databaseUrl: string) {
  const app = await criarApp({ DATABASE_URL: databaseUrl, PORT: 0, NODE_ENV: 'test' });
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  return { app, base };
}

describe('API com banco no ar', () => {
  let banco: BancoDeTeste;
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    banco = await iniciarBancoDeTeste();
    ({ app, base } = await subir(banco.url));
  });

  afterAll(async () => {
    await app.close();
    await banco.parar();
  });

  it('GET /health responde ok com o banco', async () => {
    const r = await fetch(`${base}/health`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ status: 'ok', banco: 'ok' });
  });

  it('publica o OpenAPI em /docs-json com o path /health', async () => {
    const r = await fetch(`${base}/docs-json`);
    expect(r.status).toBe(200);
    const doc = (await r.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(doc.openapi).toMatch(/^3\./);
    expect(Object.keys(doc.paths)).toContain('/health');
  });

  it('serve a interface do Swagger em /docs', async () => {
    const r = await fetch(`${base}/docs`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/text\/html/);
  });

  it('toda conexão da API age como qdm_app', async () => {
    const pool = app.get<Pool>(POOL);
    const r = await pool.query<{ current_user: string }>('SELECT current_user');
    expect(r.rows[0]?.current_user).toBe('qdm_app');
  });

  it('pelo pool da API, UPDATE em preco é negado', async () => {
    const pool = app.get<Pool>(POOL);
    await expect(pool.query('UPDATE preco SET valor_centavos = 1')).rejects.toMatchObject({
      code: '42501',
    });
  });
});

describe('API com banco fora do ar', () => {
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    // Porta 1: nada escuta lá, a conexão é recusada na hora.
    ({ app, base } = await subir('postgres://qdm:qdm@127.0.0.1:1/qdm'));
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health responde 503 e diz que o banco está indisponível', async () => {
    const r = await fetch(`${base}/health`);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ status: 'erro', banco: 'indisponivel' });
  });
});
