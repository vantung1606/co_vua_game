import { h, fill } from '../dom.js';
import { icon } from '../icons.js';
import { createBrowser } from '../parts/browser.js';
import { fullPage, toolLink } from '../parts/shell.js';
import { CATEGORY_NAMES, CURRENCY_NAMES, button, emptyState, errorState, formatNumber, loadingState } from '../parts/ui.js';

const TABS = [['featured', 'Nổi bật'], ['character', CATEGORY_NAMES.character], ['chess_set', CATEGORY_NAMES.chess_set], ['board', CATEGORY_NAMES.board], ['arena', CATEGORY_NAMES.arena], ['environment', CATEGORY_NAMES.environment], ['bundle', CATEGORY_NAMES.bundle]];

/** Category links shared by the shop and the inventory. */
export const categoryNav = (label, tabs, base, active) => h('nav.side-nav', { 'aria-label': label },
  tabs.map(([key, name]) => h('a', { href: `${base}/${key}`, 'data-link': true, 'aria-current': key === active && 'page' }, icon(key === 'all' ? 'collection' : key), h('span', {}, name))));

const featuredSections = (items) => [
  ['Nổi bật tuần này', items.filter((i) => i.isFeatured && i.slot !== 'bundle')],
  ['Gói tiết kiệm', items.filter((i) => i.slot === 'bundle')],
];

export function shopPage(app, { params }) {
  const tab = TABS.some(([key]) => key === params.category) ? params.category : 'featured';
  const pick = tab === 'featured' ? (items) => items.filter((i) => i.isFeatured || i.slot === 'bundle') : (items) => items.filter((i) => i.slot === tab);
  const browser = createBrowser(app, {
    pick,
    sections: tab === 'featured' ? featuredSections : null,
    empty: () => emptyState('Quầy này đang trống', 'Hàng mới sẽ được bày ở đây.'),
  });
  const page = fullPage(app, { title: 'Cửa hàng', tools: [toolLink('/shop/transactions', 'Giao dịch', 'history'), toolLink('/inventory', 'Kho đồ', 'inventory')] },
    h('div.with-nav', {}, categoryNav('Danh mục cửa hàng', TABS, '/shop', tab), browser.el));
  return { el: page.el, title: `Cửa hàng: ${TABS.find(([k]) => k === tab)[1]}`, destroy: () => { page.destroy(); browser.destroy(); } };
}

const TYPES = { purchase: 'Mua vật phẩm', match: 'Thưởng ván đấu', daily_reward: 'Quà mỗi ngày', starter_grant: 'Quà khởi đầu', refund: 'Hoàn tiền' };
const DATE = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

const STATUS = { completed: 'Hoàn tất', reversed: 'Đã hoàn lại', pending: 'Đang xử lý' };
const typeName = (type) => TYPES[type] || (type.startsWith('match') ? TYPES.match : type);

function transactionRow(app, tx) {
  const product = app.store.state.items?.find((i) => i.id === tx.ref_id);
  const amount = Number(tx.amount);
  return h('tr', {},
    h('td', { 'data-label': 'Mã' }, h('code', {}, `#${tx.id}`)),
    h('td', { 'data-label': 'Nội dung' }, h('b', {}, product?.name || typeName(tx.tx_type)), product && h('small', {}, typeName(tx.tx_type))),
    h('td', { 'data-label': 'Loại' }, product ? CATEGORY_NAMES[product.slot] : 'Phần thưởng'),
    h('td.num', { 'data-label': 'Số tiền', class: amount < 0 ? 'out' : 'in' }, `${amount > 0 ? '+' : ''}${formatNumber(amount)} ${CURRENCY_NAMES[tx.currency]}`),
    h('td', { 'data-label': 'Trạng thái' }, h('span.tag.on', {}, STATUS[tx.status] || tx.status)),
    h('td', { 'data-label': 'Thời gian' }, DATE.format(new Date(tx.created_at))));
}

export function transactionsPage(app) {
  const filter = { page: 1, limit: 12, currency: '', type: '' };
  const body = h('div.table-wrap');
  let ticket = 0;

  const select = (key, label, options) => h('label.field.inline', {}, h('span', {}, label), h('select', {
    onchange: (e) => {
      filter[key] = e.target.value;
      filter.page = 1;
      void load();
    },
  }, h('option', { value: '' }, 'Tất cả'), Object.entries(options).map(([value, name]) => h('option', { value }, name))));

  const turn = (step) => {
    filter.page += step;
    void load();
  };

  async function load() {
    const mine = ++ticket;
    fill(body, loadingState('Đang tải giao dịch...'));
    try {
      const query = Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== ''));
      const [{ rows, meta }] = await Promise.all([app.api.transactions(query), app.store.loadItems()]);
      if (mine !== ticket) return;
      if (rows.length === 0) {
        fill(body, emptyState('Chưa có giao dịch nào', 'Giao dịch mua hàng và phần thưởng sẽ hiện ở đây.'));
        return;
      }
      const head = ['Mã', 'Nội dung', 'Loại', 'Số tiền', 'Trạng thái', 'Thời gian'];
      fill(body,
        h('table.ledger', {}, h('thead', {}, h('tr', {}, head.map((t) => h('th', { scope: 'col', class: t === 'Số tiền' && 'num' }, t)))), h('tbody', {}, rows.map((tx) => transactionRow(app, tx)))),
        h('div.pager', {},
          button('Trước', { icon: 'back', variant: 'small', disabled: meta.page <= 1, onclick: () => turn(-1) }),
          h('span', {}, `Trang ${meta.page} / ${meta.pages} · ${formatNumber(meta.total)} giao dịch`),
          button('Sau', { variant: 'small', disabled: meta.page >= meta.pages, onclick: () => turn(1) })));
    } catch (err) {
      if (mine === ticket) fill(body, errorState(err, () => void load()));
    }
  }

  void load();
  const page = fullPage(app, { title: 'Lịch sử giao dịch', trail: [['Cửa hàng', '/shop']] },
    h('div.narrow', {}, h('div.toolbar', {}, select('type', 'Loại giao dịch', TYPES), select('currency', 'Tiền tệ', { gold: 'Vàng', gem: 'Ngọc' })), body));
  return { ...page, title: 'Lịch sử giao dịch' };
}
