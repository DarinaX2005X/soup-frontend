import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths so dist works from any folder, including the judges' static server.
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    modulePreload: { polyfill: false },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
