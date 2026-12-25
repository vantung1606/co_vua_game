import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5175,
    open: false,
    proxy: {
      '/api': 'http://localhost:8080',
      '/ws': {
        target: 'ws://localhost:8080',
        ws: true,
      },
    },
  },
  preview: {
    allowedHosts: true,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        // The 3D library changes far less often than the game, so browsers can keep it.
        manualChunks: { three: ['three'] },
      },
    },
  },
});
