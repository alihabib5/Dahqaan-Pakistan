import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
      'server-only': fileURLToPath(new URL('./test/empty.ts', import.meta.url)),
    },
  },
  test: {
    include: ['lib/**/*.test.ts', 'test/**/*.test.ts'],
    coverage: {
      include: ['lib/**/*.ts'],
      // Wiring to real Google services; exercised by running the app, not unit tests.
      exclude: [
        'lib/**/*.test.ts',
        'lib/server/google-sheets.ts',
        'lib/server/google-oauth.ts',
        'lib/server/google-drive.ts',
        'lib/server/app.ts',
      ],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
