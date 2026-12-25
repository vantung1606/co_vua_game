import { CATALOG_ITEMS } from '../modules/catalog.js';

/** Store branches owned by accounts; these are what a failed transaction restores. */
const ACCOUNT_KEYS = [
  'players', 'users', 'sessions', 'resetTokens', 'wallets', 'walletTransactions',
  'inventory', 'equipped', 'nextUserId', 'nextTxId',
];
const now = () => new Date().toISOString();
// Public ids are strings while stored ids are numbers.
const sameId = (a, b) => String(a) === String(b);
const catalogById = new Map(CATALOG_ITEMS.map((i) => [i.item_id, i]));

export function upgradeAccountStore(store) {
  const defaults = {
    users: {}, sessions: {}, resetTokens: {}, wallets: {}, walletTransactions: [],
    inventory: {}, equipped: {}, nextUserId: 1, nextTxId: 1,
  };
  for (const [key, value] of Object.entries(defaults)) store[key] ??= value;
  return store;
}

/** Same interface as PgAccountSession over the development JSON store. */
export class JsonAccountSession {
  constructor(store) {
    this.store = store;
  }

  withStats(user) {
    if (!user) return null;
    const p = this.store.players[user.player_id];
    return { ...user, wins: p?.wins || 0, losses: p?.losses || 0, draws: p?.draws || 0 };
  }

  users() {
    return Object.values(this.store.users);
  }

  findUserById(id) {
    return this.withStats(this.store.users[id]);
  }

  findUserByLogin(login) {
    return this.withStats(this.users().find((u) => u.username === login || u.email === login));
  }

  findUserIdByPlayer(playerId) {
    return this.users().find((u) => u.player_id === playerId)?.id ?? null;
  }

  usernameExists(username) {
    return this.users().some((u) => u.username === username);
  }

  emailExists(email) {
    return this.users().some((u) => u.email === email);
  }

  insertUser({ username, email, passwordHash, displayName, playerId }) {
    const existing = this.store.players[playerId];
    this.store.players[playerId] = {
      wins: 0, losses: 0, draws: 0, created_at: now(), ...existing,
      player_id: playerId, display_name: displayName, last_seen_at: now(),
    };
    const id = this.store.nextUserId++;
    this.store.users[id] = {
      id, username, email, password_hash: passwordHash, display_name: displayName,
      player_id: playerId, status: 'active', terms_accepted_at: now(), created_at: now(),
    };
    return id;
  }

  updateUser(user, { displayName, email }) {
    const saved = this.store.users[user.id];
    this.store.users[user.id] = {
      ...saved,
      ...(displayName !== undefined && { display_name: displayName }),
      ...(email !== undefined && { email }),
    };
    const player = this.store.players[user.player_id];
    if (displayName !== undefined && player) {
      this.store.players[user.player_id] = { ...player, display_name: displayName };
    }
  }

  setPassword(userId, passwordHash) {
    this.store.users[userId] = { ...this.store.users[userId], password_hash: passwordHash };
  }

  insertSession({ tokenHash, userId, remember, expiresAt }) {
    this.store.sessions[tokenHash] = {
      token_hash: tokenHash, user_id: userId, remember, expires_at: expiresAt.toISOString(), revoked_at: null,
    };
  }

  findSession(tokenHash) {
    return this.store.sessions[tokenHash] || null;
  }

  revokeSession(tokenHash) {
    const found = this.store.sessions[tokenHash];
    if (found && !found.revoked_at) this.store.sessions[tokenHash] = { ...found, revoked_at: now() };
  }

  revokeAllSessions(userId) {
    for (const [hash, s] of Object.entries(this.store.sessions)) {
      if (sameId(s.user_id, userId)) this.revokeSession(hash);
    }
  }

  replaceResetToken({ userId, tokenHash, expiresAt }) {
    const others = Object.entries(this.store.resetTokens).filter(([, t]) => !sameId(t.user_id, userId));
    this.store.resetTokens = {
      ...Object.fromEntries(others),
      [tokenHash]: { user_id: userId, expires_at: expiresAt.toISOString() },
    };
  }

  consumeResetToken(tokenHash) {
    const { [tokenHash]: found, ...rest } = this.store.resetTokens;
    if (!found || new Date(found.expires_at).getTime() <= Date.now()) return null;
    this.store.resetTokens = rest;
    return found.user_id;
  }

  createWallet(userId) {
    this.store.wallets[userId] = { user_id: userId, balance: 0, gem_balance: 0, updated_at: now() };
  }

  getWallet(userId) {
    const w = this.store.wallets[userId];
    return { gold: Number(w?.balance ?? 0), gem: Number(w?.gem_balance ?? 0) };
  }

  lockWallet(userId) {
    return this.getWallet(userId);
  }

  setBalance(userId, currency, value) {
    const field = currency === 'gem' ? 'gem_balance' : 'balance';
    this.store.wallets[userId] = { ...this.store.wallets[userId], [field]: value, updated_at: now() };
  }

  findTransaction(userId, key) {
    return this.store.walletTransactions.find((t) => sameId(t.user_id, userId) && t.idempotency_key === key) || null;
  }

  insertTransaction({ userId, currency, amount, balanceAfter, txType, refId, idempotencyKey }) {
    const tx = {
      id: this.store.nextTxId++, user_id: userId, currency, amount, balance_after: balanceAfter,
      tx_type: txType, ref_id: refId, idempotency_key: idempotencyKey, status: 'completed', created_at: now(),
    };
    this.store.walletTransactions = [tx, ...this.store.walletTransactions];
    return tx;
  }

  listTransactions(userId, { currency, type, limit, offset }) {
    const matches = this.store.walletTransactions.filter((t) =>
      sameId(t.user_id, userId)
      && (!currency || (t.currency || 'gold') === currency)
      && (!type || t.tx_type === type || (type === 'match' && t.tx_type.startsWith('match_'))));
    const rows = matches.slice(offset, offset + limit).map(({ user_id: _u, idempotency_key: _k, ...t }) => ({
      currency: 'gold', status: 'completed', ...t,
      product_name: catalogById.get(t.ref_id)?.name || null,
      category: catalogById.get(t.ref_id)?.slot || null,
    }));
    return { rows, total: matches.length };
  }

  listCatalog() {
    return CATALOG_ITEMS;
  }

  getCatalogItem(itemId) {
    return catalogById.get(itemId) || null;
  }

  listOwnedIds(userId) {
    return this.store.inventory[userId] || [];
  }

  addInventory(userId, itemId) {
    this.store.inventory[userId] = [...this.listOwnedIds(userId), itemId];
  }

  getEquipped(userId) {
    return this.store.equipped[userId] || {};
  }

  setEquipped(userId, slot, itemId) {
    this.store.equipped[userId] = { ...this.getEquipped(userId), [slot]: itemId };
  }
}

export class JsonAccountRepository {
  constructor({ store, save }) {
    this.store = store;
    this.save = save;
    this.queue = Promise.resolve();
  }

  async read(fn) {
    return fn(new JsonAccountSession(this.store));
  }

  /** One transaction at a time; a throw restores the account branches as they were. */
  tx(fn) {
    const run = this.queue.then(async () => {
      const snapshot = structuredClone(Object.fromEntries(ACCOUNT_KEYS.map((k) => [k, this.store[k]])));
      try {
        const result = await fn(new JsonAccountSession(this.store));
        this.save();
        return result;
      } catch (err) {
        Object.assign(this.store, snapshot);
        throw err;
      }
    });
    this.queue = run.catch(() => {});
    return run;
  }
}
