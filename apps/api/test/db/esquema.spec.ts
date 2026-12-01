import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { iniciarBancoDeTeste, type BancoDeTeste } from '../setup/db.js';

/** Tabelas da seção 3 do design. */
const TABELAS = [
  'usuario',
  'papel',
  'permissao',
  'papel_permissao',
  'usuario_papel',
  'convite',
  'quintal',
  'quintal_produto',
  'produto',
  'forma',
  'logistica',
  'item_catalogo',
  'preco',
  'lote',
  'alocacao',
  'recebimento',
  'contestacao',
  'anexo',
  'contrato',
  'contrato_item',
  'chamada',
  'conta_receber',
  'conta_pagar',
  'lancamento_ajuste',
  'regra_pagamento',
  'aviso',
  'entrada_voz',
  'evento_auditoria',
  'idempotencia',
];

const SEM_PERMISSAO = '42501';
const DUPLICADO = '23505';
const SEM_REFERENCIA = '23503';
const CHECK_VIOLADO = '23514';

const ids = {
  usuario: randomUUID(),
  quintal: randomUUID(),
  produto: randomUUID(),
  forma: randomUUID(),
  logistica: randomUUID(),
  item: randomUUID(),
  preco: randomUUID(),
  lote: randomUUID(),
  alocacao: randomUUID(),
  recebimento: randomUUID(),
  conta: randomUUID(),
};

let banco: BancoDeTeste;

/** Roda `fn` numa transação desfeita no fim; com `comoApp`, usa o papel `qdm_app`. */
async function emTransacao<T>(
  fn: (c: PoolClient) => Promise<T>,
  { comoApp = false } = {},
): Promise<T> {
  const c = await banco.pool.connect();
  try {
    await c.query('BEGIN');
    if (comoApp) await c.query('SET LOCAL ROLE qdm_app');
    return await fn(c);
  } finally {
    await c.query('ROLLBACK');
    c.release();
  }
}

/** Código SQLSTATE do erro, ou `null` se o comando passou. */
async function codigoSql(sql: string, params: unknown[] = [], comoApp = false) {
  try {
    await emTransacao((c) => c.query(sql, params), { comoApp });
    return null;
  } catch (e) {
    return (e as { code?: string }).code ?? 'sem-codigo';
  }
}

beforeAll(async () => {
  banco = await iniciarBancoDeTeste();
  const q = (sql: string, params: unknown[]) => banco.pool.query(sql, params);
  await q(
    `INSERT INTO usuario (id, telefone, nome, tipo, ativo) VALUES ($1, '+5513999990000', 'Ana', 'equipe', true)`,
    [ids.usuario],
  );
  await q(
    `INSERT INTO quintal (id, nome, responsavel_id, localizacao, status) VALUES ($1, 'Quintal da Ana', $2, 'Bertioga', 'ativo')`,
    [ids.quintal, ids.usuario],
  );
  await q(`INSERT INTO produto (id, nome, unidade, ativo) VALUES ($1, 'Banana', 'kg', true)`, [
    ids.produto,
  ]);
  await q(`INSERT INTO forma (id, nome) VALUES ($1, 'In natura')`, [ids.forma]);
  await q(`INSERT INTO logistica (id, nome) VALUES ($1, 'Entrega na sede')`, [ids.logistica]);
  await q(
    `INSERT INTO item_catalogo (id, produto_id, forma_id, logistica_id, ativo) VALUES ($1, $2, $3, $4, true)`,
    [ids.item, ids.produto, ids.forma, ids.logistica],
  );
  await q(
    `INSERT INTO preco (id, item_catalogo_id, valor_centavos, vigente_desde, criado_por) VALUES ($1, $2, 500, now(), $3)`,
    [ids.preco, ids.item, ids.usuario],
  );
  await q(
    `INSERT INTO lote (id, quintal_id, produto_id, item_catalogo_id, estado, qtd_disponivel_g, janela_inicio, janela_fim, origem, lancado_por, versao)
     VALUES ($1, $2, $3, $4, 'DISPONIVEL', 10000, now(), now() + interval '7 days', 'app', $5, 1)`,
    [ids.lote, ids.quintal, ids.produto, ids.item, ids.usuario],
  );
  await q(
    `INSERT INTO alocacao (id, lote_id, qtd_g, preco_id, valor_unitario_centavos, estado, aceita_por, aceita_em)
     VALUES ($1, $2, 2000, $3, 500, 'ENTREGUE', $4, now())`,
    [ids.alocacao, ids.lote, ids.preco, ids.usuario],
  );
  await q(
    `INSERT INTO recebimento (id, alocacao_id, qtd_declarada_g, estado, versao) VALUES ($1, $2, 2000, 'DECLARADO', 1)`,
    [ids.recebimento, ids.alocacao],
  );
  await q(
    `INSERT INTO conta_pagar (id, recebimento_id, quintal_id, valor_centavos, regra_snapshot, status)
     VALUES ($1, $2, $3, 1000, '{"tipo":"na_entrega"}', 'PENDENTE')`,
    [ids.conta, ids.recebimento, ids.quintal],
  );
  await q(
    `INSERT INTO evento_auditoria (ator_id, acao, entidade, entidade_id, depois) VALUES ($1, 'criar', 'preco', $2, '{}')`,
    [ids.usuario, ids.preco],
  );
});

