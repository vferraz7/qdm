import type { Permissao } from './permissoes.js';

export interface PapelPadrao {
  nome: string;
  descricao: string;
  permissoes: readonly Permissao[];
}

/**
 * Papéis de fábrica (`papel.padrao = true`). São modelos: a QDM pode criar outros e editar estes.
 * Produtor não é papel: o acesso dele vem do vínculo com o quintal.
 */
export const PAPEIS_PADRAO: readonly PapelPadrao[] = [
  {
    nome: 'Administrador',
    descricao: 'Cuida de pessoas, papéis e quintais, e consulta a auditoria.',
    permissoes: [
      'usuario.convidar',
      'usuario.desativar',
      'papel.gerenciar',
      'quintal.gerenciar',
      'quintal.ler',
      'auditoria.ler',
    ],
  },
  {
    nome: 'Gestão',
    descricao: 'Catálogo, preços, compras, chamadas e contratos.',
    permissoes: [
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
  },
  {
    nome: 'Recebimento',
    descricao: 'Confere as entregas dos quintais.',
    permissoes: ['quintal.ler', 'recebimento.conferir'],
  },
  {
    nome: 'Financeiro',
    descricao: 'Regras de pagamento, liberação, pagamentos e correções.',
    permissoes: [
      'financeiro.ler',
      'regra_pagamento.editar',
      'contrato.marcar_recebido',
      'pagamento.registrar',
      'lancamento.ajustar',
      'relatorio.ler',
    ],
  },
  {
    nome: 'Operador de campo',
    descricao: 'Lança previsões e lotes em nome dos quintais que acompanha.',
    permissoes: ['quintal.ler', 'lote.lancar_por_produtor'],
  },
];
