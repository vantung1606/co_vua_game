import { expect, test } from '@playwright/test';
import { go, open } from './helpers.js';

const WIDTHS = [[320, 640], [375, 740], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
const PAGES = ['/', '/play', '/login', '/register', '/shop', '/shop/bundle', '/inventory', '/collection', '/collection/chess-sets', '/profile', '/online', '/settings'];

test('no page scrolls sideways or cuts off its buttons at any size', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // measure pages at rest, not while they slide in
  await open(page);
  const problems = [];
  for (const [width, height] of WIDTHS) {
    await page.setViewportSize({ width, height });
    for (const path of PAGES) {
      await go(page, path);
      await page.waitForTimeout(250);
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${width}${path.replaceAll('/', '_')}.png` });
      const bad = await page.evaluate(() => {
        const wide = document.documentElement.scrollWidth > innerWidth + 1 ? ['page is wider than the screen'] : [];
        const outside = [...document.querySelectorAll('#pages button, #pages a, #pages input, .modal:not(.hidden) button')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const scroller = el.closest('nav, .pill-row, table, .online-tabs');
            return r.width && getComputedStyle(el).visibility !== 'hidden' && (r.right > innerWidth + 1 || r.left < -1) && !(scroller && scroller.scrollWidth > scroller.clientWidth);
          })
          .map((el) => `outside: ${el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30)}`);
        return [...wide, ...outside];
      });
      bad.forEach((b) => problems.push(`${width}px ${path}: ${b}`));
    }
  }
  expect(problems).toEqual([]);
});

test('keyboard: focus is visible and Escape closes a page', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return document.activeElement !== document.body && (s.outlineStyle !== 'none' || s.boxShadow !== 'none');
  });
  expect(outline).toBe(true);
  await go(page, '/shop');
  await page.keyboard.press('Escape');
  await expect(page.locator('.page.menu')).toBeVisible();
});
