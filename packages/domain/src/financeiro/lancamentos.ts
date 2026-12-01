import { ErroDominio } from '../erros.js';
import { saldoConta } from './conta.js';
import {
  novoAjusteSchema,
  novoEstornoSchema,
  type ContaPagar,
  type Lancamento,
  type NovoAjuste,
  type NovoEstorno,
} from './schemas.js';

/*
 * Financeiro nunca edita: toda correção é um lançamento novo. Nenhuma função aqui devolve
 * conta ou lançamento alterado.
 */

/** Ajuste de ± valor com motivo. O saldo da conta não pode ficar negativo. */
export function ajustar(
  dados: NovoAjuste,
  conta: ContaPagar,
  lancamentos: readonly Lancamento[],
): Lancamento {
  const r = novoAjusteSchema.safeParse(dados);
  if (!r.success) {
    throw new ErroDominio(
      'LANCAMENTO_INVALIDO',
      'O ajuste precisa de um valor inteiro em centavos, diferente de zero.',
    );
  }
  const motivo = exigirMotivo(r.data.motivo);
  exigirSaldoNaoNegativo(conta, lancamentos, r.data.valor_centavos);
  return {
    id: r.data.id,
    conta_pagar_id: conta.id,
    tipo: 'ajuste',
    valor_centavos: r.data.valor_centavos,
    motivo,
    criado_por: r.data.criado_por,
    estorno_de: null,
  };
}

/** Anula um lançamento com outro de valor oposto, ligado a ele. Uma vez só; estorno não se estorna. */
export function estornar(
  dados: NovoEstorno,
  alvo: Lancamento,
  conta: ContaPagar,
  lancamentos: readonly Lancamento[],
): Lancamento {
  const d = validarEstorno(dados);
  if (alvo.conta_pagar_id !== conta.id) {
    throw new ErroDominio('LANCAMENTO_INVALIDO', 'Este lançamento não é desta conta a pagar.');
  }
  if (alvo.tipo === 'estorno' || lancamentos.some((l) => l.estorno_de === alvo.id)) {
    throw new ErroDominio(
      'JA_ESTORNADO',
      'Este lançamento já foi estornado ou é um estorno. Para corrigir, faça um ajuste.',
    );
  }
  exigirSaldoNaoNegativo(conta, lancamentos, -alvo.valor_centavos);
  return {
    id: d.id,
    conta_pagar_id: conta.id,
    tipo: 'estorno',
    valor_centavos: -alvo.valor_centavos,
    motivo: d.motivo,
    criado_por: d.criado_por,
    estorno_de: alvo.id,
  };
}

/** Estorna o saldo inteiro da conta (ex.: entrega desfeita). O original continua intacto. */
export function estornarConta(
  dados: NovoEstorno,
  conta: ContaPagar,
  lancamentos: readonly Lancamento[],
): Lancamento {
  const d = validarEstorno(dados);
  const s = saldoConta(conta, lancamentos);
  if (s === 0) {
    throw new ErroDominio('JA_ESTORNADO', 'Esta conta já está zerada; não há o que estornar.');
  }
  return {
    id: d.id,
    conta_pagar_id: conta.id,
    tipo: 'estorno',
    valor_centavos: -Number(s),
    motivo: d.motivo,
    criado_por: d.criado_por,
    estorno_de: null,
  };
}

function validarEstorno(dados: NovoEstorno): { id: string; motivo: string; criado_por: string } {
  const r = novoEstornoSchema.safeParse(dados);
  if (!r.success) throw new ErroDominio('LANCAMENTO_INVALIDO', 'Dados do estorno inválidos.');
  return { ...r.data, motivo: exigirMotivo(r.data.motivo) };
}

function exigirMotivo(motivo: string): string {
  const m = motivo.trim();
  if (m === '') {
    throw new ErroDominio('MOTIVO_OBRIGATORIO', 'Informe o motivo da correção.');
  }
  return m;
}

function exigirSaldoNaoNegativo(
  conta: ContaPagar,
  lancamentos: readonly Lancamento[],
  variacao: number,
): void {
  const novo = saldoConta(conta, lancamentos) + variacao;
  if (novo < 0) {
    throw new ErroDominio(
      'SALDO_NEGATIVO',
      `Esta correção deixaria a conta com saldo negativo (${String(novo)} centavos).`,
    );
  }
}
