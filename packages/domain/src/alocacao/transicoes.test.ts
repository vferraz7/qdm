import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cancelar as cancelarLote } from '../lote/transicoes.js';
import { gramas } from '../valores/gramas.js';
import { PROPRIEDADE } from '../valores/test-config.js';
import { ESTADOS_ALOCACAO, type EstadoAlocacao } from './estados.js';
import { precoVigente } from './preco.js';
import type { Alocacao } from './schemas.js';
import {
  aceitar,
  cancelar,
  comprarAvulso,
  entregar,
  propor,
  reapontarParaLote,
  recusar,
  vincularAChamada,
  type ContextoAceite,
} from './transicoes.js';
import {
  ANTES,
  DEPOIS,
  DURANTE,
  EQUIPE,
  INICIO,
  ITEM,
  chamada,
  codigoDoErro,
  loteDisponivel,
  lotePrevisto,
  preco,
  uuid,
} from './test-fixtures.js';

const ZERO = gramas(0);

function ctx(extra: Partial<ContextoAceite> = {}): ContextoAceite {
  return {
    precos: [preco(650, ANTES)],
    agora: DURANTE,
    aceitaPor: EQUIPE,
    comprometidoG: ZERO,
    ...extra,
  };
}

const nova = (qtd: number) => ({ id: uuid(), qtd_g: gramas(qtd) });

/** Alocação no estado pedido, chegando lá pelas transições válidas. */
function alocacaoEm(estado: EstadoAlocacao): Alocacao {
  const lote = loteDisponivel();
  const ch = chamada();
  const p = propor(nova(1000), lote, ch, ZERO);
  switch (estado) {
    case 'PROPOSTA':
      return p;
    case 'COMPROMETIDA':
      return aceitar(p, lote, ch, ctx());
    case 'ENTREGUE':
      return entregar(aceitar(p, lote, ch, ctx()));
    case 'CANCELADA':
      return cancelar(p);
    case 'RECUSADA':
      return recusar(p);
  }
}

describe('propor', () => {
  it('cria PROPOSTA ligada à chamada e sem preço', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const a = propor(nova(2000), lote, ch, ZERO);
    expect(a).toMatchObject({
      estado: 'PROPOSTA',
      lote_id: lote.id,
      chamada_id: ch.id,
      qtd_g: 2000,
      preco_id: null,
      valor_unitario_centavos: null,
      aceita_por: null,
      aceita_em: null,
    });
  });

  it('aceita lote PREVISTO do mesmo produto', () => {
    const lote = lotePrevisto();
    expect(propor(nova(2000), lote, chamada(), ZERO).lote_id).toBe(lote.id);
  });

  it('proposta não reserva saldo: pode haver várias que somam mais que o lote', () => {
    const lote = loteDisponivel(3000);
    const ch = chamada();
    expect(() => {
      propor(nova(3000), lote, ch, ZERO);
      propor(nova(3000), lote, ch, ZERO);
    }).not.toThrow();
  });

  it('não propõe mais que o saldo de um lote DISPONIVEL', () => {
    expect(codigoDoErro(() => propor(nova(3001), loteDisponivel(3000), chamada(), ZERO))).toBe(
      'SALDO_INSUFICIENTE',
    );
    expect(
      codigoDoErro(() => propor(nova(2001), loteDisponivel(3000), chamada(), gramas(1000))),
    ).toBe('SALDO_INSUFICIENTE');
  });

  it('chamada precisa estar ABERTA', () => {
    for (const estado of ['ATENDIDA', 'ENCERRADA'] as const) {
      expect(codigoDoErro(() => propor(nova(1), loteDisponivel(), chamada({ estado }), ZERO))).toBe(
        'CHAMADA_INCOMPATIVEL',
      );
    }
  });

  it('lote de outro produto ou de outro item → CHAMADA_INCOMPATIVEL', () => {
    expect(
      codigoDoErro(() => propor(nova(1), lotePrevisto(), chamada({ produto_id: uuid() }), ZERO)),
    ).toBe('CHAMADA_INCOMPATIVEL');
    expect(
      codigoDoErro(() =>
        propor(nova(1), loteDisponivel(), chamada({ item_catalogo_id: uuid() }), ZERO),
      ),
    ).toBe('CHAMADA_INCOMPATIVEL');
  });

  it('lote encerrado, cancelado ou expirado → LOTE_INDISPONIVEL', () => {
    const lote = cancelarLote(lotePrevisto(), ZERO);
    expect(codigoDoErro(() => propor(nova(1), lote, chamada(), ZERO))).toBe('LOTE_INDISPONIVEL');
  });

  it('quantidade zero → ALOCACAO_INVALIDA', () => {
    expect(codigoDoErro(() => propor(nova(0), loteDisponivel(), chamada(), ZERO))).toBe(
      'ALOCACAO_INVALIDA',
    );
  });
});

