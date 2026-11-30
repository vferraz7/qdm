import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts', 'src/**/*.spec.ts'],
    // A primeira execução baixa a imagem do Postgres.
    hookTimeout: 120_000,
    testTimeout: 120_000,
  },
});
