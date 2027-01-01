import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 900, modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'privacy.html'] } },
  worker: { format: 'es' },
});
