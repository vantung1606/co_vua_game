import { CATALOG_ITEMS } from './catalog.js';

/** Slots a player can equip. Bundles are purchasable but never equipped. */
export const EQUIP_SLOTS = Object.freeze(['character', 'chess_set', 'board', 'arena', 'environment']);
export const VALID_SLOTS = new Set(EQUIP_SLOTS);
export const CURRENCIES = Object.freeze(['gold', 'gem']);

const envInt = (name, fallback) => {
  const n = Number(process.env[name]);
  return process.env[name] !== undefined && Number.isInteger(n) && n >= 0 ? n : fallback;
};

export const ECONOMY = Object.freeze({
  startingGold: envInt('STARTING_GOLD', 150),
  startingGems: envInt('STARTING_GEMS', 5),
  dailyGold: envInt('DAILY_GOLD', 40),
  dailyGems: envInt('DAILY_GEMS', 1),
});

export const MATCH_REWARDS = Object.freeze({ win: 30, draw: 15, loss: 10 });

export const DEFAULT_CATALOG_ITEMS = CATALOG_ITEMS;

export const STARTER_EQUIPMENT = Object.freeze(
  Object.fromEntries(CATALOG_ITEMS.filter((i) => i.metadata.starter).map((i) => [i.slot, i.item_id]))
);

export class EconomyError extends Error {
  constructor(code, message, status = 400, field = null) {
    super(message);
    this.code = code;
    this.status = status;
    this.field = field;
  }
}

export function isOwned(row, ownedSet) {
  return Boolean(row.is_default) || ownedSet.has(row.item_id);
}

/**
 * Price the server will really charge. A bundle costs the discounted sum of the
 * pieces the player does not own yet, so nobody pays twice for the same item.
 * @returns {{ price: number, fullPrice: number, currency: string, grants: string[] }}
 */
export function quotePurchase(row, catalogById, ownedSet) {
  if (row.slot !== 'bundle') {
    const price = Number(row.price_coins) || 0;
    return { price, fullPrice: price, currency: row.currency || 'gold', grants: [row.item_id] };
  }
  const parts = (row.metadata?.items || []).map((id) => catalogById.get(id)).filter(Boolean);
  const missing = parts.filter((p) => !isOwned(p, ownedSet));
  const sum = (list) => list.reduce((total, p) => total + Number(p.price_coins), 0);
  const rate = 1 - (Number(row.metadata?.discountPct) || 0) / 100;
  return {
    price: Math.round(sum(missing) * rate),
    fullPrice: sum(missing),
    currency: row.currency || 'gold',
    grants: missing.map((p) => p.item_id),
  };
}

export function formatCatalogItem(row, { ownedSet = new Set(), equipped = {}, catalogById = new Map() } = {}) {
  const quote = quotePurchase(row, catalogById, ownedSet);
  const isBundle = row.slot === 'bundle';
  return {
    id: row.item_id,
    slot: row.slot,
    category: row.slot,
    name: row.name,
    description: row.description,
    rarity: row.rarity,
    currency: quote.currency,
    price: quote.price,
    fullPrice: quote.fullPrice,
    priceCoins: quote.price,
    thumbnailUrl: row.thumbnail_url || null,
    isDefault: Boolean(row.is_default),
    isActive: Boolean(row.is_active),
    isFeatured: Boolean(row.is_featured),
    sortOrder: Number(row.sort_order) || 0,
    owned: isBundle ? quote.grants.length === 0 : isOwned(row, ownedSet),
    equipped: equipped[row.slot] === row.item_id,
    metadata: row.metadata || {},
  };
}

const RANKS = [
  { min: 0, name: 'Tân binh' },
  { min: 40, name: 'Đồng' },
  { min: 120, name: 'Bạc' },
  { min: 280, name: 'Vàng' },
  { min: 560, name: 'Bạch kim' },
  { min: 1000, name: 'Kim cương' },
  { min: 1800, name: 'Đại kiện tướng' },
];

/** Level and rank are derived from stored results, so they can never drift from match history. */
export function deriveProgress({ wins = 0, losses = 0, draws = 0 } = {}) {
  const total = wins + losses + draws;
  const xp = wins * 50 + draws * 25 + losses * 15;
  const level = Math.floor((1 + Math.sqrt(1 + xp / 12.5)) / 2);
  const xpAt = (lv) => 50 * lv * (lv - 1);
  const points = Math.max(0, wins * 20 + draws * 5 - losses * 8);
  const rankIndex = RANKS.reduce((best, r, i) => (points >= r.min ? i : best), 0);
  return {
    totalMatches: total,
    winRate: total > 0 ? Math.round((wins / total) * 1000) / 10 : 0,
    xp,
    level,
    levelXp: xp - xpAt(level),
    nextLevelXp: xpAt(level + 1) - xpAt(level),
    rankPoints: points,
    rank: RANKS[rankIndex].name,
    nextRank: RANKS[rankIndex + 1] ? { name: RANKS[rankIndex + 1].name, at: RANKS[rankIndex + 1].min } : null,
  };
}
