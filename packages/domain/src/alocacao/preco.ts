import { ErroDominio } from '../erros.js';
import type { Preco } from './schemas.js';

/** Preço do item que vale em `agora`: o de maior `vigente_desde` que já começou (o instante conta). */
export function precoVigente(precos: readonly Preco[], itemCatalogoId: string, agora: Date): Preco {
  let vigente: Preco | undefined;
  for (const p of precos) {
    if (p.item_catalogo_id !== itemCatalogoId) continue;
    if (p.vigente_desde.getTime() > agora.getTime()) continue;
    if (vigente === undefined || p.vigente_desde.getTime() > vigente.vigente_desde.getTime()) {
      vigente = p;
    }
  }
  if (vigente === undefined) {
    throw new ErroDominio(
      'SEM_PRECO_VIGENTE',
      'Este item ainda não tem preço definido pela QDM. Cadastre o preço antes de aceitar.',
    );
  }
  return vigente;
}
