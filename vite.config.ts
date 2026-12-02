import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'core', environment: 'node', include: ['src/core/**/*.test.ts'] },
      },
      {
        extends: true,
        test: { name: 'cli', environment: 'node', include: ['src/cli/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'page',
          environment: 'jsdom',
          include: ['src/page/**/*.test.{ts,tsx}'],
          setupFiles: ['./src/page/test/setup.ts'],
          // A page test simulates, calibrates and validates the sample line on every change it makes.
          testTimeout: 20_000,
        },
      },
    ],
  },
})
