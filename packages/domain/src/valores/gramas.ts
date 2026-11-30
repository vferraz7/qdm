import { z } from 'zod';
import { ErroDominio } from '../erros.js';

/** Quantidade em gramas: inteiro não negativo. */
export const gramasSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER)
  .brand<'Gramas'>();

export type Gramas = z.infer<typeof gramasSchema>;

export function gramas(valor: number): Gramas {
  const r = gramasSchema.safeParse(valor);
  if (!r.success) {
    throw new ErroDominio(
      'GRAMAS_INVALIDAS',
      `Quantidade inválida: ${String(valor)}. Use um número inteiro de gramas, zero ou maior.`,
    );
  }
  return r.data;
}

const KG_TEXTO = /^(\d+)(?:[.,](\d{1,3}))?$/;

/**
 * Converte quilos escritos como texto decimal ("1,5", "1.500", "2") em gramas, sem usar float.
 * Aceita vírgula ou ponto e no máximo 3 casas decimais.
 */
export function kgParaGramas(kg: string): Gramas {
  const m = KG_TEXTO.exec(kg.trim());
  const inteiro = m?.[1];
  if (inteiro === undefined) {
    throw new ErroDominio(
      'KG_INVALIDO',
      `Quantidade em kg inválida: "${kg}". Escreva como 1,5 ou 2, com até 3 casas decimais.`,
    );
  }
  const fracao = (m?.[2] ?? '').padEnd(3, '0');
  const total = BigInt(inteiro) * 1000n + BigInt(fracao);
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ErroDominio('KG_INVALIDO', `Quantidade em kg grande demais: "${kg}".`);
  }
  return gramas(Number(total));
}

/** Converte gramas em texto decimal de kg na forma canônica: "1.5", "0.001", "2". */
export function gramasParaKg(g: Gramas): string {
  const inteiro = Math.floor(g / 1000);
  const fracao = String(g % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');
  return fracao === '' ? String(inteiro) : `${String(inteiro)}.${fracao}`;
}
