-- Papel da aplicação. Sem LOGIN: o usuário de conexão da API é membro dele (ver config).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'qdm_app') THEN
    CREATE ROLE qdm_app NOLOGIN;
  END IF;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO qdm_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO qdm_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO qdm_app;
--> statement-breakpoint
-- Tabelas criadas por migrações futuras recebem os mesmos direitos.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO qdm_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO qdm_app;
--> statement-breakpoint
-- Regra 2: preço e auditoria só aceitam INSERT. Nunca contorne isso.
REVOKE UPDATE, DELETE, TRUNCATE ON preco, evento_auditoria FROM qdm_app;
