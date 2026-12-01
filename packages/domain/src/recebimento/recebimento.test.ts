import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ErroDominio } from '../erros.js';
import type { Alocacao } from '../alocacao/schemas.js';
import { cancelar, entregar } from '../alocacao/transicoes.js';
import { EQUIPE, codigoDoErro, uuid } from '../alocacao/test-fixtures.js';
import { gramas } from '../valores/gramas.js';
import { PROPRIEDADE } from '../valores/test-config.js';
import { ESTADOS_RECEBIMENTO, EVENTOS_RECEBIMENTO, destinoDe } from './estados.js';
import { recebimentoSchema, type Recebimento } from './schemas.js';
import { comprometida } from './test-fixtures.js';
import { conferir, declarar } from './transicoes.js';

const declarado = (qtd = 2000): Recebimento =>
  declarar({ id: uuid(), qtd_declarada_g: gramas(qtd) }, comprometida()).recebimento;

describe('tabela de transições do recebimento', () => {
  const esperado: Record<string, Record<string, string | undefined>> = {
    DECLARADO: { CONFIRMAR: 'CONFIRMADO', AJUSTAR: 'AJUSTADO' },
    CONFIRMADO: {},
    AJUSTADO: {},
  };
  for (const estado of ESTADOS_RECEBIMENTO) {
    for (const evento of EVENTOS_RECEBIMENTO) {
      const d = esperado[estado]?.[evento];
      it(`${estado} + ${evento} → ${d ?? 'inválida'}`, () => {
        expect(destinoDe(estado, evento)).toBe(d);
      });
    }
  }
});

describe('declarar', () => {
  it('cria DECLARADO e marca a alocação como ENTREGUE', () => {
    const a = comprometida(2000);
    const { recebimento, alocacao } = declarar({ id: uuid(), qtd_declarada_g: gramas(1800) }, a);
    expect(recebimento).toMatchObject({
      estado: 'DECLARADO',
      alocacao_id: a.id,
      qtd_declarada_g: 1800,
      qtd_aceita_g: null,
      qtd_recusada_g: null,
      motivo: null,
      conferido_por: null,
      versao: 1,
    });
    expect(alocacao.estado).toBe('ENTREGUE');
    expect(alocacao.preco_id).toBe(a.preco_id);
  });

  it('pode declarar mais que o comprometido', () => {
    const r = declarar({ id: uuid(), qtd_declarada_g: gramas(5000) }, comprometida(2000));
    expect(r.recebimento.qtd_declarada_g).toBe(5000);
  });

  it('só alocação COMPROMETIDA', () => {
    const outras: Alocacao[] = [entregar(comprometida()), cancelar(comprometida())];
    for (const a of outras) {
      expect(codigoDoErro(() => declarar({ id: uuid(), qtd_declarada_g: gramas(1) }, a))).toBe(
        'TRANSICAO_INVALIDA',
      );
    }
  });

  it('quantidade zero → RECEBIMENTO_INVALIDO', () => {
    expect(
      codigoDoErro(() => declarar({ id: uuid(), qtd_declarada_g: gramas(0) }, comprometida())),
    ).toBe('RECEBIMENTO_INVALIDO');
  });
});

