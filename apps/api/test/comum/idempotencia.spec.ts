import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Injectable,
  Module,
  Post,
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../../src/app.js';
import { AuditoriaService } from '../../src/auditoria/auditoria.service.js';
import { produto } from '../../src/db/schema/index.js';
import { TransacaoService } from '../../src/db/transacao.js';
import { iniciarBancoDeTeste, type BancoDeTeste } from '../setup/db.js';

const CABECALHO_USUARIO = 'x-usuario-teste';

/** Faz o papel da autenticação (T2.4): põe `req.usuario` a partir de um cabeçalho. */
@Injectable()
class GuardaUsuarioDeTeste implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined>; usuario?: { id: string } }>();
    const id = req.headers[CABECALHO_USUARIO];
    if (id) req.usuario = { id };
    return true;
  }
}

let execucoes = 0;

@Controller('teste')
class ControllerDeTeste {
  constructor(
    private readonly transacao: TransacaoService,
    private readonly auditoria: AuditoriaService,
  ) {}

  @Post('produtos')
  criar(@Body() corpo: { nome: string; atrasoMs?: number }) {
    return this.transacao.executar(async () => {
      execucoes++;
      const id = randomUUID();
      await this.transacao.atual().insert(produto).values({ id, nome: corpo.nome, unidade: 'kg' });
      // Segura a transação aberta para as requisições simultâneas se sobreporem de verdade.
      if (corpo.atrasoMs) await new Promise((r) => setTimeout(r, corpo.atrasoMs));
      await this.auditoria.registrar({
        atorId: null,
        acao: 'produto.criar',
        entidade: 'produto',
        entidadeId: id,
        antes: null,
        depois: { nome: corpo.nome },
      });
      return { id, nome: corpo.nome };
    });
  }

  @Post('aceitos')
  @HttpCode(202)
  aceitar() {
    return { aceito: true, id: randomUUID() };
  }

  @Post('falha')
  falhar(@Body() corpo: { nome: string }) {
    return this.transacao.executar(async () => {
      execucoes++;
      await this.transacao
        .atual()
        .insert(produto)
        .values({ id: randomUUID(), nome: corpo.nome, unidade: 'kg' });
      throw new BadRequestException('falhou de propósito');
    });
  }

  @Get('eco')
  eco() {
    return { id: randomUUID() };
  }
}

@Module({
  controllers: [ControllerDeTeste],
  providers: [{ provide: APP_GUARD, useClass: GuardaUsuarioDeTeste }],
})
class ModuloDeTeste {}

let banco: BancoDeTeste;
let app: INestApplication;
let base: string;
const usuarioA = randomUUID();
const usuarioB = randomUUID();

interface Resposta {
  status: number;
  corpo: unknown;
}

async function chamar(
  caminho: string,
  opcoes: { chave?: string; usuario?: string; corpo?: unknown; metodo?: string } = {},
): Promise<Resposta> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (opcoes.chave) headers['idempotency-key'] = opcoes.chave;
  if (opcoes.usuario) headers[CABECALHO_USUARIO] = opcoes.usuario;
  const r = await fetch(`${base}${caminho}`, {
    method: opcoes.metodo ?? 'POST',
    headers,
    ...(opcoes.metodo === 'GET' ? {} : { body: JSON.stringify(opcoes.corpo ?? {}) }),
  });
  return { status: r.status, corpo: await r.json() };
}

async function contar(sql: string, params: unknown[] = []): Promise<number> {
  const r = await banco.pool.query<{ n: string }>(sql, params);
  return Number(r.rows[0]?.n);
}

const produtosChamados = (nome: string) =>
  contar('SELECT count(*) AS n FROM produto WHERE nome = $1', [nome]);
const eventosDe = (nome: string) =>
  contar(`SELECT count(*) AS n FROM evento_auditoria WHERE depois->>'nome' = $1`, [nome]);
const chaves = (chave: string) =>
  contar('SELECT count(*) AS n FROM idempotencia WHERE chave = $1', [chave]);

beforeAll(async () => {
  banco = await iniciarBancoDeTeste();
  for (const [id, tel] of [
    [usuarioA, '+5513999990001'],
    [usuarioB, '+5513999990002'],
  ] as const) {
    await banco.pool.query(
      `INSERT INTO usuario (id, telefone, nome, tipo) VALUES ($1, $2, 'Equipe', 'equipe')`,
      [id, tel],
    );
  }
  app = await criarApp({ DATABASE_URL: banco.url, PORT: 0, NODE_ENV: 'test' }, [ModuloDeTeste]);
  await app.listen(0, '127.0.0.1');
  base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await banco.parar();
});

beforeEach(() => {
  execucoes = 0;
});

