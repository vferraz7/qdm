import { describe, expect, it } from 'vitest';
import { loteSchema, novaPrevisaoSchema, novoDisponivelSchema } from './schemas.js';

/** UUID v4 válido e único por teste, sem depender de node:crypto. */
let contador = 0;
function randomUUID(): string {
  contador += 1;
  return `00000000-0000-4000-8000-${contador.toString(16).padStart(12, '0')}`;
}

const INICIO = new Date('2027-01-10T00:00:00Z');
const FIM = new Date('2027-01-20T00:00:00Z');

function base() {
  return {
    id: randomUUID(),
    quintal_id: randomUUID(),
    produto_id: randomUUID(),
    janela_inicio: INICIO,
    janela_fim: FIM,
    origem: 'app' as const,
    lancado_por: randomUUID(),
    lote_previsao_id: null,
    versao: 1,
  };
}

function previsto() {
  return {
    ...base(),
    estado: 'PREVISTO' as const,
    item_catalogo_id: null,
    qtd_estimada_g: 5000,
    qtd_disponivel_g: null,
    disponivel_ate: null,
  };
}

function disponivel() {
  return {
    ...base(),
    estado: 'DISPONIVEL' as const,
    item_catalogo_id: randomUUID(),
    qtd_estimada_g: null,
    qtd_disponivel_g: 3000,
    disponivel_ate: null,
  };
}

describe('loteSchema', () => {
  it('aceita PREVISTO e DISPONIVEL válidos', () => {
    expect(loteSchema.safeParse(previsto()).success).toBe(true);
    expect(loteSchema.safeParse(disponivel()).success).toBe(true);
  });

  it('PREVISTO não pode ter item_catalogo', () => {
    expect(loteSchema.safeParse({ ...previsto(), item_catalogo_id: randomUUID() }).success).toBe(
      false,
    );
  });

  it('PREVISTO exige quantidade estimada maior que zero', () => {
    expect(loteSchema.safeParse({ ...previsto(), qtd_estimada_g: null }).success).toBe(false);
    expect(loteSchema.safeParse({ ...previsto(), qtd_estimada_g: 0 }).success).toBe(false);
  });

  it('DISPONIVEL exige item_catalogo', () => {
    expect(loteSchema.safeParse({ ...disponivel(), item_catalogo_id: null }).success).toBe(false);
  });

  it('DISPONIVEL exige quantidade disponível maior que zero', () => {
    expect(loteSchema.safeParse({ ...disponivel(), qtd_disponivel_g: null }).success).toBe(false);
    expect(loteSchema.safeParse({ ...disponivel(), qtd_disponivel_g: 0 }).success).toBe(false);
    expect(loteSchema.safeParse({ ...disponivel(), qtd_disponivel_g: 1.5 }).success).toBe(false);
  });

  it('janela_inicio não pode ser depois de janela_fim', () => {
    expect(
      loteSchema.safeParse({ ...previsto(), janela_inicio: FIM, janela_fim: INICIO }).success,
    ).toBe(false);
    expect(loteSchema.safeParse({ ...previsto(), janela_fim: INICIO }).success).toBe(true);
  });

  it('disponivel_ate não pode ser antes de janela_inicio', () => {
    const antes = new Date(INICIO.getTime() - 1);
    expect(loteSchema.safeParse({ ...disponivel(), disponivel_ate: antes }).success).toBe(false);
    expect(loteSchema.safeParse({ ...disponivel(), disponivel_ate: FIM }).success).toBe(true);
  });

  it('estados finais aceitam a forma de PREVISTO ou de DISPONIVEL', () => {
    for (const estado of ['ENCERRADO', 'CANCELADO', 'EXPIRADO'] as const) {
      expect(loteSchema.safeParse({ ...previsto(), estado }).success).toBe(true);
      expect(loteSchema.safeParse({ ...disponivel(), estado }).success).toBe(true);
      // item sem quantidade disponível não é forma válida
      expect(
        loteSchema.safeParse({ ...disponivel(), estado, qtd_disponivel_g: null }).success,
      ).toBe(false);
    }
  });

  it('rejeita estado desconhecido', () => {
    expect(loteSchema.safeParse({ ...previsto(), estado: 'RESERVADO' }).success).toBe(false);
  });
});

describe('schemas de entrada', () => {
  const entradaPrevisao = () => ({
    id: randomUUID(),
    quintal_id: randomUUID(),
    produto_id: randomUUID(),
    qtd_estimada_g: 2000,
    janela_inicio: INICIO,
    janela_fim: FIM,
    origem: 'voz' as const,
    lancado_por: randomUUID(),
  });

  it('nova previsão válida passa; sem quantidade ou com janela invertida, não', () => {
    expect(novaPrevisaoSchema.safeParse(entradaPrevisao()).success).toBe(true);
    expect(novaPrevisaoSchema.safeParse({ ...entradaPrevisao(), qtd_estimada_g: 0 }).success).toBe(
      false,
    );
    expect(
      novaPrevisaoSchema.safeParse({ ...entradaPrevisao(), janela_inicio: FIM, janela_fim: INICIO })
        .success,
    ).toBe(false);
  });

  it('novo disponível exige item e quantidade', () => {
    const ok = {
      ...entradaPrevisao(),
      qtd_estimada_g: undefined,
      item_catalogo_id: randomUUID(),
      qtd_disponivel_g: 1000,
    };
    expect(novoDisponivelSchema.safeParse(ok).success).toBe(true);
    expect(novoDisponivelSchema.safeParse({ ...ok, item_catalogo_id: undefined }).success).toBe(
      false,
    );
    expect(novoDisponivelSchema.safeParse({ ...ok, qtd_disponivel_g: undefined }).success).toBe(
      false,
    );
  });
});
