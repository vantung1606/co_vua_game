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
  },
});