describe('Idempotency-Key', () => {
  it('mesma chave 3 vezes → 1 registro e a mesma resposta', async () => {
    const chave = randomUUID();
    const nome = `seq-${chave}`;
    const respostas: Resposta[] = [];
    for (let i = 0; i < 3; i++) {
      respostas.push(
        await chamar('/teste/produtos', { chave, usuario: usuarioA, corpo: { nome } }),
      );
    }

    expect(respostas[0]?.status).toBe(201);
    expect(respostas[1]).toEqual(respostas[0]);
    expect(respostas[2]).toEqual(respostas[0]);
    expect(execucoes).toBe(1);
    expect(await produtosChamados(nome)).toBe(1);
    expect(await eventosDe(nome)).toBe(1);
    expect(await chaves(chave)).toBe(1);
  });

  it('mesma chave 3 vezes ao mesmo tempo → 1 registro e a mesma resposta', async () => {
    const chave = randomUUID();
    const nome = `conc-${chave}`;
    const respostas = await Promise.all(
      [1, 2, 3].map(() =>
        chamar('/teste/produtos', { chave, usuario: usuarioA, corpo: { nome, atrasoMs: 300 } }),
      ),
    );

    expect(respostas[0]?.status).toBe(201);
    expect(respostas[1]).toEqual(respostas[0]);
    expect(respostas[2]).toEqual(respostas[0]);
    expect(execucoes).toBe(1);
    expect(await produtosChamados(nome)).toBe(1);
    expect(await eventosDe(nome)).toBe(1);
    expect(await chaves(chave)).toBe(1);
  });

  it('repete o status definido no handler', async () => {
    const chave = randomUUID();
    const primeira = await chamar('/teste/aceitos', { chave, usuario: usuarioA });
    const segunda = await chamar('/teste/aceitos', { chave, usuario: usuarioA });
    expect(primeira.status).toBe(202);
    expect(segunda).toEqual(primeira);
  });

  it('sem o cabeçalho, cada chamada executa', async () => {
    const nome = `sem-${randomUUID()}`;
    await chamar('/teste/produtos', { usuario: usuarioA, corpo: { nome } });
    await chamar('/teste/produtos', { usuario: usuarioA, corpo: { nome } });
    expect(await produtosChamados(nome)).toBe(2);
  });

  it('mesma chave com corpo diferente → 422', async () => {
    const chave = randomUUID();
    await chamar('/teste/produtos', { chave, usuario: usuarioA, corpo: { nome: `a-${chave}` } });
    const r = await chamar('/teste/produtos', {
      chave,
      usuario: usuarioA,
      corpo: { nome: `b-${chave}` },
    });
    expect(r.status).toBe(422);
    expect(await produtosChamados(`b-${chave}`)).toBe(0);
  });

  it('mesma chave em outra rota → 422', async () => {
    const chave = randomUUID();
    await chamar('/teste/aceitos', { chave, usuario: usuarioA });
    const r = await chamar('/teste/produtos', { chave, usuario: usuarioA, corpo: { nome: 'x' } });
    expect(r.status).toBe(422);
  });

  it('mesma chave de outro usuário → 409', async () => {
    const chave = randomUUID();
    const nome = `outro-${chave}`;
    await chamar('/teste/produtos', { chave, usuario: usuarioA, corpo: { nome } });
    const r = await chamar('/teste/produtos', { chave, usuario: usuarioB, corpo: { nome } });
    expect(r.status).toBe(409);
    expect(await produtosChamados(nome)).toBe(1);
  });

  it('chave sem usuário autenticado → 401', async () => {
    const chave = randomUUID();
    const nome = `anon-${chave}`;
    const r = await chamar('/teste/produtos', { chave, corpo: { nome } });
    expect(r.status).toBe(401);
    expect(await produtosChamados(nome)).toBe(0);
    expect(await chaves(chave)).toBe(0);
  });

  it('erro no handler não guarda nada e a nova tentativa executa de verdade', async () => {
    const chave = randomUUID();
    const nome = `falha-${chave}`;
    const r1 = await chamar('/teste/falha', { chave, usuario: usuarioA, corpo: { nome } });
    const r2 = await chamar('/teste/falha', { chave, usuario: usuarioA, corpo: { nome } });

    expect(r1.status).toBe(400);
    expect(r2.status).toBe(400);
    expect(execucoes).toBe(2);
    expect(await produtosChamados(nome)).toBe(0);
    expect(await chaves(chave)).toBe(0);
  });

  it('GET ignora o cabeçalho', async () => {
    const chave = randomUUID();
    const r1 = await chamar('/teste/eco', { chave, usuario: usuarioA, metodo: 'GET' });
    const r2 = await chamar('/teste/eco', { chave, usuario: usuarioA, metodo: 'GET' });
    expect(r1.corpo).not.toEqual(r2.corpo);
    expect(await chaves(chave)).toBe(0);
  });
});
