import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { listMigrationFiles, runMigrations } from '../server/db/migrate.js';
import { ChessDatabase, resolvePgSslConfig } from '../server/db.js';
import { escapeHtml, formatClock, formatTimeLimitLabel } from '../src/core/formatters.js';
import { renderLeaderboardHtml, renderMatchHistoryHtml, renderPublicRoomsHtml } from '../src/ui/onlineView.js';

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

function httpGetJson(port, urlPath) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: urlPath }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(body) }));
    }).on('error', reject);
  });
}

function makeFakePool({ initialVersions = [], failMatch = null } = {}) {
  const queries = [];
  const applied = new Set(initialVersions);
  let released = false;
  const client = {
    async query(sql, params) {
      const trimmed = String(sql).trim();
      queries.push({ sql: trimmed, params });
      if (failMatch && failMatch.test(trimmed)) {
        throw new Error('simulated SQL failure');
      }
      if (trimmed.startsWith('SELECT version FROM schema_migrations')) {
        return { rows: [...applied].map((version) => ({ version })) };
      }
      if (trimmed.startsWith('INSERT INTO schema_migrations')) {
        applied.add(params[0]);
        return { rows: [] };
      }
      return { rows: [] };
    },
    release() {
      released = true;
    },
  };
  return {
    queries,
    applied,
    get released() {
      return released;
    },
    async connect() {
      return client;
    },
  };
}

test('resolvePgSslConfig defaults to strict TLS verification', () => {
  assert.deepEqual(resolvePgSslConfig({}), { rejectUnauthorized: true });
  assert.equal(resolvePgSslConfig({ DATABASE_SSL: 'false' }), false);
  assert.deepEqual(resolvePgSslConfig({ DATABASE_CA_CERT: 'LINE1\\nLINE2' }), {
    ca: 'LINE1\nLINE2',
    rejectUnauthorized: true,
  });
  assert.deepEqual(resolvePgSslConfig({ DATABASE_SSL_REJECT_UNAUTHORIZED: 'false' }), {
    rejectUnauthorized: false,
  });
  assert.equal(
    resolvePgSslConfig({ DATABASE_URL: 'postgres://u:p@postgres.railway.internal:5432/railway' }),
    false
  );
  assert.deepEqual(
    resolvePgSslConfig({ DATABASE_URL: 'postgres://u:p@metro.proxy.rlwy.net:12345/railway' }),
    { rejectUnauthorized: false }
  );
  assert.deepEqual(
    resolvePgSslConfig({ DATABASE_URL: 'postgres://u:p@db.example.com:5432/app' }),
    { rejectUnauthorized: true }
  );
});

test('migration runner executes pending migrations sequentially and rolls back on error', async () => {
  const files = listMigrationFiles();
  assert.deepEqual(files, ['001_initial.sql', '002_integrity_indexes.sql', '003_auth_economy_inventory.sql', '004_cosmetics_accounts.sql']);

  const pool = makeFakePool();
  const firstRun = await runMigrations(pool);
  assert.deepEqual(firstRun, ['001_initial.sql', '002_integrity_indexes.sql', '003_auth_economy_inventory.sql', '004_cosmetics_accounts.sql']);
  assert.equal(pool.released, true);
  assert.equal(pool.applied.size, 4);
  assert.equal(pool.queries.filter((q) => q.sql === 'BEGIN').length, 4);
  assert.equal(pool.queries.filter((q) => q.sql === 'COMMIT').length, 4);

  // Idempotent second run applies nothing
  const secondRun = await runMigrations(pool);
  assert.deepEqual(secondRun, []);

  // Rollback when a migration fails
  const failingPool = makeFakePool({
    initialVersions: ['001_initial.sql'],
    failMatch: /uq_room_moves_code_ply/,
  });
  await assert.rejects(() => runMigrations(failingPool), /002_integrity_indexes\.sql failed/);
  assert.equal(failingPool.released, true);
  assert.equal(failingPool.applied.has('002_integrity_indexes.sql'), false);
  assert.ok(failingPool.queries.some((q) => q.sql === 'ROLLBACK'));
});

