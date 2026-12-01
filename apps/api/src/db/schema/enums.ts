import { pgEnum } from 'drizzle-orm/pg-core';

// Mesmos valores de packages/domain. Mudou lá, muda aqui e gera migração.

export const tipoUsuario = pgEnum('tipo_usuario', ['produtor', 'equipe']);
export const statusQuintal = pgEnum('status_quintal', ['ativo', 'suspenso']);
export const unidade = pgEnum('unidade', ['kg', 'unidade', 'maco']);
export const estadoLote = pgEnum('estado_lote', [
  'PREVISTO',
  'DISPONIVEL',
  'ENCERRADO',
  'CANCELADO',
  'EXPIRADO',
]);
export const origemLote = pgEnum('origem_lote', ['app', 'web', 'voz', 'operador']);
export const estadoAlocacao = pgEnum('estado_alocacao', [
  'PROPOSTA',
  'COMPROMETIDA',
  'ENTREGUE',
  'CANCELADA',
  'RECUSADA',
]);
export const estadoRecebimento = pgEnum('estado_recebimento', [
  'DECLARADO',
  'CONFIRMADO',
  'AJUSTADO',
]);
export const tipoAnexo = pgEnum('tipo_anexo', ['foto', 'nf', 'comprovante']);
export const estadoChamada = pgEnum('estado_chamada', ['ABERTA', 'ATENDIDA', 'ENCERRADA']);
export const statusContaReceber = pgEnum('status_conta_receber', ['PENDENTE', 'RECEBIDA']);
export const statusContaPagar = pgEnum('status_conta_pagar', ['PENDENTE', 'LIBERADA', 'PAGA']);
export const tipoLancamento = pgEnum('tipo_lancamento', ['ajuste', 'estorno']);
export const tipoRegraPagamento = pgEnum('tipo_regra_pagamento', [
  'na_entrega',
  'no_recebimento_contrato',
  'parcial',
]);
export const statusEntradaVoz = pgEnum('status_entrada_voz', [
  'PENDENTE',
  'PROCESSADA',
  'CONFIRMADA',
  'DESCARTADA',
  'ERRO',
]);
