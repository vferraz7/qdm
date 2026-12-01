import type { Lote } from '../lote/schemas.js';
import { gramas, type Gramas } from '../valores/gramas.js';
import { ehAtiva } from './estados.js';
import type { Alocacao } from './schemas.js';

/**
 * Soma das alocações que ocupam saldo (COMPROMETIDA e ENTREGUE). É o `comprometidoG` que a
 * API passa às regras do lote e da alocação, lido com o lote travado (FOR UPDATE).
 */
export function comprometidoG(alocacoes: readonly Alocacao[]): Gramas {
  let soma = 0;
  for (const a of alocacoes) if (ehAtiva(a.estado)) soma += a.qtd_g;
  return gramas(soma);
}

/** Quanto ainda dá para alocar. Só lote DISPONIVEL tem saldo. */
export function saldoG(lote: Lote, comprometido: Gramas): Gramas {
  if (lote.estado !== 'DISPONIVEL') return gramas(0);
  return gramas(Math.max(0, lote.qtd_disponivel_g - comprometido));
}

/** A chamada está atendida quando o comprometido com ela cobre o necessário. */
export function chamadaAtendida(
  qtdNecessaria: Gramas,
  alocacoesDaChamada: readonly Alocacao[],
): boolean {
  return comprometidoG(alocacoesDaChamada) >= qtdNecessaria;
}
