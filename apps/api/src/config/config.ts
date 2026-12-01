import { z } from 'zod';

export const configSchema = z.object({
  DATABASE_URL: z
    .string({ error: 'obrigatória' })
    .regex(/^postgres(ql)?:\/\/\S+$/, 'deve ser uma URL postgres:// ou postgresql://'),
  PORT: z.coerce
    .number({ error: 'deve ser um número' })
    .int('deve ser inteiro')
    .min(1, 'deve estar entre 1 e 65535')
    .max(65535, 'deve estar entre 1 e 65535')
    .default(3000),
  NODE_ENV: z
    .enum(['development', 'test', 'production'], {
      error: 'deve ser development, test ou production',
    })
    .default('development'),
});

export type Config = z.infer<typeof configSchema>;

/** Token de injeção da configuração. */
export const CONFIG = Symbol('CONFIG');

/** Valida as variáveis de ambiente. Falha cedo, listando tudo que está errado. */
export function carregarConfig(env: Record<string, string | undefined> = process.env): Config {
  const r = configSchema.safeParse(env);
  if (r.success) return r.data;
  const problemas = r.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Configuração inválida:\n${problemas}`);
}
