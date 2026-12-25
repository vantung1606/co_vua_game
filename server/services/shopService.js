import { CATEGORIES } from '../modules/catalog.js';
import {
  CURRENCIES, ECONOMY, EconomyError, EQUIP_SLOTS, STARTER_EQUIPMENT, VALID_SLOTS,
  formatCatalogItem, isOwned, quotePurchase,
} from '../modules/economy.js';
import { postLedgerEntry } from './ledger.js';

const notFound = () => new EconomyError('RESOURCE_NOT_FOUND', 'Không tìm thấy vật phẩm.', 404);

export class ShopService {
  constructor(repo) {
    this.repo = repo;
  }

  async equippedFor(session, userId) {
    const saved = userId ? await session.getEquipped(userId) : {};
    return Object.fromEntries(EQUIP_SLOTS.map((slot) => [slot, saved[slot] || STARTER_EQUIPMENT[slot]]));
  }

  async listProducts(userId = null, { category = null } = {}) {
    if (category && !CATEGORIES.some((c) => c.id === category)) {
      throw new EconomyError('VALIDATION_ERROR', 'Danh mục không hợp lệ.', 400);
    }
    return this.repo.read(async (s) => {
      const rows = await s.listCatalog();
      const catalogById = new Map(rows.map((r) => [r.item_id, r]));
      const ownedSet = new Set(userId ? await s.listOwnedIds(userId) : []);
      const equipped = await this.equippedFor(s, userId);
      return rows
        .filter((r) => (r.is_active || ownedSet.has(r.item_id)) && (r.slot === 'bundle' || VALID_SLOTS.has(r.slot)))
        .filter((r) => !category || r.slot === category)
        .map((r) => formatCatalogItem(r, { ownedSet, equipped, catalogById }));
    });
  }

  async getProduct(userId, itemId) {
    const found = (await this.listProducts(userId)).find((p) => p.id === itemId);
    if (!found) throw notFound();
    return found;
  }

  async listCategories() {
    const products = await this.listProducts();
    return CATEGORIES.map((c) => ({ ...c, count: products.filter((p) => p.category === c.id).length }));
  }

  async getInventory(userId, category = null) {
    const products = await this.listProducts(userId, { category });
    const equipped = await this.repo.read((s) => this.equippedFor(s, userId));
    return { owned: products.filter((p) => p.owned && p.category !== 'bundle'), equipped };
  }

  async purchase({ userId, itemId, idempotencyKey }) {
    const cleanId = String(itemId ?? '').trim();
    const key = String(idempotencyKey ?? '').trim();
    if (!cleanId) throw new EconomyError('VALIDATION_ERROR', 'Thiếu mã vật phẩm.', 400);
    if (key.length < 8 || key.length > 128) {
      throw new EconomyError('VALIDATION_ERROR', 'Thiếu idempotencyKey hợp lệ (8–128 ký tự).', 400);
    }
    return this.repo.tx(async (s) => {
      // Locking first makes the ownership check below race-free for this player.
      await s.lockWallet(userId);
      const previous = await s.findTransaction(userId, key);
      if (previous) return this.replayPurchase(previous, cleanId);

      const rows = await s.listCatalog();
      const catalogById = new Map(rows.map((r) => [r.item_id, r]));
      const row = catalogById.get(cleanId);
      if (!row) throw notFound();
      if (!row.is_active) throw new EconomyError('ITEM_UNAVAILABLE', 'Vật phẩm không còn mở bán.', 400);

      const ownedSet = new Set(await s.listOwnedIds(userId));
      const quote = quotePurchase(row, catalogById, ownedSet);
      if (quote.grants.length === 0 || (row.slot !== 'bundle' && isOwned(row, ownedSet))) {
        throw new EconomyError('ITEM_ALREADY_OWNED', 'Bạn đã sở hữu vật phẩm này.', 409);
      }
      const { tx } = await postLedgerEntry(s, {
        userId, currency: quote.currency, amount: -quote.price, txType: 'purchase', refId: cleanId, idempotencyKey: key,
      });
      for (const id of quote.grants) {
        await s.addInventory(userId, id, row.slot === 'bundle' ? 'bundle' : 'purchase');
      }
      const wallet = await s.getWallet(userId);
      return { duplicate: false, itemId: cleanId, granted: quote.grants, balance: wallet.gold, wallet, transaction: tx };
    });
  }

