export {
  ESTADOS_RECEBIMENTO,
  EVENTOS_RECEBIMENTO,
  TRANSICOES_RECEBIMENTO,
  destinoDe as destinoDoRecebimento,
  type EstadoRecebimento,
  type EventoRecebimento,
} from './estados.js';
export {
  motivoSchema,
  novoRecebimentoSchema,
  recebimentoSchema,
  type NovoRecebimento,
  type Recebimento,
  type RecebimentoConferido,
} from './schemas.js';
export { conferir, declarar, type Conferencia } from './transicoes.js';
