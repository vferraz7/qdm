import { describe, expect, it } from 'vitest';
import {
  ESTADOS_LOTE,
  ESTADOS_TERMINAIS,
  EVENTOS_LOTE,
  TRANSICOES,
  destinoDe,
  ehTerminal,
  type EstadoLote,
  type EventoLote,
} from './estados.js';

/** Tabela esperada, escrita à mão: todo par fora dela é inválido. */
const ESPERADO: Record<string, EstadoLote> = {
  'PREVISTO/CONVERTER': 'ENCERRADO',
  'PREVISTO/CANCELAR': 'CANCELADO',
  'PREVISTO/EXPIRAR': 'EXPIRADO',
  'DISPONIVEL/ENCERRAR': 'ENCERRADO',
  'DISPONIVEL/CANCELAR': 'CANCELADO',
  'DISPONIVEL/EXPIRAR': 'EXPIRADO',
};

const PARES: [EstadoLote, EventoLote][] = ESTADOS_LOTE.flatMap((e) =>
  EVENTOS_LOTE.map((ev): [EstadoLote, EventoLote] => [e, ev]),
);

describe('estados do lote', () => {
  it('tem os cinco estados do design', () => {
    expect([...ESTADOS_LOTE].sort()).toEqual(
      ['CANCELADO', 'DISPONIVEL', 'ENCERRADO', 'EXPIRADO', 'PREVISTO'].sort(),
    );
  });

  it('terminais são ENCERRADO, CANCELADO e EXPIRADO', () => {
    expect([...ESTADOS_TERMINAIS].sort()).toEqual(['CANCELADO', 'ENCERRADO', 'EXPIRADO']);
    expect(ehTerminal('PREVISTO')).toBe(false);
    expect(ehTerminal('DISPONIVEL')).toBe(false);
  });

  it.each(PARES)('%s + %s segue a tabela', (estado, evento) => {
    expect(destinoDe(estado, evento)).toBe(ESPERADO[`${estado}/${evento}`]);
  });

  it('nenhum estado terminal tem saída', () => {
    for (const t of ESTADOS_TERMINAIS) {
      expect(Object.keys(TRANSICOES[t])).toEqual([]);
    }
  });
});
