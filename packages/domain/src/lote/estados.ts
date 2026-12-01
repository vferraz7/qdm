export const ESTADOS_LOTE = [
  'PREVISTO',
  'DISPONIVEL',
  'ENCERRADO',
  'CANCELADO',
  'EXPIRADO',
] as const;
export type EstadoLote = (typeof ESTADOS_LOTE)[number];

export const ESTADOS_TERMINAIS = ['ENCERRADO', 'CANCELADO', 'EXPIRADO'] as const;
export type EstadoTerminal = (typeof ESTADOS_TERMINAIS)[number];

/**
 * - CONVERTER: a previsão virou um lote DISPONIVEL novo ("Já tenho").
 * - ENCERRAR: o produtor deixa de oferecer o lote; o que já está comprometido segue valendo.
 * - CANCELAR: desistência; DISPONIVEL só sem alocação comprometida.
 * - EXPIRAR: a janela terminou; o que já está comprometido segue valendo.
 */
export const EVENTOS_LOTE = ['CONVERTER', 'ENCERRAR', 'CANCELAR', 'EXPIRAR'] as const;
export type EventoLote = (typeof EVENTOS_LOTE)[number];

/** Todas as transições válidas. Par ausente = transição inválida. */
export const TRANSICOES: Readonly<
  Record<EstadoLote, Readonly<Partial<Record<EventoLote, EstadoTerminal>>>>
> = {
  PREVISTO: { CONVERTER: 'ENCERRADO', CANCELAR: 'CANCELADO', EXPIRAR: 'EXPIRADO' },
  DISPONIVEL: { ENCERRAR: 'ENCERRADO', CANCELAR: 'CANCELADO', EXPIRAR: 'EXPIRADO' },
  ENCERRADO: {},
  CANCELADO: {},
  EXPIRADO: {},
};

export function destinoDe(estado: EstadoLote, evento: EventoLote): EstadoTerminal | undefined {
  return TRANSICOES[estado][evento];
}

export function ehTerminal(estado: EstadoLote): estado is EstadoTerminal {
  return (ESTADOS_TERMINAIS as readonly EstadoLote[]).includes(estado);
}
