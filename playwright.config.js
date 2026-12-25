import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 8095);

/** Browser tests against the built game (`npm run build` first). One worker: every test drives the GPU. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['list']],
  outputDir: path.join(os.tmpdir(), 'steppe-e2e'),
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 800 },
    launchOptions: { args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
    channel: process.env.E2E_CHANNEL || 'chrome',
    actionTimeout: 10_000,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node server/index.js',
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    env: { PORT: String(PORT), DATABASE_URL: '', DATA_DIR: path.join(os.tmpdir(), `steppe-e2e-data-${process.pid}`) },
  },
});
