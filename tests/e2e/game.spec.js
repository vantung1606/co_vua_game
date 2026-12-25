import { expect, test } from '@playwright/test';
import { actions, card, go, move, open, settled } from './helpers.js';

const fen = (page) => page.evaluate(() => window.steppeProbe.fen());

async function startGame(page, path) {
  await go(page, path);
  await page.click('text=Vào trận');
  await expect(page).toHaveURL(/\/game/);
  await settled(page);
  await page.waitForTimeout(3200); // opening parade
}

async function overhead(page) {
  await page.evaluate(() => document.getElementById('btn-cam-overhead').click());
  await settled(page);
}

test('two players: capture, castling and promotion with a sculpted set', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, '/collection/chess-sets');
  await card(page, 'set_golden_empire').locator('.card-hit').click();
  await actions(page).locator('.btn').first().click();
  await expect(actions(page)).toContainText('Tháo');
  await startGame(page, '/local');
  await overhead(page);
  for (const [from, to, promotion] of [
    ['g1', 'f3'], ['b7', 'b5'], ['g2', 'g3'], ['h7', 'h6'], ['f1', 'g2'], ['h6', 'h5'], ['e1', 'g1'], ['a7', 'a6'],
    ['a2', 'a4'], ['h5', 'h4'], ['a4', 'b5'], ['h4', 'h3'], ['b5', 'a6'], ['g7', 'g6'], ['a6', 'a7'], ['g6', 'g5'], ['a7', 'b8', 'n'],
  ]) await move(page, from, to, promotion);
  expect(await fen(page)).toMatch(/^rNbqkbnr\/2pppp2\/.* b kq /);
  expect(await fen(page)).toContain('RNBQ1RK1');
  await page.click('#btn-undo');
  await settled(page);
  expect(await fen(page)).toMatch(/^rnbqkbnr\/P/);
});

test('the computer answers, also after a menu was open during its turn', async ({ page }) => {
  await open(page);
  await startGame(page, '/play');
  expect(await page.evaluate(() => window.steppeProbe.championVisible())).toBe(true);
  const spot = await page.evaluate(() => window.steppeProbe.screenPoint([9.7, 1, -1.6]));
  expect(spot.x).toBeLessThan(1280);
  await overhead(page);
  await move(page, 'e2', 'e4');
  await page.waitForFunction(() => / w /.test(window.steppeProbe.fen()), null, { timeout: 20_000 });
  await move(page, 'd2', 'd4').catch(() => {}); // settled() may already include the reply
  await go(page, '/shop');
  await expect(page.locator('.page.full')).toBeVisible();
  await go(page, '/game');
  await page.waitForFunction(() => / w .* 3$/.test(window.steppeProbe.fen()), null, { timeout: 20_000 });
  await page.click('#btn-hint');
  await settled(page);
});

test('two browsers play one online room', async ({ page, browser }) => {
  test.setTimeout(150_000);
  await open(page);
  await go(page, '/online');
  await page.click('#btn-create-room');
  await expect(page.locator('#waiting-room-code')).toHaveText(/^\s*[A-Z0-9]{6}\s*$/);
  const code = (await page.locator('#waiting-room-code').textContent()).trim();
  const guest = await (await browser.newContext()).newPage();
  await open(guest, `/?room=${code}`);
  await expect(guest.locator('#input-room-code')).toHaveValue(code);
  await guest.click('#btn-join-code');
  await expect(page).toHaveURL(/\/game/);
  await expect(guest).toHaveURL(/\/game/);
  await page.waitForTimeout(3500);
  const hostIsWhite = await page.evaluate(async () => {
    const point = window.steppeProbe.squarePoint;
    return point('e1').y > point('e8').y;
  });
  const [white, black] = hostIsWhite ? [page, guest] : [guest, page];
  await white.bringToFront();
  await overhead(white);
  await move(white, 'e2', 'e4');
  await black.bringToFront();
  await black.waitForFunction(() => / b /.test(window.steppeProbe.fen()));
  await overhead(black);
  await move(black, 'e7', 'e5');
  await white.bringToFront();
  await white.waitForFunction(() => / w /.test(window.steppeProbe.fen()));
  expect(await fen(white)).toBe(await fen(black));
});
