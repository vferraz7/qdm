import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // SWC emite os metadados de decorators que a injeção do Nest usa (o esbuild não emite).
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.spec.ts', 'src/**/*.spec.ts'],
    // A primeira execução baixa a imagem do Postgres.
    hookTimeout: 120_000,
    testTimeout: 120_000,
  },
});
