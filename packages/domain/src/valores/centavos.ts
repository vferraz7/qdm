import { z } from 'zod';
import { ErroDominio } from '../erros.js';

/** Dinheiro em centavos: inteiro não negativo. */
export const centavosSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER)
  .brand<'Centavos'>();

export type Centavos = z.infer<typeof centavosSchema>;

export function centavos(valor: number): Centavos {
  const r = centavosSchema.safeParse(valor);
  if (!r.success) {
    throw new ErroDominio(
      'CENTAVOS_INVALIDOS',
      `Valor em centavos inválido: ${String(valor)}. Use um número inteiro de centavos, zero ou maior.`,
    );
  }
  return r.data;
}
