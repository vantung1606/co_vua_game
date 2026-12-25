import { h, fill } from '../dom.js';
import { icon } from '../icons.js';
import { createPreview } from './preview.js';
import { CATEGORY_NAMES, CURRENCY_NAMES, button, dialog, formatNumber, iconButton, money, rarityTag, whileBusy } from './ui.js';

export const canEquip = (item) => item.slot !== 'bundle';
const isStarter = (item) => Boolean(item.metadata.starter);

function priceOf(item) {
  if (item.equipped) return h('span.tag.on', {}, icon('check'), 'Đang dùng');
  if (item.owned) return h('span.tag', {}, item.isDefault ? 'Miễn phí' : 'Đã sở hữu');
  return h('span.price', {}, item.fullPrice > item.price && h('s', {}, formatNumber(item.fullPrice)), money(item.currency, item.price));
}

/** Product card. The whole card selects the item; the corner button goes straight to 3D. */
export function itemCard(item, { onselect, onpreview, selected }) {
  const { accents, style } = item.metadata;
  return h('article.card', { class: `${item.rarity}${selected ? ' selected' : ''}`, data: { item: item.id } },
    h('div.thumb', { style: { '--tone': accents[1] } },
      h('img', { src: item.thumbnailUrl, alt: `Hình ${item.name}`, width: 640, height: 480, loading: 'lazy', decoding: 'async' }),
      iconButton('cube', `Xem 3D ${item.name}`, () => onpreview(item), 'on-image')),
    h('div.card-text', {},
      h('h3', {}, h('button.card-hit', { type: 'button', 'aria-pressed': String(Boolean(selected)), onclick: () => onselect(item) }, item.name)),
      h('p.muted', {}, style),
      h('div.card-foot', {}, rarityTag(item.rarity), priceOf(item))));
}

async function confirmPurchase(app, item) {
  const { user } = app.store.state;
  const balance = user.wallet[item.currency];
  const short = item.price - balance;
  const row = (label, value) => h('div.row', {}, h('span', {}, label), value);
  const answer = await dialog({
    title: short > 0 ? 'Chưa đủ số dư' : 'Xác nhận mua',
    className: 'buy',
    body: [
      h('img', { src: item.thumbnailUrl, alt: '', width: 640, height: 480 }),
      h('h3', {}, item.name),
      row('Giá', money(item.currency, item.price)),
      row('Số dư', money(item.currency, balance)),
      short > 0
        ? h('p.warn', {}, `Bạn còn thiếu ${formatNumber(short)} ${CURRENCY_NAMES[item.currency]}. Chơi trực tuyến hoặc nhận quà mỗi ngày để có thêm.`)
        : row('Còn lại sau khi mua', money(item.currency, balance - item.price)),
    ],
    actions: short > 0
      ? [{ label: 'Đã hiểu', value: '' }, { label: 'Đấu trực tuyến', value: 'play', variant: 'primary' }]
      : [{ label: 'Để sau', value: '' }, { label: 'Mua', value: 'buy', variant: 'primary' }],
  });
  if (answer === 'play') app.go('/online');
  return answer === 'buy';
}

/** Buys after confirmation. The same key is reused on retry, so a lost reply cannot charge twice. */
async function buy(app, item) {
  if (!app.store.state.user) {
    app.go(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    return;
  }
  if (!await confirmPurchase(app, item)) return;
  const key = `buy_${[...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  try {
    await app.store.purchase(item, key).catch((err) => {
      if (err.code !== 'NETWORK') throw err;
      return app.store.purchase(item, key);
    });
    app.game.sound.playUi('reward');
    app.toast(`${item.name} đã vào kho đồ.`);
  } catch (err) {
    app.fail(err);
  }
}

async function wear(app, item, action) {
  try {
    await app.store[action](item);
    await app.wear();
    app.game.sound.playUi('open');
    app.toast(action === 'equip' ? `Đã trang bị ${item.name}.` : `Đã tháo ${item.name}, dùng lại vật phẩm mặc định.`);
  } catch (err) {
    app.fail(err);
  }
}

function actionsFor(app, item) {
  const act = (label, opts, run) => {
    const btn = button(label, { ...opts, onclick: () => void whileBusy(btn, run) });
    return btn;
  };
  if (!item.owned) {
    const label = app.store.state.user ? 'Mua' : 'Đăng nhập để mua';
    const btn = act(label, { variant: 'primary wide' }, () => buy(app, item));
    btn.append(money(item.currency, item.price));
    return [btn];
  }
  if (!canEquip(item)) return [h('p.note', {}, icon('check'), 'Bạn đã có đủ các món trong gói.')];
  if (!item.equipped) return [act('Trang bị', { variant: 'primary wide', icon: 'check' }, () => wear(app, item, 'equip'))];
  if (isStarter(item)) return [h('p.note', {}, icon('check'), 'Đang dùng')];
  return [act('Tháo ra', { variant: 'wide' }, () => wear(app, item, 'unequip'))];
}

function bundleContents(app, item, onselect) {
  const parts = (item.metadata.items || []).map((id) => app.store.state.items?.find((i) => i.id === id)).filter(Boolean);
  if (!parts.length) return null;
  return h('div.bundle-parts', {}, h('h3', {}, `Trong gói, giảm ${item.metadata.discountPct}%`),
    parts.map((p) => h('button.bundle-part', { type: 'button', onclick: () => onselect(p) },
      h('img', { src: p.thumbnailUrl, alt: '', width: 640, height: 480, loading: 'lazy' }),
      h('span', {}, h('b', {}, p.name), h('small', {}, CATEGORY_NAMES[p.slot])), p.owned ? h('span.tag', {}, 'Đã có') : money(p.currency, p.price))));
}

/** Side panel with the picture or 3D view, facts and actions of the selected item. */
export function createDetail(app, { onselect, onclose }) {
  const preview = createPreview(app);
  const info = h('div.detail-info');
  const el = h('aside.detail', { 'aria-label': 'Chi tiết vật phẩm' },
    iconButton('close', 'Đóng chi tiết', () => {
      el.classList.remove('open');
      onclose?.();
    }, 'detail-close on-image'),
    preview.el, info);
  return {
    el,
    show(item, { in3d = false, reveal = true } = {}) {
      preview.show(item, { in3d });
      const { style, material } = item.metadata;
      fill(info,
        h('div.detail-head', {}, h('h2', {}, item.name), rarityTag(item.rarity)),
        h('p.muted', {}, `${CATEGORY_NAMES[item.slot]} · ${style}`),
        h('p', {}, item.description),
        material && h('p.muted', {}, `Chất liệu: ${material}`),
        h('div.detail-actions', {}, actionsFor(app, item)),
        item.slot === 'bundle' && bundleContents(app, item, onselect));
      if (reveal) el.classList.add('open');
    },
    destroy: () => preview.destroy(),
  };
}