describe('aceitar', () => {
  it('copia preco_id e valor do preço vigente e registra quem aceitou', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const vigente = preco(720, INICIO);
    const precos = [preco(650, ANTES), vigente];
    const a = aceitar(propor(nova(1000), lote, ch, ZERO), lote, ch, ctx({ precos }));
    expect(a).toMatchObject({
      estado: 'COMPROMETIDA',
      preco_id: vigente.id,
      valor_unitario_centavos: 720,
      aceita_por: EQUIPE,
      aceita_em: DURANTE,
      qtd_g: 1000,
    });
  });

  it('aceite parcial: fica com a quantidade aceita', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const a = aceitar(
      propor(nova(1000), lote, ch, ZERO),
      lote,
      ch,
      ctx({ qtdAceita: gramas(400) }),
    );
    expect(a.qtd_g).toBe(400);
  });

  it('não aceita mais do que foi proposto', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const p = propor(nova(1000), lote, ch, ZERO);
    expect(codigoDoErro(() => aceitar(p, lote, ch, ctx({ qtdAceita: gramas(1001) })))).toBe(
      'QTD_ACIMA_DA_PROPOSTA',
    );
    expect(codigoDoErro(() => aceitar(p, lote, ch, ctx({ qtdAceita: ZERO })))).toBe(
      'ALOCACAO_INVALIDA',
    );
  });

  it('não aceita além do saldo do lote', () => {
    const lote = loteDisponivel(3000);
    const ch = chamada();
    const p = propor(nova(2000), lote, ch, ZERO);
    expect(codigoDoErro(() => aceitar(p, lote, ch, ctx({ comprometidoG: gramas(1001) })))).toBe(
      'SALDO_INSUFICIENTE',
    );
    expect(aceitar(p, lote, ch, ctx({ comprometidoG: gramas(1000) })).estado).toBe('COMPROMETIDA');
  });

  it('proposta em previsão só é aceita depois de virar lote DISPONIVEL', () => {
    const prev = lotePrevisto();
    const ch = chamada();
    const p = propor(nova(1000), prev, ch, ZERO);
    expect(codigoDoErro(() => aceitar(p, prev, ch, ctx()))).toBe('LOTE_INDISPONIVEL');

    const lote = loteDisponivel(5000, { lote_previsao: prev });
    const r = reapontarParaLote(p, lote);
    expect(r.lote_id).toBe(lote.id);
    expect(aceitar(r, lote, ch, ctx()).estado).toBe('COMPROMETIDA');
  });

  it('lote com janela vencida → LOTE_INDISPONIVEL', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const p = propor(nova(1000), lote, ch, ZERO);
    expect(codigoDoErro(() => aceitar(p, lote, ch, ctx({ agora: DEPOIS })))).toBe(
      'LOTE_INDISPONIVEL',
    );
  });

  it('lote ou chamada que não são os da proposta → recusado', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const p = propor(nova(1000), lote, ch, ZERO);
    expect(codigoDoErro(() => aceitar(p, loteDisponivel(), ch, ctx()))).toBe('LOTE_INCOMPATIVEL');
    expect(codigoDoErro(() => aceitar(p, lote, chamada(), ctx()))).toBe('CHAMADA_INCOMPATIVEL');
  });

  it('chamada encerrada → CHAMADA_INCOMPATIVEL', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const p = propor(nova(1000), lote, ch, ZERO);
    expect(codigoDoErro(() => aceitar(p, lote, { ...ch, estado: 'ENCERRADA' }, ctx()))).toBe(
      'CHAMADA_INCOMPATIVEL',
    );
  });

  it('sem preço vigente para o item → SEM_PRECO_VIGENTE', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const p = propor(nova(1000), lote, ch, ZERO);
    expect(
      codigoDoErro(() => aceitar(p, lote, ch, ctx({ precos: [preco(650, ANTES, uuid())] }))),
    ).toBe('SEM_PRECO_VIGENTE');
    expect(codigoDoErro(() => aceitar(p, lote, ch, ctx({ precos: [preco(650, DEPOIS)] })))).toBe(
      'SEM_PRECO_VIGENTE',
    );
  });

  it('só PROPOSTA pode ser aceita', () => {
    for (const estado of ESTADOS_ALOCACAO.filter((e) => e !== 'PROPOSTA')) {
      const a = alocacaoEm(estado);
      expect(
        codigoDoErro(() => aceitar(a, loteDisponivel(), chamada(), ctx())),
        estado,
      ).toBe('TRANSICAO_INVALIDA');
    }
  });

  it('não altera a alocação de entrada', () => {
    const lote = loteDisponivel();
    const ch = chamada();
    const p = propor(nova(1000), lote, ch, ZERO);
    const copia = { ...p };
    aceitar(p, lote, ch, ctx());
    expect(p).toEqual(copia);
  });
});

