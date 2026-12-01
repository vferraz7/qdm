import { describe, expect, it } from 'vitest';
import {
  ESTADOS_ALOCACAO,
  EVENTOS_ALOCACAO,
  destinoDe,
  ehAtiva,
  type EstadoAlocacao,
  type EventoAlocacao,
} from './estados.js';

const ESPERADO: Record<EstadoAlocacao, Partial<Record<EventoAlocacao, EstadoAlocacao>>> = {
  PROPOSTA: { ACEITAR: 'COMPROMETIDA', RECUSAR: 'RECUSADA', CANCELAR: 'CANCELADA' },
  COMPROMETIDA: { CANCELAR: 'CANCELADA', ENTREGAR: 'ENTREGUE' },
  ENTREGUE: {},
  CANCELADA: {},
  RECUSADA: {},
};

describe('tabela de transições da alocação', () => {
  for (const estado of ESTADOS_ALOCACAO) {
    for (const evento of EVENTOS_ALOCACAO) {
      const destino = ESPERADO[estado][evento];
      it(`${estado} + ${evento} → ${destino ?? 'inválida'}`, () => {
        expect(destinoDe(estado, evento)).toBe(destino);
      });
    }
  }
});

describe('ehAtiva', () => {
  it('só COMPROMETIDA e ENTREGUE ocupam saldo do lote', () => {
    expect(ESTADOS_ALOCACAO.filter(ehAtiva)).toEqual(['COMPROMETIDA', 'ENTREGUE']);
  });
});
