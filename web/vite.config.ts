import { defineConfig } from 'vite';

/* Build — Offline Android asset bundle
   Uses relative './' base paths so WebViewAssetLoader serves every JS/CSS chunk
   locally without network access. */
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
