import type { z } from 'zod';
import { ErroDominio } from '../erros.js';
import type { Gramas } from '../valores/gramas.js';
import { destinoDe, ehTerminal, type EventoLote } from './estados.js';
import {
  novaPrevisaoSchema,
  novoDisponivelSchema,
  type Lote,
  type NovaPrevisao,
  type NovoDisponivel,
} from './schemas.js';

/**
 * O que a regra precisa saber de fora do lote.
 * `comprometidoG` é a soma das alocações ativas, lida pelo chamador com o lote travado (FOR UPDATE).
 */
export interface ContextoLote {
  agora: Date;
  comprometidoG: Gramas;
}

function validar<S extends z.ZodType>(schema: S, dados: unknown): z.output<S> {
  const r = schema.safeParse(dados);
  if (!r.success) {
    const motivo = r.error.issues.map((i) => i.message).join(' ');
    throw new ErroDominio('LOTE_INVALIDO', `Dados do lote inválidos. ${motivo}`);
  }
  return r.data;
}

/** "Vou ter": cria a previsão, sem forma nem logística. */
export function criarPrevisao(dados: NovaPrevisao): Lote {
  const d = validar(novaPrevisaoSchema, dados);
  return {
    ...d,
    estado: 'PREVISTO',
    item_catalogo_id: null,
    qtd_disponivel_g: null,
    disponivel_ate: null,
    lote_previsao_id: null,
    versao: 1,
  };
}

/**
 * "Já tenho": cria um lote DISPONIVEL novo. Com `previsao`, liga o lote a ela e devolve a previsão
 * ENCERRADA; o chamador grava os dois na mesma transação.
 */
export function criarDisponivel(
  dados: NovoDisponivel,
  previsao?: Lote,
): { lote: Lote; previsaoEncerrada?: Lote } {
  const d = validar(novoDisponivelSchema, dados);
  if (
    previsao !== undefined &&
    (previsao.estado !== 'PREVISTO' ||
      previsao.quintal_id !== d.quintal_id ||
      previsao.produto_id !== d.produto_id)
  ) {
    throw new ErroDominio(
      'PREVISAO_INCOMPATIVEL',
      'Esta previsão não pode virar o lote: ela precisa estar em aberto e ser do mesmo quintal e produto.',
    );
  }
  const lote: Lote = {
    ...d,
    estado: 'DISPONIVEL',
    qtd_estimada_g: previsao?.qtd_estimada_g ?? null,
    lote_previsao_id: previsao?.id ?? null,
    versao: 1,
  };
  if (previsao === undefined) return { lote };
  return { lote, previsaoEncerrada: aplicar(previsao, 'CONVERTER') };
}

/** Fim efetivo da oferta: `disponivel_ate`, se houver; senão o fim da janela. */
export function fimDaJanela(lote: Lote): Date {
  return lote.disponivel_ate ?? lote.janela_fim;
}

/** Verdadeiro quando o lote está aberto e a janela já terminou (o instante final ainda conta). */
export function deveExpirar(lote: Lote, agora: Date): boolean {
  return !ehTerminal(lote.estado) && agora.getTime() > fimDaJanela(lote).getTime();
}

/** Aplica um evento da tabela, checando as guardas de cada um. Nunca altera `lote`. */
export function transicionar(lote: Lote, evento: EventoLote, ctx: ContextoLote): Lote {
  return aplicar(lote, evento, () => {
    if (evento === 'CANCELAR') guardaCancelar(lote, ctx.comprometidoG);
    if (evento === 'EXPIRAR') guardaExpirar(lote, ctx.agora);
  });
}

export function cancelar(lote: Lote, comprometidoG: Gramas): Lote {
  return aplicar(lote, 'CANCELAR', () => {
    guardaCancelar(lote, comprometidoG);
  });
}

export function expirar(lote: Lote, agora: Date): Lote {
  return aplicar(lote, 'EXPIRAR', () => {
    guardaExpirar(lote, agora);
  });
}

function guardaCancelar(lote: Lote, comprometidoG: Gramas): void {
  if (lote.estado === 'DISPONIVEL' && comprometidoG > 0) {
    throw new ErroDominio(
      'LOTE_COM_COMPROMISSO',
      'Este lote já tem quantidade comprometida com a QDM e não pode ser cancelado.',
    );
  }
}

function guardaExpirar(lote: Lote, agora: Date): void {
  if (!deveExpirar(lote, agora)) {
    throw new ErroDominio(
      'JANELA_NAO_TERMINOU',
      'O lote só expira depois do fim da janela de disponibilidade.',
    );
  }
}

/**
 * Muda a quantidade do lote aberto. DISPONIVEL: não pode ficar abaixo do comprometido.
 * PREVISTO: muda a estimativa.
 */
export function ajustarQuantidade(lote: Lote, novaG: Gramas, comprometidoG: Gramas): Lote {
  switch (lote.estado) {
    case 'DISPONIVEL':
      if (novaG < comprometidoG) {
        throw new ErroDominio(
          'QTD_ABAIXO_DO_COMPROMETIDO',
          `Não dá para reduzir para ${String(novaG)} g: ${String(comprometidoG)} g já estão comprometidos com a QDM.`,
        );
      }
      exigirPositiva(novaG);
      return { ...lote, qtd_disponivel_g: novaG, versao: lote.versao + 1 };
    case 'PREVISTO':
      exigirPositiva(novaG);
      return { ...lote, qtd_estimada_g: novaG, versao: lote.versao + 1 };
    default:
      throw transicaoInvalida(lote, 'ajustar a quantidade');
  }
}

function exigirPositiva(g: Gramas): void {
  if (g === 0) {
    throw new ErroDominio(
      'LOTE_INVALIDO',
      'A quantidade precisa ser maior que zero. Para desistir do lote, cancele.',
    );
  }
}

function aplicar(lote: Lote, evento: EventoLote, guarda?: () => void): Lote {
  const destino = destinoDe(lote.estado, evento);
  if (destino === undefined) throw transicaoInvalida(lote, NOMES_EVENTO[evento]);
  guarda?.();
  return { ...lote, estado: destino, versao: lote.versao + 1 };
}

const NOMES_EVENTO: Record<EventoLote, string> = {
  CONVERTER: 'transformar a previsão em lote',
  ENCERRAR: 'encerrar',
  CANCELAR: 'cancelar',
  EXPIRAR: 'expirar',
};

const NOMES_ESTADO: Record<Lote['estado'], string> = {
  PREVISTO: 'previsto',
  DISPONIVEL: 'disponível',
  ENCERRADO: 'encerrado',
  CANCELADO: 'cancelado',
  EXPIRADO: 'expirado',
};

function transicaoInvalida(lote: Lote, acao: string): ErroDominio {
  return new ErroDominio(
    'TRANSICAO_INVALIDA',
    `Não é possível ${acao}: o lote está ${NOMES_ESTADO[lote.estado]}.`,
  );
}
