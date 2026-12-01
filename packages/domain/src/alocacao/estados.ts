export const ESTADOS_ALOCACAO = [
  'PROPOSTA',
  'COMPROMETIDA',
  'ENTREGUE',
  'CANCELADA',
  'RECUSADA',
] as const;
export type EstadoAlocacao = (typeof ESTADOS_ALOCACAO)[number];

/** Estados que ocupam saldo do lote. PROPOSTA não reserva: o saldo é checado no aceite. */
export const ESTADOS_ATIVOS = ['COMPROMETIDA', 'ENTREGUE'] as const;

/**
 * - ACEITAR: a QDM aceita a proposta; o preço vigente trava na alocação.
 * - RECUSAR: a QDM recusa a proposta.
 * - CANCELAR: desistência; numa COMPROMETIDA devolve a quantidade ao saldo do lote.
 * - ENTREGAR: o produtor entregou (usado pelo recebimento).
 */
export const EVENTOS_ALOCACAO = ['ACEITAR', 'RECUSAR', 'CANCELAR', 'ENTREGAR'] as const;
export type EventoAlocacao = (typeof EVENTOS_ALOCACAO)[number];

/** Todas as transições válidas. Par ausente = transição inválida. */
export const TRANSICOES_ALOCACAO: Readonly<
  Record<EstadoAlocacao, Readonly<Partial<Record<EventoAlocacao, EstadoAlocacao>>>>
> = {
  PROPOSTA: { ACEITAR: 'COMPROMETIDA', RECUSAR: 'RECUSADA', CANCELAR: 'CANCELADA' },
  COMPROMETIDA: { CANCELAR: 'CANCELADA', ENTREGAR: 'ENTREGUE' },
  ENTREGUE: {},
  CANCELADA: {},
  RECUSADA: {},
};

export function destinoDe(
  estado: EstadoAlocacao,
  evento: EventoAlocacao,
): EstadoAlocacao | undefined {
  return TRANSICOES_ALOCACAO[estado][evento];
}

export function ehAtiva(estado: EstadoAlocacao): boolean {
  return (ESTADOS_ATIVOS as readonly EstadoAlocacao[]).includes(estado);
}
