import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    testTimeout: 15_000,
    hookTimeout: 30_000,
    // One shared server + database: run the steps in order.
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
