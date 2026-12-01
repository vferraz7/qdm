import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ErroDominio } from '../erros.js';
import {
  ANTES,
  DURANTE,
  EQUIPE,
  INICIO,
  codigoDoErro,
  loteDisponivel,
  uuid,
} from '../alocacao/test-fixtures.js';
import type { Alocacao } from '../alocacao/schemas.js';
import type { Lote } from '../lote/schemas.js';
import type { RecebimentoConferido } from '../recebimento/schemas.js';
import { comprometida } from '../recebimento/test-fixtures.js';
import { conferir, declarar } from '../recebimento/transicoes.js';
import { total } from '../valores/calculo.js';
import { centavos } from '../valores/centavos.js';
import { gramas } from '../valores/gramas.js';
import { PROPRIEDADE } from '../valores/test-config.js';
import { gerarContaPagar, liberar, regraVigente, saldoConta, valorLiberado } from './conta.js';
import { ajustar, estornar, estornarConta } from './lancamentos.js';
import type { ContaPagar, Lancamento, RegraPagamento } from './schemas.js';

/** Regra publicada depois da conferência (DURANTE). */
const DEPOIS_DA_CONTA = new Date(DURANTE.getTime() + 1);

const naEntrega = (vigente_desde = ANTES): RegraPagamento => ({
  id: uuid(),
  tipo: 'na_entrega',
  percentual: null,
  vigente_desde,
});
const noContrato = (vigente_desde = ANTES): RegraPagamento => ({
  id: uuid(),
  tipo: 'no_recebimento_contrato',
  percentual: null,
  vigente_desde,
});
const parcial = (percentual: number, vigente_desde = ANTES): RegraPagamento => ({
  id: uuid(),
  tipo: 'parcial',
  percentual,
  vigente_desde,
});

interface Cenario {
  lote: Lote;
  alocacao: Alocacao;
  recebimento: RecebimentoConferido;
}

/** Alocação comprometida a `valor` centavos/kg, entregue e conferida com `aceita` gramas. */
function cenario(aceita = 2000, valor = 650, declarada = Math.max(aceita, 1)): Cenario {
  const base = comprometida(2000, valor);
  const lote = { ...loteDisponivel(10_000), id: base.lote_id };
  const d = declarar({ id: uuid(), qtd_declarada_g: gramas(declarada) }, base);
  const recebimento = conferir(d.recebimento, {
    qtdAceita: gramas(aceita),
    motivo: 'conferência',
    conferidoPor: EQUIPE,
  });
  return { lote, alocacao: d.alocacao, recebimento };
}

function conta(c = cenario(), regras: RegraPagamento[] = [naEntrega()], unidade = 'kg' as const) {
  return gerarContaPagar({ id: uuid() }, c.recebimento, c.alocacao, c.lote, {
    unidade,
    regras,
    agora: DURANTE,
  });
}

const ajuste = (valor: number, motivo = 'correção') => ({
  id: uuid(),
  valor_centavos: valor,
  motivo,
  criado_por: EQUIPE,
});

describe('regraVigente', () => {
  it('escolhe a mais recente que já vale; sem regra → SEM_REGRA_VIGENTE', () => {
    const velha = naEntrega(ANTES);
    const atual = parcial(30, INICIO);
    expect(regraVigente([atual, velha], DURANTE)).toBe(atual);
    expect(codigoDoErro(() => regraVigente([], DURANTE))).toBe('SEM_REGRA_VIGENTE');
  });
});

describe('gerarContaPagar', () => {
  it('valor = aceita × valor travado ÷ 1000, calculado aqui', () => {
    const c = cenario(1500, 650);
    const cp = conta(c);
    expect(cp.valor_centavos).toBe(975);
    expect(cp).toMatchObject({ recebimento_id: c.recebimento.id, quintal_id: c.lote.quintal_id });
  });

  it('propriedade: valor = total(aceita, valor_unitario_centavos)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 50_000 }),
        fc.integer({ min: 1, max: 100_000 }),
        (aceita, valor) => {
          const c = cenario(aceita, valor);
          expect(conta(c).valor_centavos).toBe(total(gramas(aceita), centavos(valor)));
        },
      ),
      PROPRIEDADE,
    );
  });

  it('aceita acima do comprometido é paga no preço travado', () => {
    const c = cenario(3000, 1000, 3000); // comprometido 2000 g
    expect(conta(c).valor_centavos).toBe(3000);
  });

  it('copia a regra vigente (snapshot); regra nova depois não entra na conta', () => {
    const r = parcial(40, ANTES);
    const cp = conta(cenario(), [r, naEntrega(DEPOIS_DA_CONTA)]);
    expect(cp.regra_snapshot).toEqual(r);
    expect(cp.regra_snapshot).not.toBe(r);
  });

  it('só kg no piloto: unidade e maço → UNIDADE_NAO_SUPORTADA', () => {
    for (const unidade of ['unidade', 'maco'] as const) {
      const c = cenario();
      expect(
        codigoDoErro(() =>
          gerarContaPagar({ id: uuid() }, c.recebimento, c.alocacao, c.lote, {
            unidade,
            regras: [naEntrega()],
            agora: DURANTE,
          }),
        ),
      ).toBe('UNIDADE_NAO_SUPORTADA');
    }
  });

  it('recebimento, alocação e lote precisam ser os mesmos', () => {
    const c = cenario();
    const outro = cenario();
    const ctx = { unidade: 'kg' as const, regras: [naEntrega()], agora: DURANTE };
    expect(
      codigoDoErro(() =>
        gerarContaPagar({ id: uuid() }, c.recebimento, outro.alocacao, c.lote, ctx),
      ),
    ).toBe('RECEBIMENTO_INVALIDO');
    expect(
      codigoDoErro(() =>
        gerarContaPagar({ id: uuid() }, c.recebimento, c.alocacao, outro.lote, ctx),
      ),
    ).toBe('RECEBIMENTO_INVALIDO');
  });

  it('sem regra vigente → SEM_REGRA_VIGENTE', () => {
    expect(codigoDoErro(() => conta(cenario(), []))).toBe('SEM_REGRA_VIGENTE');
  });
});

