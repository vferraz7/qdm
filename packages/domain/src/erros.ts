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
  | 'PREVISAO_INCOMPATIVEL'
  | 'ALOCACAO_INVALIDA'
  | 'SALDO_INSUFICIENTE'
  | 'SEM_PRECO_VIGENTE'
  | 'LOTE_INDISPONIVEL'
  | 'LOTE_INCOMPATIVEL'
  | 'CHAMADA_INCOMPATIVEL'
  | 'QTD_ACIMA_DA_PROPOSTA'
  | 'RECEBIMENTO_INVALIDO'
  | 'QTD_RECEBIDA_INVALIDA'
  | 'MOTIVO_OBRIGATORIO'
  | 'UNIDADE_NAO_SUPORTADA'
  | 'SEM_REGRA_VIGENTE'
  | 'LANCAMENTO_INVALIDO'
  | 'SALDO_NEGATIVO'
  | 'JA_ESTORNADO';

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
