import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ErroDominio } from '../erros.js';
import { transicionar } from '../lote/transicoes.js';
import { gramas } from '../valores/gramas.js';
import { PROPRIEDADE } from '../valores/test-config.js';
import { chamadaAtendida, comprometidoG, saldoG } from './saldo.js';
import type { Alocacao } from './schemas.js';
import {
  aceitar,
  cancelar,
  comprarAvulso,
  entregar,
  propor,
  recusar,
  type ContextoAceite,
} from './transicoes.js';
import {
  ANTES,
  DURANTE,
  EQUIPE,
  chamada,
  loteDisponivel,
  lotePrevisto,
  preco,
  uuid,
} from './test-fixtures.js';

const ZERO = gramas(0);

describe('comprometidoG e saldoG', () => {
  it('soma só COMPROMETIDA e ENTREGUE', () => {
    const lote = loteDisponivel(10_000);
    const ch = chamada();
    const c = (comprometido: number): ContextoAceite => ({
      precos: [preco(650, ANTES)],
      agora: DURANTE,
      aceitaPor: EQUIPE,
      comprometidoG: gramas(comprometido),
    });
    const prop = propor({ id: uuid(), qtd_g: gramas(1000) }, lote, ch, ZERO);
    const comp = comprarAvulso({ id: uuid(), qtd_g: gramas(2000) }, lote, c(0));
    const ent = entregar(comprarAvulso({ id: uuid(), qtd_g: gramas(3000) }, lote, c(2000)));
    const canc = cancelar(comprarAvulso({ id: uuid(), qtd_g: gramas(400) }, lote, c(5000)));
    const rec = recusar(propor({ id: uuid(), qtd_g: gramas(500) }, lote, ch, ZERO));
    const todas = [prop, comp, ent, canc, rec];
    expect(comprometidoG(todas)).toBe(5000);
    expect(saldoG(lote, comprometidoG(todas))).toBe(5000);
  });

  it('lote fora de DISPONIVEL não tem saldo', () => {
    expect(saldoG(lotePrevisto(), ZERO)).toBe(0);
    const encerrado = transicionar(loteDisponivel(), 'ENCERRAR', {
      agora: DURANTE,
      comprometidoG: ZERO,
    });
    expect(saldoG(encerrado, ZERO)).toBe(0);
  });

  it('chamadaAtendida quando o comprometido cobre o necessário', () => {
    const lote = loteDisponivel(10_000);
    const ch = chamada();
    const ctx: ContextoAceite = {
      precos: [preco(650, ANTES)],
      agora: DURANTE,
      aceitaPor: EQUIPE,
      comprometidoG: ZERO,
    };
    const a = aceitar(propor({ id: uuid(), qtd_g: gramas(3000) }, lote, ch, ZERO), lote, ch, ctx);
    const p = propor({ id: uuid(), qtd_g: gramas(5000) }, lote, ch, ZERO);
    expect(chamadaAtendida(gramas(3000), [a, p])).toBe(true);
    expect(chamadaAtendida(gramas(3001), [a, p])).toBe(false);
  });
});

type Op =
  | { tipo: 'avulsa'; qtd: number }
  | { tipo: 'noLimite'; delta: number }
  | { tipo: 'proposta'; qtd: number; aceita: number }
  | { tipo: 'cancelar' | 'recusar' | 'entregar'; indice: number };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ tipo: fc.constant('avulsa' as const), qtd: fc.integer({ min: 1, max: 6000 }) }),
  // Compra avulsa pedindo saldo + delta: exercita a fronteira exata do saldo.
  fc.record({ tipo: fc.constant('noLimite' as const), delta: fc.integer({ min: -2, max: 2 }) }),
  fc.record({
    tipo: fc.constant('proposta' as const),
    qtd: fc.integer({ min: 1, max: 6000 }),
    aceita: fc.integer({ min: 1, max: 6000 }),
  }),
  fc.record({
    tipo: fc.constantFrom('cancelar' as const, 'recusar' as const, 'entregar' as const),
    indice: fc.nat(),
  }),
);

