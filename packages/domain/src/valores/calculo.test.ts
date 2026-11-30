import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ErroDominio } from '../erros.js';
import { arredondarMeioParaCima, total } from './calculo.js';
import { centavos } from './centavos.js';
import { gramas } from './gramas.js';
import { PROPRIEDADE } from './test-config.js';

const qtd = fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }).map(gramas);
const unitario = fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }).map(centavos);
// Faixa em que q × u cabe em inteiro seguro: dá para comparar com aritmética de number.
const qtdPequena = fc.integer({ min: 0, max: 10_000_000 }).map(gramas); // até 10 t
const unitarioPequeno = fc.integer({ min: 0, max: 100_000_000 }).map(centavos); // até R$ 1 mi/kg

function totalOuErro(q: number, u: number): number | string {
  try {
    return total(gramas(q), centavos(u));
  } catch (e) {
    if (e instanceof ErroDominio) return e.codigo;
    throw e;
  }
}

describe('arredondarMeioParaCima', () => {
  it.each([
    [0n, 1000n, 0n],
    [499n, 1000n, 0n],
    [500n, 1000n, 1n],
    [1499n, 1000n, 1n],
    [1500n, 1000n, 2n],
    [2500n, 1000n, 3n],
    [3n, 2n, 2n],
  ])('%s / %s = %s', (n, d, r) => {
    expect(arredondarMeioParaCima(n, d)).toBe(r);
  });

  it('resto < metade arredonda para baixo; resto ≥ metade para cima', () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 0n, max: 2n ** 80n }),
        fc.bigInt({ min: 1n, max: 2n ** 40n }),
        (n, d) => {
          const r = arredondarMeioParaCima(n, d);
          const resto = n - (n / d) * d;
          expect(r).toBe(2n * resto >= d ? n / d + 1n : n / d);
        },
      ),
      PROPRIEDADE,
    );
  });
});

describe('total(qtd, unitário por kg)', () => {
  it('nunca é negativo', () => {
    fc.assert(
      fc.property(qtd, unitario, (q, u) => {
        const r = totalOuErro(q, u);
        if (typeof r === 'number') expect(r).toBeGreaterThanOrEqual(0);
        else expect(r).toBe('VALOR_FORA_DO_LIMITE');
      }),
      PROPRIEDADE,
    );
  });

  it('é determinístico', () => {
    fc.assert(
      fc.property(qtd, unitario, (q, u) => {
        expect(totalOuErro(q, u)).toBe(totalOuErro(q, u));
      }),
      PROPRIEDADE,
    );
  });

  it('arredonda meio para cima: igual a floor((q × u + 500) / 1000)', () => {
    fc.assert(
      fc.property(qtdPequena, unitarioPequeno, (q, u) => {
        expect(total(q, u)).toBe(Math.floor((q * u + 500) / 1000));
      }),
      PROPRIEDADE,
    );
  });

  it('é monotônico na quantidade', () => {
    fc.assert(
      fc.property(qtdPequena, qtdPequena, unitarioPequeno, (a, b, u) => {
        const [menor, maior] = a <= b ? [a, b] : [b, a];
        expect(total(menor, u)).toBeLessThanOrEqual(total(maior, u));
      }),
      PROPRIEDADE,
    );
  });

  it('1 kg custa exatamente o unitário; 0 g custa 0', () => {
    fc.assert(
      fc.property(unitarioPequeno, (u) => {
        expect(total(gramas(1000), u)).toBe(u);
        expect(total(gramas(0), u)).toBe(0);
      }),
      PROPRIEDADE,
    );
  });

  it('é exato para valores grandes (sem perda de float)', () => {
    // 9.007.199.254.740.991 g × 1 c/kg = 9.007.199.254.740,991 → arredonda para cima
    expect(total(gramas(Number.MAX_SAFE_INTEGER), centavos(1))).toBe(9_007_199_254_741);
    // q × u = 1.111.999.907.174.393.826 passa do inteiro seguro; resultado ainda é exato
    expect(total(gramas(987_654_321), centavos(1_125_899_906))).toBe(1_111_999_907_174_394);
  });

  it.each([
    [1, 500, 1],
    [1, 499, 0],
    [3, 500, 2],
    [1500, 1234, 1851],
  ])('total(%i g, %i c/kg) = %i', (q, u, esperado) => {
    expect(total(gramas(q), centavos(u))).toBe(esperado);
  });

  it('acusa resultado acima do inteiro seguro', () => {
    expect(totalOuErro(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toBe(
      'VALOR_FORA_DO_LIMITE',
    );
  });
});
