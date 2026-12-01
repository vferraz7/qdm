import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PROPRIEDADE } from '../valores/test-config.js';
import { CONFLITOS, detectarConflitos, permissoesDoUsuario } from './conflitos.js';
import { PAPEIS_PADRAO } from './papeis-padrao.js';
import { CODIGOS_PERMISSAO, PERMISSOES, ehPermissao, type Permissao } from './permissoes.js';

const ESPERADO: Record<string, Permissao[]> = {
  Administrador: [
    'usuario.convidar',
    'usuario.desativar',
    'papel.gerenciar',
    'quintal.gerenciar',
    'quintal.ler',
    'auditoria.ler',
  ],
  Gestão: [
    'quintal.ler',
    'quintal.gerenciar',
    'catalogo.editar',
    'preco.editar',
    'oferta.aceitar',
    'chamada.gerenciar',
    'contrato.gerenciar',
    'aviso.enviar',
    'relatorio.ler',
  ],
  Recebimento: ['quintal.ler', 'recebimento.conferir'],
  Financeiro: [
    'financeiro.ler',
    'regra_pagamento.editar',
    'contrato.marcar_recebido',
    'pagamento.registrar',
    'lancamento.ajustar',
    'relatorio.ler',
  ],
  'Operador de campo': ['quintal.ler', 'lote.lancar_por_produtor'],
};

const ordenado = (xs: Iterable<string>) => [...xs].sort();
const papel = (nome: string) => {
  const p = PAPEIS_PADRAO.find((x) => x.nome === nome);
  if (!p) throw new Error(`papel ${nome} não encontrado`);
  return p;
};

describe('catálogo de permissões', () => {
  it('códigos únicos no formato recurso.acao, todos com descrição', () => {
    expect(new Set(CODIGOS_PERMISSAO).size).toBe(CODIGOS_PERMISSAO.length);
    for (const c of CODIGOS_PERMISSAO) {
      expect(c).toMatch(/^[a-z_]+\.[a-z_]+$/);
      expect(PERMISSOES[c].trim()).not.toBe('');
    }
  });

  it('ehPermissao reconhece só códigos do catálogo', () => {
    expect(ehPermissao('preco.editar')).toBe(true);
    expect(ehPermissao('preco.apagar')).toBe(false);
    expect(ehPermissao('')).toBe(false);
  });
});

describe('papéis padrão', () => {
  it('são exatamente os papéis esperados, com nomes únicos', () => {
    expect(ordenado(PAPEIS_PADRAO.map((p) => p.nome))).toEqual(ordenado(Object.keys(ESPERADO)));
  });

  for (const [nome, permissoes] of Object.entries(ESPERADO)) {
    it(`${nome} tem o conjunto esperado`, () => {
      const p = papel(nome);
      expect(ordenado(p.permissoes)).toEqual(ordenado(permissoes));
      expect(new Set(p.permissoes).size).toBe(p.permissoes.length);
      expect(p.descricao.trim()).not.toBe('');
    });
  }

  it('toda permissão de papel e de conflito existe no catálogo', () => {
    for (const p of PAPEIS_PADRAO)
      for (const c of p.permissoes) expect(ehPermissao(c), c).toBe(true);
    for (const c of CONFLITOS) for (const x of c.permissoes) expect(ehPermissao(x), x).toBe(true);
  });

  it('nenhum papel padrão tem conflito', () => {
    for (const p of PAPEIS_PADRAO) expect(detectarConflitos(p.permissoes), p.nome).toEqual([]);
  });
});

describe('detectarConflitos', () => {
  it('acusa preco.editar + pagamento.registrar num papel', () => {
    const r = detectarConflitos(['preco.editar', 'pagamento.registrar', 'relatorio.ler']);
    expect(r).toHaveLength(1);
    expect(ordenado(r[0]?.permissoes ?? [])).toEqual(['pagamento.registrar', 'preco.editar']);
    expect(r[0]?.motivo).toMatch(/preço/);
  });

  it('não acusa só uma das duas', () => {
    expect(detectarConflitos(['preco.editar'])).toEqual([]);
    expect(detectarConflitos(['pagamento.registrar'])).toEqual([]);
    expect(detectarConflitos([])).toEqual([]);
  });

  it('acusa a união dos papéis de um usuário (Gestão + Financeiro)', () => {
    const doUsuario = permissoesDoUsuario([papel('Gestão'), papel('Financeiro')]);
    expect(doUsuario.has('preco.editar')).toBe(true);
    expect(detectarConflitos(doUsuario)).toHaveLength(1);
    expect(detectarConflitos(permissoesDoUsuario([papel('Gestão'), papel('Recebimento')]))).toEqual(
      [],
    );
  });

  const subconjunto = fc.subarray([...CODIGOS_PERMISSAO]);

  it('propriedade: há conflito ⇔ contém o par', () => {
    fc.assert(
      fc.property(subconjunto, (ps) => {
        const temPar = ps.includes('preco.editar') && ps.includes('pagamento.registrar');
        expect(detectarConflitos(ps).length > 0).toBe(temPar);
      }),
      PROPRIEDADE,
    );
  });

  it('propriedade: adicionar permissões nunca remove conflito', () => {
    fc.assert(
      fc.property(subconjunto, subconjunto, (a, b) => {
        const antes = detectarConflitos(a).length;
        expect(detectarConflitos([...a, ...b]).length).toBeGreaterThanOrEqual(antes);
      }),
      PROPRIEDADE,
    );
  });
});
