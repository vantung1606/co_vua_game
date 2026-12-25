import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ChessDatabase } from '../server/db.js';
import { CATALOG_ITEMS } from '../server/modules/catalog.js';
import { ECONOMY, deriveProgress } from '../server/modules/economy.js';
import { AuthService } from '../server/services/authService.js';
import { ShopService } from '../server/services/shopService.js';
import { createMailer } from '../server/services/mailer.js';

// The same suite runs on the JSON store and, when TEST_DATABASE_URL is set, on real PostgreSQL.
const PG_URL = process.env.TEST_DATABASE_URL;
const quiet = { info() {}, warn() {}, error() {} };
const uniq = () => Math.random().toString(36).slice(2, 10);
const code = (expected) => (err) => err.code === expected;
const until = async (fn) => {
  for (let i = 0; i < 100; i++) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.fail('condition not reached');
};

async function open(mode) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'steppe-acc-'));
  const db = new ChessDatabase();
  db.mode = mode;
  db.dataDir = dir;
  db.jsonPath = path.join(dir, 'chess_db.json');
  if (mode === 'postgres') Object.assign(process.env, { DATABASE_URL: PG_URL, DATABASE_SSL: 'false' });
  await db.init();
  const shop = new ShopService(db.accounts);
  const mails = [];
  const mailer = { sendPasswordReset: async (m) => { mails.push(m); } };
  return { db, shop, auth: new AuthService({ repo: db.accounts, shop, mailer, logger: quiet }), mails, dir };
}

function account(overrides = {}) {
  const name = `u_${uniq()}`;
  return { username: name, email: `${name}@example.com`, password: 'Steppe-Rider-42', displayName: 'Kỳ thủ', acceptTerms: true, ...overrides };
}