describe('comprarAvulso', () => {
  it('nasce COMPROMETIDA, sem chamada, com preço travado', () => {
    const lote = loteDisponivel();
    const vigente = preco(800, INICIO);
    const a = comprarAvulso(nova(1500), lote, ctx({ precos: [preco(650, ANTES), vigente] }));
    expect(a).toMatchObject({
      estado: 'COMPROMETIDA',
      lote_id: lote.id,
      chamada_id: null,
      qtd_g: 1500,
      preco_id: vigente.id,
      valor_unitario_centavos: 800,
      aceita_por: EQUIPE,
      aceita_em: DURANTE,
    });
  });

  it('respeita o saldo, a janela e o estado do lote', () => {
    expect(codigoDoErro(() => comprarAvulso(nova(3001), loteDisponivel(3000), ctx()))).toBe(
      'SALDO_INSUFICIENTE',
    );
    expect(
      codigoDoErro(() => comprarAvulso(nova(1), loteDisponivel(), ctx({ agora: DEPOIS }))),
    ).toBe('LOTE_INDISPONIVEL');
    expect(codigoDoErro(() => comprarAvulso(nova(1), lotePrevisto(), ctx()))).toBe(
      'LOTE_INDISPONIVEL',
    );
  });
});

describe('recusar, cancelar, entregar', () => {
  it('recusar: só PROPOSTA', () => {
    expect(recusar(alocacaoEm('PROPOSTA')).estado).toBe('RECUSADA');
    for (const e of ESTADOS_ALOCACAO.filter((x) => x !== 'PROPOSTA')) {
      expect(
        codigoDoErro(() => recusar(alocacaoEm(e))),
        e,
      ).toBe('TRANSICAO_INVALIDA');
    }
  });

  it('cancelar: PROPOSTA ou COMPROMETIDA', () => {
    for (const e of ESTADOS_ALOCACAO) {
      const valido = e === 'PROPOSTA' || e === 'COMPROMETIDA';
      if (valido) expect(cancelar(alocacaoEm(e)).estado).toBe('CANCELADA');
      else
        expect(
          codigoDoErro(() => cancelar(alocacaoEm(e))),
          e,
        ).toBe('TRANSICAO_INVALIDA');
    }
  });

  it('entregar: só COMPROMETIDA', () => {
    expect(entregar(alocacaoEm('COMPROMETIDA')).estado).toBe('ENTREGUE');
    for (const e of ESTADOS_ALOCACAO.filter((x) => x !== 'COMPROMETIDA')) {
      expect(
        codigoDoErro(() => entregar(alocacaoEm(e))),
        e,
      ).toBe('TRANSICAO_INVALIDA');
    }
  });
});

