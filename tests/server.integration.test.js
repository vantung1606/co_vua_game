import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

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

function rawHttp(port, payload) {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1', () => socket.write(payload));
    let data = '';
    socket.on('data', (chunk) => (data += chunk.toString()));
    socket.on('end', () => resolve(data));
    socket.on('error', (err) => resolve(`ERROR:${err.message}`));
    setTimeout(() => {
      socket.destroy();
      resolve(data);
    }, 1500);
  });
}

function httpRequest(port, { method = 'GET', urlPath = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method, headers }, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

async function waitForHealth(child, port) {
  for (let i = 0; i < 40; i++) {
    if (child.exitCode !== null) return false;
    try {
      const res = await httpRequest(port, { urlPath: '/api/health' });
      if (res.status === 200) return true;
    } catch {
      // Retry until ready
    }
    await sleep(100);
  }
  return false;
}

function waitForWsMessage(ws, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for WS message')), 4000);
    const onMsg = (raw) => {
      const parsed = JSON.parse(raw.toString());
      if (predicate(parsed)) {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve(parsed);
      }
    };
    ws.on('message', onMsg);
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

test('REL-P0-03: production fails fast instead of falling back to local-json', async () => {
  const port = await getFreePort();
  const child = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://invalid:invalid@127.0.0.1:1/nope',
    },
  });
  let stderr = '';
  child.stderr.on('data', (d) => (stderr += d.toString()));

  const exitCode = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve(null);
    }, 6000);
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });

  assert.equal(exitCode, 1);
  assert.match(stderr, /PostgreSQL initialization failed/);
});

