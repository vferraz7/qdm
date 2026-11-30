import { ErroDominio } from '../erros.js';
import { centavos, type Centavos } from './centavos.js';
import type { Gramas } from './gramas.js';

/** Divisão inteira com arredondamento meio para cima (0,5 → 1). Só para valores não negativos. */
export function arredondarMeioParaCima(numerador: bigint, divisor: bigint): bigint {
  const quociente = numerador / divisor;
  const resto = numerador % divisor;
  return 2n * resto >= divisor ? quociente + 1n : quociente;
}

/**
 * Valor a pagar: qtd_g × valor_unitario_por_kg ÷ 1000, arredondado meio para cima.
 * Calculado em BigInt para ser exato mesmo quando o produto passa do inteiro seguro.
 */
export function total(qtd: Gramas, unitarioPorKg: Centavos): Centavos {
  const valor = arredondarMeioParaCima(BigInt(qtd) * BigInt(unitarioPorKg), 1000n);
  if (valor > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ErroDominio(
      'VALOR_FORA_DO_LIMITE',
      'O valor calculado passa do limite suportado. Confira a quantidade e o preço.',
    );
  }
  return centavos(Number(valor));
}
