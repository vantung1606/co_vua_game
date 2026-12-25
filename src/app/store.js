import { CATALOG_BY_ID, SLOTS, STARTER_IDS } from '../game/wardrobe.js';
import { readStorage, writeStorage } from '../ui/storage.js';
import { api } from './api.js';

const GUEST_KEY = 'steppe_chess_guest_loadout';

/** Guests may equip whatever is free for everyone; the choice stays on this device. */
function loadGuestLoadout() {
  let saved = {};
  try {
    saved = JSON.parse(readStorage(GUEST_KEY) || '{}');
  } catch {
    // Damaged storage: start from the defaults.
  }
  return Object.fromEntries(SLOTS.map((slot) => {
    const row = CATALOG_BY_ID.get(saved?.[slot]);
    return [slot, row?.slot === slot && row.is_active && row.is_default ? row.item_id : STARTER_IDS[slot]];
  }));
}

/** The free items as product records, used when the server cannot be reached. */
function offlineItems(equipped) {
  return [...CATALOG_BY_ID.values()].filter((i) => i.is_active && i.is_default).map((i) => ({
    id: i.item_id, slot: i.slot, category: i.slot, name: i.name, description: i.description, rarity: i.rarity,
    currency: i.currency, price: 0, fullPrice: 0, thumbnailUrl: i.thumbnail_url, isDefault: true, isActive: true,
    isFeatured: i.is_featured, sortOrder: i.sort_order, owned: true, equipped: equipped[i.slot] === i.item_id, metadata: i.metadata,
  }));
}

/** Account, wallet, products and equipment. Every change the server confirms ends up here. */
export function createStore() {
  let state = { user: null, equipped: loadGuestLoadout(), items: null, daily: null, reachable: true };
  let loading = null;
  const listeners = new Set();
  const set = (patch) => {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn(state));
  };
  const markEquipped = (items, equipped) => items && items.map((i) => ({ ...i, equipped: equipped[i.slot] === i.id }));
  const setEquipped = (equipped) => set({ equipped, items: markEquipped(state.items, equipped) });

  const setUser = (user) => {
    loading = null;
    set({ user, items: null, daily: null, equipped: user ? user.equipped : loadGuestLoadout() });
  };
  const refreshWallet = async () => {
    if (!state.user) return;
    const { gold, gem, daily } = await api.wallet();
    set({ daily, user: { ...state.user, wallet: { gold, gem } } });
  };

  return {
    get state() { return state; },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setUser,
    setReachable: (reachable) => set({ reachable }),
    refreshWallet,
    /** Match rewards arrive on the server, so the profile is read again when it is looked at. */
    async refreshUser() {
      if (state.user) set({ user: await api.me() });
    },
    offlineItems: () => offlineItems(state.equipped),
    async loadItems({ fresh = false } = {}) {
      if (state.items && !fresh) return state.items;
      loading ??= api.products().finally(() => { loading = null; });
      const items = await loading;
      set({ items: markEquipped(items, state.equipped), reachable: true });
      return state.items;
    },
    async equip(item) {
      if (state.user) {
        setEquipped(await api.equip(item.id));
        return;
      }
      if (!item.isDefault) throw new Error('Đăng nhập để dùng vật phẩm này.');
      const equipped = { ...state.equipped, [item.slot]: item.id };
      writeStorage(GUEST_KEY, JSON.stringify(equipped));
      setEquipped(equipped);
    },
    async unequip(item) {
      if (state.user) setEquipped(await api.unequip(item.slot));
      else await this.equip({ id: STARTER_IDS[item.slot], slot: item.slot, isDefault: true });
    },
    async purchase(item, key) {
      const receipt = await api.purchase(item.id, key);
      await Promise.all([refreshWallet(), this.loadItems({ fresh: true })]);
      return receipt;
    },
    async claimDaily() {
      const { wallet, gold, gem } = await api.claimDaily();
      set({ user: { ...state.user, wallet: { gold: wallet.gold, gem: wallet.gem } }, daily: { ...state.daily, available: false } });
      return { gold, gem };
    },
  };
}