test('SEC-P0-01, SEC-P0-02, CORS/WS Origin, traversal, and gameplay flow', async (t) => {
  const port = await getFreePort();
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'steppe-chess-test-'));
  const child = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: tempDataDir,
      DATABASE_URL: '',
      NODE_ENV: 'test',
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

  const ready = await waitForHealth(child, port);
  assert.equal(ready, true, 'Server should boot cleanly on ephemeral port');

  // --- SEC-P0-01: Malformed URLs return 400 and server stays alive ---
  const resSlash = await rawHttp(port, `GET // HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: close\r\n\r\n`);
  assert.match(resSlash, /^HTTP\/1\.1 400 Bad Request/);
  const resBadHost = await rawHttp(port, `GET /api/health HTTP/1.1\r\nHost: bad host:99999\r\nConnection: close\r\n\r\n`);
  assert.match(resBadHost, /^HTTP\/1\.1 400 Bad Request/);
  const resBadEnc = await rawHttp(port, `GET /%E0%A4%A HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: close\r\n\r\n`);
  assert.match(resBadEnc, /^HTTP\/1\.1 400 Bad Request/);
  assert.equal(child.exitCode, null);

  const health = await httpRequest(port, { urlPath: '/api/health' });
  assert.equal(health.status, 200);
  assert.equal(health.headers['x-content-type-options'], 'nosniff');
  assert.equal(health.headers['x-frame-options'], 'DENY');

  // --- SEC-P1-02 & SEC-P1-03: CORS & WS Origin enforcement ---
  const evilCors = await httpRequest(port, {
    urlPath: '/api/rooms',
    headers: { Origin: 'https://evil.example' },
  });
  assert.equal(evilCors.status, 403);
  assert.equal(evilCors.headers['access-control-allow-origin'], undefined);

  const evilWsOk = await new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: 'https://evil.example' });
    ws.on('open', () => {
      ws.close();
      resolve(true);
    });
    ws.on('error', () => resolve(false));
  });
  assert.equal(evilWsOk, false);

  // --- SEC-P2-01: Static traversal & dotfiles rejected ---
  const trav = await rawHttp(port, `GET /../../package.json HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: close\r\n\r\n`);
  assert.equal(trav.includes('"steppe-chess"'), false);
  const dot = await httpRequest(port, { urlPath: '/.env' });
  assert.equal(dot.status, 403);

  // --- SEC-P3-01: Malformed JSON POST /api/rooms returns generic 400 ---
  const badJson = await httpRequest(port, {
    method: 'POST',
    urlPath: '/api/rooms',
    headers: { 'Content-Type': 'application/json' },
    body: '{broken',
  });
  assert.equal(badJson.status, 400);
  assert.equal(JSON.parse(badJson.body).error, 'VALIDATION_ERROR');

  // --- SEC-P0-02: Secret token issued once, never leaked in API, hijack blocked ---
  const aliceWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await new Promise((r) => aliceWs.on('open', r));
  const aliceJoinedP = waitForWsMessage(aliceWs, (m) => m.type === 'room_joined');
  aliceWs.send(JSON.stringify({ type: 'create_room', name: 'Alice', timeLimitSec: 600, visibility: 'public' }));
  const aliceJoined = await aliceJoinedP;
  assert.equal(aliceJoined.color, 'w');
  assert.equal(typeof aliceJoined.playerToken, 'string');
  assert.ok(aliceJoined.playerToken.length >= 24);
  const roomCode = aliceJoined.room.code;

  // Unauthenticated GET /api/rooms/:code must NOT expose white_player_id / black_player_id
  const roomDetailRes = await httpRequest(port, { urlPath: `/api/rooms/${roomCode}` });
  assert.equal(roomDetailRes.status, 200);
  const roomDetail = JSON.parse(roomDetailRes.body);
  assert.equal('white_player_id' in roomDetail.room, false);
  assert.equal('black_player_id' in roomDetail.room, false);

  // Bob joins empty black seat cleanly
  const bobWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await new Promise((r) => bobWs.on('open', r));
  const bobJoinedP = waitForWsMessage(bobWs, (m) => m.type === 'room_joined');
  bobWs.send(JSON.stringify({ type: 'join_room', code: roomCode, name: 'Bob' }));
  const bobJoined = await bobJoinedP;
  assert.equal(bobJoined.color, 'b');
  assert.ok(bobJoined.playerToken);

  // Attacker with wrong token CANNOT hijack Alice's seat
  const attackerWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await new Promise((r) => attackerWs.on('open', r));
  const attackErrP = waitForWsMessage(attackerWs, (m) => m.type === 'error');
  attackerWs.send(JSON.stringify({
    type: 'join_room',
    code: roomCode,
    name: 'Attacker',
    playerToken: 'FAKE_ATTACKER_TOKEN_1234567890123456',
  }));
  const attackErr = await attackErrP;
  assert.equal(attackErr.type, 'error');
  attackerWs.close();

  // Rightful owner Alice reconnects with her valid token -> old socket closed with code 4001!
  const oldCloseCodeP = new Promise((resolve) => aliceWs.once('close', (code) => resolve(code)));
  const aliceWs2 = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await new Promise((r) => aliceWs2.on('open', r));
  const aliceRejoinedP = waitForWsMessage(aliceWs2, (m) => m.type === 'room_joined');
  aliceWs2.send(JSON.stringify({
    type: 'join_room',
    code: roomCode,
    name: 'Alice',
    playerToken: aliceJoined.playerToken,
  }));
  const aliceRejoined = await aliceRejoinedP;
  assert.equal(aliceRejoined.color, 'w');
  assert.equal(await oldCloseCodeP, 4001);

  // Legal move + resign flow
  const moveAppliedP = waitForWsMessage(bobWs, (m) => m.type === 'move_applied');
  aliceWs2.send(JSON.stringify({ type: 'make_move', from: 'e2', to: 'e4' }));
  const moveApplied = await moveAppliedP;
  assert.equal(moveApplied.move.san, 'e4');

  const finishedP = waitForWsMessage(bobWs, (m) => m.type === 'room_state' && m.room.status === 'finished');
  aliceWs2.send(JSON.stringify({ type: 'resign' }));
  const finished = await finishedP;
  assert.equal(finished.room.winnerColor, 'b');
  assert.equal(finished.room.endReason, 'RESIGN');

  // Verify /api/matches & /api/leaderboard strip ALL *_player_id / player_id fields in local-json too!
  const matchesRes = await httpRequest(port, { urlPath: '/api/matches?limit=5' });
  const matchesJson = JSON.parse(matchesRes.body);
  assert.equal(matchesJson.matches.length, 1);
  assert.equal('white_player_id' in matchesJson.matches[0], false);
  assert.equal('black_player_id' in matchesJson.matches[0], false);

  const lbRes = await httpRequest(port, { urlPath: '/api/leaderboard?limit=5' });
  const lbJson = JSON.parse(lbRes.body);
  assert.equal(lbJson.players.length, 2);
  assert.equal('player_id' in lbJson.players[0], false);

  // --- Oversized WS payload rejected (maxPayload: 16384) ---
  const bigWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await new Promise((r) => bigWs.on('open', r));
  const bigCloseCode = await new Promise((resolve) => {
    bigWs.once('close', (code) => resolve(code));
    bigWs.send('x'.repeat(20000));
  });
  assert.equal(bigCloseCode, 1009);

  aliceWs2.close();
  bobWs.close();
});

