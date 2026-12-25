import { EconomyError } from '../modules/economy.js';

const USER_COLUMNS = `u.id, u.username, u.email, u.password_hash, u.display_name, u.player_id, u.status, u.created_at,
  COALESCE(p.wins, 0) AS wins, COALESCE(p.losses, 0) AS losses, COALESCE(p.draws, 0) AS draws`;
const USER_FROM = 'FROM users u LEFT JOIN players p ON p.player_id = u.player_id';
const TX_COLUMNS = 'id, currency, amount, balance_after, tx_type, ref_id, status, created_at';
const BALANCE_COLUMN = { gold: 'balance', gem: 'gem_balance' };
const UNIQUE_VIOLATION = '23505';

const num = (row) => row && { ...row, id: Number(row.id), amount: Number(row.amount), balance_after: Number(row.balance_after) };
const toWallet = (row) => ({ gold: Number(row?.balance ?? 0), gem: Number(row?.gem_balance ?? 0) });

/** All account SQL, bound to either the pool (reads) or one transaction client. */
export class PgAccountSession {
  constructor(client) {
    this.client = client;
  }

  async one(sql, params) {
    return (await this.client.query(sql, params)).rows[0] || null;
  }

  // ---- Users ----
  findUserById(id) {
    return this.one(`SELECT ${USER_COLUMNS} ${USER_FROM} WHERE u.id = $1`, [id]);
  }

  findUserByLogin(login) {
    return this.one(`SELECT ${USER_COLUMNS} ${USER_FROM} WHERE u.username = $1 OR LOWER(u.email) = $1 LIMIT 1`, [login]);
  }

  async findUserIdByPlayer(playerId) {
    return (await this.one('SELECT id FROM users WHERE player_id = $1', [playerId]))?.id ?? null;
  }

  async usernameExists(username) {
    return Boolean(await this.one('SELECT 1 AS hit FROM users WHERE username = $1', [username]));
  }

  async emailExists(email) {
    return Boolean(await this.one('SELECT 1 AS hit FROM users WHERE LOWER(email) = $1', [email]));
  }

  async insertUser({ username, email, passwordHash, displayName, playerId }) {
    await this.client.query(
      `INSERT INTO players (player_id, display_name, last_seen_at) VALUES ($1, $2, NOW())
       ON CONFLICT (player_id) DO UPDATE SET display_name = EXCLUDED.display_name, last_seen_at = NOW()`,
      [playerId, displayName]
    );
    try {
      const row = await this.one(
        `INSERT INTO users (username, email, password_hash, display_name, player_id, terms_accepted_at)
         VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING id`,
        [username, email, passwordHash, displayName, playerId]
      );
      return row.id;
    } catch (err) {
      // Two registrations racing past the friendly checks end up here.
      if (err.code !== UNIQUE_VIOLATION) throw err;
      const isEmail = String(err.constraint || '').includes('email');
      throw new EconomyError(
        isEmail ? 'EMAIL_TAKEN' : 'USERNAME_TAKEN',
        isEmail ? 'Email này đã có tài khoản.' : 'Tên đăng nhập đã được sử dụng.',
        409,
        isEmail ? 'email' : 'username'
      );
    }
  }

  async updateUser(user, { displayName, email }) {
    if (displayName !== undefined) {
      await this.client.query('UPDATE users SET display_name = $2, updated_at = NOW() WHERE id = $1', [user.id, displayName]);
      await this.client.query('UPDATE players SET display_name = $2 WHERE player_id = $1', [user.player_id, displayName]);
    }
    if (email !== undefined) {
      await this.client.query('UPDATE users SET email = $2, updated_at = NOW() WHERE id = $1', [user.id, email]);
    }
  }

