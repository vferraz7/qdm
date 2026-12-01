import { ErroDominio } from '../erros.js';
import type { Alocacao } from '../alocacao/schemas.js';
import { entregar } from '../alocacao/transicoes.js';
import { gramas, type Gramas } from '../valores/gramas.js';
import {
  motivoSchema,
  novoRecebimentoSchema,
  type NovoRecebimento,
  type Recebimento,
  type RecebimentoConferido,
} from './schemas.js';

/**
 * O produtor declara o que entregou. Devolve o recebimento DECLARADO e a alocação ENTREGUE;
 * o chamador grava os dois na mesma transação. Pode declarar mais que o comprometido.
 */
export function declarar(
  dados: NovoRecebimento,
  alocacao: Alocacao,
): { recebimento: Recebimento; alocacao: Alocacao } {
  const r = novoRecebimentoSchema.safeParse(dados);
  if (!r.success) {
    throw new ErroDominio(
      'RECEBIMENTO_INVALIDO',
      'Informe a quantidade entregue, maior que zero, em gramas.',
    );
  }
  if (alocacao.estado !== 'COMPROMETIDA') {
    throw new ErroDominio(
      'TRANSICAO_INVALIDA',
      'Só dá para declarar entrega de uma compra aceita pela QDM e ainda não entregue.',
    );
  }
  return {
    recebimento: {
      ...r.data,
      alocacao_id: alocacao.id,
      estado: 'DECLARADO',
      qtd_aceita_g: null,
      qtd_recusada_g: null,
      motivo: null,
      conferido_por: null,
      versao: 1,
    },
    alocacao: entregar(alocacao),
  };
}

export interface Conferencia {
  qtdAceita: Gramas;
  /** Sem ela, tudo que não foi aceito conta como recusado. Menos que isso = perda. */
  qtdRecusada?: Gramas;
  motivo?: string;
  conferidoPor: string;
}

/** A QDM confere a entrega: confirma o declarado ou ajusta com motivo. */
export function conferir(recebimento: Recebimento, c: Conferencia): RecebimentoConferido {
  if (recebimento.estado !== 'DECLARADO') {
    throw new ErroDominio(
      'TRANSICAO_INVALIDA',
      'Este recebimento já foi conferido. Correções agora são feitas no financeiro.',
    );
  }
  const declarada = recebimento.qtd_declarada_g;
  const aceita = c.qtdAceita;
  const recusada = c.qtdRecusada ?? gramas(Math.max(0, declarada - aceita));
  if (aceita + recusada > declarada) {
    throw new ErroDominio(
      'QTD_RECEBIDA_INVALIDA',
      `Aceita (${String(aceita)} g) mais recusada (${String(recusada)} g) passa do declarado (${String(declarada)} g).`,
    );
  }
  const comum = {
    ...recebimento,
    qtd_aceita_g: aceita,
    qtd_recusada_g: recusada,
    conferido_por: c.conferidoPor,
    versao: recebimento.versao + 1,
  };
  if (aceita === declarada && recusada === 0) {
    return { ...comum, estado: 'CONFIRMADO', motivo: null };
  }
  const motivo = motivoSchema.safeParse(c.motivo ?? '');
  if (!motivo.success) {
    throw new ErroDominio(
      'MOTIVO_OBRIGATORIO',
      'Quando a quantidade aceita é diferente da declarada, informe o motivo.',
    );
  }
  return { ...comum, estado: 'AJUSTADO', motivo: motivo.data };
}
