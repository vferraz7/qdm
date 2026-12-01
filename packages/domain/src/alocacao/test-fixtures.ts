/** Dados de apoio para os testes de alocação. Não exportado pelo pacote. */
import { ErroDominio } from '../erros.js';
import type { Lote } from '../lote/schemas.js';
import { criarDisponivel, criarPrevisao } from '../lote/transicoes.js';
import { centavos } from '../valores/centavos.js';
import { gramas } from '../valores/gramas.js';
import type { Chamada, Preco } from './schemas.js';

/** UUID v4 válido e único por chamada, sem depender de node:crypto. */
let contador = 0;
export function uuid(): string {
  contador += 1;
  return `00000000-0000-4000-9000-${contador.toString(16).padStart(12, '0')}`;
}

export const INICIO = new Date('2027-01-10T00:00:00Z');
export const FIM = new Date('2027-01-20T00:00:00Z');
export const DURANTE = new Date('2027-01-15T00:00:00Z');
export const DEPOIS = new Date('2027-01-21T00:00:00Z');
export const ANTES = new Date('2027-01-01T00:00:00Z');

export const PRODUTO = uuid();
export const ITEM = uuid();
export const EQUIPE = uuid();

export function codigoDoErro(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof ErroDominio ? e.codigo : 'ERRO_NAO_TIPADO';
  }
  return undefined;
}

export function loteDisponivel(qtd = 10_000, extra: { lote_previsao?: Lote } = {}): Lote {
  return criarDisponivel(
    {
      id: uuid(),
      quintal_id: extra.lote_previsao?.quintal_id ?? uuid(),
      produto_id: PRODUTO,
      item_catalogo_id: ITEM,
      qtd_disponivel_g: gramas(qtd),
      janela_inicio: INICIO,
      janela_fim: FIM,
      disponivel_ate: null,
      origem: 'app',
      lancado_por: uuid(),
    },
    extra.lote_previsao,
  ).lote;
}

export function lotePrevisto(qtd = 10_000): Lote {
  return criarPrevisao({
    id: uuid(),
    quintal_id: uuid(),
    produto_id: PRODUTO,
    qtd_estimada_g: gramas(qtd),
    janela_inicio: INICIO,
    janela_fim: FIM,
    origem: 'app',
    lancado_por: uuid(),
  });
}

export function chamada(extra: Partial<Chamada> = {}): Chamada {
  return {
    id: uuid(),
    item_catalogo_id: ITEM,
    produto_id: PRODUTO,
    estado: 'ABERTA',
    ...extra,
  };
}

export function preco(valor: number, vigente_desde = ANTES, item = ITEM): Preco {
  return {
    id: uuid(),
    item_catalogo_id: item,
    valor_centavos: centavos(valor),
    vigente_desde,
    criado_por: EQUIPE,
  };
}
