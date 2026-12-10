import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC, not esbuild: Nest's dependency injection needs decorator metadata.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    // Each test file starts its own in-process Postgres, which can take several seconds on a busy machine.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      include: ['src/**/*.ts'],
      // Entry points that only wire real infrastructure; exercised by running them, not by unit tests.
      exclude: [
        'src/**/*.test.ts',
        'src/main.ts',
        'src/migrate-cli.ts',
        'src/sheets-copy-cli.ts',
        'src/infra/sheets.ts',
      ],
      thresholds: { lines: 80, functions: 80, branches: 80 },
    },
  },
});
