import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ErroDominio } from '../erros.js';
import { gramas, gramasParaKg, gramasSchema, kgParaGramas } from './gramas.js';
import { PROPRIEDADE } from './test-config.js';

const naoNegativo = fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER });

function codigoDoErro(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof ErroDominio ? e.codigo : 'ERRO_NAO_TIPADO';
  }
  return undefined;
}

describe('gramas', () => {
  it('aceita todo inteiro não negativo seguro', () => {
    fc.assert(
      fc.property(naoNegativo, (n) => {
        expect(gramas(n)).toBe(n);
        expect(gramasSchema.parse(n)).toBe(n);
      }),
      PROPRIEDADE,
    );
  });

  it('rejeita negativos', () => {
    fc.assert(
      fc.property(fc.integer({ min: Number.MIN_SAFE_INTEGER, max: -1 }), (n) => {
        expect(codigoDoErro(() => gramas(n))).toBe('GRAMAS_INVALIDAS');
        expect(gramasSchema.safeParse(n).success).toBe(false);
      }),
      PROPRIEDADE,
    );
  });

  it('rejeita frações', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1e9, max: 1e9, noNaN: true }).filter((d) => !Number.isInteger(d)),
        (d) => {
          expect(codigoDoErro(() => gramas(d))).toBe('GRAMAS_INVALIDAS');
          expect(gramasSchema.safeParse(d).success).toBe(false);
        },
      ),
      PROPRIEDADE,
    );
  });

  it.each([NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, -0.5])('rejeita %s', (v) => {
    expect(codigoDoErro(() => gramas(v))).toBe('GRAMAS_INVALIDAS');
    expect(gramasSchema.safeParse(v).success).toBe(false);
  });
});

describe('conversão kg ↔ g', () => {
  it('ida e volta sem perda: kgParaGramas(gramasParaKg(g)) === g', () => {
    fc.assert(
      fc.property(naoNegativo, (n) => {
        expect(kgParaGramas(gramasParaKg(gramas(n)))).toBe(n);
      }),
      PROPRIEDADE,
    );
  });

  it('string decimal gerada converte exatamente e volta canônica', () => {
    const kgTexto = fc
      .tuple(
        fc.integer({ min: 0, max: 9_000_000_000 }),
        fc.integer({ min: 0, max: 3 }),
        fc.integer({ min: 0, max: 999 }),
        fc.boolean(),
      )
      .map(([inteiro, casas, frac, virgula]) => {
        const fracTexto = casas === 0 ? '' : String(frac).padStart(3, '0').slice(0, casas);
        const sep = virgula ? ',' : '.';
        const texto = fracTexto === '' ? String(inteiro) : `${String(inteiro)}${sep}${fracTexto}`;
        const esperado = inteiro * 1000 + Number(fracTexto.padEnd(3, '0') || '0');
        return { texto, esperado };
      });

    fc.assert(
      fc.property(kgTexto, ({ texto, esperado }) => {
        const g = kgParaGramas(texto);
        expect(g).toBe(esperado);
        const canonico = gramasParaKg(g);
        expect(kgParaGramas(canonico)).toBe(esperado);
        expect(gramasParaKg(kgParaGramas(canonico))).toBe(canonico);
      }),
      PROPRIEDADE,
    );
  });

  it.each([
    ['1,5', 1500],
    ['1.5', 1500],
    ['1.500', 1500],
    ['2', 2000],
    ['0,001', 1],
    ['0', 0],
    [' 3,25 ', 3250],
  ])('kgParaGramas(%j) = %i', (kg, g) => {
    expect(kgParaGramas(kg)).toBe(g);
  });

  it.each([
    [1500, '1.5'],
    [1, '0.001'],
    [2000, '2'],
    [0, '0'],
    [1234567, '1234.567'],
    [10, '0.01'],
  ])('gramasParaKg(%i) = %j', (g, kg) => {
    expect(gramasParaKg(gramas(g))).toBe(kg);
  });

  it.each(['1.2345', '-1', '', '  ', 'abc', '1e3', '1.', '.5', '1,2,3', '+1', '0x10', '1 000'])(
    'rejeita %j',
    (kg) => {
      expect(codigoDoErro(() => kgParaGramas(kg))).toBe('KG_INVALIDO');
    },
  );

  it('rejeita kg que excede o inteiro seguro em gramas', () => {
    expect(codigoDoErro(() => kgParaGramas('9007199254740.992'))).toBe('KG_INVALIDO');
  });
});