  async setPassword(userId, passwordHash) {
    await this.client.query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [userId, passwordHash]);
  }

  // ---- Sessions & reset tokens ----
  async insertSession({ tokenHash, userId, remember, expiresAt }) {
    await this.client.query(
      'INSERT INTO user_sessions (token_hash, user_id, remember, expires_at) VALUES ($1, $2, $3, $4)',
      [tokenHash, userId, remember, expiresAt]
    );
  }

  findSession(tokenHash) {
    return this.one('SELECT user_id, remember, expires_at, revoked_at FROM user_sessions WHERE token_hash = $1', [tokenHash]);
  }

  async revokeSession(tokenHash) {
    await this.client.query('UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL', [tokenHash]);
  }

  async revokeAllSessions(userId) {
    await this.client.query('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  }

  async replaceResetToken({ userId, tokenHash, expiresAt }) {
    await this.client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [userId]);
    await this.client.query(
      'INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [tokenHash, userId, expiresAt]
    );
  }

  async consumeResetToken(tokenHash) {
    const row = await this.one(
      'DELETE FROM password_reset_tokens WHERE token_hash = $1 AND expires_at > NOW() RETURNING user_id',
      [tokenHash]
    );
    return row?.user_id ?? null;
  }

  // ---- Wallet & ledger ----
  async createWallet(userId) {
    await this.client.query('INSERT INTO player_wallets (user_id, balance, gem_balance) VALUES ($1, 0, 0)', [userId]);
  }

  async getWallet(userId) {
    return toWallet(await this.one('SELECT balance, gem_balance FROM player_wallets WHERE user_id = $1', [userId]));
  }

  async lockWallet(userId) {
    return toWallet(await this.one('SELECT balance, gem_balance FROM player_wallets WHERE user_id = $1 FOR UPDATE', [userId]));
  }

  async setBalance(userId, currency, value) {
    await this.client.query(
      `UPDATE player_wallets SET ${BALANCE_COLUMN[currency]} = $2, updated_at = NOW() WHERE user_id = $1`,
      [userId, value]
    );
  }

  async findTransaction(userId, key) {
    return num(await this.one(
      `SELECT ${TX_COLUMNS} FROM wallet_transactions WHERE user_id = $1 AND idempotency_key = $2`,
      [userId, key]
    ));
  }

  async insertTransaction({ userId, currency, amount, balanceAfter, txType, refId, idempotencyKey }) {
    return num(await this.one(
      `INSERT INTO wallet_transactions (user_id, currency, amount, balance_after, tx_type, ref_id, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${TX_COLUMNS}`,
      [userId, currency, amount, balanceAfter, txType, refId, idempotencyKey]
    ));
  }

  async listTransactions(userId, { currency, type, limit, offset }) {
    const where = `t.user_id = $1 AND ($2::text IS NULL OR t.currency = $2)
      AND ($3::text IS NULL OR t.tx_type = $3 OR ($3 = 'match' AND t.tx_type LIKE 'match\\_%'))`;
    const params = [userId, currency, type];
    const { rows } = await this.client.query(
      `SELECT t.id, t.currency, t.amount, t.balance_after, t.tx_type, t.ref_id, t.status, t.created_at,
              c.name AS product_name, c.slot AS category
       FROM wallet_transactions t LEFT JOIN catalog_items c ON c.item_id = t.ref_id
       WHERE ${where} ORDER BY t.id DESC LIMIT $4 OFFSET $5`,
      [...params, limit, offset]
    );
    const count = await this.one(`SELECT COUNT(*) AS total FROM wallet_transactions t WHERE ${where}`, params);
    return { rows: rows.map(num), total: Number(count.total) };
  }

  // ---- Catalog, inventory, equipment ----
  async listCatalog() {
    return (await this.client.query('SELECT * FROM catalog_items ORDER BY slot, sort_order, item_id')).rows;
  }

  getCatalogItem(itemId) {
    return this.one('SELECT * FROM catalog_items WHERE item_id = $1', [itemId]);
  }

  async listOwnedIds(userId) {
    return (await this.client.query('SELECT item_id FROM inventory_items WHERE user_id = $1', [userId])).rows.map((r) => r.item_id);
  }

  async addInventory(userId, itemId, source) {
    await this.client.query('INSERT INTO inventory_items (user_id, item_id, source) VALUES ($1, $2, $3)', [userId, itemId, source]);
  }

  async getEquipped(userId) {
    const { rows } = await this.client.query('SELECT slot, item_id FROM equipped_items WHERE user_id = $1', [userId]);
    return Object.fromEntries(rows.map((r) => [r.slot, r.item_id]));
  }

  async setEquipped(userId, slot, itemId) {
    await this.client.query(
      `INSERT INTO equipped_items (user_id, slot, item_id) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, slot) DO UPDATE SET item_id = EXCLUDED.item_id, equipped_at = NOW()`,
      [userId, slot, itemId]
    );
  }
}

export class PgAccountRepository {
  constructor({ pool, withTransaction }) {
    this.pool = pool;
    this.withTransaction = withTransaction;
  }

  read(fn) {
    return fn(new PgAccountSession(this.pool));
  }

  tx(fn) {
    return this.withTransaction((client) => fn(new PgAccountSession(client)));
  }
}