  replayPurchase(previous, itemId) {
    if (previous.tx_type !== 'purchase' || previous.ref_id !== itemId) {
      throw new EconomyError('IDEMPOTENCY_KEY_REUSED', 'Mã giao dịch này đã dùng cho thao tác khác.', 409);
    }
    return { duplicate: true, itemId, granted: [], balance: Number(previous.balance_after), transaction: previous };
  }

  async equip({ userId, itemId }) {
    const cleanId = String(itemId ?? '').trim();
    if (!cleanId) throw new EconomyError('VALIDATION_ERROR', 'Thiếu mã vật phẩm.', 400);
    return this.repo.tx(async (s) => {
      const row = await s.getCatalogItem(cleanId);
      if (!row) throw notFound();
      if (!VALID_SLOTS.has(row.slot)) throw new EconomyError('VALIDATION_ERROR', 'Vật phẩm này không trang bị được.', 400);
      if (!isOwned(row, new Set(await s.listOwnedIds(userId)))) {
        throw new EconomyError('ITEM_NOT_OWNED', 'Bạn chưa sở hữu vật phẩm này.', 403);
      }
      await s.setEquipped(userId, row.slot, cleanId);
      return this.equippedFor(s, userId);
    });
  }

  /** Every slot always holds something, so unequipping returns to the starter item. */
  async unequip({ userId, slot }) {
    if (!VALID_SLOTS.has(slot)) throw new EconomyError('VALIDATION_ERROR', 'Loại vật phẩm không hợp lệ.', 400);
    return this.equip({ userId, itemId: STARTER_EQUIPMENT[slot] });
  }

  async getWallet(userId, now = new Date()) {
    return this.repo.read(async (s) => {
      const wallet = await s.getWallet(userId);
      const claimed = await s.findTransaction(userId, dailyKey(now, 'gold'));
      return {
        ...wallet,
        balance: wallet.gold,
        daily: { available: !claimed, gold: ECONOMY.dailyGold, gem: ECONOMY.dailyGems },
      };
    });
  }

  async claimDaily(userId, now = new Date()) {
    return this.repo.tx(async (s) => {
      const entry = (currency, amount) => postLedgerEntry(s, {
        userId, currency, amount, txType: 'daily_reward', idempotencyKey: dailyKey(now, currency),
      });
      const gold = await entry('gold', ECONOMY.dailyGold);
      if (gold.duplicate) throw new EconomyError('ALREADY_CLAIMED', 'Hôm nay bạn đã nhận quà rồi.', 409);
      if (ECONOMY.dailyGems > 0) await entry('gem', ECONOMY.dailyGems);
      return { wallet: await s.getWallet(userId), gold: ECONOMY.dailyGold, gem: ECONOMY.dailyGems };
    });
  }

  async listTransactions(userId, { page = 1, limit = 20, currency = null, type = null } = {}) {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit)) || 20));
    const safePage = Math.max(1, Math.min(10_000, Math.floor(Number(page)) || 1));
    const filter = {
      currency: CURRENCIES.includes(currency) ? currency : null,
      type: ['purchase', 'match', 'daily_reward', 'starter_grant', 'refund'].includes(type) ? type : null,
    };
    const { rows, total } = await this.repo.read((s) =>
      s.listTransactions(userId, { ...filter, limit: safeLimit, offset: (safePage - 1) * safeLimit }));
    return {
      transactions: rows,
      meta: { total, page: safePage, limit: safeLimit, pages: Math.max(1, Math.ceil(total / safeLimit)) },
    };
  }
}

function dailyKey(now, currency) {
  return `daily:${now.toISOString().slice(0, 10)}:${currency}`;
}
