import { defineConfig } from 'vite';
import { avatars } from './scripts/avatars/plugin.mjs';

export default defineConfig({
  plugins: [avatars()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900, modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'privacy.html'] } },
  worker: { format: 'es' },
});
