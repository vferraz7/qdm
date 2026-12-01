import { describe, expect, it } from 'vitest';
import { alocacaoSchema } from './schemas.js';
import { DURANTE, EQUIPE, uuid } from './test-fixtures.js';

const proposta = () => ({
  id: uuid(),
  lote_id: uuid(),
  chamada_id: uuid(),
  qtd_g: 1000,
  estado: 'PROPOSTA',
  preco_id: null,
  valor_unitario_centavos: null,
  aceita_por: null,
  aceita_em: null,
});

const travado = {
  preco_id: uuid(),
  valor_unitario_centavos: 650,
  aceita_por: EQUIPE,
  aceita_em: DURANTE,
};

describe('alocacaoSchema', () => {
  it('PROPOSTA válida não tem preço', () => {
    expect(alocacaoSchema.safeParse(proposta()).success).toBe(true);
  });

  it('PROPOSTA com preço é rejeitada', () => {
    expect(alocacaoSchema.safeParse({ ...proposta(), ...travado }).success).toBe(false);
  });

  it('PROPOSTA precisa de chamada', () => {
    expect(alocacaoSchema.safeParse({ ...proposta(), chamada_id: null }).success).toBe(false);
  });

  it('COMPROMETIDA exige preço travado e aceite; chamada é opcional (compra avulsa)', () => {
    const c = { ...proposta(), ...travado, estado: 'COMPROMETIDA', chamada_id: null };
    expect(alocacaoSchema.safeParse(c).success).toBe(true);
    for (const campo of Object.keys(travado)) {
      expect(alocacaoSchema.safeParse({ ...c, [campo]: null }).success).toBe(false);
    }
  });

  it('ENTREGUE exige preço travado', () => {
    expect(alocacaoSchema.safeParse({ ...proposta(), estado: 'ENTREGUE' }).success).toBe(false);
  });

  it('CANCELADA aceita vir de proposta (sem preço) ou de comprometida (com preço), nunca meio-termo', () => {
    expect(alocacaoSchema.safeParse({ ...proposta(), estado: 'CANCELADA' }).success).toBe(true);
    expect(
      alocacaoSchema.safeParse({ ...proposta(), ...travado, estado: 'CANCELADA' }).success,
    ).toBe(true);
    expect(
      alocacaoSchema.safeParse({ ...proposta(), preco_id: uuid(), estado: 'CANCELADA' }).success,
    ).toBe(false);
  });

  it('quantidade precisa ser inteira e positiva', () => {
    expect(alocacaoSchema.safeParse({ ...proposta(), qtd_g: 0 }).success).toBe(false);
    expect(alocacaoSchema.safeParse({ ...proposta(), qtd_g: 1.5 }).success).toBe(false);
  });
});
