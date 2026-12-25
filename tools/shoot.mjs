// Runs calls on the studio page and saves the canvas.
//   node tools/shoot.mjs <outDir> <jobs.json | inline JSON>   jobs: [{ out, fn, args }]
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'vite';

//   node tools/shoot.mjs --thumbs [idPart]             writes public/thumbs/<item>.webp
import { CATALOG_ITEMS } from '../server/modules/catalog.js';

const args = process.argv.slice(2);
const thumbJobs = () => CATALOG_ITEMS.filter((i) => i.is_active && i.item_id.includes(args[1] || '')).map((i) => ({ out: `${i.item_id}.webp`, fn: 'thumbFile', args: [i.item_id] }));
const readJobs = (arg) => JSON.parse(existsSync(arg) ? readFileSync(arg, 'utf8') : arg);
const [outDir, jobs] = args[0] === '--thumbs' ? ['public/thumbs', thumbJobs()] : [args[0], readJobs(args[1])];
mkdirSync(outDir, { recursive: true });
const vite = await createServer({ server: { port: 5190, strictPort: false, hmr: false }, logLevel: 'error' });
await vite.listen();
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const lanes = Math.min(3, jobs.length);
let next = 0;
let failed = 0;
await Promise.all(Array.from({ length: lanes }, async () => {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on('pageerror', (e) => process.stderr.write(`page: ${e.message}\n`));
  page.on('console', (m) => m.type() === 'error' && process.stderr.write(`console: ${m.text().slice(0, 600)}\n`));
  await page.goto(`${vite.resolvedUrls.local[0]}tools/studio.html`);
  await page.waitForFunction(() => window.studioReady, null, { timeout: 60_000 });
  while (next < jobs.length) {
    const job = jobs[next++];
    try {
      const info = await page.evaluate(({ fn, args }) => window.studio[fn](...args), job);
      if (info?.data) {
        writeFileSync(`${outDir}/${job.out}`, Buffer.from(info.data, 'base64'));
        delete info.data;
      } else await page.locator('canvas').screenshot({ path: `${outDir}/${job.out}`, ...(job.out.endsWith('.jpg') ? { type: 'jpeg', quality: 82 } : {}) });
      if (info) process.stdout.write(`${job.out} ${JSON.stringify(info)}\n`);
    } catch (e) {
      failed++;
      process.stderr.write(`${job.out}: ${e.message}\n`);
    }
  }
}));
await browser.close();
await vite.close();
process.exit(failed ? 1 : 0);
