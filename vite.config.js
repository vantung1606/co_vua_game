import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5175,
    open: false,
  },
  preview: {
    allowedHosts: true,
  },
  build: {
    target: 'es2020',
  },
});

