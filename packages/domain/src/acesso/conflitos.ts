import type { Permissao } from './permissoes.js';

export interface Conflito {
  permissoes: readonly [Permissao, Permissao];
  motivo: string;
}

/** Pares que a mesma pessoa não deveria ter (segregação de funções). */
export const CONFLITOS: readonly Conflito[] = [
  {
    permissoes: ['preco.editar', 'pagamento.registrar'],
    motivo: 'Quem define preço não deveria registrar pagamento.',
  },
];

/**
 * Conflitos presentes num conjunto de permissões: de um papel ou da união dos papéis de um
 * usuário. Não lança: a plataforma avisa e a QDM decide.
 */
export function detectarConflitos(permissoes: Iterable<Permissao>): Conflito[] {
  const tem = new Set(permissoes);
  return CONFLITOS.filter((c) => c.permissoes.every((p) => tem.has(p)));
}

/** União das permissões dos papéis de um usuário. */
export function permissoesDoUsuario(
  papeis: Iterable<{ permissoes: readonly Permissao[] }>,
): Set<Permissao> {
  const todas = new Set<Permissao>();
  for (const p of papeis) for (const x of p.permissoes) todas.add(x);
  return todas;
}
