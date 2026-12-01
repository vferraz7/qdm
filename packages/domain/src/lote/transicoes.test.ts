import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ErroDominio } from '../erros.js';
import { gramas } from '../valores/gramas.js';
import { PROPRIEDADE } from '../valores/test-config.js';
import { ESTADOS_LOTE, EVENTOS_LOTE, destinoDe, type EstadoLote } from './estados.js';
import type { Lote, NovaPrevisao, NovoDisponivel } from './schemas.js';
import {
  ajustarQuantidade,
  cancelar,
  criarDisponivel,
  criarPrevisao,
  deveExpirar,
  expirar,
  fimDaJanela,
  transicionar,
} from './transicoes.js';

/** UUID v4 válido e único por teste, sem depender de node:crypto. */
let contador = 0;
function randomUUID(): string {
  contador += 1;
  return `00000000-0000-4000-8000-${contador.toString(16).padStart(12, '0')}`;
}

const INICIO = new Date('2027-01-10T00:00:00Z');
const FIM = new Date('2027-01-20T00:00:00Z');
const DURANTE = new Date('2027-01-15T00:00:00Z');
const DEPOIS = new Date('2027-01-21T00:00:00Z');
const ZERO = gramas(0);

function codigoDoErro(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof ErroDominio ? e.codigo : 'ERRO_NAO_TIPADO';
  }
  return undefined;
}

function entradaPrevisao(extra: Partial<NovaPrevisao> = {}): NovaPrevisao {
  return {
    id: randomUUID(),
    quintal_id: randomUUID(),
    produto_id: randomUUID(),
    qtd_estimada_g: gramas(5000),
    janela_inicio: INICIO,
    janela_fim: FIM,
    origem: 'app',
    lancado_por: randomUUID(),
    ...extra,
  };
}

function entradaDisponivel(extra: Partial<NovoDisponivel> = {}): NovoDisponivel {
  return {
    id: randomUUID(),
    quintal_id: randomUUID(),
    produto_id: randomUUID(),
    item_catalogo_id: randomUUID(),
    qtd_disponivel_g: gramas(3000),
    janela_inicio: INICIO,
    janela_fim: FIM,
    disponivel_ate: null,
    origem: 'app',
    lancado_por: randomUUID(),
    ...extra,
  };
}

const previsto = (): Lote => criarPrevisao(entradaPrevisao());
const disponivel = (qtd = 3000): Lote =>
  criarDisponivel(entradaDisponivel({ qtd_disponivel_g: gramas(qtd) })).lote;

/** Lote no estado pedido, chegando lá pelas transições válidas. */
function loteEm(estado: EstadoLote): Lote {
  const ctx = { agora: DEPOIS, comprometidoG: ZERO };
  switch (estado) {
    case 'PREVISTO':
      return previsto();
    case 'DISPONIVEL':
      return disponivel();
    case 'ENCERRADO':
      return transicionar(disponivel(), 'ENCERRAR', ctx);
    case 'CANCELADO':
      return transicionar(previsto(), 'CANCELAR', ctx);
    case 'EXPIRADO':
      return transicionar(previsto(), 'EXPIRAR', ctx);
  }
}

describe('criarPrevisao', () => {
  it('cria PREVISTO sem item_catalogo, versão 1', () => {
    const e = entradaPrevisao();
    const l = criarPrevisao(e);
    expect(l.estado).toBe('PREVISTO');
    expect(l.item_catalogo_id).toBeNull();
    expect(l.qtd_estimada_g).toBe(5000);
    expect(l.qtd_disponivel_g).toBeNull();
    expect(l.id).toBe(e.id);
    expect(l.versao).toBe(1);
  });

  it('rejeita dados inválidos com LOTE_INVALIDO', () => {
    expect(codigoDoErro(() => criarPrevisao(entradaPrevisao({ qtd_estimada_g: ZERO })))).toBe(
      'LOTE_INVALIDO',
    );
    expect(
      codigoDoErro(() =>
        criarPrevisao(entradaPrevisao({ janela_inicio: FIM, janela_fim: INICIO })),
      ),
    ).toBe('LOTE_INVALIDO');
  });
});

