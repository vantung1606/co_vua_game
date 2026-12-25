import { escapeHtml } from '../core/formatters.js';

const SLOT_LABELS = {
  army_white: 'Phe Trắng',
  army_black: 'Phe Đen',
  board: 'Bàn cờ',
  effect: 'Hiệu ứng',
};

const RARITY_LABELS = {
  common: 'Cơ bản',
  rare: 'Hiếm',
  epic: 'Sử thi',
};

export function renderShopCatalogHtml(items, loggedIn) {
  if (!Array.isArray(items) || items.length === 0) {
    return '<div class="setting-hint">Chưa có vật phẩm trong cửa hàng.</div>';
  }
  return items
    .map((item) => {
      const slotLabel = SLOT_LABELS[item.slot] || item.slot;
      const rarityLabel = RARITY_LABELS[item.rarity] || item.rarity;
      let actionHtml = '';
      if (!item.isActive) {
        actionHtml = '<span class="mini-pill" style="opacity:0.6">Chờ asset</span>';
      } else if (item.equipped) {
        actionHtml = '<span class="mini-pill" style="border-color:var(--gold);color:var(--gold)">Đang dùng</span>';
      } else if (item.owned) {
        actionHtml = `<button class="mini-pill" data-equip-item="${escapeHtml(item.id)}">Trang bị</button>`;
      } else if (loggedIn) {
        actionHtml = `<button class="mini-pill" data-buy-item="${escapeHtml(item.id)}">Mua · ${Number(item.priceCoins)} xu</button>`;
      } else {
        actionHtml = `<span class="mini-pill">${Number(item.priceCoins)} xu</span>`;
      }
      return `
      <div class="online-row">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <small>${escapeHtml(slotLabel)} · ${escapeHtml(rarityLabel)} — ${escapeHtml(item.description)}</small>
        </div>
        ${actionHtml}
      </div>`;
    })
    .join('');
}

export function renderInventoryHtml(owned, equipped = {}) {
  if (!Array.isArray(owned) || owned.length === 0) {
    return '<div class="setting-hint">Đăng nhập để xem và trang bị vật phẩm đã sở hữu.</div>';
  }
  return owned
    .map((item) => {
      const isEquipped = equipped[item.slot] === item.id;
      const slotLabel = SLOT_LABELS[item.slot] || item.slot;
      return `
      <div class="online-row">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <small>${escapeHtml(slotLabel)}</small>
        </div>
        ${isEquipped
          ? '<span class="mini-pill" style="border-color:var(--gold);color:var(--gold)">Đang dùng</span>'
          : `<button class="mini-pill" data-equip-item="${escapeHtml(item.id)}">Trang bị</button>`}
      </div>`;
    })
    .join('');
}
