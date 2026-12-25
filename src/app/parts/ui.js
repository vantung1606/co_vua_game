import { h } from '../dom.js';
import { icon } from '../icons.js';

export const CATEGORY_NAMES = { character: 'Nhân vật', chess_set: 'Bộ quân cờ', board: 'Bàn cờ', arena: 'Sân đấu', environment: 'Cảnh quan', bundle: 'Gói' };
export const RARITY_NAMES = { common: 'Phổ thông', rare: 'Hiếm', epic: 'Sử thi', legendary: 'Huyền thoại' };
export const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'];
export const CURRENCY_NAMES = { gold: 'vàng', gem: 'ngọc' };

const NUMBER = new Intl.NumberFormat('vi-VN');
export const formatNumber = (n) => NUMBER.format(Number(n) || 0);

/** @param {'gold'|'gem'} currency */
export const money = (currency, amount) => h(`span.money.${currency}`, { 'aria-label': `${formatNumber(amount)} ${CURRENCY_NAMES[currency]}` }, icon(currency), h('b', {}, formatNumber(amount)));

export const rarityTag = (rarity) => h(`span.rarity.${rarity}`, {}, RARITY_NAMES[rarity] || rarity);

/** @param {{ variant?: string, icon?: string, onclick?: Function, type?: string, title?: string }} opts */
export function button(label, { variant = '', icon: name, ...props } = {}) {
  return h('button.btn', { type: 'button', class: variant, ...props }, name && icon(name), label && h('span', {}, label));
}

export const iconButton = (name, label, onclick, variant = '') => h('button.icon-btn', { type: 'button', class: variant, 'aria-label': label, title: label, onclick }, icon(name));

/** Runs an async action from a button: shows it is busy and ignores repeated clicks. */
export async function whileBusy(btn, action) {
  if (btn.getAttribute('aria-busy') === 'true') return undefined;
  btn.setAttribute('aria-busy', 'true');
  btn.disabled = true;
  try {
    return await action();
  } finally {
    btn.removeAttribute('aria-busy');
    btn.disabled = false;
  }
}

export const loadingState = (label = 'Đang tải...') => h('div.state', { role: 'status' }, h('div.spinner'), h('p', {}, label));

export const emptyState = (title, text, action = null) => h('div.state', {}, icon('search', 'big'), h('h3', {}, title), h('p', {}, text), action);

export const errorState = (error, retry) => h('div.state', { role: 'alert' },
  icon('warning', 'big'), h('h3', {}, 'Chưa tải được'), h('p', {}, error?.message || 'Có lỗi xảy ra.'), retry && button('Thử lại', { icon: 'reset', onclick: retry }));

export const skeletonGrid = (count = 8) => h('div.grid', { 'aria-hidden': true }, Array.from({ length: count }, () => h('div.card.skeleton', {}, h('div.thumb'), h('div.line'), h('div.line.short'))));

/**
 * Modal dialog with focus kept inside by the browser.
 * @returns {Promise<string>} the `value` of the button that closed it, or '' when dismissed
 */
export function dialog({ title, body, actions, className = '' }) {
  return new Promise((resolve) => {
    const el = h('dialog.dialog', { class: className, 'aria-label': title },
      h('form', { method: 'dialog' },
        h('header', {}, h('h2', {}, title), h('button.icon-btn', { value: '', 'aria-label': 'Đóng', formnovalidate: true }, icon('close'))),
        h('div.dialog-body', {}, body),
        actions?.length ? h('footer', {}, actions.map(({ label, value, variant = '', disabled }) => h('button.btn', { value, class: variant, disabled }, h('span', {}, label)))) : null));
    el.addEventListener('click', (e) => e.target === el && el.close(''));
    el.addEventListener('close', () => {
      el.remove();
      resolve(el.returnValue);
    });
    document.body.append(el);
    el.showModal();
  });
}
