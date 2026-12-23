import { defineConfig } from 'vitest/config'

// Runs the cutting-engine benchmark: npx vitest run --config bench/vitest.config.ts
export default defineConfig({
  test: { include: ['bench/**/*.bench.test.ts'], testTimeout: 600_000, environment: 'node' },
})