describe('saldo do lote (propriedade)', () => {
  it('soma das ativas nunca passa do lote; cancelar devolve exatamente a quantidade', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20_000 }),
        fc.array(opArb, { maxLength: 30 }),
        (qtdLote, ops) => {
          const lote = loteDisponivel(qtdLote);
          const ch = chamada();
          const alocacoes: Alocacao[] = [];
          const ctx = (): ContextoAceite => ({
            precos: [preco(650, ANTES)],
            agora: DURANTE,
            aceitaPor: EQUIPE,
            comprometidoG: comprometidoG(alocacoes),
          });

          for (const op of ops) {
            const antes = comprometidoG(alocacoes);
            const saldo = saldoG(lote, antes);
            const pedidoNoLimite = op.tipo === 'noLimite' ? Math.max(1, saldo + op.delta) : 0;
            try {
              switch (op.tipo) {
                case 'avulsa':
                  alocacoes.push(comprarAvulso({ id: uuid(), qtd_g: gramas(op.qtd) }, lote, ctx()));
                  expect(op.qtd).toBeLessThanOrEqual(saldo);
                  break;
                case 'noLimite':
                  alocacoes.push(
                    comprarAvulso({ id: uuid(), qtd_g: gramas(pedidoNoLimite) }, lote, ctx()),
                  );
                  expect(pedidoNoLimite).toBeLessThanOrEqual(saldo);
                  break;
                case 'proposta': {
                  // Proposta é conferida contra o lote inteiro (não reserva saldo).
                  if (op.qtd > qtdLote) {
                    expect(() =>
                      propor({ id: uuid(), qtd_g: gramas(op.qtd) }, lote, ch, ZERO),
                    ).toThrow(ErroDominio);
                    break;
                  }
                  const p = propor({ id: uuid(), qtd_g: gramas(op.qtd) }, lote, ch, ZERO);
                  alocacoes.push(p);
                  // PROPOSTA nunca mexe no saldo.
                  expect(comprometidoG(alocacoes)).toBe(antes);
                  const qtdAceita = gramas(Math.min(op.aceita, op.qtd));
                  alocacoes[alocacoes.length - 1] = aceitar(p, lote, ch, { ...ctx(), qtdAceita });
                  expect(qtdAceita).toBeLessThanOrEqual(saldo);
                  break;
                }
                default: {
                  if (alocacoes.length === 0) break;
                  const i = op.indice % alocacoes.length;
                  const alvo = alocacoes[i] as Alocacao;
                  const fn = { cancelar, recusar, entregar }[op.tipo];
                  const nova = fn(alvo);
                  alocacoes[i] = nova;
                  if (op.tipo === 'cancelar' && alvo.estado === 'COMPROMETIDA') {
                    expect(comprometidoG(alocacoes)).toBe(antes - alvo.qtd_g);
                  } else if (op.tipo !== 'entregar') {
                    expect(comprometidoG(alocacoes)).toBe(antes);
                  }
                }
              }
            } catch (e) {
              if (!(e instanceof ErroDominio)) throw e;
              if (e.codigo === 'SALDO_INSUFICIENTE') {
                const pedido =
                  op.tipo === 'avulsa'
                    ? op.qtd
                    : op.tipo === 'noLimite'
                      ? pedidoNoLimite
                      : op.tipo === 'proposta'
                        ? Math.min(op.aceita, op.qtd)
                        : 0;
                expect(pedido).toBeGreaterThan(saldo);
              } else {
                // Sobra só transição inválida (ex.: cancelar o que já foi entregue).
                expect(e.codigo).toBe('TRANSICAO_INVALIDA');
              }
            }
            expect(comprometidoG(alocacoes)).toBeLessThanOrEqual(qtdLote);
          }
        },
      ),
      PROPRIEDADE,
    );
  });
});
