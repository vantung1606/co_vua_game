import { h, fill } from '../dom.js';
import { icon } from '../icons.js';
import { createBrowser } from '../parts/browser.js';
import { fullPage, toolLink } from '../parts/shell.js';
import { CATEGORY_NAMES, RARITY_NAMES, RARITY_ORDER, button, emptyState } from '../parts/ui.js';
import { categoryNav } from './shop.js';

const SLOT_TABS = ['character', 'chess_set', 'board', 'arena', 'environment'];
const TABS = [['all', 'Tất cả'], ...SLOT_TABS.map((s) => [s, CATEGORY_NAMES[s]])];
const SHOW = { owned: (i) => i.owned, equipped: (i) => i.equipped, all: () => true };
const byRarity = (a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity);
const SORTS = {
  default: ['Theo danh mục', (a, b) => SLOT_TABS.indexOf(a.slot) - SLOT_TABS.indexOf(b.slot) || a.sortOrder - b.sortOrder],
  rarity: ['Hiếm nhất trước', byRarity],
  name: ['Tên A đến Z', (a, b) => a.name.localeCompare(b.name, 'vi')],
};
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();

export function inventoryPage(app, { params }) {
  const tab = TABS.some(([key]) => key === params.category) ? params.category : 'all';
  const filter = { show: 'owned', rarity: '', sort: 'default', query: '' };
  const pick = (items) => items
    .filter((i) => i.slot !== 'bundle' && (tab === 'all' || i.slot === tab))
    .filter(SHOW[filter.show])
    .filter((i) => !filter.rarity || i.rarity === filter.rarity)
    .filter((i) => fold(`${i.name} ${i.metadata.style}`).includes(fold(filter.query.trim())))
    .sort(SORTS[filter.sort][1]);

  // Guests, and players without a connection, still have the free items on this device.
  const load = () => app.store.loadItems().catch((err) => {
    if (app.store.state.user) throw err;
    return app.store.offlineItems();
  });
  const browser = createBrowser(app, {
    pick, load,
    empty: () => emptyState('Không có vật phẩm phù hợp', filter.query || filter.rarity ? 'Thử bỏ bớt bộ lọc.' : 'Ghé cửa hàng để thêm món mới.', h('a.btn', { href: `/shop/${tab === 'all' ? 'featured' : tab}`, 'data-link': true }, 'Mở cửa hàng')),
  });
  const change = (key, value) => {
    filter[key] = value;
    browser.refresh();
  };
  const showButtons = Object.entries({ owned: 'Đã sở hữu', equipped: 'Đang dùng', all: 'Tất cả' }).map(([key, label]) => button(label, {
    'aria-pressed': String(key === filter.show),
    onclick: (e) => {
      showButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      change('show', key);
    },
  }));
  const options = (entries) => entries.map(([value, name]) => h('option', { value }, name));
  const toolbar = h('div.toolbar', {},
    h('div.segments', { role: 'group', 'aria-label': 'Hiển thị' }, showButtons),
    h('label.field.inline.search', {}, icon('search'), h('input', { type: 'search', placeholder: 'Tìm theo tên', 'aria-label': 'Tìm vật phẩm', oninput: (e) => change('query', e.target.value) })),
    h('label.field.inline', {}, h('span', {}, 'Độ hiếm'), h('select', { onchange: (e) => change('rarity', e.target.value) }, h('option', { value: '' }, 'Tất cả'), options(Object.entries(RARITY_NAMES)))),
    h('label.field.inline', {}, h('span', {}, 'Sắp xếp'), h('select', { onchange: (e) => change('sort', e.target.value) }, options(Object.entries(SORTS).map(([k, [name]]) => [k, name])))));

  const guestNote = !app.store.state.user && h('p.banner', {}, 'Bạn đang chơi với tư cách khách: lựa chọn chỉ lưu trên thiết bị này. ', h('a', { href: '/login?next=/inventory', 'data-link': true }, 'Đăng nhập để đồng bộ'));
  const page = fullPage(app, { title: 'Kho đồ', tools: [toolLink('/shop', 'Cửa hàng', 'shop'), toolLink('/collection', 'Bộ sưu tập', 'collection')] },
    h('div.with-nav', {}, categoryNav('Loại vật phẩm', TABS, '/inventory', tab), h('div.stack', {}, guestNote, toolbar, browser.el)));
  return { el: page.el, title: 'Kho đồ', destroy: () => { page.destroy(); browser.destroy(); } };
}

/** All ten sets, free for everyone. */
export function chessSetsPage(app) {
  const load = () => app.store.loadItems().catch((err) => {
    if (app.store.state.user) throw err;
    return app.store.offlineItems();
  });
  const browser = createBrowser(app, { pick: (items) => items.filter((i) => i.slot === 'chess_set'), load, empty: () => null });
  const page = fullPage(app, { title: 'Mười bộ quân cờ', trail: [['Bộ sưu tập', '/collection']], tools: [toolLink('/inventory/chess_set', 'Kho đồ', 'inventory')] },
    h('div.stack', {}, h('p.intro', {}, 'Cả mười bộ đều mở sẵn cho mọi người. Chọn một bộ để xem đủ 32 quân của hai phe trên bàn cờ.'), browser.el));
  return { el: page.el, title: 'Bộ quân cờ', destroy: () => { page.destroy(); browser.destroy(); } };
}

/** How much of each category the player has. */
export function collectionPage(app) {
  const body = h('div.albums');
  const draw = (items) => fill(body, SLOT_TABS.map((slot) => {
    const all = items.filter((i) => i.slot === slot);
    const owned = all.filter((i) => i.owned);
    const cover = all.find((i) => i.equipped) || all[0];
    return h('a.album', { href: slot === 'chess_set' ? '/collection/chess-sets' : `/inventory/${slot}`, 'data-link': true, class: slot === 'chess_set' && 'wide' },
      h('img', { src: cover.thumbnailUrl, alt: '', width: 640, height: 480 }),
      h('div', {}, h('h2', {}, CATEGORY_NAMES[slot]), h('p', {}, `Đang dùng: ${cover.name}`),
        h('div.meter', { role: 'img', 'aria-label': `Đã có ${owned.length} trên ${all.length}` }, h('i', { style: { transform: `scaleX(${owned.length / all.length})` } })), h('small', {}, `${owned.length} / ${all.length}`)));
  }));
  app.store.loadItems().then(draw).catch(() => draw(app.store.offlineItems()));
  const page = fullPage(app, { title: 'Bộ sưu tập', tools: [toolLink('/shop', 'Cửa hàng', 'shop')] }, body);
  return { ...page, title: 'Bộ sưu tập' };
}