describe('criarDisponivel', () => {
  it('cria DISPONIVEL com item e quantidade, sem previsão', () => {
    const { lote, previsaoEncerrada } = criarDisponivel(entradaDisponivel());
    expect(lote.estado).toBe('DISPONIVEL');
    expect(lote.qtd_disponivel_g).toBe(3000);
    expect(lote.lote_previsao_id).toBeNull();
    expect(previsaoEncerrada).toBeUndefined();
  });

  it('rejeita sem quantidade com LOTE_INVALIDO', () => {
    expect(codigoDoErro(() => criarDisponivel(entradaDisponivel({ qtd_disponivel_g: ZERO })))).toBe(
      'LOTE_INVALIDO',
    );
  });

  it('"Já tenho": liga à previsão e encerra a previsão', () => {
    const prev = previsto();
    const { lote, previsaoEncerrada } = criarDisponivel(
      entradaDisponivel({ quintal_id: prev.quintal_id, produto_id: prev.produto_id }),
      prev,
    );
    expect(lote.lote_previsao_id).toBe(prev.id);
    expect(previsaoEncerrada?.estado).toBe('ENCERRADO');
    expect(previsaoEncerrada?.versao).toBe(prev.versao + 1);
    expect(prev.estado).toBe('PREVISTO');
  });

  it('recusa previsão de outro quintal ou produto', () => {
    const prev = previsto();
    expect(
      codigoDoErro(() => criarDisponivel(entradaDisponivel({ produto_id: prev.produto_id }), prev)),
    ).toBe('PREVISAO_INCOMPATIVEL');
    expect(
      codigoDoErro(() => criarDisponivel(entradaDisponivel({ quintal_id: prev.quintal_id }), prev)),
    ).toBe('PREVISAO_INCOMPATIVEL');
  });

  it('recusa lote que não está PREVISTO como previsão', () => {
    for (const estado of ['DISPONIVEL', 'ENCERRADO', 'CANCELADO', 'EXPIRADO'] as const) {
      const outro = loteEm(estado);
      expect(
        codigoDoErro(() =>
          criarDisponivel(
            entradaDisponivel({ quintal_id: outro.quintal_id, produto_id: outro.produto_id }),
            outro,
          ),
        ),
      ).toBe('PREVISAO_INCOMPATIVEL');
    }
  });
});

describe('transicionar: tabela completa', () => {
  const pares = ESTADOS_LOTE.flatMap((e) => EVENTOS_LOTE.map((ev) => [e, ev] as const));

  it.each(pares)('%s + %s', (estado, evento) => {
    const lote = loteEm(estado);
    const destino = destinoDe(estado, evento);
    const ctx = { agora: DEPOIS, comprometidoG: ZERO };
    if (destino === undefined) {
      expect(codigoDoErro(() => transicionar(lote, evento, ctx))).toBe('TRANSICAO_INVALIDA');
    } else {
      const novo = transicionar(lote, evento, ctx);
      expect(novo.estado).toBe(destino);
      expect(novo.versao).toBe(lote.versao + 1);
      expect(lote.estado).toBe(estado);
    }
  });
});

describe('cancelar', () => {
  it('PREVISTO cancela', () => {
    expect(cancelar(previsto(), ZERO).estado).toBe('CANCELADO');
  });

  it('DISPONIVEL sem compromisso cancela', () => {
    expect(cancelar(disponivel(), ZERO).estado).toBe('CANCELADO');
  });

  it('DISPONIVEL com compromisso é recusado', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 3000 }), (c) => {
        expect(codigoDoErro(() => cancelar(disponivel(3000), gramas(c)))).toBe(
          'LOTE_COM_COMPROMISSO',
        );
      }),
      PROPRIEDADE,
    );
  });
});