afterAll(async () => {
  await banco.parar();
});

describe('tabelas', () => {
  it('todas as tabelas do modelo existem', async () => {
    const r = await banco.pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const existentes = r.rows.map((x) => x.table_name);
    for (const t of TABELAS) expect(existentes, t).toContain(t);
  });
});

describe('papel qdm_app', () => {
  const SO_INSERT = { preco: 'valor_centavos = 1', evento_auditoria: `acao = 'x'` };

  for (const [tabela, atribuicao] of Object.entries(SO_INSERT)) {
    it(`não pode UPDATE em ${tabela}`, async () => {
      expect(await codigoSql(`UPDATE ${tabela} SET ${atribuicao}`, [], true)).toBe(SEM_PERMISSAO);
    });

    it(`não pode DELETE em ${tabela}`, async () => {
      expect(await codigoSql(`DELETE FROM ${tabela}`, [], true)).toBe(SEM_PERMISSAO);
    });

    it(`não pode TRUNCATE em ${tabela}`, async () => {
      expect(await codigoSql(`TRUNCATE ${tabela} CASCADE`, [], true)).toBe(SEM_PERMISSAO);
    });
  }

  it('pode INSERT e SELECT em preco', async () => {
    const n = await emTransacao(
      async (c) => {
        await c.query(
          `INSERT INTO preco (id, item_catalogo_id, valor_centavos, vigente_desde, criado_por) VALUES ($1, $2, 600, now(), $3)`,
          [randomUUID(), ids.item, ids.usuario],
        );
        const r = await c.query(`SELECT * FROM preco WHERE item_catalogo_id = $1`, [ids.item]);
        return r.rowCount;
      },
      { comoApp: true },
    );
    expect(n).toBe(2);
  });

  it('pode INSERT e SELECT em evento_auditoria (usa a sequence)', async () => {
    const id = await emTransacao(
      async (c) => {
        const r = await c.query<{ id: string }>(
          `INSERT INTO evento_auditoria (ator_id, acao, entidade, entidade_id, depois) VALUES ($1, 'editar', 'lote', $2, '{}') RETURNING id`,
          [ids.usuario, ids.lote],
        );
        return r.rows[0]?.id;
      },
      { comoApp: true },
    );
    expect(Number(id)).toBeGreaterThan(0);
  });

  it('pode UPDATE e DELETE nas outras tabelas', async () => {
    await emTransacao(
      async (c) => {
        const up = await c.query(`UPDATE lote SET versao = versao + 1 WHERE id = $1`, [ids.lote]);
        expect(up.rowCount).toBe(1);
        const del = await c.query(`DELETE FROM conta_pagar WHERE id = $1`, [ids.conta]);
        expect(del.rowCount).toBe(1);
      },
      { comoApp: true },
    );
  });
});

