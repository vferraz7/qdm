import { ErroDominio } from '../erros.js';
import type { Alocacao } from '../alocacao/schemas.js';
import type { Lote } from '../lote/schemas.js';
import type { Recebimento } from '../recebimento/schemas.js';
import { arredondarMeioParaCima, total } from '../valores/calculo.js';
import { centavos, type Centavos } from '../valores/centavos.js';
import type { ContaPagar, Lancamento, RegraPagamento } from './schemas.js';

/** Unidades de venda do produto. No piloto só `kg` tem cálculo de valor. */
export type UnidadeProduto = 'kg' | 'unidade' | 'maco';

/** Fato externo que libera pagamento. Sem valores: a plataforma não guarda o que a QDM recebe. */
export interface EventosLiberacao {
  contratoRecebido: boolean;
}

/** Regra que vale em `agora`: a de maior `vigente_desde` que já começou (o instante conta). */
export function regraVigente(regras: readonly RegraPagamento[], agora: Date): RegraPagamento {
  let vigente: RegraPagamento | undefined;
  for (const r of regras) {
    if (r.vigente_desde.getTime() > agora.getTime()) continue;
    if (vigente === undefined || r.vigente_desde.getTime() > vigente.vigente_desde.getTime()) {
      vigente = r;
    }
  }
  if (vigente === undefined) {
    throw new ErroDominio(
      'SEM_REGRA_VIGENTE',
      'Não há regra de pagamento definida. Cadastre a regra antes de conferir entregas.',
    );
  }
  return vigente;
}

export interface ContextoConta {
  unidade: UnidadeProduto;
  regras: readonly RegraPagamento[];
  agora: Date;
}

/**
 * Gera a conta a pagar do recebimento conferido, na mesma transação da conferência.
 * Valor = qtd aceita × valor travado na alocação ÷ 1000; nada vem do cliente.
 * Já aplica a liberação da conferência (na_entrega, parte do parcial).
 */
export function gerarContaPagar(
  dados: { id: string },
  recebimento: Recebimento,
  alocacao: Alocacao,
  lote: Lote,
  ctx: ContextoConta,
): ContaPagar {
  if (recebimento.estado === 'DECLARADO') {
    throw new ErroDominio(
      'RECEBIMENTO_INVALIDO',
      'A conta a pagar só é gerada depois que a QDM confere a entrega.',
    );
  }
  if (
    recebimento.alocacao_id !== alocacao.id ||
    alocacao.lote_id !== lote.id ||
    alocacao.valor_unitario_centavos === null
  ) {
    throw new ErroDominio(
      'RECEBIMENTO_INVALIDO',
      'O recebimento, a compra e o lote informados não correspondem.',
    );
  }
  if (ctx.unidade !== 'kg') {
    throw new ErroDominio(
      'UNIDADE_NAO_SUPORTADA',
      'Por enquanto a plataforma só calcula pagamento de produtos vendidos por kg.',
    );
  }
  const regra = regraVigente(ctx.regras, ctx.agora);
  const conta: ContaPagar = {
    id: dados.id,
    recebimento_id: recebimento.id,
    quintal_id: lote.quintal_id,
    valor_centavos: total(recebimento.qtd_aceita_g, alocacao.valor_unitario_centavos),
    regra_snapshot: { ...regra },
    status: 'PENDENTE',
    liberada_em: null,
    pago_em: null,
    pago_por: null,
  };
  return liberar(conta, [], { contratoRecebido: false }, ctx.agora);
}

/** Valor original + todos os lançamentos da conta. */
export function saldoConta(conta: ContaPagar, lancamentos: readonly Lancamento[]): Centavos {
  let s = conta.valor_centavos as number;
  for (const l of lancamentos) if (l.conta_pagar_id === conta.id) s += l.valor_centavos;
  return centavos(s);
}

/** Quanto do saldo já pode ser pago, pela regra copiada na conta. */
export function valorLiberado(
  conta: ContaPagar,
  lancamentos: readonly Lancamento[],
  ev: EventosLiberacao,
): Centavos {
  const s = saldoConta(conta, lancamentos);
  const regra = conta.regra_snapshot;
  switch (regra.tipo) {
    case 'na_entrega':
      return s;
    case 'no_recebimento_contrato':
      return ev.contratoRecebido ? s : centavos(0);
    case 'parcial':
      if (ev.contratoRecebido) return s;
      return centavos(Number(arredondarMeioParaCima(BigInt(s) * BigInt(regra.percentual), 100n)));
  }
}

/** PENDENTE → LIBERADA quando algo passa a poder ser pago. Senão devolve a mesma conta. */
export function liberar(
  conta: ContaPagar,
  lancamentos: readonly Lancamento[],
  ev: EventosLiberacao,
  agora: Date,
): ContaPagar {
  if (conta.status !== 'PENDENTE' || valorLiberado(conta, lancamentos, ev) === 0) return conta;
  return { ...conta, status: 'LIBERADA', liberada_em: agora };
}
