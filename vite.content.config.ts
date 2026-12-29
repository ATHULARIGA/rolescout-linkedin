import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'es2022',
    lib: {
      entry: resolve(import.meta.dirname, 'src/content-filter.ts'),
      name: 'RoleScoutTimeFilter',
      formats: ['iife'],
      fileName: () => 'filter.js',
    },
  },
});
