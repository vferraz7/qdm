import { ErroDominio } from '../erros.js';
import type { Lote } from '../lote/schemas.js';
import { deveExpirar } from '../lote/transicoes.js';
import type { Gramas } from '../valores/gramas.js';
import type { EstadoAlocacao, EventoAlocacao } from './estados.js';
import { precoVigente } from './preco.js';
import { saldoG } from './saldo.js';
import {
  novaAlocacaoSchema,
  type Alocacao,
  type AlocacaoComprometida,
  type AlocacaoProposta,
  type Chamada,
  type NovaAlocacao,
  type Preco,
} from './schemas.js';

/**
 * O que o aceite precisa saber de fora da alocação.
 * - `precos`: linhas de `preco` do item; a regra escolhe a vigente em `agora`.
 * - `comprometidoG`: soma das alocações ativas do lote, lida com o lote travado (FOR UPDATE).
 * - `qtdAceita`: aceite parcial de uma proposta; sem ela, aceita o total proposto.
 */
export interface ContextoAceite {
  precos: readonly Preco[];
  agora: Date;
  aceitaPor: string;
  comprometidoG: Gramas;
  qtdAceita?: Gramas;
}

function validar(dados: NovaAlocacao): { id: string; qtd_g: Gramas } {
  const r = novaAlocacaoSchema.safeParse(dados);
  if (!r.success) {
    const motivo = r.error.issues.map((i) => i.message).join(' ');
    throw new ErroDominio('ALOCACAO_INVALIDA', `Dados da alocação inválidos. ${motivo}`);
  }
  return r.data;
}

/** Produtor responde a uma chamada. Não reserva saldo: o saldo é conferido no aceite. */
export function propor(
  dados: NovaAlocacao,
  lote: Lote,
  chamada: Chamada,
  comprometido: Gramas,
): AlocacaoProposta {
  const d = validar(dados);
  exigirChamadaAberta(chamada);
  if (lote.estado !== 'PREVISTO' && lote.estado !== 'DISPONIVEL') throw loteIndisponivel();
  if (lote.produto_id !== chamada.produto_id) throw chamadaIncompativel();
  if (lote.estado === 'DISPONIVEL') {
    if (lote.item_catalogo_id !== chamada.item_catalogo_id) throw chamadaIncompativel();
    exigirSaldo(d.qtd_g, lote, comprometido);
  }
  return {
    ...d,
    lote_id: lote.id,
    chamada_id: chamada.id,
    estado: 'PROPOSTA',
    preco_id: null,
    valor_unitario_centavos: null,
    aceita_por: null,
    aceita_em: null,
  };
}

/** A QDM aceita a proposta, total ou parcialmente. O preço vigente trava aqui. */
export function aceitar(
  alocacao: Alocacao,
  lote: Lote,
  chamada: Chamada,
  ctx: ContextoAceite,
): AlocacaoComprometida {
  if (alocacao.estado !== 'PROPOSTA') throw transicaoInvalida(alocacao.estado, 'ACEITAR');
  if (lote.id !== alocacao.lote_id) throw loteIncompativel();
  if (chamada.id !== alocacao.chamada_id || chamada.estado === 'ENCERRADA') {
    throw chamadaIncompativel();
  }
  const aberto = exigirLoteAberto(lote, ctx.agora);
  if (aberto.item_catalogo_id !== chamada.item_catalogo_id) throw chamadaIncompativel();

  const qtd = ctx.qtdAceita ?? alocacao.qtd_g;
  if (qtd === 0) {
    throw new ErroDominio('ALOCACAO_INVALIDA', 'A quantidade aceita precisa ser maior que zero.');
  }
  if (qtd > alocacao.qtd_g) {
    throw new ErroDominio(
      'QTD_ACIMA_DA_PROPOSTA',
      `Não dá para aceitar ${String(qtd)} g: o produtor propôs ${String(alocacao.qtd_g)} g.`,
    );
  }
  exigirSaldo(qtd, aberto, ctx.comprometidoG);
  return { ...alocacao, qtd_g: qtd, ...travarPreco(aberto, ctx), estado: 'COMPROMETIDA' };
}

/** Compra avulsa: a QDM compra direto de um lote, sem chamada. Já nasce com preço travado. */
export function comprarAvulso(
  dados: NovaAlocacao,
  lote: Lote,
  ctx: ContextoAceite,
): AlocacaoComprometida {
  const d = validar(dados);
  const aberto = exigirLoteAberto(lote, ctx.agora);
  exigirSaldo(d.qtd_g, aberto, ctx.comprometidoG);
  return {
    ...d,
    lote_id: lote.id,
    chamada_id: null,
    ...travarPreco(aberto, ctx),
    estado: 'COMPROMETIDA',
  };
}

export function recusar(alocacao: Alocacao): Alocacao {
  if (alocacao.estado !== 'PROPOSTA') throw transicaoInvalida(alocacao.estado, 'RECUSAR');
  return { ...alocacao, estado: 'RECUSADA' };
}

