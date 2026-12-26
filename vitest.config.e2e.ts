import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    // demo-data restores the whole database.
    fileParallelism: false,
    include: ['**/*.e2e-spec.ts'],
  },
});
