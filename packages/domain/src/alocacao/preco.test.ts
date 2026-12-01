import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PROPRIEDADE } from '../valores/test-config.js';
import { precoVigente } from './preco.js';
import { ANTES, DURANTE, FIM, INICIO, ITEM, codigoDoErro, preco, uuid } from './test-fixtures.js';

describe('precoVigente', () => {
  it('escolhe o mais recente que já começou a valer', () => {
    const velho = preco(500, ANTES);
    const atual = preco(600, INICIO);
    const futuro = preco(700, FIM);
    expect(precoVigente([futuro, velho, atual], ITEM, DURANTE)).toBe(atual);
  });

  it('o instante de início já conta', () => {
    const p = preco(500, DURANTE);
    expect(precoVigente([p], ITEM, DURANTE)).toBe(p);
  });

  it('ignora preço de outro item', () => {
    const meu = preco(500, ANTES);
    const outro = preco(900, INICIO, uuid());
    expect(precoVigente([meu, outro], ITEM, DURANTE)).toBe(meu);
  });

  it('sem preço vigente → SEM_PRECO_VIGENTE', () => {
    expect(codigoDoErro(() => precoVigente([], ITEM, DURANTE))).toBe('SEM_PRECO_VIGENTE');
    expect(codigoDoErro(() => precoVigente([preco(500, FIM)], ITEM, DURANTE))).toBe(
      'SEM_PRECO_VIGENTE',
    );
    expect(codigoDoErro(() => precoVigente([preco(500, ANTES, uuid())], ITEM, DURANTE))).toBe(
      'SEM_PRECO_VIGENTE',
    );
  });

  it('propriedade: é sempre o de maior vigente_desde ≤ agora', () => {
    const base = ANTES.getTime();
    const dia = 86_400_000;
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 0, max: 60 }), { minLength: 1, maxLength: 20 }),
        fc.integer({ min: 0, max: 60 }),
        (dias, hoje) => {
          const precos = dias.map((d) => preco(100 + d, new Date(base + d * dia)));
          const agora = new Date(base + hoje * dia);
          const validos = dias.filter((d) => d <= hoje);
          if (validos.length === 0) {
            expect(codigoDoErro(() => precoVigente(precos, ITEM, agora))).toBe('SEM_PRECO_VIGENTE');
            return;
          }
          expect(precoVigente(precos, ITEM, agora).valor_centavos).toBe(100 + Math.max(...validos));
        },
      ),
      PROPRIEDADE,
    );
  });
});
