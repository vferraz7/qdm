CREATE TYPE "public"."estado_alocacao" AS ENUM('PROPOSTA', 'COMPROMETIDA', 'ENTREGUE', 'CANCELADA', 'RECUSADA');--> statement-breakpoint
CREATE TYPE "public"."estado_chamada" AS ENUM('ABERTA', 'ATENDIDA', 'ENCERRADA');--> statement-breakpoint
CREATE TYPE "public"."estado_lote" AS ENUM('PREVISTO', 'DISPONIVEL', 'ENCERRADO', 'CANCELADO', 'EXPIRADO');--> statement-breakpoint
CREATE TYPE "public"."estado_recebimento" AS ENUM('DECLARADO', 'CONFIRMADO', 'AJUSTADO');--> statement-breakpoint
CREATE TYPE "public"."origem_lote" AS ENUM('app', 'web', 'voz', 'operador');--> statement-breakpoint
CREATE TYPE "public"."status_conta_pagar" AS ENUM('PENDENTE', 'LIBERADA', 'PAGA');--> statement-breakpoint
CREATE TYPE "public"."status_conta_receber" AS ENUM('PENDENTE', 'RECEBIDA');--> statement-breakpoint
CREATE TYPE "public"."status_entrada_voz" AS ENUM('PENDENTE', 'PROCESSADA', 'CONFIRMADA', 'DESCARTADA', 'ERRO');--> statement-breakpoint
CREATE TYPE "public"."status_quintal" AS ENUM('ativo', 'suspenso');--> statement-breakpoint
CREATE TYPE "public"."tipo_anexo" AS ENUM('foto', 'nf', 'comprovante');--> statement-breakpoint
CREATE TYPE "public"."tipo_lancamento" AS ENUM('ajuste', 'estorno');--> statement-breakpoint
CREATE TYPE "public"."tipo_regra_pagamento" AS ENUM('na_entrega', 'no_recebimento_contrato', 'parcial');--> statement-breakpoint
CREATE TYPE "public"."tipo_usuario" AS ENUM('produtor', 'equipe');--> statement-breakpoint
CREATE TYPE "public"."unidade" AS ENUM('kg', 'unidade', 'maco');--> statement-breakpoint
CREATE TABLE "convite" (
	"id" uuid PRIMARY KEY NOT NULL,
	"telefone" text NOT NULL,
	"quintal_id" uuid NOT NULL,
	"criado_por" uuid NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"aceito_em" timestamp with time zone,
	"cancelado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "papel" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"descricao" text NOT NULL,
	"padrao" boolean DEFAULT false NOT NULL,
	CONSTRAINT "papel_nome_unique" UNIQUE("nome")
);
--> statement-breakpoint
CREATE TABLE "papel_permissao" (
	"papel_id" uuid NOT NULL,
	"permissao_id" uuid NOT NULL,
	CONSTRAINT "papel_permissao_papel_id_permissao_id_pk" PRIMARY KEY("papel_id","permissao_id")
);
--> statement-breakpoint
CREATE TABLE "permissao" (
	"id" uuid PRIMARY KEY NOT NULL,
	"codigo" text NOT NULL,
	CONSTRAINT "permissao_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "usuario" (
	"id" uuid PRIMARY KEY NOT NULL,
	"telefone" text NOT NULL,
	"nome" text NOT NULL,
	"tipo" "tipo_usuario" NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuario_telefone_unique" UNIQUE("telefone")
);
--> statement-breakpoint
CREATE TABLE "usuario_papel" (
	"usuario_id" uuid NOT NULL,
	"papel_id" uuid NOT NULL,
	CONSTRAINT "usuario_papel_usuario_id_papel_id_pk" PRIMARY KEY("usuario_id","papel_id")
);
--> statement-breakpoint
CREATE TABLE "quintal" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"responsavel_id" uuid NOT NULL,
	"localizacao" text NOT NULL,
	"caf_numero" text,
	"caf_validade" date,
	"status" "status_quintal" DEFAULT 'ativo' NOT NULL,
	"motivo_suspensao" text
);
--> statement-breakpoint
CREATE TABLE "quintal_produto" (
	"quintal_id" uuid NOT NULL,
	"produto_id" uuid NOT NULL,
	CONSTRAINT "quintal_produto_quintal_id_produto_id_pk" PRIMARY KEY("quintal_id","produto_id")
);
--> statement-breakpoint
CREATE TABLE "forma" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nome" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_catalogo" (
	"id" uuid PRIMARY KEY NOT NULL,
	"produto_id" uuid NOT NULL,
	"forma_id" uuid NOT NULL,
	"logistica_id" uuid NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "item_catalogo_combinacao_unica" UNIQUE("produto_id","forma_id","logistica_id")
);
--> statement-breakpoint
CREATE TABLE "logistica" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nome" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "preco" (
	"id" uuid PRIMARY KEY NOT NULL,
	"item_catalogo_id" uuid NOT NULL,
	"valor_centavos" integer NOT NULL,
	"vigente_desde" timestamp with time zone NOT NULL,
	"criado_por" uuid NOT NULL,
	CONSTRAINT "preco_valor_nao_negativo" CHECK ("preco"."valor_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE "produto" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"unidade" "unidade" NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alocacao" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lote_id" uuid NOT NULL,
	"chamada_id" uuid,
	"qtd_g" integer NOT NULL,
	"preco_id" uuid,
	"valor_unitario_centavos" integer,
	"estado" "estado_alocacao" NOT NULL,
	"aceita_por" uuid,
	"aceita_em" timestamp with time zone,
	CONSTRAINT "alocacao_qtd_positiva" CHECK ("alocacao"."qtd_g" > 0),
	CONSTRAINT "alocacao_valor_nao_negativo" CHECK ("alocacao"."valor_unitario_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE "lote" (
	"id" uuid PRIMARY KEY NOT NULL,
	"quintal_id" uuid NOT NULL,
	"produto_id" uuid NOT NULL,
	"item_catalogo_id" uuid,
	"estado" "estado_lote" NOT NULL,
	"qtd_estimada_g" integer,
	"qtd_disponivel_g" integer,
	"janela_inicio" timestamp with time zone NOT NULL,
	"janela_fim" timestamp with time zone NOT NULL,
	"disponivel_ate" timestamp with time zone,
	"origem" "origem_lote" NOT NULL,
	"lancado_por" uuid NOT NULL,
	"lote_previsao_id" uuid,
	"versao" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "lote_qtd_estimada_positiva" CHECK ("lote"."qtd_estimada_g" > 0),
	CONSTRAINT "lote_qtd_disponivel_positiva" CHECK ("lote"."qtd_disponivel_g" > 0),
	CONSTRAINT "lote_janela_valida" CHECK ("lote"."janela_inicio" <= "lote"."janela_fim"),
	CONSTRAINT "lote_versao_positiva" CHECK ("lote"."versao" > 0)
);
--> statement-breakpoint
CREATE TABLE "chamada" (
	"id" uuid PRIMARY KEY NOT NULL,
	"contrato_id" uuid,
	"item_catalogo_id" uuid NOT NULL,
	"qtd_necessaria_g" integer NOT NULL,
	"prazo" timestamp with time zone NOT NULL,
	"estado" "estado_chamada" DEFAULT 'ABERTA' NOT NULL,
	CONSTRAINT "chamada_qtd_positiva" CHECK ("chamada"."qtd_necessaria_g" > 0)
);
--> statement-breakpoint
CREATE TABLE "conta_receber" (
	"id" uuid PRIMARY KEY NOT NULL,
	"contrato_id" uuid NOT NULL,
	"valor_centavos" integer,
	"vencimento" timestamp with time zone,
	"status" "status_conta_receber" DEFAULT 'PENDENTE' NOT NULL,
	"recebido_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "contrato" (
	"id" uuid PRIMARY KEY NOT NULL,
	"orgao" text NOT NULL,
	"numero_licitacao" text NOT NULL,
	"vigencia_inicio" timestamp with time zone NOT NULL,
	"vigencia_fim" timestamp with time zone NOT NULL,
	"valor_centavos" integer
);
--> statement-breakpoint
CREATE TABLE "contrato_item" (
	"contrato_id" uuid NOT NULL,
	"item_catalogo_id" uuid NOT NULL,
	"qtd_g" integer NOT NULL,
	CONSTRAINT "contrato_item_contrato_id_item_catalogo_id_pk" PRIMARY KEY("contrato_id","item_catalogo_id"),
	CONSTRAINT "contrato_item_qtd_positiva" CHECK ("contrato_item"."qtd_g" > 0)
);
--> statement-breakpoint
CREATE TABLE "anexo" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entidade" text NOT NULL,
	"entidade_id" uuid NOT NULL,
	"tipo" "tipo_anexo" NOT NULL,
	"url" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contestacao" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recebimento_id" uuid NOT NULL,
	"texto" text NOT NULL,
	"resposta" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recebimento" (
	"id" uuid PRIMARY KEY NOT NULL,
	"alocacao_id" uuid NOT NULL,
	"qtd_declarada_g" integer NOT NULL,
	"qtd_aceita_g" integer,
	"qtd_recusada_g" integer,
	"motivo" text,
	"estado" "estado_recebimento" DEFAULT 'DECLARADO' NOT NULL,
	"conferido_por" uuid,
	"versao" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "recebimento_alocacao_id_unique" UNIQUE("alocacao_id"),
	CONSTRAINT "recebimento_qtd_declarada_positiva" CHECK ("recebimento"."qtd_declarada_g" > 0),
	CONSTRAINT "recebimento_qtd_aceita_nao_negativa" CHECK ("recebimento"."qtd_aceita_g" >= 0),
	CONSTRAINT "recebimento_qtd_recusada_nao_negativa" CHECK ("recebimento"."qtd_recusada_g" >= 0),
	CONSTRAINT "recebimento_versao_positiva" CHECK ("recebimento"."versao" > 0)
);
--> statement-breakpoint
CREATE TABLE "conta_pagar" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recebimento_id" uuid NOT NULL,
	"quintal_id" uuid NOT NULL,
	"valor_centavos" integer NOT NULL,
	"regra_snapshot" jsonb NOT NULL,
	"status" "status_conta_pagar" DEFAULT 'PENDENTE' NOT NULL,
	"liberada_em" timestamp with time zone,
	"pago_em" timestamp with time zone,
	"pago_por" uuid,
	CONSTRAINT "conta_pagar_recebimento_id_unique" UNIQUE("recebimento_id"),
	CONSTRAINT "conta_pagar_valor_nao_negativo" CHECK ("conta_pagar"."valor_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE "lancamento_ajuste" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conta_pagar_id" uuid NOT NULL,
	"tipo" "tipo_lancamento" NOT NULL,
	"valor_centavos" integer NOT NULL,
	"motivo" text NOT NULL,
	"criado_por" uuid NOT NULL,
	"estorno_de" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lancamento_valor_nao_zero" CHECK ("lancamento_ajuste"."valor_centavos" <> 0),
	CONSTRAINT "lancamento_estorno_de_so_em_estorno" CHECK ("lancamento_ajuste"."tipo" = 'estorno' OR "lancamento_ajuste"."estorno_de" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "regra_pagamento" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tipo" "tipo_regra_pagamento" NOT NULL,
	"percentual" integer,
	"vigente_desde" timestamp with time zone NOT NULL,
	CONSTRAINT "regra_percentual_so_em_parcial" CHECK (("regra_pagamento"."tipo" = 'parcial' AND "regra_pagamento"."percentual" IS NOT NULL AND "regra_pagamento"."percentual" BETWEEN 1 AND 99) OR ("regra_pagamento"."tipo" <> 'parcial' AND "regra_pagamento"."percentual" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "aviso" (
	"id" uuid PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"titulo" text NOT NULL,
	"corpo" text NOT NULL,
	"link" text,
	"lido_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entrada_voz" (
	"id" uuid PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"quintal_id" uuid NOT NULL,
	"transcricao" text,
	"extracao" jsonb,
	"campos_corrigidos" jsonb,
	"status" "status_entrada_voz" DEFAULT 'PENDENTE' NOT NULL,
	"lote_id" uuid,
	"alocacao_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evento_auditoria" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"ator_id" uuid,
	"acao" text NOT NULL,
	"entidade" text NOT NULL,
	"entidade_id" uuid NOT NULL,
	"antes" jsonb,
	"depois" jsonb,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotencia" (
	"chave" text PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"resposta" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "convite" ADD CONSTRAINT "convite_quintal_id_quintal_id_fk" FOREIGN KEY ("quintal_id") REFERENCES "public"."quintal"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "convite" ADD CONSTRAINT "convite_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "papel_permissao" ADD CONSTRAINT "papel_permissao_papel_id_papel_id_fk" FOREIGN KEY ("papel_id") REFERENCES "public"."papel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "papel_permissao" ADD CONSTRAINT "papel_permissao_permissao_id_permissao_id_fk" FOREIGN KEY ("permissao_id") REFERENCES "public"."permissao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_papel" ADD CONSTRAINT "usuario_papel_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_papel" ADD CONSTRAINT "usuario_papel_papel_id_papel_id_fk" FOREIGN KEY ("papel_id") REFERENCES "public"."papel"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quintal" ADD CONSTRAINT "quintal_responsavel_id_usuario_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quintal_produto" ADD CONSTRAINT "quintal_produto_quintal_id_quintal_id_fk" FOREIGN KEY ("quintal_id") REFERENCES "public"."quintal"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quintal_produto" ADD CONSTRAINT "quintal_produto_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_catalogo" ADD CONSTRAINT "item_catalogo_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_catalogo" ADD CONSTRAINT "item_catalogo_forma_id_forma_id_fk" FOREIGN KEY ("forma_id") REFERENCES "public"."forma"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_catalogo" ADD CONSTRAINT "item_catalogo_logistica_id_logistica_id_fk" FOREIGN KEY ("logistica_id") REFERENCES "public"."logistica"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preco" ADD CONSTRAINT "preco_item_catalogo_id_item_catalogo_id_fk" FOREIGN KEY ("item_catalogo_id") REFERENCES "public"."item_catalogo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preco" ADD CONSTRAINT "preco_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alocacao" ADD CONSTRAINT "alocacao_lote_id_lote_id_fk" FOREIGN KEY ("lote_id") REFERENCES "public"."lote"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alocacao" ADD CONSTRAINT "alocacao_chamada_id_chamada_id_fk" FOREIGN KEY ("chamada_id") REFERENCES "public"."chamada"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alocacao" ADD CONSTRAINT "alocacao_preco_id_preco_id_fk" FOREIGN KEY ("preco_id") REFERENCES "public"."preco"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alocacao" ADD CONSTRAINT "alocacao_aceita_por_usuario_id_fk" FOREIGN KEY ("aceita_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lote" ADD CONSTRAINT "lote_quintal_id_quintal_id_fk" FOREIGN KEY ("quintal_id") REFERENCES "public"."quintal"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lote" ADD CONSTRAINT "lote_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lote" ADD CONSTRAINT "lote_item_catalogo_id_item_catalogo_id_fk" FOREIGN KEY ("item_catalogo_id") REFERENCES "public"."item_catalogo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lote" ADD CONSTRAINT "lote_lancado_por_usuario_id_fk" FOREIGN KEY ("lancado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lote" ADD CONSTRAINT "lote_lote_previsao_id_lote_id_fk" FOREIGN KEY ("lote_previsao_id") REFERENCES "public"."lote"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chamada" ADD CONSTRAINT "chamada_contrato_id_contrato_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contrato"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chamada" ADD CONSTRAINT "chamada_item_catalogo_id_item_catalogo_id_fk" FOREIGN KEY ("item_catalogo_id") REFERENCES "public"."item_catalogo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conta_receber" ADD CONSTRAINT "conta_receber_contrato_id_contrato_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contrato"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_item" ADD CONSTRAINT "contrato_item_contrato_id_contrato_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contrato"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_item" ADD CONSTRAINT "contrato_item_item_catalogo_id_item_catalogo_id_fk" FOREIGN KEY ("item_catalogo_id") REFERENCES "public"."item_catalogo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contestacao" ADD CONSTRAINT "contestacao_recebimento_id_recebimento_id_fk" FOREIGN KEY ("recebimento_id") REFERENCES "public"."recebimento"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recebimento" ADD CONSTRAINT "recebimento_alocacao_id_alocacao_id_fk" FOREIGN KEY ("alocacao_id") REFERENCES "public"."alocacao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recebimento" ADD CONSTRAINT "recebimento_conferido_por_usuario_id_fk" FOREIGN KEY ("conferido_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conta_pagar" ADD CONSTRAINT "conta_pagar_recebimento_id_recebimento_id_fk" FOREIGN KEY ("recebimento_id") REFERENCES "public"."recebimento"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conta_pagar" ADD CONSTRAINT "conta_pagar_quintal_id_quintal_id_fk" FOREIGN KEY ("quintal_id") REFERENCES "public"."quintal"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conta_pagar" ADD CONSTRAINT "conta_pagar_pago_por_usuario_id_fk" FOREIGN KEY ("pago_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamento_ajuste" ADD CONSTRAINT "lancamento_ajuste_conta_pagar_id_conta_pagar_id_fk" FOREIGN KEY ("conta_pagar_id") REFERENCES "public"."conta_pagar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamento_ajuste" ADD CONSTRAINT "lancamento_ajuste_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamento_ajuste" ADD CONSTRAINT "lancamento_ajuste_estorno_de_lancamento_ajuste_id_fk" FOREIGN KEY ("estorno_de") REFERENCES "public"."lancamento_ajuste"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aviso" ADD CONSTRAINT "aviso_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entrada_voz" ADD CONSTRAINT "entrada_voz_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entrada_voz" ADD CONSTRAINT "entrada_voz_quintal_id_quintal_id_fk" FOREIGN KEY ("quintal_id") REFERENCES "public"."quintal"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entrada_voz" ADD CONSTRAINT "entrada_voz_lote_id_lote_id_fk" FOREIGN KEY ("lote_id") REFERENCES "public"."lote"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entrada_voz" ADD CONSTRAINT "entrada_voz_alocacao_id_alocacao_id_fk" FOREIGN KEY ("alocacao_id") REFERENCES "public"."alocacao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evento_auditoria" ADD CONSTRAINT "evento_auditoria_ator_id_usuario_id_fk" FOREIGN KEY ("ator_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotencia" ADD CONSTRAINT "idempotencia_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alocacao_lote_idx" ON "alocacao" USING btree ("lote_id");--> statement-breakpoint
CREATE INDEX "lote_quintal_idx" ON "lote" USING btree ("quintal_id");--> statement-breakpoint
CREATE INDEX "conta_pagar_quintal_idx" ON "conta_pagar" USING btree ("quintal_id");--> statement-breakpoint
CREATE INDEX "lancamento_conta_idx" ON "lancamento_ajuste" USING btree ("conta_pagar_id");--> statement-breakpoint
CREATE INDEX "evento_auditoria_entidade_idx" ON "evento_auditoria" USING btree ("entidade","entidade_id");