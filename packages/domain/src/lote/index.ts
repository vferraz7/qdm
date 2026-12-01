export {
  ESTADOS_LOTE,
  ESTADOS_TERMINAIS,
  EVENTOS_LOTE,
  TRANSICOES,
  destinoDe,
  ehTerminal,
  type EstadoLote,
  type EstadoTerminal,
  type EventoLote,
} from './estados.js';
export {
  ORIGENS_LOTE,
  loteSchema,
  novaPrevisaoSchema,
  novoDisponivelSchema,
  type Lote,
  type NovaPrevisao,
  type NovoDisponivel,
} from './schemas.js';
export {
  ajustarQuantidade,
  cancelar,
  criarDisponivel,
  criarPrevisao,
  deveExpirar,
  expirar,
  fimDaJanela,
  transicionar,
  type ContextoLote,
} from './transicoes.js';
