import { fileURLToPath } from 'node:url';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [sveltekit()],
  test: {
    include: [
      'src/**/*.test.ts',
      '../../packages/engine/tests/**/*.test.ts',
      '../simulator/tests/**/*.test.ts',
    ],
    alias: {
      '@pirate-poker/engine': fileURLToPath(
        new URL('../../packages/engine/src/index.ts', import.meta.url),
      ),
      '@pirate-poker/bots': fileURLToPath(
        new URL('../../packages/bots/src/index.ts', import.meta.url),
      ),
    },
  },
});
