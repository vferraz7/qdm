import { z } from 'zod';

/** Quantidade em gramas maior que zero. Mesma marca de `Gramas`. */
const gramasPositivasSchema = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER)
  .brand<'Gramas'>();

export const ORIGENS_LOTE = ['app', 'web', 'voz', 'operador'] as const;

const comum = {
  id: z.uuid(),
  quintal_id: z.uuid(),
  produto_id: z.uuid(),
  janela_inicio: z.date(),
  janela_fim: z.date(),
  origem: z.enum(ORIGENS_LOTE),
  lancado_por: z.uuid(),
  lote_previsao_id: z.uuid().nullable(),
  versao: z.number().int().positive(),
};

/** Previsão: ainda sem forma/logística, só estimativa. */
const formaPrevisto = {
  item_catalogo_id: z.null(),
  qtd_estimada_g: gramasPositivasSchema,
  qtd_disponivel_g: z.null(),
  disponivel_ate: z.null(),
};

/** Disponível: item do catálogo e quantidade obrigatórios. */
const formaDisponivel = {
  item_catalogo_id: z.uuid(),
  qtd_estimada_g: gramasPositivasSchema.nullable(),
  qtd_disponivel_g: gramasPositivasSchema,
  disponivel_ate: z.date().nullable(),
};

/** Estado final: mantém a forma do estado de origem (previsão ou disponível). */
const formaTerminal = {
  item_catalogo_id: z.uuid().nullable(),
  qtd_estimada_g: gramasPositivasSchema.nullable(),
  qtd_disponivel_g: gramasPositivasSchema.nullable(),
  disponivel_ate: z.date().nullable(),
};

type Datas = { janela_inicio: Date; janela_fim: Date; disponivel_ate?: Date | null };

function checarDatas(l: Datas, ctx: z.RefinementCtx): void {
  if (l.janela_inicio.getTime() > l.janela_fim.getTime()) {
    ctx.addIssue({
      code: 'custom',
      path: ['janela_fim'],
      message: 'O fim da janela não pode ser antes do início.',
    });
  }
  if (l.disponivel_ate && l.disponivel_ate.getTime() < l.janela_inicio.getTime()) {
    ctx.addIssue({
      code: 'custom',
      path: ['disponivel_ate'],
      message: 'A data limite não pode ser antes do início da janela.',
    });
  }
}

const terminal = <E extends 'ENCERRADO' | 'CANCELADO' | 'EXPIRADO'>(estado: E) =>
  z.object({ ...comum, ...formaTerminal, estado: z.literal(estado) });

export const loteSchema = z
  .discriminatedUnion('estado', [
    z.object({ ...comum, ...formaPrevisto, estado: z.literal('PREVISTO') }),
    z.object({ ...comum, ...formaDisponivel, estado: z.literal('DISPONIVEL') }),
    terminal('ENCERRADO'),
    terminal('CANCELADO'),
    terminal('EXPIRADO'),
  ])
  .superRefine((l, ctx) => {
    checarDatas(l, ctx);
    // Em estado final, item e quantidade disponível andam juntos (forma de DISPONIVEL).
    if ((l.item_catalogo_id === null) !== (l.qtd_disponivel_g === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['qtd_disponivel_g'],
        message: 'Lote com item do catálogo precisa de quantidade disponível.',
      });
    }
    if (l.item_catalogo_id === null && l.qtd_estimada_g === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['qtd_estimada_g'],
        message: 'Previsão precisa de quantidade estimada.',
      });
    }
  });

export type Lote = z.infer<typeof loteSchema>;

const entradaComum = {
  id: comum.id,
  quintal_id: comum.quintal_id,
  produto_id: comum.produto_id,
  janela_inicio: comum.janela_inicio,
  janela_fim: comum.janela_fim,
  origem: comum.origem,
  lancado_por: comum.lancado_por,
};

/** Entrada para "Vou ter": produto, quantidade estimada e janela. */
export const novaPrevisaoSchema = z
  .object({ ...entradaComum, qtd_estimada_g: gramasPositivasSchema })
  .superRefine(checarDatas);

export type NovaPrevisao = z.input<typeof novaPrevisaoSchema>;

/** Entrada para "Já tenho": item do catálogo (produto + forma + logística) e quantidade. */
export const novoDisponivelSchema = z
  .object({
    ...entradaComum,
    item_catalogo_id: z.uuid(),
    qtd_disponivel_g: gramasPositivasSchema,
    disponivel_ate: z.date().nullable().default(null),
  })
  .superRefine(checarDatas);

export type NovoDisponivel = z.input<typeof novoDisponivelSchema>;
