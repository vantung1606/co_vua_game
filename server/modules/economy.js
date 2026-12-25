export const VALID_SLOTS = new Set(['board', 'army_white', 'army_black', 'effect']);

export const MATCH_REWARDS = {
  win: 30,
  draw: 15,
  loss: 10,
};

export const DEFAULT_CATALOG_ITEMS = [
  {
    item_id: 'army_anh_hung',
    slot: 'army_white',
    name: 'Liên Minh Anh Hùng (KayKit CC0)',
    description: 'Bộ quân mặc định phe Trắng với Hiệp Sĩ, Pháp Sư, Sát Thủ, Chiến Binh và Kỵ Sĩ.',
    rarity: 'common',
    price_coins: 0,
    is_default: true,
    is_active: true,
    metadata: { factionKey: 'kaykit-heroes', license: 'CC0' },
  },
  {
    item_id: 'army_quan_xuong',
    slot: 'army_black',
    name: 'Quân Đoàn Xương (KayKit CC0)',
    description: 'Bộ quân mặc định phe Đen gồm Skeleton Warrior, Mage, Rogue và Minion.',
    rarity: 'common',
    price_coins: 0,
    is_default: true,
    is_active: true,
    metadata: { factionKey: 'kaykit-skeletons', license: 'CC0' },
  },
  {
    item_id: 'board_steppe_royal',
    slot: 'board',
    name: 'Thảo Nguyên Hoàng Gia',
    description: 'Bàn cờ gỗ bạch dương – óc chó giữa đồng cỏ xanh, lâu đài và ánh nắng chiều.',
    rarity: 'common',
    price_coins: 0,
    is_default: true,
    is_active: true,
    metadata: { themeKey: 'steppe-royal' },
  },
  {
    item_id: 'board_obsidian_dunes',
    slot: 'board',
    name: 'Hoàng Sa Đêm Trăng',
    description: 'Bàn cờ đá hắc diệu – cát vàng dưới bầu trời trăng sao và đuốc lửa hổ phách.',
    rarity: 'rare',
    price_coins: 120,
    is_default: false,
    is_active: true,
    metadata: { themeKey: 'obsidian-dunes' },
  },
  {
    item_id: 'effect_default_slash',
    slot: 'effect',
    name: 'Kiếm Khí Cơ Bản',
    description: 'Hiệu ứng giao chiến kiếm khí mặc định theo bảng màu.',
    rarity: 'common',
    price_coins: 0,
    is_default: true,
    is_active: true,
    metadata: { effectKey: 'default' },
  },
  {
    item_id: 'effect_royal_glow',
    slot: 'effect',
    name: 'Thánh Quang Hoàng Kim',
    description: 'Tăng cường sắc thái ánh vàng/lam cho hiệu ứng chiến đấu (chỉ trang trí).',
    rarity: 'rare',
    price_coins: 80,
    is_default: false,
    is_active: true,
    metadata: { effectKey: 'royal-glow' },
  },
  {
    item_id: 'army_elven_kingdom',
    slot: 'army_white',
    name: 'Vương Quốc Tiên Tộc (Sắp ra mắt)',
    description: 'Ô dự trữ phe thứ 3 — chờ asset 3D CC0/bản quyền chính thức, chưa mở bán.',
    rarity: 'epic',
    price_coins: 240,
    is_default: false,
    is_active: false,
    metadata: { status: 'pending_assets' },
  },
];

export function formatCatalogItem(row, ownedSet = new Set(), equippedMap = {}) {
  return {
    id: row.item_id,
    slot: row.slot,
    name: row.name,
    description: row.description,
    rarity: row.rarity,
    priceCoins: Number(row.price_coins) || 0,
    isDefault: Boolean(row.is_default),
    isActive: Boolean(row.is_active),
    owned: Boolean(row.is_default) || ownedSet.has(row.item_id),
    equipped: equippedMap[row.slot] === row.item_id,
    metadata: row.metadata || {},
  };
}

export class EconomyError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