describe('conferir', () => {
  it('aceita = declarada → CONFIRMADO, sem motivo, recusada 0', () => {
    const r = conferir(declarado(2000), { qtdAceita: gramas(2000), conferidoPor: EQUIPE });
    expect(r).toMatchObject({
      estado: 'CONFIRMADO',
      qtd_aceita_g: 2000,
      qtd_recusada_g: 0,
      motivo: null,
      conferido_por: EQUIPE,
      versao: 2,
    });
  });

  it('aceita ≠ declarada → AJUSTADO, com motivo obrigatório', () => {
    const d = declarado(2000);
    expect(codigoDoErro(() => conferir(d, { qtdAceita: gramas(1500), conferidoPor: EQUIPE }))).toBe(
      'MOTIVO_OBRIGATORIO',
    );
    expect(
      codigoDoErro(() =>
        conferir(d, { qtdAceita: gramas(1500), motivo: '   ', conferidoPor: EQUIPE }),
      ),
    ).toBe('MOTIVO_OBRIGATORIO');
    const r = conferir(d, {
      qtdAceita: gramas(1500),
      motivo: ' folhas murchas ',
      conferidoPor: EQUIPE,
    });
    expect(r).toMatchObject({
      estado: 'AJUSTADO',
      qtd_aceita_g: 1500,
      qtd_recusada_g: 500,
      motivo: 'folhas murchas',
    });
  });

  it('recusada informada pode deixar diferença (perda), mas nunca passar da declarada', () => {
    const d = declarado(2000);
    const r = conferir(d, {
      qtdAceita: gramas(1500),
      qtdRecusada: gramas(300),
      motivo: 'perda no transporte',
      conferidoPor: EQUIPE,
    });
    expect(r.qtd_recusada_g).toBe(300);
    expect(
      codigoDoErro(() =>
        conferir(d, {
          qtdAceita: gramas(1500),
          qtdRecusada: gramas(501),
          motivo: 'x',
          conferidoPor: EQUIPE,
        }),
      ),
    ).toBe('QTD_RECEBIDA_INVALIDA');
  });

  it('aceita acima da declarada → QTD_RECEBIDA_INVALIDA', () => {
    expect(
      codigoDoErro(() =>
        conferir(declarado(2000), { qtdAceita: gramas(2001), motivo: 'x', conferidoPor: EQUIPE }),
      ),
    ).toBe('QTD_RECEBIDA_INVALIDA');
  });

  it('aceita acima do comprometido vale (declarou mais do que a alocação)', () => {
    const d = declarar({ id: uuid(), qtd_declarada_g: gramas(3000) }, comprometida(2000));
    const r = conferir(d.recebimento, { qtdAceita: gramas(3000), conferidoPor: EQUIPE });
    expect(r.qtd_aceita_g).toBe(3000);
  });

  it('CONFIRMADO e AJUSTADO não são conferidos de novo', () => {
    const c = conferir(declarado(), { qtdAceita: gramas(2000), conferidoPor: EQUIPE });
    const a = conferir(declarado(), {
      qtdAceita: gramas(0),
      motivo: 'estragou',
      conferidoPor: EQUIPE,
    });
    for (const r of [c, a]) {
      expect(codigoDoErro(() => conferir(r, { qtdAceita: gramas(1), conferidoPor: EQUIPE }))).toBe(
        'TRANSICAO_INVALIDA',
      );
    }
  });

  it('não altera o recebimento de entrada', () => {
    const d = declarado();
    const copia = { ...d };
    conferir(d, { qtdAceita: gramas(100), motivo: 'x', conferidoPor: EQUIPE });
    expect(d).toEqual(copia);
  });

  it('propriedade: resultado válido sempre tem aceita + recusada ≤ declarada', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000 }),
        fc.integer({ min: 0, max: 120_000 }),
        fc.option(fc.integer({ min: 0, max: 120_000 }), { nil: undefined }),
        (declarada, aceita, recusada) => {
          const d = declarado(declarada);
          try {
            const r = conferir(d, {
              qtdAceita: gramas(aceita),
              ...(recusada === undefined ? {} : { qtdRecusada: gramas(recusada) }),
              motivo: 'conferência',
              conferidoPor: EQUIPE,
            });
            expect(recebimentoSchema.safeParse(r).success).toBe(true);
            expect(r.qtd_aceita_g + r.qtd_recusada_g).toBeLessThanOrEqual(declarada);
          } catch (e) {
            if (!(e instanceof ErroDominio)) throw e;
            expect(e.codigo).toBe('QTD_RECEBIDA_INVALIDA');
            expect(aceita > declarada || aceita + (recusada ?? 0) > declarada).toBe(true);
          }
        },
      ),
      PROPRIEDADE,
    );
  });
});

describe('recebimentoSchema', () => {
  it('AJUSTADO sem motivo é rejeitado; CONFIRMADO com aceita ≠ declarada também', () => {
    const base = {
      id: uuid(),
      alocacao_id: uuid(),
      qtd_declarada_g: 2000,
      qtd_aceita_g: 1500,
      qtd_recusada_g: 500,
      conferido_por: EQUIPE,
      versao: 2,
    };
    expect(recebimentoSchema.safeParse({ ...base, estado: 'AJUSTADO', motivo: null }).success).toBe(
      false,
    );
    expect(
      recebimentoSchema.safeParse({ ...base, estado: 'CONFIRMADO', motivo: null }).success,
    ).toBe(false);
    expect(recebimentoSchema.safeParse({ ...base, estado: 'AJUSTADO', motivo: 'x' }).success).toBe(
      true,
    );
  });
});