test('ChessDatabase write paths wrap SQL changes in transactions and rollback on error', async () => {
  const db = new ChessDatabase();
  db.mode = 'postgres';
  const okPool = makeFakePool();
  db.pool = okPool;

  const sampleRoom = {
    code: 'TST123',
    status: 'finished',
    visibility: 'private',
    timeLimitSec: 600,
    timeIncSec: 0,
    fen: 'start',
    turn: 'w',
    whitePlayerId: 'w_hash',
    whiteName: 'Alice',
    blackPlayerId: 'b_hash',
    blackName: 'Bob',
    whiteMs: 600000,
    blackMs: 600000,
    lastTickAt: null,
    winnerColor: 'w',
    endReason: 'RESIGN',
  };

  await db.recordMatchFinish({ room: sampleRoom, pgn: '', totalMoves: 2 });
  assert.equal(okPool.queries[0].sql, 'BEGIN');
  assert.equal(okPool.queries[okPool.queries.length - 1].sql, 'COMMIT');
  assert.ok(okPool.released);

  const movePool = makeFakePool();
  db.pool = movePool;
  await db.recordMoveAndUpdateRoom('TST123', {
    ply: 1, color: 'w', from: 'e2', to: 'e4', promotion: null, san: 'e4', fenAfter: 'fen',
  }, sampleRoom);
  assert.equal(movePool.queries[0].sql, 'BEGIN');
  assert.equal(movePool.queries[movePool.queries.length - 1].sql, 'COMMIT');

  const failPool = makeFakePool({ failMatch: /INSERT INTO match_history/ });
  db.pool = failPool;
  await assert.rejects(() => db.recordMatchFinish({ room: sampleRoom, pgn: '', totalMoves: 2 }));
  assert.ok(failPool.queries.some((q) => q.sql === 'ROLLBACK'));
  assert.ok(failPool.released);
});

test('frontend formatters and online HTML renderers escape untrusted text', () => {
  assert.equal(formatClock(0, 0), '∞');
  assert.equal(formatClock(65.1, 600), '1:06');
  assert.equal(formatTimeLimitLabel(600, 5), '10p+5');
  assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');

  const roomsHtml = renderPublicRoomsHtml([{ code: 'AB<1>', white_name: '<img onerror=1>', time_limit_sec: 300, time_inc_sec: 0 }]);
  assert.equal(roomsHtml.includes('<img'), false);
  assert.ok(roomsHtml.includes('&lt;img onerror=1&gt;'));

  const histHtml = renderMatchHistoryHtml([{ white_name: '<b>A</b>', black_name: 'B', winner_color: 'w', end_reason: 'RESIGN', total_moves: 4, room_code: 'X1', time_control: '5+0' }]);
  assert.equal(histHtml.includes('<b>A</b>'), false);
  assert.ok(histHtml.includes('4 ply'));

  const lbHtml = renderLeaderboardHtml([{ display_name: '<svg>', wins: 2, draws: 1, losses: 0 }]);
  assert.equal(lbHtml.includes('<svg>'), false);
  assert.ok(lbHtml.includes('7 điểm'));
});

test('activeRooms evicts finished idle rooms while keeping persisted API data', async (t) => {
  const port = await getFreePort();
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'steppe-chess-evict-'));
  const child = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: tempDataDir,
      DATABASE_URL: '',
      ROOM_FINISHED_TTL_MS: '120',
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
      const h = await httpGetJson(port, '/api/health');
      if (h.status === 200) { ready = true; break; }
    } catch {}
    await sleep(80);
  }
  assert.equal(ready, true);

  const wWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const bWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await Promise.all([
    new Promise((r) => wWs.on('open', r)),
    new Promise((r) => bWs.on('open', r)),
  ]);

  const waitMsg = (ws, pred) => new Promise((resolve) => {
    const fn = (raw) => {
      const m = JSON.parse(raw.toString());
      if (pred(m)) { ws.off('message', fn); resolve(m); }
    };
    ws.on('message', fn);
  });

  const joinedP = waitMsg(wWs, (m) => m.type === 'room_joined');
  wWs.send(JSON.stringify({ type: 'create_room', name: 'White', timeLimitSec: 600 }));
  const code = (await joinedP).room.code;

  const bJoinedP = waitMsg(bWs, (m) => m.type === 'room_joined');
  bWs.send(JSON.stringify({ type: 'join_room', code, name: 'Black' }));
  await bJoinedP;

  const finP = waitMsg(bWs, (m) => m.type === 'room_state' && m.room.status === 'finished');
  wWs.send(JSON.stringify({ type: 'resign' }));
  await finP;

  const beforeClose = await httpGetJson(port, '/api/health');
  assert.equal(beforeClose.json.roomsActive, 1);

  wWs.close();
  bWs.close();
  await sleep(400);

  const afterEvict = await httpGetJson(port, '/api/health');
  assert.equal(afterEvict.json.roomsActive, 0);

  // Room data still readable from persistence!
  const persisted = await httpGetJson(port, `/api/rooms/${code}`);
  assert.equal(persisted.status, 200);
  assert.equal(persisted.json.room.status, 'finished');
});

