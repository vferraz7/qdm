export const ESTADOS_RECEBIMENTO = ['DECLARADO', 'CONFIRMADO', 'AJUSTADO'] as const;
export type EstadoRecebimento = (typeof ESTADOS_RECEBIMENTO)[number];

/**
 * - CONFIRMAR: a QDM aceita exatamente o que foi declarado.
 * - AJUSTAR: a QDM aceita quantidade diferente da declarada; exige motivo.
 * Os dois estados de destino são finais: correção depois disso é lançamento financeiro.
 */
export const EVENTOS_RECEBIMENTO = ['CONFIRMAR', 'AJUSTAR'] as const;
export type EventoRecebimento = (typeof EVENTOS_RECEBIMENTO)[number];

export const TRANSICOES_RECEBIMENTO: Readonly<
  Record<EstadoRecebimento, Readonly<Partial<Record<EventoRecebimento, EstadoRecebimento>>>>
> = {
  DECLARADO: { CONFIRMAR: 'CONFIRMADO', AJUSTAR: 'AJUSTADO' },
  CONFIRMADO: {},
  AJUSTADO: {},
};

export function destinoDe(
  estado: EstadoRecebimento,
  evento: EventoRecebimento,
): EstadoRecebimento | undefined {
  return TRANSICOES_RECEBIMENTO[estado][evento];
}
