import { z } from 'zod';

/**
 * Catálogo fixo de permissões, no formato `recurso.acao`. A API semeia a tabela `permissao`
 * com estes códigos e a guarda `@Requer(...)` só aceita códigos daqui.
 */
export const PERMISSOES = {
  'usuario.convidar': 'Convidar pessoas para a plataforma.',
  'usuario.desativar': 'Desativar usuários e revogar suas sessões.',
  'papel.gerenciar': 'Criar e editar papéis e atribuí-los a usuários.',
  'quintal.ler': 'Ver quintais e seus dados.',
  'quintal.gerenciar': 'Cadastrar, editar e suspender quintais, inclusive CAF.',
  'catalogo.editar': 'Cadastrar produtos, formas, logísticas e itens do catálogo.',
  'preco.editar': 'Publicar preços novos dos itens do catálogo.',
  'lote.lancar_por_produtor': 'Lançar previsões e lotes em nome de um quintal (operador de campo).',
  'oferta.aceitar': 'Aceitar ou recusar ofertas e propostas e fazer compras avulsas.',
  'chamada.gerenciar': 'Criar, acompanhar e encerrar chamadas.',
  'contrato.gerenciar': 'Cadastrar e acompanhar contratos.',
  'recebimento.conferir': 'Conferir entregas: confirmar ou ajustar com motivo.',
  'financeiro.ler': 'Ver contas a pagar, lançamentos e regras de pagamento.',
  'regra_pagamento.editar': 'Definir a regra de liberação de pagamento.',
  'contrato.marcar_recebido': 'Marcar que a QDM recebeu de um contrato (libera pagamentos).',
  'pagamento.registrar': 'Registrar pagamentos feitos por Pix, com comprovante.',
  'lancamento.ajustar': 'Fazer ajustes e estornos em contas a pagar.',
  'aviso.enviar': 'Enviar avisos gerais aos produtores.',
  'relatorio.ler': 'Ver painéis e relatórios.',
  'auditoria.ler': 'Consultar o registro de auditoria.',
} as const satisfies Record<string, string>;

export type Permissao = keyof typeof PERMISSOES;

export const CODIGOS_PERMISSAO = Object.keys(PERMISSOES) as readonly Permissao[];

export const permissaoSchema = z.enum(CODIGOS_PERMISSAO as [Permissao, ...Permissao[]]);

export function ehPermissao(codigo: string): codigo is Permissao {
  return Object.hasOwn(PERMISSOES, codigo);
}
