import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ErroDominio } from '../erros.js';
import { centavos, centavosSchema } from './centavos.js';
import { PROPRIEDADE } from './test-config.js';

function codigoDoErro(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof ErroDominio ? e.codigo : 'ERRO_NAO_TIPADO';
  }
  return undefined;
}

describe('centavos', () => {
  it('aceita todo inteiro não negativo seguro', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }), (n) => {
        expect(centavos(n)).toBe(n);
        expect(centavosSchema.parse(n)).toBe(n);
      }),
      PROPRIEDADE,
    );
  });

  it('rejeita negativos e frações', () => {
    const invalido = fc.oneof(
      fc.integer({ min: Number.MIN_SAFE_INTEGER, max: -1 }),
      fc.double({ min: -1e9, max: 1e9, noNaN: true }).filter((d) => !Number.isInteger(d)),
    );
    fc.assert(
      fc.property(invalido, (v) => {
        expect(codigoDoErro(() => centavos(v))).toBe('CENTAVOS_INVALIDOS');
        expect(centavosSchema.safeParse(v).success).toBe(false);
      }),
      PROPRIEDADE,
    );
  });

  it.each([NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])('rejeita %s', (v) => {
    expect(codigoDoErro(() => centavos(v))).toBe('CENTAVOS_INVALIDOS');
    expect(centavosSchema.safeParse(v).success).toBe(false);
  });

  it('erro traz mensagem em português', () => {
    try {
      centavos(-1);
      expect.fail('deveria lançar');
    } catch (e) {
      expect(e).toBeInstanceOf(ErroDominio);
      expect((e as ErroDominio).message).toMatch(/centavos/i);
    }
  });
});