/** Numa COMPROMETIDA, devolve a quantidade ao saldo do lote. O preço travado fica registrado. */
export function cancelar(alocacao: Alocacao): Alocacao {
  if (alocacao.estado !== 'PROPOSTA' && alocacao.estado !== 'COMPROMETIDA') {
    throw transicaoInvalida(alocacao.estado, 'CANCELAR');
  }
  return { ...alocacao, estado: 'CANCELADA' };
}

export function entregar(alocacao: Alocacao): Alocacao {
  if (alocacao.estado !== 'COMPROMETIDA') throw transicaoInvalida(alocacao.estado, 'ENTREGAR');
  return { ...alocacao, estado: 'ENTREGUE' };
}

/** Liga uma compra avulsa a uma chamada. Preço e valor travados não mudam. */
export function vincularAChamada(
  alocacao: Alocacao,
  chamada: Chamada,
  lote: Lote,
): AlocacaoComprometida {
  if (alocacao.estado !== 'COMPROMETIDA') {
    throw new ErroDominio(
      'TRANSICAO_INVALIDA',
      `Só uma compra já aceita pode ser ligada a uma chamada; esta está ${NOMES_ESTADO[alocacao.estado]}.`,
    );
  }
  if (alocacao.chamada_id !== null) {
    throw new ErroDominio('ALOCACAO_INVALIDA', 'Esta compra já está ligada a uma chamada.');
  }
  if (lote.id !== alocacao.lote_id) throw loteIncompativel();
  exigirChamadaAberta(chamada);
  if (lote.item_catalogo_id !== chamada.item_catalogo_id) throw chamadaIncompativel();
  return { ...alocacao, chamada_id: chamada.id };
}

/**
 * A previsão da proposta virou lote ("Já tenho"): a proposta passa a apontar para o lote novo.
 * O chamador grava junto com a conversão da previsão.
 */
export function reapontarParaLote(alocacao: Alocacao, loteNovo: Lote): AlocacaoProposta {
  if (alocacao.estado !== 'PROPOSTA') {
    throw new ErroDominio(
      'TRANSICAO_INVALIDA',
      `Só uma proposta pode mudar de lote; esta está ${NOMES_ESTADO[alocacao.estado]}.`,
    );
  }
  if (loteNovo.estado !== 'DISPONIVEL' || loteNovo.lote_previsao_id !== alocacao.lote_id) {
    throw loteIncompativel();
  }
  return { ...alocacao, lote_id: loteNovo.id };
}

type LoteDisponivel = Extract<Lote, { estado: 'DISPONIVEL' }>;

function exigirLoteAberto(lote: Lote, agora: Date): LoteDisponivel {
  if (lote.estado !== 'DISPONIVEL' || deveExpirar(lote, agora)) throw loteIndisponivel();
  return lote;
}

function exigirChamadaAberta(chamada: Chamada): void {
  if (chamada.estado !== 'ABERTA') {
    throw new ErroDominio('CHAMADA_INCOMPATIVEL', 'Esta chamada não está mais aberta.');
  }
}

function exigirSaldo(qtd: Gramas, lote: Lote, comprometido: Gramas): void {
  const saldo = saldoG(lote, comprometido);
  if (qtd > saldo) {
    throw new ErroDominio(
      'SALDO_INSUFICIENTE',
      `O lote só tem ${String(saldo)} g livres; não dá para alocar ${String(qtd)} g.`,
    );
  }
}

/** Copia o preço vigente do item do lote. Depois disso, nenhuma regra lê `preco` de novo. */
function travarPreco(lote: LoteDisponivel, ctx: ContextoAceite) {
  const p = precoVigente(ctx.precos, lote.item_catalogo_id, ctx.agora);
  return {
    preco_id: p.id,
    valor_unitario_centavos: p.valor_centavos,
    aceita_por: ctx.aceitaPor,
    aceita_em: ctx.agora,
  };
}

function loteIndisponivel(): ErroDominio {
  return new ErroDominio(
    'LOTE_INDISPONIVEL',
    'Este lote não está disponível: ele precisa estar oferecido e dentro da janela.',
  );
}

function loteIncompativel(): ErroDominio {
  return new ErroDominio('LOTE_INCOMPATIVEL', 'Este lote não corresponde à alocação.');
}

function chamadaIncompativel(): ErroDominio {
  return new ErroDominio(
    'CHAMADA_INCOMPATIVEL',
    'O lote não atende a esta chamada: confira o produto, a forma e a logística.',
  );
}

const NOMES_EVENTO: Record<EventoAlocacao, string> = {
  ACEITAR: 'aceitar',
  RECUSAR: 'recusar',
  CANCELAR: 'cancelar',
  ENTREGAR: 'marcar como entregue',
};

const NOMES_ESTADO: Record<EstadoAlocacao, string> = {
  PROPOSTA: 'proposta',
  COMPROMETIDA: 'comprometida',
  ENTREGUE: 'entregue',
  CANCELADA: 'cancelada',
  RECUSADA: 'recusada',
};

function transicaoInvalida(estado: EstadoAlocacao, evento: EventoAlocacao): ErroDominio {
  return new ErroDominio(
    'TRANSICAO_INVALIDA',
    `Não é possível ${NOMES_EVENTO[evento]}: a alocação está ${NOMES_ESTADO[estado]}.`,
  );
}
