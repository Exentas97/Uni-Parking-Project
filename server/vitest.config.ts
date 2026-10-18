import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';

// Tests run against the dedicated smartpark_test database, never the development database.
const testEnv = config({ path: '.env.test', quiet: true }).parsed ?? {};
if (!testEnv.DATABASE_URL?.includes('smartpark_test')) {
  throw new Error('.env.test must point DATABASE_URL at the smartpark_test database.');
}

export default defineConfig({
  test: {
    env: testEnv,
    include: ['tests/**/*.test.ts'],
    // All suites share one database, so run files sequentially.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
