import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Integration tests need Postgres + Redis; run them with `npm run test:integration`.
    exclude: ['test/integration/**'],
  },
});
