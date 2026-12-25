import { expect, test } from '@playwright/test';
import { actions, card, go, open, signUp } from './helpers.js';

test('buy, equip, reload, unequip, and find the purchase in the history', async ({ page }) => {
  await open(page);
  await signUp(page);
  await open(page, '/shop/board');
  await card(page, 'board_royal_marble').locator('.card-hit').click();
  await actions(page).locator('.btn').click();
  await expect(page.locator('dialog[open]')).toContainText('140');
  await page.click('dialog .btn.primary');
  await expect(actions(page)).toContainText('Trang bị');
  await expect(page.locator('.page-head .wallet')).toContainText('10');
  await actions(page).locator('.btn').click();
  await expect(actions(page)).toContainText('Tháo');

  await open(page, '/inventory/board');
  await expect(card(page, 'board_royal_marble')).toContainText('Đang dùng');
  await card(page, 'board_royal_marble').locator('.card-hit').click();
  await actions(page).getByRole('button', { name: /Tháo/ }).click();
  await expect(card(page, 'board_royal_marble')).not.toContainText('Đang dùng');

  // Not enough left for a second one
  await go(page, '/shop/board');
  await card(page, 'board_golden_palace').locator('.card-hit').click();
  await actions(page).locator('.btn').click();
  await expect(page.locator('dialog[open]')).toContainText('còn thiếu');
  await page.keyboard.press('Escape');

  await go(page, '/shop/transactions');
  await expect(page.locator('table')).toContainText('Royal Marble');
});

test('the daily gift is paid once', async ({ page }) => {
  await open(page);
  await signUp(page);
  await open(page, '/shop');
  await page.getByRole('button', { name: /^Nhận 40 vàng/ }).click();
  await expect(page.locator('.page-head .wallet')).toContainText('190');
  await expect(page.getByRole('button', { name: /^Nhận 40 vàng/ })).toHaveCount(0);
  expect((await page.request.post('/api/wallet/daily', { data: {} })).status()).toBeGreaterThanOrEqual(400);
});

test('every product shows its own picture', async ({ page }) => {
  await open(page, '/shop');
  const { data } = await (await page.request.get('/api/shop/products')).json();
  const items = Array.isArray(data) ? data : data.items ?? data.products;
  expect(items.length).toBe(59);
  expect(new Set(items.map((i) => i.thumbnailUrl)).size).toBe(59);
  const sizes = await Promise.all(items.map(async (i) => {
    const res = await page.request.get(i.thumbnailUrl);
    expect(res.headers()['content-type']).toContain('image/webp');
    return (await res.body()).toString('base64');
  }));
  expect(new Set(sizes).size).toBe(59);
});