describe('ajustarQuantidade', () => {
  it('DISPONIVEL: aceita sse nova ≥ comprometido e nova > 0', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 2_000_000 }),
        (atual, c, nova) => {
          fc.pre(c <= atual);
          const lote = disponivel(atual);
          const fn = () => ajustarQuantidade(lote, gramas(nova), gramas(c));
          if (nova < c) {
            expect(codigoDoErro(fn)).toBe('QTD_ABAIXO_DO_COMPROMETIDO');
          } else if (nova === 0) {
            expect(codigoDoErro(fn)).toBe('LOTE_INVALIDO');
          } else {
            const novo = fn();
            expect(novo.qtd_disponivel_g).toBe(nova);
            expect(novo.estado).toBe('DISPONIVEL');
            expect(novo.versao).toBe(lote.versao + 1);
            expect(lote.qtd_disponivel_g).toBe(atual);
          }
        },
      ),
      PROPRIEDADE,
    );
  });

  it('reduzir exatamente até o comprometido é aceito', () => {
    expect(ajustarQuantidade(disponivel(3000), gramas(1200), gramas(1200)).qtd_disponivel_g).toBe(
      1200,
    );
  });

  it('PREVISTO: ajusta a estimativa; zero é inválido', () => {
    expect(ajustarQuantidade(previsto(), gramas(8000), ZERO).qtd_estimada_g).toBe(8000);
    expect(codigoDoErro(() => ajustarQuantidade(previsto(), ZERO, ZERO))).toBe('LOTE_INVALIDO');
  });

  it.each(['ENCERRADO', 'CANCELADO', 'EXPIRADO'] as const)('%s não ajusta', (estado) => {
    expect(codigoDoErro(() => ajustarQuantidade(loteEm(estado), gramas(1000), ZERO))).toBe(
      'TRANSICAO_INVALIDA',
    );
  });
});

describe('expiração ao fim da janela', () => {
  const instante = fc.integer({ min: INICIO.getTime() - 1e10, max: FIM.getTime() + 1e10 });

  it('deveExpirar sse agora > fim da janela', () => {
    fc.assert(
      fc.property(instante, (t) => {
        const agora = new Date(t);
        expect(deveExpirar(previsto(), agora)).toBe(t > FIM.getTime());
        expect(deveExpirar(disponivel(), agora)).toBe(t > FIM.getTime());
      }),
      PROPRIEDADE,
    );
  });

  it('disponivel_ate tem precedência sobre janela_fim', () => {
    const ate = new Date('2027-01-12T00:00:00Z');
    const { lote } = criarDisponivel(entradaDisponivel({ disponivel_ate: ate }));
    expect(fimDaJanela(lote)).toEqual(ate);
    expect(deveExpirar(lote, DURANTE)).toBe(true);
    expect(fimDaJanela(previsto())).toEqual(FIM);
  });

  it('no instante exato do fim ainda não expira', () => {
    expect(deveExpirar(previsto(), FIM)).toBe(false);
    expect(codigoDoErro(() => expirar(previsto(), FIM))).toBe('JANELA_NAO_TERMINOU');
  });

  it('expirar antes do fim é recusado', () => {
    expect(codigoDoErro(() => expirar(disponivel(), DURANTE))).toBe('JANELA_NAO_TERMINOU');
    expect(
      codigoDoErro(() =>
        transicionar(previsto(), 'EXPIRAR', { agora: DURANTE, comprometidoG: ZERO }),
      ),
    ).toBe('JANELA_NAO_TERMINOU');
  });

  it('DISPONIVEL com compromisso expira mesmo assim', () => {
    const l = transicionar(disponivel(3000), 'EXPIRAR', {
      agora: DEPOIS,
      comprometidoG: gramas(3000),
    });
    expect(l.estado).toBe('EXPIRADO');
    expect(l.qtd_disponivel_g).toBe(3000);
  });

  it('lote terminal nunca deve expirar', () => {
    for (const estado of ['ENCERRADO', 'CANCELADO', 'EXPIRADO'] as const) {
      expect(deveExpirar(loteEm(estado), DEPOIS)).toBe(false);
    }
  });
});