describe('liberação', () => {
  it('na_entrega: tudo liberado já na conferência', () => {
    const cp = conta(cenario(2000, 1000), [naEntrega()]);
    expect(cp.status).toBe('LIBERADA');
    expect(cp.liberada_em).toEqual(DURANTE);
    expect(valorLiberado(cp, [], { contratoRecebido: false })).toBe(2000);
  });

  it('no_recebimento_contrato: nada até a QDM receber do contrato', () => {
    const cp = conta(cenario(2000, 1000), [noContrato()]);
    expect(cp.status).toBe('PENDENTE');
    expect(valorLiberado(cp, [], { contratoRecebido: false })).toBe(0);
    expect(valorLiberado(cp, [], { contratoRecebido: true })).toBe(2000);
    const lib = liberar(cp, [], { contratoRecebido: true }, INICIO);
    expect(lib).toMatchObject({ status: 'LIBERADA', liberada_em: INICIO });
  });

  it('parcial: percentual na conferência, resto quando o contrato é recebido', () => {
    const cp = conta(cenario(2000, 1000), [parcial(30)]);
    expect(cp.status).toBe('LIBERADA');
    expect(valorLiberado(cp, [], { contratoRecebido: false })).toBe(600);
    expect(valorLiberado(cp, [], { contratoRecebido: true })).toBe(2000);
  });

  it('liberar não mexe em conta já liberada', () => {
    const cp = conta(cenario(), [naEntrega()]);
    expect(liberar(cp, [], { contratoRecebido: true }, INICIO)).toBe(cp);
  });

  it('conta de valor zero não é liberada', () => {
    const cp = conta(cenario(0), [naEntrega()]);
    expect(cp.status).toBe('PENDENTE');
  });

  it('propriedade parcial: parte da conferência ≤ saldo e o resto completa sem perder centavo', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 50_000 }),
        fc.integer({ min: 1, max: 100_000 }),
        fc.integer({ min: 1, max: 99 }),
        (aceita, valor, pct) => {
          const cp = conta(cenario(aceita, valor), [parcial(pct)]);
          const s = saldoConta(cp, []);
          const parte = valorLiberado(cp, [], { contratoRecebido: false });
          expect(parte).toBeLessThanOrEqual(s);
          expect(parte).toBe(Math.floor((s * pct + 50) / 100));
          expect(valorLiberado(cp, [], { contratoRecebido: true })).toBe(s);
        },
      ),
      PROPRIEDADE,
    );
  });
});