for (const mode of ['local-json', ...(PG_URL ? ['postgres'] : [])]) {
  test(`accounts and economy on ${mode}`, async (t) => {
    const { db, auth, shop, mails, dir } = await open(mode);
    t.after(async () => {
      await db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    const signUp = async (overrides) => {
      const input = account(overrides);
      return { input, ...(await auth.register(input)) };
    };
    const give = (userId, gold, gem = 0) => db.accounts.tx(async (s) => {
      await s.setBalance(userId, 'gold', gold);
      await s.setBalance(userId, 'gem', gem);
    });
    const buy = (userId, itemId, key = `key-${uniq()}${uniq()}`) => shop.purchase({ userId, itemId, idempotencyKey: key });

    await t.test('registration creates wallet, starter loadout and ten unlocked chess sets', async () => {
      const { user } = await signUp();
      assert.deepEqual(user.wallet, { gold: ECONOMY.startingGold, gem: ECONOMY.startingGems });
      assert.equal(user.equipped.chess_set, 'set_medieval_kingdom');
      assert.equal(user.equipped.character, 'char_knight');
      assert.equal(user.password_hash ?? user.player_id, undefined);
      const { owned } = await shop.getInventory(user.id, 'chess_set');
      assert.equal(owned.length, 10);
      const { transactions } = await shop.listTransactions(user.id);
      assert.deepEqual(transactions.map((x) => x.tx_type), ['starter_grant', 'starter_grant']);
    });

    await t.test('registration rejects bad and duplicate input per field', async () => {
      const { input } = await signUp();
      const cases = [
        [{ username: 'a b' }, 'username'], [{ email: 'nope' }, 'email'], [{ password: 'short1' }, 'password'],
        [{ password: 'password123' }, 'password'], [{ password: 'onlyletters' }, 'password'], [{ acceptTerms: 'yes' }, 'acceptTerms'],
      ];
      for (const [bad, field] of cases) {
        await assert.rejects(auth.register(account(bad)), (e) => e.code === 'VALIDATION_ERROR' && e.field === field);
      }
      await assert.rejects(auth.register(account({ username: input.username.toUpperCase() })), code('USERNAME_TAKEN'));
      await assert.rejects(auth.register(account({ email: input.email.toUpperCase() })), code('EMAIL_TAKEN'));
    });

    await t.test('parallel registrations of one username create a single account', async () => {
      const username = `race_${uniq()}`;
      const results = await Promise.allSettled([1, 2, 3].map(() => auth.register(account({ username }))));
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      for (const r of results.filter((x) => x.status === 'rejected')) assert.equal(r.reason.code, 'USERNAME_TAKEN');
    });

    await t.test('login by username or email; refresh rotates; logout and expiry end the session', async () => {
      const { input } = await signUp();
      await assert.rejects(auth.login({ login: input.username, password: 'wrong-pass-1' }), code('UNAUTHORIZED'));
      await assert.rejects(auth.login({ login: 'nobody_here', password: input.password }), code('UNAUTHORIZED'));
      await auth.login({ username: input.username, password: input.password });
      const session = await auth.login({ login: input.email.toUpperCase(), password: input.password, remember: false });
      assert.equal(session.remember, false);
      const next = await auth.refresh(session.sessionToken);
      assert.equal(await auth.profile(session.sessionToken), null);
      assert.equal((await auth.profile(next.sessionToken)).username, input.username);
      await auth.logout(next.sessionToken);
      assert.equal(await auth.profile(next.sessionToken), null);
      await assert.rejects(auth.refresh(next.sessionToken), code('UNAUTHORIZED'));

      const expired = `expired-token-${uniq()}`;
      const { hashSessionToken } = await import('../server/modules/auth.js');
      const account2 = await db.accounts.read((s) => s.findUserByLogin(input.username));
      await db.accounts.tx((s) => s.insertSession({
        tokenHash: hashSessionToken(expired), userId: account2.id, remember: true, expiresAt: new Date(Date.now() - 1000),
      }));
      assert.equal(await auth.profile(expired), null);
    });

    await t.test('password reset is single use, silent about unknown addresses, and ends old sessions', async () => {
      const { input, sessionToken } = await signUp();
      await auth.requestPasswordReset({ email: `ghost_${uniq()}@example.com` });
      await auth.requestPasswordReset({ email: input.email });
      await until(() => mails.some((m) => m.to === input.email));
      const { token } = mails.find((m) => m.to === input.email);
      assert.equal(mails.some((m) => m.to.startsWith('ghost_')), false);
      await assert.rejects(auth.resetPassword({ token, password: 'weak' }), code('VALIDATION_ERROR'));
      await auth.resetPassword({ token, password: 'Brand-New-Pass-7' });
      await assert.rejects(auth.resetPassword({ token, password: 'Another-Pass-8' }), code('INVALID_RESET_TOKEN'));
      assert.equal(await auth.profile(sessionToken), null);
      await assert.rejects(auth.login({ login: input.username, password: input.password }), code('UNAUTHORIZED'));
      await auth.login({ login: input.username, password: 'Brand-New-Pass-7' });
    });

    await t.test('profile edits: name is free, email needs the current password', async () => {
      const { input, sessionToken } = await signUp();
      const me = await auth.accountFromToken(sessionToken);
      assert.equal((await auth.updateProfile(me, { displayName: '  Kỳ Vương  ' })).displayName, 'Kỳ Vương');
      await assert.rejects(auth.updateProfile(me, { displayName: 'x' }), code('VALIDATION_ERROR'));
      const email = `new_${uniq()}@example.com`;
      await assert.rejects(auth.updateProfile(me, { email, currentPassword: 'nope' }), code('WRONG_PASSWORD'));
      assert.equal((await auth.updateProfile(me, { email, currentPassword: input.password })).email, email);
    });

    await t.test('purchase debits once, records the ledger and grants ownership', async () => {
      const { user } = await signUp();
      await give(user.id, 500, 20);
      const key = `idem-${uniq()}`;
      const receipt = await buy(user.id, 'board_royal_marble', key);
      assert.deepEqual(receipt.wallet, { gold: 360, gem: 20 });
      const replay = await buy(user.id, 'board_royal_marble', key);
      assert.equal(replay.duplicate, true);
      assert.equal((await shop.getWallet(user.id)).gold, 360);
      await assert.rejects(buy(user.id, 'board_ancient_wood', key), code('IDEMPOTENCY_KEY_REUSED'));
      await assert.rejects(buy(user.id, 'board_royal_marble'), code('ITEM_ALREADY_OWNED'));
      const gem = await buy(user.id, 'board_celestial_platform');
      assert.deepEqual(gem.wallet, { gold: 360, gem: 10 });
      const { transactions, meta } = await shop.listTransactions(user.id, { type: 'purchase', currency: 'gem', page: 1, limit: 5 });
      assert.equal(meta.total, 1);
      assert.equal(transactions[0].product_name, 'Celestial Platform');
      assert.equal(transactions[0].amount, -10);
    });

    await t.test('refused purchases leave the wallet untouched', async () => {
      const { user } = await signUp();
      await give(user.id, 50, 0);
      await assert.rejects(buy(user.id, 'arena_royal_hall'), code('INSUFFICIENT_BALANCE'));
      await assert.rejects(buy(user.id, 'char_royal_cavalier'), code('INSUFFICIENT_BALANCE'));
      await assert.rejects(buy(user.id, 'no_such_item'), code('RESOURCE_NOT_FOUND'));
      await assert.rejects(buy(user.id, 'effect_royal_glow'), code('ITEM_UNAVAILABLE'));
      await assert.rejects(buy(user.id, 'set_crystal'), code('ITEM_ALREADY_OWNED'));
      await assert.rejects(shop.purchase({ userId: user.id, itemId: 'board_ancient_wood', idempotencyKey: 'x' }), code('VALIDATION_ERROR'));
      assert.equal((await shop.getWallet(user.id)).gold, 50);
      assert.equal((await shop.listTransactions(user.id, { type: 'purchase' })).meta.total, 0);
    });

    await t.test('ten parallel purchases never overspend or double-grant', async () => {
      const { user } = await signUp();
      await give(user.id, 200);
      const ids = ['board_royal_marble', 'board_royal_marble', 'board_royal_marble', 'arena_ancient_castle', 'arena_ancient_castle',
        'env_garden', 'env_garden', 'char_ranger', 'char_ranger', 'board_ancient_wood'];
      const results = await Promise.allSettled(ids.map((id) => buy(user.id, id)));
      const bought = results.filter((r) => r.status === 'fulfilled').map((r) => r.value.itemId);
      assert.equal(new Set(bought).size, bought.length);
      const spent = bought.reduce((sum, id) => sum + CATALOG_ITEMS.find((i) => i.item_id === id).price_coins, 0);
      const { gold } = await shop.getWallet(user.id);
      assert.equal(gold, 200 - spent);
      assert.ok(gold >= 0);
    });

    await t.test('a bundle charges only for missing pieces', async () => {
      const { user } = await signUp();
      await give(user.id, 2000);
      await buy(user.id, 'board_ice_surface');
      const quoted = await shop.getProduct(user.id, 'bundle_frozen_realm');
      assert.equal(quoted.price, Math.round((260 + 180) * 0.8));
      const receipt = await buy(user.id, 'bundle_frozen_realm');
      assert.deepEqual([...receipt.granted].sort(), ['arena_ice_temple', 'env_snow_mountain']);
      assert.equal(receipt.wallet.gold, 2000 - 200 - quoted.price);
      await assert.rejects(buy(user.id, 'bundle_frozen_realm'), code('ITEM_ALREADY_OWNED'));
    });

    await t.test('equip needs ownership, unequip returns to the starter, other accounts are unaffected', async () => {
      const [a, b] = [await signUp(), await signUp()];
      await assert.rejects(shop.equip({ userId: a.user.id, itemId: 'board_royal_marble' }), code('ITEM_NOT_OWNED'));
      await give(a.user.id, 500);
      await buy(a.user.id, 'board_royal_marble');
      assert.equal((await shop.equip({ userId: a.user.id, itemId: 'board_royal_marble' })).board, 'board_royal_marble');
      assert.equal((await shop.equip({ userId: a.user.id, itemId: 'set_celestial' })).chess_set, 'set_celestial');
      // A second device sees the same loadout.
      const elsewhere = await auth.login({ login: a.input.username, password: a.input.password });
      assert.equal(elsewhere.user.equipped.board, 'board_royal_marble');
      assert.equal((await shop.unequip({ userId: a.user.id, slot: 'board' })).board, 'board_steppe_royal');
      await assert.rejects(shop.equip({ userId: a.user.id, itemId: 'bundle_neon_age' }), code('VALIDATION_ERROR'));
      assert.equal((await shop.getInventory(b.user.id, 'board')).owned.length, 1);
    });

    await t.test('daily reward pays once per UTC day', async () => {
      const { user } = await signUp();
      const day = new Date('2027-03-01T23:00:00Z');
      const results = await Promise.allSettled([1, 2, 3].map(() => shop.claimDaily(user.id, day)));
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      assert.equal((await shop.getWallet(user.id, day)).daily.available, false);
      await shop.claimDaily(user.id, new Date('2027-03-02T00:10:00Z'));
      assert.equal((await shop.getWallet(user.id)).gold, ECONOMY.startingGold + ECONOMY.dailyGold * 2);
    });

    await t.test('a finished online match rewards both accounts once', async () => {
      const [a, b] = [await signUp(), await signUp()];
      const ids = await db.accounts.read(async (s) => [await s.findUserById(a.user.id), await s.findUserById(b.user.id)]);
      const room = {
        code: uniq().slice(0, 6).toUpperCase(), status: 'finished', visibility: 'private', timeLimitSec: 0, timeIncSec: 0, fen: 'x', turn: 'w',
        whitePlayerId: ids[0].player_id, whiteName: 'A', blackPlayerId: ids[1].player_id, blackName: 'B',
        whiteMs: 0, blackMs: 0, lastTickAt: null, winnerColor: 'w', endReason: 'RESIGN',
      };
      await db.recordMatchFinish({ room, pgn: '', totalMoves: 3 });
      assert.equal((await shop.getWallet(a.user.id)).gold, ECONOMY.startingGold + 30);
      assert.equal((await shop.getWallet(b.user.id)).gold, ECONOMY.startingGold + 10);
      const again = await auth.login({ login: a.input.username, password: a.input.password });
      assert.equal(again.user.progress.totalMatches, 1);
      assert.equal(again.user.progress.winRate, 100);
    });
  });
}

test('level, rank and win rate follow from results', () => {
  const fresh = deriveProgress({});
  assert.deepEqual([fresh.level, fresh.rank, fresh.winRate], [1, 'Tân binh', 0]);
  const p = deriveProgress({ wins: 10, losses: 5, draws: 1 });
  assert.equal(p.totalMatches, 16);
  assert.equal(p.winRate, 62.5);
  assert.ok(p.levelXp >= 0 && p.levelXp < p.nextLevelXp);
  assert.equal(deriveProgress({ losses: 50 }).rankPoints, 0);
});

test('mailer sends through the provider when configured and never logs the token in production', async () => {
  const calls = [];
  const mailer = createMailer({
    env: { RESEND_API_KEY: 'k', MAIL_FROM: 'a@b.c', PUBLIC_BASE_URL: 'https://x.test/' },
    logger: quiet,
    fetchImpl: async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true }; },
  });
  await mailer.sendPasswordReset({ to: 'p@example.com', displayName: '<b>', token: 'tok' });
  assert.ok(calls[0].body.text.includes('https://x.test/reset-password#token=tok'));
  assert.equal(calls[0].body.html.includes('<b>'), false);

  const logged = [];
  const off = createMailer({ env: { NODE_ENV: 'production' }, logger: { warn: (...a) => logged.push(JSON.stringify(a)) } });
  await off.sendPasswordReset({ to: 'p@example.com', displayName: 'P', token: 'secret-token' });
  assert.equal(logged.length, 1);
  assert.equal(logged[0].includes('secret-token'), false);
});
