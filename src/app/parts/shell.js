import { h, fill } from '../dom.js';
import { icon } from '../icons.js';
import { button, iconButton, money, whileBusy } from './ui.js';

/** Wallet and daily gift; follows the store while it is on screen. */
export function walletBar(app) {
  const el = h('div.wallet');
  const draw = () => {
    const { user, daily } = app.store.state;
    if (!user) {
      fill(el, h('a.btn.small', { href: '/login', 'data-link': true }, icon('profile'), h('span', {}, 'Đăng nhập')));
      return;
    }
    const gift = daily?.available && button(`Nhận ${daily.gold} vàng, ${daily.gem} ngọc`, {
      icon: 'gift', variant: 'small gift',
      onclick: (e) => void whileBusy(e.currentTarget, async () => {
        try {
          const { gold, gem } = await app.store.claimDaily();
          app.game.sound.playUi('reward');
          app.toast(`Quà hôm nay: ${gold} vàng và ${gem} ngọc.`);
        } catch (err) {
          app.fail(err);
          await app.store.refreshWallet().catch(() => {});
        }
      }),
    });
    fill(el, gift, money('gold', user.wallet.gold), money('gem', user.wallet.gem));
  };
  draw();
  const stop = app.store.subscribe(draw);
  if (app.store.state.user) app.store.refreshWallet().catch(() => {});
  return { el, destroy: stop };
}

/**
 * Full-screen page: header with way back, title, wallet, links and close.
 * @param {{ title: string, trail?: [string, string][], tools?: Node[] }} opts trail: [label, path] of the parents
 */
export function fullPage(app, { title, trail = [], tools = [] }, ...content) {
  const wallet = walletBar(app);
  const parent = trail.at(-1)?.[1] || app.homePath();
  const el = h('section.page.full', {},
    h('header.page-head', {},
      iconButton('back', 'Quay lại', () => app.go(parent)),
      h('div.page-title', {},
        trail.length > 0 && h('nav.trail', { 'aria-label': 'Đường dẫn' }, h('a', { href: '/', 'data-link': true }, 'Trang chính'), trail.map(([label, path]) => h('a', { href: path, 'data-link': true }, label))),
        h('h1', {}, title)),
      wallet.el, h('div.page-tools', {}, tools),
      iconButton('close', 'Đóng', () => app.go(app.homePath()))),
    content);
  return { el, destroy: wallet.destroy };
}

/** Panel at the side of the live scene, for forms and settings-like pages. */
export function sheetPage(app, { title, back = '/', className = '' }, ...content) {
  return h('section.page.sheet', { class: className },
    h('div.sheet-panel', {},
      h('header.page-head', {}, iconButton('back', 'Quay lại', () => app.go(back)), h('div.page-title', {}, h('h1', {}, title)), iconButton('close', 'Đóng', () => app.go(app.homePath()))),
      h('div.sheet-body', {}, content)));
}

export const toolLink = (path, label, name) => h('a.btn.small', { href: path, 'data-link': true }, icon(name), h('span', {}, label));
