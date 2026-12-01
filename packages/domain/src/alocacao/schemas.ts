import { z } from 'zod';
import { centavosSchema } from '../valores/centavos.js';

/** Quantidade em gramas maior que zero. Mesma marca de `Gramas`. */
const gramasPositivasSchema = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER)
  .brand<'Gramas'>();

const comum = {
  id: z.uuid(),
  lote_id: z.uuid(),
  qtd_g: gramasPositivasSchema,
};

/** Sem preço: ainda não foi aceita pela QDM. */
const semPreco = {
  preco_id: z.null(),
  valor_unitario_centavos: z.null(),
  aceita_por: z.null(),
  aceita_em: z.null(),
};

/** Preço travado no aceite: cópia do `preco` vigente, nunca recalculada. */
const travado = {
  preco_id: z.uuid(),
  valor_unitario_centavos: centavosSchema,
  aceita_por: z.uuid(),
  aceita_em: z.date(),
};

const CAMPOS_TRAVADOS = ['preco_id', 'valor_unitario_centavos', 'aceita_por', 'aceita_em'] as const;

export const alocacaoSchema = z
  .discriminatedUnion('estado', [
    z.object({ ...comum, ...semPreco, chamada_id: z.uuid(), estado: z.literal('PROPOSTA') }),
    z.object({ ...comum, ...semPreco, chamada_id: z.uuid(), estado: z.literal('RECUSADA') }),
    z.object({
      ...comum,
      ...travado,
      chamada_id: z.uuid().nullable(),
      estado: z.literal('COMPROMETIDA'),
    }),
    z.object({
      ...comum,
      ...travado,
      chamada_id: z.uuid().nullable(),
      estado: z.literal('ENTREGUE'),
    }),
    // Cancelada pode vir de PROPOSTA (sem preço) ou de COMPROMETIDA (com preço).
    z.object({
      ...comum,
      preco_id: travado.preco_id.nullable(),
      valor_unitario_centavos: travado.valor_unitario_centavos.nullable(),
      aceita_por: travado.aceita_por.nullable(),
      aceita_em: travado.aceita_em.nullable(),
      chamada_id: z.uuid().nullable(),
      estado: z.literal('CANCELADA'),
    }),
  ])
  .superRefine((a, ctx) => {
    const preenchidos = CAMPOS_TRAVADOS.filter((c) => a[c] !== null).length;
    if (preenchidos !== 0 && preenchidos !== CAMPOS_TRAVADOS.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['preco_id'],
        message: 'Preço, valor e aceite andam juntos: ou todos preenchidos, ou nenhum.',
      });
    }
  });

export type Alocacao = z.infer<typeof alocacaoSchema>;
export type AlocacaoComprometida = Extract<Alocacao, { estado: 'COMPROMETIDA' }>;
export type AlocacaoProposta = Extract<Alocacao, { estado: 'PROPOSTA' }>;

/** Entrada de proposta ou compra avulsa: o resto vem do lote, da chamada e do preço. */
export const novaAlocacaoSchema = z.object({ id: z.uuid(), qtd_g: gramasPositivasSchema });
export type NovaAlocacao = z.input<typeof novaAlocacaoSchema>;

/** Linha de `preco`: só INSERT. Mudar preço = inserir outro com `vigente_desde` novo. */
export const precoSchema = z.object({
  id: z.uuid(),
  item_catalogo_id: z.uuid(),
  valor_centavos: centavosSchema,
  vigente_desde: z.date(),
  criado_por: z.uuid(),
});
export type Preco = z.infer<typeof precoSchema>;

export const ESTADOS_CHAMADA = ['ABERTA', 'ATENDIDA', 'ENCERRADA'] as const;

/** O que a alocação precisa saber da chamada. */
export const chamadaSchema = z.object({
  id: z.uuid(),
  item_catalogo_id: z.uuid(),
  produto_id: z.uuid(),
  estado: z.enum(ESTADOS_CHAMADA),
});
export type Chamada = z.infer<typeof chamadaSchema>;
