import { z } from 'zod';
import { centavosSchema } from '../valores/centavos.js';

/**
 * Regra de liberação do pagamento ao produtor. A plataforma só registra valores entre a QDM e o
 * quintal: `no_recebimento_contrato` depende apenas do fato de a QDM ter recebido do contrato.
 * - na_entrega: libera tudo na conferência do recebimento.
 * - no_recebimento_contrato: libera tudo quando a QDM recebe do contrato.
 * - parcial: libera `percentual`% na conferência e o resto quando a QDM recebe do contrato.
 */
const regraComum = { id: z.uuid(), vigente_desde: z.date() };

export const regraPagamentoSchema = z.discriminatedUnion('tipo', [
  z.object({ ...regraComum, tipo: z.literal('na_entrega'), percentual: z.null() }),
  z.object({ ...regraComum, tipo: z.literal('no_recebimento_contrato'), percentual: z.null() }),
  z.object({
    ...regraComum,
    tipo: z.literal('parcial'),
    percentual: z.number().int().min(1).max(99),
  }),
]);
export type RegraPagamento = z.infer<typeof regraPagamentoSchema>;

export const STATUS_CONTA_PAGAR = ['PENDENTE', 'LIBERADA', 'PAGA'] as const;

/**
 * `valor_centavos` é o valor original e nunca muda; correções são lançamentos.
 * LIBERADA = alguma parte já pode ser paga (`valorLiberado` diz quanto).
 */
export const contaPagarSchema = z.object({
  id: z.uuid(),
  recebimento_id: z.uuid(),
  quintal_id: z.uuid(),
  valor_centavos: centavosSchema,
  regra_snapshot: regraPagamentoSchema,
  status: z.enum(STATUS_CONTA_PAGAR),
  liberada_em: z.date().nullable(),
  pago_em: z.date().nullable(),
  pago_por: z.uuid().nullable(),
});
export type ContaPagar = z.infer<typeof contaPagarSchema>;

/** Valor com sinal em centavos: inteiro diferente de zero. */
const centavosComSinalSchema = z
  .number()
  .int()
  .refine((v) => v !== 0, 'O valor não pode ser zero.')
  .refine((v) => Math.abs(v) <= Number.MAX_SAFE_INTEGER, 'Valor fora do limite.');

/**
 * Lançamento de correção, só INSERT.
 * - ajuste: ± valor com motivo.
 * - estorno: anula um lançamento (`estorno_de`) ou o saldo da conta inteira (`estorno_de` nulo).
 */
export const lancamentoSchema = z.discriminatedUnion('tipo', [
  z.object({
    id: z.uuid(),
    conta_pagar_id: z.uuid(),
    tipo: z.literal('ajuste'),
    valor_centavos: centavosComSinalSchema,
    motivo: z.string().trim().min(1),
    criado_por: z.uuid(),
    estorno_de: z.null(),
  }),
  z.object({
    id: z.uuid(),
    conta_pagar_id: z.uuid(),
    tipo: z.literal('estorno'),
    valor_centavos: centavosComSinalSchema,
    motivo: z.string().trim().min(1),
    criado_por: z.uuid(),
    estorno_de: z.uuid().nullable(),
  }),
]);
export type Lancamento = z.infer<typeof lancamentoSchema>;

export const novoAjusteSchema = z.object({
  id: z.uuid(),
  valor_centavos: centavosComSinalSchema,
  motivo: z.string(),
  criado_por: z.uuid(),
});
export type NovoAjuste = z.input<typeof novoAjusteSchema>;

export const novoEstornoSchema = z.object({
  id: z.uuid(),
  motivo: z.string(),
  criado_por: z.uuid(),
});
export type NovoEstorno = z.input<typeof novoEstornoSchema>;