describe('UNIQUE', () => {
  it('usuario.telefone', async () => {
    expect(
      await codigoSql(
        `INSERT INTO usuario (id, telefone, nome, tipo, ativo) VALUES ($1, '+5513999990000', 'Outra', 'produtor', true)`,
        [randomUUID()],
      ),
    ).toBe(DUPLICADO);
  });

  it('papel.nome e permissao.codigo', async () => {
    expect(
      await codigoSql(
        `INSERT INTO papel (id, nome, descricao, padrao) VALUES ($1, 'X', 'a', false), ($2, 'X', 'b', false)`,
        [randomUUID(), randomUUID()],
      ),
    ).toBe(DUPLICADO);
    expect(
      await codigoSql(
        `INSERT INTO permissao (id, codigo) VALUES ($1, 'preco.editar'), ($2, 'preco.editar')`,
        [randomUUID(), randomUUID()],
      ),
    ).toBe(DUPLICADO);
  });

  it('item_catalogo (produto, forma, logística)', async () => {
    expect(
      await codigoSql(
        `INSERT INTO item_catalogo (id, produto_id, forma_id, logistica_id, ativo) VALUES ($1, $2, $3, $4, true)`,
        [randomUUID(), ids.produto, ids.forma, ids.logistica],
      ),
    ).toBe(DUPLICADO);
  });

  it('recebimento.alocacao_id', async () => {
    expect(
      await codigoSql(
        `INSERT INTO recebimento (id, alocacao_id, qtd_declarada_g, estado, versao) VALUES ($1, $2, 100, 'DECLARADO', 1)`,
        [randomUUID(), ids.alocacao],
      ),
    ).toBe(DUPLICADO);
  });

  it('conta_pagar.recebimento_id', async () => {
    expect(
      await codigoSql(
        `INSERT INTO conta_pagar (id, recebimento_id, quintal_id, valor_centavos, regra_snapshot, status)
         VALUES ($1, $2, $3, 1, '{}', 'PENDENTE')`,
        [randomUUID(), ids.recebimento, ids.quintal],
      ),
    ).toBe(DUPLICADO);
  });
});

describe('FKs', () => {
  it('alocação com lote inexistente', async () => {
    expect(
      await codigoSql(
        `INSERT INTO alocacao (id, lote_id, qtd_g, estado) VALUES ($1, $2, 100, 'PROPOSTA')`,
        [randomUUID(), randomUUID()],
      ),
    ).toBe(SEM_REFERENCIA);
  });

  it('estorno de lançamento inexistente', async () => {
    expect(
      await codigoSql(
        `INSERT INTO lancamento_ajuste (id, conta_pagar_id, tipo, valor_centavos, motivo, criado_por, estorno_de)
         VALUES ($1, $2, 'estorno', -10, 'erro', $3, $4)`,
        [randomUUID(), ids.conta, ids.usuario, randomUUID()],
      ),
    ).toBe(SEM_REFERENCIA);
  });
});

describe('CHECKs', () => {
  it('quantidade zero na alocação', async () => {
    expect(
      await codigoSql(
        `INSERT INTO alocacao (id, lote_id, qtd_g, estado) VALUES ($1, $2, 0, 'PROPOSTA')`,
        [randomUUID(), ids.lote],
      ),
    ).toBe(CHECK_VIOLADO);
  });

  it('janela do lote invertida', async () => {
    expect(
      await codigoSql(
        `INSERT INTO lote (id, quintal_id, produto_id, estado, qtd_estimada_g, janela_inicio, janela_fim, origem, lancado_por, versao)
         VALUES ($1, $2, $3, 'PREVISTO', 100, now(), now() - interval '1 day', 'app', $4, 1)`,
        [randomUUID(), ids.quintal, ids.produto, ids.usuario],
      ),
    ).toBe(CHECK_VIOLADO);
  });

  it('regra parcial sem percentual, e percentual fora de parcial', async () => {
    expect(
      await codigoSql(
        `INSERT INTO regra_pagamento (id, tipo, vigente_desde) VALUES ($1, 'parcial', now())`,
        [randomUUID()],
      ),
    ).toBe(CHECK_VIOLADO);
    expect(
      await codigoSql(
        `INSERT INTO regra_pagamento (id, tipo, percentual, vigente_desde) VALUES ($1, 'na_entrega', 50, now())`,
        [randomUUID()],
      ),
    ).toBe(CHECK_VIOLADO);
    expect(
      await codigoSql(
        `INSERT INTO regra_pagamento (id, tipo, percentual, vigente_desde) VALUES ($1, 'parcial', 100, now())`,
        [randomUUID()],
      ),
    ).toBe(CHECK_VIOLADO);
    expect(
      await codigoSql(
        `INSERT INTO regra_pagamento (id, tipo, percentual, vigente_desde) VALUES ($1, 'parcial', 30, now())`,
        [randomUUID()],
      ),
    ).toBeNull();
  });

  it('lançamento de valor zero', async () => {
    expect(
      await codigoSql(
        `INSERT INTO lancamento_ajuste (id, conta_pagar_id, tipo, valor_centavos, motivo, criado_por)
         VALUES ($1, $2, 'ajuste', 0, 'nada', $3)`,
        [randomUUID(), ids.conta, ids.usuario],
      ),
    ).toBe(CHECK_VIOLADO);
  });
});
