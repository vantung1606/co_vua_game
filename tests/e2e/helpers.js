import { expect } from '@playwright/test';

export const PASSWORD = 'Ngua!Trang22';

/** Waits for the boot screen to hand over. */
export async function open(page, path = '/') {
  await page.goto(`${path}${path.includes('?') ? '&' : '?'}probe`);
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 60_000 });
}

/** In-app navigation, keeping the loaded scene. */
export const go = (page, path) => page.evaluate((to) => {
  history.pushState(null, '', to);
  dispatchEvent(new PopStateEvent('popstate'));
}, path);

/** Creates an account over the API of the page's own session. */
export async function signUp(page, request = page.request) {
  const username = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const res = await request.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PASSWORD, acceptTerms: true } });
  expect(res.status(), await res.text()).toBe(201);
  return username;
}

export const card = (page, id) => page.locator(`.card[data-item="${id}"]`);
export const actions = (page) => page.locator('.detail-actions');
export const settled = (page) => page.waitForFunction(() => window.steppeProbe.settled(), null, { timeout: 30_000 });

export async function clickSquare(page, square) {
  const { x, y } = await page.evaluate((s) => window.steppeProbe.squarePoint(s), square);
  await page.mouse.click(x, y);
}

/** Plays one move by clicking both squares, then waits for the pieces and camera to rest. */
export async function move(page, from, to, promotion) {
  await settled(page);
  const before = await page.evaluate(() => window.steppeProbe.fen());
  await clickSquare(page, from);
  await clickSquare(page, to);
  if (promotion) await page.click(`#promo-modal [data-piece=${promotion}]`);
  await page.waitForFunction((old) => window.steppeProbe.fen() !== old, before, { timeout: 5000 });
  await settled(page);
}