describe('vincularAChamada', () => {
  it('liga compra avulsa a uma chamada sem mudar o preço, mesmo com preço novo vigente', () => {
    const lote = loteDisponivel();
    const a = comprarAvulso(nova(1000), lote, ctx({ precos: [preco(650, ANTES)] }));
    // Preço novo publicado depois: não entra em lugar nenhum da vinculação.
    const ch = chamada();
    const v = vincularAChamada(a, ch, lote);
    expect(v.chamada_id).toBe(ch.id);
    expect(v.preco_id).toBe(a.preco_id);
    expect(v.valor_unitario_centavos).toBe(650);
    expect(v.aceita_em).toBe(a.aceita_em);
  });

  it('recusa alocação que já tem chamada ou não está COMPROMETIDA', () => {
    const lote = loteDisponivel();
    const a = comprarAvulso(nova(1000), lote, ctx());
    const v = vincularAChamada(a, chamada(), lote);
    expect(codigoDoErro(() => vincularAChamada(v, chamada(), lote))).toBe('ALOCACAO_INVALIDA');
    expect(codigoDoErro(() => vincularAChamada(alocacaoEm('PROPOSTA'), chamada(), lote))).toBe(
      'TRANSICAO_INVALIDA',
    );
  });

  it('recusa chamada fechada, de outro item ou lote errado', () => {
    const lote = loteDisponivel();
    const a = comprarAvulso(nova(1000), lote, ctx());
    expect(codigoDoErro(() => vincularAChamada(a, chamada({ estado: 'ENCERRADA' }), lote))).toBe(
      'CHAMADA_INCOMPATIVEL',
    );
    expect(
      codigoDoErro(() => vincularAChamada(a, chamada({ item_catalogo_id: uuid() }), lote)),
    ).toBe('CHAMADA_INCOMPATIVEL');
    expect(codigoDoErro(() => vincularAChamada(a, chamada(), loteDisponivel()))).toBe(
      'LOTE_INCOMPATIVEL',
    );
  });
});

describe('reapontarParaLote', () => {
  it('só para o lote DISPONIVEL criado da previsão da proposta', () => {
    const prev = lotePrevisto();
    const p = propor(nova(1000), prev, chamada(), ZERO);
    expect(codigoDoErro(() => reapontarParaLote(p, loteDisponivel()))).toBe('LOTE_INCOMPATIVEL');
    const outraPrev = lotePrevisto();
    expect(
      codigoDoErro(() => reapontarParaLote(p, loteDisponivel(5000, { lote_previsao: outraPrev }))),
    ).toBe('LOTE_INCOMPATIVEL');
  });

  it('só PROPOSTA', () => {
    expect(
      codigoDoErro(() => reapontarParaLote(alocacaoEm('COMPROMETIDA'), loteDisponivel())),
    ).toBe('TRANSICAO_INVALIDA');
  });
});

describe('preço travado no aceite', () => {
  it('propriedade: preços publicados depois do aceite nunca mudam a alocação', () => {
    const dia = 86_400_000;
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.array(
          fc.record({
            valor: fc.integer({ min: 1, max: 1_000_000 }),
            diasDepois: fc.integer({ min: 1, max: 365 }),
          }),
          { maxLength: 10 },
        ),
        fc.constantFrom('avulsa', 'chamada'),
        fc.constantFrom('nada', 'entregar', 'cancelar', 'vincular'),
        (valorAceite, novos, origem, depois) => {
          const lote = loteDisponivel();
          const ch = chamada();
          const original = preco(valorAceite, ANTES);
          const c = ctx({ precos: [original] });
          const aceita =
            origem === 'avulsa'
              ? comprarAvulso(nova(1000), lote, c)
              : aceitar(propor(nova(1000), lote, ch, ZERO), lote, ch, c);
          const posteriores = novos.map((n) =>
            preco(n.valor, new Date(DURANTE.getTime() + n.diasDepois * dia)),
          );

          let final: Alocacao = aceita;
          if (depois === 'entregar') final = entregar(aceita);
          if (depois === 'cancelar') final = cancelar(aceita);
          if (depois === 'vincular' && origem === 'avulsa')
            final = vincularAChamada(aceita, ch, lote);

          expect(final.preco_id).toBe(original.id);
          expect(final.valor_unitario_centavos).toBe(valorAceite);
          // O preço vigente hoje pode ser outro; a alocação não acompanha.
          if (posteriores.length > 0) {
            const hoje = new Date(DURANTE.getTime() + 400 * dia);
            expect(precoVigente([original, ...posteriores], ITEM, hoje).id).not.toBe(original.id);
          }
        },
      ),
      PROPRIEDADE,
    );
  });
});
