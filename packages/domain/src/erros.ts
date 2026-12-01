/** Códigos dos erros de domínio. A API e os apps traduzem o código, não a mensagem. */
export type CodigoErro =
  | 'GRAMAS_INVALIDAS'
  | 'CENTAVOS_INVALIDOS'
  | 'KG_INVALIDO'
  | 'VALOR_FORA_DO_LIMITE'
  | 'LOTE_INVALIDO'
  | 'TRANSICAO_INVALIDA'
  | 'LOTE_COM_COMPROMISSO'
  | 'QTD_ABAIXO_DO_COMPROMETIDO'
  | 'JANELA_NAO_TERMINOU'
  | 'PREVISAO_INCOMPATIVEL';

/** Erro de regra de negócio, com código estável e mensagem clara em português. */
export class ErroDominio extends Error {
  override readonly name = 'ErroDominio';

  constructor(
    readonly codigo: CodigoErro,
    mensagem: string,
  ) {
    super(mensagem);
  }
}
