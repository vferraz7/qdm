import { z } from 'zod';
import { gramasSchema } from '../valores/gramas.js';

/** Quantidade em gramas maior que zero. Mesma marca de `Gramas`. */
const gramasPositivasSchema = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER)
  .brand<'Gramas'>();

/** Motivo de ajuste: texto com conteúdo (só espaços não vale). */
export const motivoSchema = z.string().trim().min(1, 'Informe o motivo.');

const comum = {
  id: z.uuid(),
  alocacao_id: z.uuid(),
  qtd_declarada_g: gramasPositivasSchema,
  versao: z.number().int().positive(),
};

const conferido = {
  qtd_aceita_g: gramasSchema,
  qtd_recusada_g: gramasSchema,
  conferido_por: z.uuid(),
};

export const recebimentoSchema = z
  .discriminatedUnion('estado', [
    z.object({
      ...comum,
      estado: z.literal('DECLARADO'),
      qtd_aceita_g: z.null(),
      qtd_recusada_g: z.null(),
      motivo: z.null(),
      conferido_por: z.null(),
    }),
    z.object({ ...comum, ...conferido, estado: z.literal('CONFIRMADO'), motivo: z.null() }),
    z.object({ ...comum, ...conferido, estado: z.literal('AJUSTADO'), motivo: motivoSchema }),
  ])
  .superRefine((r, ctx) => {
    if (r.estado === 'DECLARADO') return;
    if (r.qtd_aceita_g + r.qtd_recusada_g > r.qtd_declarada_g) {
      ctx.addIssue({
        code: 'custom',
        path: ['qtd_recusada_g'],
        message: 'Aceita mais recusada não pode passar da quantidade declarada.',
      });
    }
    if (r.estado === 'CONFIRMADO' && r.qtd_aceita_g !== r.qtd_declarada_g) {
      ctx.addIssue({
        code: 'custom',
        path: ['qtd_aceita_g'],
        message: 'Recebimento confirmado aceita exatamente a quantidade declarada.',
      });
    }
  });

export type Recebimento = z.infer<typeof recebimentoSchema>;
export type RecebimentoConferido = Exclude<Recebimento, { estado: 'DECLARADO' }>;

export const novoRecebimentoSchema = z.object({
  id: z.uuid(),
  qtd_declarada_g: gramasPositivasSchema,
});
export type NovoRecebimento = z.input<typeof novoRecebimentoSchema>;
