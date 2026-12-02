import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditoriaService } from '../../src/auditoria/auditoria.service.js';
import { criarPool, type Banco } from '../../src/db/banco.module.js';
import * as schema from '../../src/db/schema/index.js';
import { TransacaoService } from '../../src/db/transacao.js';
import { iniciarBancoDeTeste, type BancoDeTeste } from '../setup/db.js';

let banco: BancoDeTeste;
let poolApp: Pool;
let transacao: TransacaoService;
let auditoria: AuditoriaService;
const ator = randomUUID();

async function contar(tabela: string, id: string, coluna = 'id'): Promise<number> {
  const r = await banco.pool.query<{ n: string }>(
    `SELECT count(*) AS n FROM ${tabela} WHERE ${coluna} = $1`,
    [id],
  );
  return Number(r.rows[0]?.n);
}

/** Muda dados (INSERT em `produto`) e registra o evento, como um caso de uso faria. */
async function criarProduto(id: string, atorId: string | null = ator): Promise<void> {
  await transacao.atual().insert(schema.produto).values({ id, nome: 'Banana', unidade: 'kg' });
  await auditoria.registrar({
    atorId,
    acao: 'produto.criar',
    entidade: 'produto',
    entidadeId: id,
    antes: null,
    depois: { nome: 'Banana' },
  });
}

beforeAll(async () => {
  banco = await iniciarBancoDeTeste();
  await banco.pool.query(
    `INSERT INTO usuario (id, telefone, nome, tipo) VALUES ($1, '+5513999990000', 'Equipe', 'equipe')`,
    [ator],
  );
  // Mesma conexão da API: papel qdm_app.
  poolApp = criarPool(banco.url);
  const db: Banco = drizzle(poolApp, { schema });
  transacao = new TransacaoService(db);
  auditoria = new AuditoriaService(transacao);
});

afterAll(async () => {
  await poolApp.end();
  await banco.parar();
});

describe('auditoria na mesma transação da mudança', () => {
  it('mudança e evento são gravados juntos', async () => {
    const id = randomUUID();
    await transacao.executar(() => criarProduto(id));

    expect(await contar('produto', id)).toBe(1);
    const r = await banco.pool.query<{ ator_id: string; acao: string; depois: unknown }>(
      'SELECT ator_id, acao, depois FROM evento_auditoria WHERE entidade_id = $1',
      [id],
    );
    expect(r.rows).toEqual([{ ator_id: ator, acao: 'produto.criar', depois: { nome: 'Banana' } }]);
  });

  it('erro depois do evento desfaz a mudança e o evento', async () => {
    const id = randomUUID();
    await expect(
      transacao.executar(async () => {
        await criarProduto(id);
        throw new Error('falha no meio do caso de uso');
      }),
    ).rejects.toThrow('falha no meio do caso de uso');

    expect(await contar('produto', id)).toBe(0);
    expect(await contar('evento_auditoria', id, 'entidade_id')).toBe(0);
  });

  it('falha ao gravar o evento desfaz a mudança', async () => {
    const id = randomUUID();
    // Ator inexistente: a FK de evento_auditoria.ator_id recusa o INSERT.
    await expect(transacao.executar(() => criarProduto(id, randomUUID()))).rejects.toThrow();

    expect(await contar('produto', id)).toBe(0);
    expect(await contar('evento_auditoria', id, 'entidade_id')).toBe(0);
  });

  it('registrar fora de transação é recusado', async () => {
    await expect(
      auditoria.registrar({
        atorId: ator,
        acao: 'produto.criar',
        entidade: 'produto',
        entidadeId: randomUUID(),
        antes: null,
        depois: null,
      }),
    ).rejects.toThrow(/transação/);
  });

  it('transação aninhada reaproveita a de fora', async () => {
    const id = randomUUID();
    await expect(
      transacao.executar(async () => {
        await transacao.executar(() => criarProduto(id));
        throw new Error('desfaz tudo');
      }),
    ).rejects.toThrow('desfaz tudo');

    expect(await contar('produto', id)).toBe(0);
    expect(await contar('evento_auditoria', id, 'entidade_id')).toBe(0);
  });

  it('ator nulo representa o sistema', async () => {
    const id = randomUUID();
    await transacao.executar(() => criarProduto(id, null));
    expect(await contar('evento_auditoria', id, 'entidade_id')).toBe(1);
  });
});
