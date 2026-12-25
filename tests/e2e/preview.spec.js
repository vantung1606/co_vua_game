import { expect, test } from '@playwright/test';
import { card, go, open } from './helpers.js';

const SHOWN = [
  ['/shop/character', 'char_bone_warlord'], ['/shop/board', 'board_golden_palace'], ['/shop/arena', 'arena_ice_temple'],
  ['/shop/environment', 'env_ocean'], ['/shop/bundle', 'bundle_bone_legion'], ['/collection/chess-sets', 'set_golden_empire'],
];

async function tour(page) {
  for (const [path, id] of SHOWN) {
    await go(page, path);
    await card(page, id).locator('.icon-btn').click();
    await expect(page.locator('.preview.live')).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(150);
  }
  await go(page, '/');
  await expect(page.locator('.page.menu')).toBeVisible();
  await page.waitForTimeout(500);
  return page.evaluate(() => window.steppeProbe.stats());
}

test('previews of every category open, and repeated tours free what they used', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); // a still menu camera, so the same things are in view each time
  await open(page);
  await tour(page);
  const second = await tour(page);
  const third = await tour(page);
  const fourth = await tour(page);
  expect(errors).toEqual([]);
  expect(await page.locator('canvas').count()).toBeLessThanOrEqual(1);
  test.info().annotations.push({ type: 'memory', description: JSON.stringify([second, third, fourth]) });
  console.log('memory after tours 2-4:', JSON.stringify([second, third, fourth]));
  expect(fourth.geometries).toBeLessThanOrEqual(second.geometries + 4);
  expect(fourth.textures).toBeLessThanOrEqual(second.textures + 4);
});

test('a model that cannot be downloaded shows an error with a retry', async ({ page }) => {
  await open(page);
  await page.route('**/*.glb', (route) => route.abort());
  await go(page, '/shop/character');
  await card(page, 'char_bone_warlord').locator('.icon-btn').click();
  await expect(page.locator('.preview')).toContainText(/thử lại/i, { timeout: 20_000 });
  await page.unroute('**/*.glb');
  await page.locator('.preview').getByRole('button', { name: /thử lại/i }).click();
  await expect(page.locator('.preview.live')).toBeVisible({ timeout: 25_000 });
});
