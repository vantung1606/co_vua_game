import { h, fill } from '../dom.js';
import { createDetail, itemCard } from './items.js';
import { emptyState, errorState, skeletonGrid } from './ui.js';

/**
 * Grid of products with the detail panel beside it. Shared by the shop, the
 * inventory and the chess set collection, which differ only in what they pick.
 * @param {{ pick(items: object[]): object[], load?(): Promise<object[]>, empty(): Node, sections?(items: object[]): [string, object[]][] }} opts
 */
export function createBrowser(app, { pick, load = () => app.store.loadItems(), empty, sections = null }) {
  const list = h('div.browser-list', { 'aria-live': 'polite' }, skeletonGrid());
  let items = null;
  let selectedId = null;

  const card = (item) => itemCard(item, {
    selected: item.id === selectedId,
    onselect: (i) => select(i),
    onpreview: (i) => select(i, { in3d: true }),
  });

  const draw = () => {
    if (!items) return;
    const shown = pick(items);
    if (shown.length === 0) {
      fill(list, empty() || emptyState('Chưa có gì ở đây', 'Thử chọn mục khác.'));
      return;
    }
    const groups = sections ? sections(shown) : [[null, shown]];
    fill(list, groups.filter(([, rows]) => rows.length).map(([title, rows]) => h('section.group', {}, title && h('h2', {}, title), h('div.grid', {}, rows.map(card)))));
  };

  const markSelected = () => list.querySelectorAll('.card[data-item]').forEach((el) => {
    const on = el.dataset.item === selectedId;
    el.classList.toggle('selected', on);
    el.querySelector('.card-hit').setAttribute('aria-pressed', String(on));
  });

  function select(item, opts = {}) {
    selectedId = item.id;
    detail.show(items.find((i) => i.id === item.id) || item, opts);
    markSelected();
  }

  const detail = createDetail(app, { onselect: (i) => select(i) });

  async function reload() {
    fill(list, skeletonGrid());
    try {
      items = await load();
    } catch (err) {
      fill(list, errorState(err, () => void reload()));
      return;
    }
    refresh();
  }

  /** Redraws after a filter change; keeps the selection when it is still listed. */
  function refresh() {
    draw();
    const shown = items ? pick(items) : [];
    const current = shown.find((i) => i.id === selectedId) || shown.find((i) => i.equipped) || shown[0];
    // On narrow screens the panel covers the list, so it only opens on request.
    if (current) select(current, { reveal: false });
  }

  const stop = app.store.subscribe((state) => {
    if (!items || !state.items) return;
    items = state.items;
    draw();
    const current = items.find((i) => i.id === selectedId);
    if (current) detail.show(current, { reveal: false });
  });

  void reload();
  return {
    el: h('div.browser', {}, list, detail.el),
    refresh,
    destroy() {
      stop();
      detail.destroy();
    },
  };
}
