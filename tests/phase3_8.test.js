import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { createLogger } from '../server/logger.js';
import { hashPassword, verifyPassword } from '../server/modules/auth.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });
}

function httpReq(port, { method = 'GET', urlPath = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const rawBuf = Buffer.concat(chunks);
        resolve({
          status: res.statusCode,
          headers: res.headers,
          raw: rawBuf,
          json: () => JSON.parse(rawBuf.toString('utf8')),
        });
      });
    });
    req.on('error', reject);
    if (body !== null) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

function extractCookie(headers) {
  const sc = headers['set-cookie'];
  if (!sc || !sc.length) return '';
  return sc[0].split(';')[0];
}

test('scrypt password hashing and structured logger secret redaction', async () => {
  const h = await hashPassword('StrongPass!23');
  assert.ok(h.startsWith('scrypt:'));
  assert.equal(await verifyPassword('StrongPass!23', h), true);
  assert.equal(await verifyPassword('WrongPass!23', h), false);

  const lines = [];
  const orig = console.info;
  console.info = (l) => lines.push(l);
  try {
    const log = createLogger('test');
    log.info('auth_check', { password: 'secret-value', playerToken: 'tok', userId: 42 });
  } finally {
    console.info = orig;
  }
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.password, '[REDACTED]');
  assert.equal(parsed.playerToken, '[REDACTED]');
  assert.equal(parsed.userId, 42);
});

