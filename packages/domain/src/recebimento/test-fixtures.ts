/** Dados de apoio para os testes de recebimento e financeiro. Não exportado pelo pacote. */
import type { AlocacaoComprometida } from '../alocacao/schemas.js';
import { ANTES, DURANTE, EQUIPE, loteDisponivel, preco, uuid } from '../alocacao/test-fixtures.js';
import { comprarAvulso } from '../alocacao/transicoes.js';
import { gramas } from '../valores/gramas.js';

/** Alocação COMPROMETIDA (compra avulsa) com preço travado em `valor` centavos por kg. */
export function comprometida(qtd = 2000, valor = 650): AlocacaoComprometida {
  return comprarAvulso({ id: uuid(), qtd_g: gramas(qtd) }, loteDisponivel(Math.max(qtd, 10_000)), {
    precos: [preco(valor, ANTES)],
    agora: DURANTE,
    aceitaPor: EQUIPE,
    comprometidoG: gramas(0),
  });
}
