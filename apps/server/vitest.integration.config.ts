import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    testTimeout: 15_000,
    // The test creates many identities from one IP.
    env: { START_LIMIT_PER_HOUR: '1000' },
    hookTimeout: 30_000,
    // One shared server + database: run the steps in order.
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