test('Phase 3-6 end-to-end: auth, guest merge, wallet/shop/inventory, abandon, rewards, gzip', async (t) => {
  const port = await getFreePort();
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'steppe-mvp-'));
  const child = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: tempDataDir,
      DATABASE_URL: '',
      ABANDON_GRACE_MS: '180',
      CLOCK_INTERVAL_MS: '60',
    },
  });

  t.after(async () => {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await sleep(250);
      if (child.exitCode === null) child.kill();
    }
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  });

  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const h = await httpReq(port, { urlPath: '/api/health' });
      if (h.status === 200) { ready = true; break; }
    } catch {}
    await sleep(80);
  }
  assert.equal(ready, true);

  // --- Phase 6: HTTP gzip compression on JS bundle ---
  const jsFile = fs.readdirSync('dist/assets').find((f) => f.endsWith('.js'));
  assert.ok(jsFile);
  const gzRes = await httpReq(port, { urlPath: `/assets/${jsFile}`, headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(gzRes.status, 200);
  assert.equal(gzRes.headers['content-encoding'], 'gzip');
  assert.match(String(gzRes.headers['vary'] || ''), /Accept-Encoding/i);

  // --- Phase 4: Guest plays unlimited-time match, opponent disconnects -> ABANDON win! ---
  const waitMsg = (ws, pred) => new Promise((resolve) => {
    const fn = (raw) => {
      const m = JSON.parse(raw.toString());
      if (pred(m)) { ws.off('message', fn); resolve(m); }
    };
    ws.on('message', fn);
  });

  const wWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const bWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await Promise.all([
    new Promise((r) => wWs.on('open', r)),
    new Promise((r) => bWs.on('open', r)),
  ]);

  const wJoinP = waitMsg(wWs, (m) => m.type === 'room_joined');
  wWs.send(JSON.stringify({ type: 'create_room', name: 'GuestAlice', timeLimitSec: 0 }));
  const wJoin = await wJoinP;
  const aliceGuestToken = wJoin.playerToken;
  const roomCode = wJoin.room.code;

  const bJoinP = waitMsg(bWs, (m) => m.type === 'room_joined');
  bWs.send(JSON.stringify({ type: 'join_room', code: roomCode, name: 'GuestBob' }));
  await bJoinP;

  // Test expectedPly idempotency (stale ply returns room_state safely, does NOT crash or duplicate)
  const moveOkP = waitMsg(bWs, (m) => m.type === 'move_applied');
  wWs.send(JSON.stringify({ type: 'make_move', from: 'e2', to: 'e4', expectedPly: 0 }));
  assert.equal((await moveOkP).move.san, 'e4');
  const staleResyncP = waitMsg(wWs, (m) => m.type === 'room_state');
  wWs.send(JSON.stringify({ type: 'make_move', from: 'd2', to: 'd4', expectedPly: 0 }));
  const staleResync = await staleResyncP;
  assert.equal(staleResync.room.moves.length, 1);

  // GuestAlice disconnects on unlimited-time game -> GuestBob wins by ABANDON!
  const abandonP = waitMsg(bWs, (m) => m.type === 'room_state' && m.room.status === 'finished');
  wWs.close();
  const abandoned = await abandonP;
  assert.equal(abandoned.room.endReason, 'ABANDON');
  assert.equal(abandoned.room.winnerColor, 'b');
  bWs.close();

  // --- Phase 3: Auth, Guest Merge, Weak Password, Duplicate Username, Logout ---
  const weakReg = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/auth/register',
    headers: { 'Content-Type': 'application/json' },
    body: { username: 'alice_01', password: '123', displayName: 'Alice' },
  });
  assert.equal(weakReg.status, 400);

  const regRes = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/auth/register',
    headers: { 'Content-Type': 'application/json' },
    body: {
      username: 'alice_01',
      password: 'StrongPassword123',
      displayName: 'Alice Real',
      email: 'alice@example.com',
      acceptTerms: true,
      guestPlayerToken: aliceGuestToken,
    },
  });
  assert.equal(regRes.status, 201);
  const aliceCookie = extractCookie(regRes.headers);
  const regUser = regRes.json().user;
  assert.equal(regUser.walletBalance, 150);
  // Guest progress merged: Alice carried her 1 loss from the guest match!
  assert.equal(regUser.losses, 1);

  const dupReg = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/auth/register',
    headers: { 'Content-Type': 'application/json' },
    body: { username: 'alice_01', password: 'StrongPassword123', email: 'other@example.com', acceptTerms: true },
  });
  assert.equal(dupReg.status, 409);

  // --- Phase 5: Shop, Idempotency, Price Tampering, Concurrent Purchases, Equip ---
  const unauthBuy = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/shop/purchases',
    headers: { 'Content-Type': 'application/json' },
    body: { itemId: 'board_obsidian_dunes', idempotencyKey: 'idem_unauth_01' },
  });
  assert.equal(unauthBuy.status, 401);

  // Locked Faction #3 slot cannot be bought yet
  const lockedBuy = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/shop/purchases',
    headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
    body: { itemId: 'army_elven_kingdom', idempotencyKey: 'idem_locked_01' },
  });
  assert.equal(lockedBuy.status, 400);
  assert.equal(lockedBuy.json().error, 'ITEM_UNAVAILABLE');

  // Cannot equip item not owned yet
  const unownedEquip = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/inventory/equip',
    headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
    body: { itemId: 'board_obsidian_dunes' },
  });
  assert.equal(unownedEquip.status, 403);

  // Concurrent purchases of 120-gold board + 100-gold character when balance=150 -> only 1 succeeds, balance never negative!
  const [buyA, buyB] = await Promise.all([
    httpReq(port, {
      method: 'POST', urlPath: '/api/v1/shop/purchases',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie, 'Idempotency-Key': 'idem_dunes_001' },
      body: { itemId: 'board_obsidian_dunes', priceCoins: 0 }, // tampered client price MUST be ignored!
    }),
    httpReq(port, {
      method: 'POST', urlPath: '/api/v1/shop/purchases',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie, 'Idempotency-Key': 'idem_glow_001' },
      body: { itemId: 'char_ranger' },
    }),
  ]);
  const statuses = [buyA.status, buyB.status].sort();
  assert.deepEqual(statuses, [201, 409]);

  // Retry exact idempotency key returns duplicate=true, no double charge!
  const winnerKey = buyA.status === 201 ? 'idem_dunes_001' : 'idem_glow_001';
  const winnerItem = buyA.status === 201 ? 'board_obsidian_dunes' : 'char_ranger';
  const retry = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/shop/purchases',
    headers: { 'Content-Type': 'application/json', Cookie: aliceCookie, 'Idempotency-Key': winnerKey },
    body: { itemId: winnerItem },
  });
  assert.equal(retry.status, 200);
  assert.equal(retry.json().duplicate, true);

  // Wallet balance must be exact (150 - 120 = 30 OR 150 - 100 = 50)
  const wallet = await httpReq(port, { urlPath: '/api/v1/wallet', headers: { Cookie: aliceCookie } });
  const expectedBal = winnerItem === 'board_obsidian_dunes' ? 30 : 50;
  assert.equal(wallet.json().balance, expectedBal);

  // Equip purchased item and verify persistence across logout -> login
  const equipRes = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/inventory/equip',
    headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
    body: { itemId: winnerItem },
  });
  assert.equal(equipRes.status, 200);

  await httpReq(port, { method: 'POST', urlPath: '/api/v1/auth/logout', headers: { Cookie: aliceCookie } });
  const afterLogout = await httpReq(port, { urlPath: '/api/v1/users/me', headers: { Cookie: aliceCookie } });
  assert.equal(afterLogout.status, 401);

  const wrongLogin = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/auth/login',
    headers: { 'Content-Type': 'application/json' },
    body: { username: 'alice_01', password: 'WrongPassword' },
  });
  assert.equal(wrongLogin.status, 401);

  const loginRes = await httpReq(port, {
    method: 'POST', urlPath: '/api/v1/auth/login',
    headers: { 'Content-Type': 'application/json' },
    body: { username: 'alice_01', password: 'StrongPassword123' },
  });
  assert.equal(loginRes.status, 200);
  const slot = winnerItem === 'board_obsidian_dunes' ? 'board' : 'character';
  assert.equal(loginRes.json().user.equipped[slot], winnerItem);
});