describe('ajustes e estornos', () => {
  it('ajuste cria lançamento novo; saldo = original + ajustes', () => {
    const cp = conta(cenario(2000, 1000));
    const l1 = ajustar(ajuste(-300), cp, []);
    const l2 = ajustar(ajuste(50), cp, [l1]);
    expect(l1).toMatchObject({
      conta_pagar_id: cp.id,
      valor_centavos: -300,
      tipo: 'ajuste',
      estorno_de: null,
    });
    expect(saldoConta(cp, [l1, l2])).toBe(1750);
    expect(cp.valor_centavos).toBe(2000);
  });

  it('ajuste exige motivo e valor inteiro diferente de zero', () => {
    const cp = conta();
    expect(codigoDoErro(() => ajustar(ajuste(10, '  '), cp, []))).toBe('MOTIVO_OBRIGATORIO');
    expect(codigoDoErro(() => ajustar(ajuste(0), cp, []))).toBe('LANCAMENTO_INVALIDO');
    expect(codigoDoErro(() => ajustar(ajuste(1.5), cp, []))).toBe('LANCAMENTO_INVALIDO');
  });

  it('saldo nunca fica negativo', () => {
    const cp = conta(cenario(2000, 1000));
    expect(codigoDoErro(() => ajustar(ajuste(-2001), cp, []))).toBe('SALDO_NEGATIVO');
    expect(ajustar(ajuste(-2000), cp, []).valor_centavos).toBe(-2000);
  });

  it('estorno anula o lançamento, ligado a ele', () => {
    const cp = conta(cenario(2000, 1000));
    const l = ajustar(ajuste(-300), cp, []);
    const e = estornar({ id: uuid(), motivo: 'ajuste errado', criado_por: EQUIPE }, l, cp, [l]);
    expect(e).toMatchObject({ tipo: 'estorno', estorno_de: l.id, valor_centavos: 300 });
    expect(saldoConta(cp, [l, e])).toBe(2000);
  });

  it('não estorna duas vezes nem estorna um estorno', () => {
    const cp = conta(cenario(2000, 1000));
    const l = ajustar(ajuste(-300), cp, []);
    const dados = () => ({ id: uuid(), motivo: 'x', criado_por: EQUIPE });
    const e = estornar(dados(), l, cp, [l]);
    expect(codigoDoErro(() => estornar(dados(), l, cp, [l, e]))).toBe('JA_ESTORNADO');
    expect(codigoDoErro(() => estornar(dados(), e, cp, [l, e]))).toBe('JA_ESTORNADO');
  });

  it('estorno de lançamento de outra conta → LANCAMENTO_INVALIDO', () => {
    const cp = conta();
    const outra = conta();
    const l = ajustar(ajuste(-10), outra, []);
    expect(
      codigoDoErro(() => estornar({ id: uuid(), motivo: 'x', criado_por: EQUIPE }, l, cp, [])),
    ).toBe('LANCAMENTO_INVALIDO');
  });

  it('estorno da conta inteira zera o saldo, uma vez só', () => {
    const cp = conta(cenario(2000, 1000));
    const l = ajustar(ajuste(-300), cp, []);
    const e = estornarConta({ id: uuid(), motivo: 'entrega cancelada', criado_por: EQUIPE }, cp, [
      l,
    ]);
    expect(e).toMatchObject({ tipo: 'estorno', estorno_de: null, valor_centavos: -1700 });
    expect(saldoConta(cp, [l, e])).toBe(0);
    expect(
      codigoDoErro(() =>
        estornarConta({ id: uuid(), motivo: 'de novo', criado_por: EQUIPE }, cp, [l, e]),
      ),
    ).toBe('JA_ESTORNADO');
  });

  it('propriedade: nada é editado; saldo = original + Σ; nunca negativo', () => {
    type Op =
      { tipo: 'ajuste'; valor: number } | { tipo: 'estorno'; indice: number } | { tipo: 'conta' };
    const opArb: fc.Arbitrary<Op> = fc.oneof(
      fc.record({
        tipo: fc.constant('ajuste' as const),
        valor: fc.integer({ min: -3000, max: 3000 }).filter((v) => v !== 0),
      }),
      fc.record({ tipo: fc.constant('estorno' as const), indice: fc.nat() }),
      fc.record({ tipo: fc.constant('conta' as const) }),
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 5000 }),
        fc.array(opArb, { maxLength: 25 }),
        (aceita, ops) => {
          const cp: ContaPagar = conta(cenario(aceita, 1000));
          const copiaConta = { ...cp };
          const lancs: Lancamento[] = [];
          const copias: Lancamento[] = [];
          for (const op of ops) {
            try {
              const novo =
                op.tipo === 'ajuste'
                  ? ajustar(ajuste(op.valor), cp, lancs)
                  : op.tipo === 'conta'
                    ? estornarConta({ id: uuid(), motivo: 'x', criado_por: EQUIPE }, cp, lancs)
                    : lancs.length === 0
                      ? undefined
                      : estornar(
                          { id: uuid(), motivo: 'x', criado_por: EQUIPE },
                          lancs[op.indice % lancs.length] as Lancamento,
                          cp,
                          lancs,
                        );
              if (novo) {
                lancs.push(novo);
                copias.push({ ...novo });
              }
            } catch (e) {
              if (!(e instanceof ErroDominio)) throw e;
              expect(['SALDO_NEGATIVO', 'JA_ESTORNADO']).toContain(e.codigo);
            }
            expect(cp).toEqual(copiaConta);
            expect(lancs).toEqual(copias);
            const soma = lancs.reduce((s, l) => s + l.valor_centavos, 0);
            expect(saldoConta(cp, lancs)).toBe(cp.valor_centavos + soma);
            expect(saldoConta(cp, lancs)).toBeGreaterThanOrEqual(0);
          }
        },
      ),
      PROPRIEDADE,
    );
  });
});
