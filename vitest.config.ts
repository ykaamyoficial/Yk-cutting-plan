import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
    // Only the frontend's tests run here. The backend in server/ has its own
    // dependencies and vitest config (run them with `cd server && npm test`);
    // without this, the root run picks up server/tests and fails because
    // fastify/prisma aren't installed at the root, which broke the Pages deploy.
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})
