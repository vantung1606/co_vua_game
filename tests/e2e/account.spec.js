import { expect, test } from '@playwright/test';
import { go, open, PASSWORD, signUp } from './helpers.js';

test('register, see the profile, sign out and back in', async ({ page }) => {
  await open(page, '/register');
  const submit = page.locator('form button[type=submit]');
  await page.fill('#field-username', 'a');
  await page.fill('#field-email', 'sai');
  await page.fill('#field-password', '12345678');
  await page.fill('#field-confirm', 'khac');
  await submit.click();
  for (const name of ['username', 'email', 'password', 'confirm']) await expect(page.locator(`#${name}-error`)).not.toBeEmpty();

  const username = `reg${Date.now().toString(36)}`;
  await page.fill('#field-username', username);
  await page.fill('#field-email', `${username}@example.com`);
  await page.fill('#field-password', PASSWORD);
  await page.fill('#field-confirm', PASSWORD);
  await page.check('[name=acceptTerms]');
  await submit.click();
  await expect(page.locator('.page.menu')).toContainText(username);

  await go(page, '/profile');
  await expect(page.locator('.profile')).toContainText(`@${username}`);
  await page.reload();
  await expect(page.locator('.profile')).toContainText(`@${username}`, { timeout: 60_000 });
  await page.click('text=Đăng xuất');
  await expect(page.locator('.page.menu')).not.toContainText(username);
  await expect(page).toHaveURL(/\/$/);

  await go(page, '/login');
  await page.fill('#field-login', username);
  await page.fill('#field-password', 'sai-mat-khau-1');
  await submit.click();
  await expect(page.locator('form [role=alert]:not(:empty)').first()).toBeVisible();
  await page.fill('#field-password', PASSWORD);
  await submit.click();
  await expect(page.locator('.page.menu')).toContainText(username);
});

test('forgotten password: same answer for any address; a bad link is refused', async ({ page }) => {
  await open(page, '/forgot-password');
  const username = await signUp(page);
  const answers = [];
  for (const email of [`${username}@example.com`, 'khong-ton-tai@example.com']) {
    const res = await page.request.post('/api/auth/forgot-password', { data: { email } });
    answers.push([res.status(), await res.text()]);
  }
  expect(answers[0]).toEqual(answers[1]);
  await go(page, `/reset-password#token=${'x'.repeat(43)}`);
  await page.fill('#field-password', 'Mat-khau-moi-9');
  await page.fill('#field-confirm', 'Mat-khau-moi-9');
  await page.click('form button[type=submit]');
  await expect(page.locator('.form-error, .error:not(:empty)').first()).toBeVisible();
});

test('a guest is asked to sign in before buying, and may still change free sets', async ({ page }) => {
  await open(page, '/shop/board');
  await page.click('[data-item=board_royal_marble] .card-hit');
  await page.locator('.detail-actions .btn').first().click();
  await expect(page).toHaveURL(/\/(login|register)/);
  await go(page, '/collection/chess-sets');
  await page.click('[data-item=set_crystal] .card-hit');
  await page.locator('.detail-actions .btn').first().click();
  await expect(page.locator('.detail-actions')).toContainText('Tháo');
});
