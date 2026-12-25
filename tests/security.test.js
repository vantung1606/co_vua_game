import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  createRateLimiter,
  generatePlayerToken,
  hashPlayerToken,
  isOriginAllowed,
  isValidPlayerToken,
  makeSecureRoomCode,
  parseAllowedOrigins,
  parseRequestUrl,
  resolveStaticPath,
  safeEqualString,
  sanitizeLeaderboardPlayer,
  sanitizeMatchPublic,
  sanitizeRoomDetail,
} from '../server/security.js';

test('player token generation, validation, hashing, and timing-safe compare', () => {
  const t1 = generatePlayerToken();
  const t2 = generatePlayerToken();
  assert.notEqual(t1, t2);
  assert.equal(isValidPlayerToken(t1), true);
  assert.equal(isValidPlayerToken('short'), false);
  assert.equal(isValidPlayerToken('has spaces '.repeat(3)), false);

  const h1 = hashPlayerToken(t1);
  assert.equal(h1.length, 64);
  assert.match(h1, /^[0-9a-f]{64}$/);
  assert.equal(h1, hashPlayerToken(t1));
  assert.notEqual(h1, hashPlayerToken(t2));
  assert.equal(safeEqualString(h1, hashPlayerToken(t1)), true);
  assert.equal(safeEqualString(h1, hashPlayerToken(t2)), false);
  assert.equal(safeEqualString(h1, 'abc'), false);
  assert.throws(() => hashPlayerToken('weak'), TypeError);
});

test('makeSecureRoomCode produces 6 chars from allowed alphabet', () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < 20; i++) {
    const code = makeSecureRoomCode(alphabet, 6);
    assert.equal(code.length, 6);
    for (const ch of code) {
      assert.ok(alphabet.includes(ch), `Unexpected char ${ch}`);
    }
  }
});

test('parseRequestUrl rejects protocol-relative //, bad Host, malformed encoding, and null bytes', () => {
  assert.equal(parseRequestUrl('//', 'localhost:8080'), null);
  assert.equal(parseRequestUrl('//evil.example/a', 'localhost:8080'), null);
  assert.equal(parseRequestUrl('http://[invalid', 'localhost:8080'), null);
  assert.equal(parseRequestUrl('/api/health', 'bad host:99999'), null);
  assert.equal(parseRequestUrl('/%E0%A4%A', 'localhost:8080'), null);
  assert.equal(parseRequestUrl('/api/test%00.json', 'localhost:8080'), null);

  const ok = parseRequestUrl('/api/matches?limit=5', 'chessorax.online');
  assert.ok(ok);
  assert.equal(ok.pathname, '/api/matches');
  assert.equal(ok.url.searchParams.get('limit'), '5');
});

test('CORS / Origin allowlist permits same-origin & configured origins, blocks foreign origins', () => {
  const prodAllowed = parseAllowedOrigins('', 'production');
  assert.equal(isOriginAllowed(undefined, 'chessorax.online', prodAllowed), true);
  assert.equal(isOriginAllowed('https://chessorax.online', 'chessorax.online', prodAllowed), true);
  assert.equal(isOriginAllowed('https://preview.up.railway.app', 'preview.up.railway.app', prodAllowed), true);
  assert.equal(isOriginAllowed('https://evil.example', 'chessorax.online', prodAllowed), false);
  assert.equal(isOriginAllowed('null', 'chessorax.online', prodAllowed), false);
  assert.equal(isOriginAllowed('javascript:alert(1)', 'chessorax.online', prodAllowed), false);

  const custom = parseAllowedOrigins('https://custom.example/', 'production');
  assert.equal(isOriginAllowed('https://custom.example', 'api.internal', custom), true);
  assert.equal(isOriginAllowed('https://chessorax.online', 'api.internal', custom), false);
});

test('resolveStaticPath blocks traversal and dotfiles, returns 404 for missing static assets', () => {
  const distDir = path.resolve('/tmp/fake-dist');
  const exists = (p) => p.endsWith('index.html') || p.endsWith('app.js');
  const isDir = () => false;

  assert.equal(resolveStaticPath(distDir, '/../../package.json', exists, isDir).status, 'forbidden');
  assert.equal(resolveStaticPath(distDir, '/.env', exists, isDir).status, 'forbidden');
  assert.equal(resolveStaticPath(distDir, '/models/.secret', exists, isDir).status, 'forbidden');
  assert.equal(resolveStaticPath(distDir, '/assets/missing.js', exists, isDir).status, 'not_found');
  assert.equal(resolveStaticPath(distDir, '/room/ABC123', exists, isDir).status, 'spa');
  assert.equal(resolveStaticPath(distDir, '/assets/app.js', exists, isDir).status, 'file');
});

test('public sanitizers strip all player_id / token fields', () => {
  const detail = sanitizeRoomDetail({
    room: {
      code: 'ABC123',
      status: 'playing',
      visibility: 'public',
      time_limit_sec: 600,
      time_inc_sec: 0,
      fen: 'start',
      turn: 'w',
      white_player_id: 'secret-white',
      white_name: 'Alice',
      black_player_id: 'secret-black',
      black_name: 'Bob',
      white_ms: 600000,
      black_ms: 600000,
    },
    moves: [],
  });
  assert.equal('white_player_id' in detail.room, false);
  assert.equal('black_player_id' in detail.room, false);
  assert.equal(detail.room.white_name, 'Alice');

  const match = sanitizeMatchPublic({
    id: 1,
    room_code: 'ABC123',
    white_player_id: 'secret-white',
    white_name: 'Alice',
    black_player_id: 'secret-black',
    black_name: 'Bob',
    winner_color: 'w',
    end_reason: 'RESIGN',
    total_moves: 10,
    time_control: '10+0',
  });
  assert.equal('white_player_id' in match, false);
  assert.equal('black_player_id' in match, false);

  const lb = sanitizeLeaderboardPlayer({
    player_id: 'secret-id',
    display_name: 'Alice',
    wins: 3,
    losses: 1,
    draws: 0,
  });
  assert.equal('player_id' in lb, false);
  assert.equal(lb.display_name, 'Alice');
});

test('rate limiter enforces maxRequests per window and prunes expired keys', () => {
  const lim = createRateLimiter({ maxRequests: 2, windowMs: 1000 });
  assert.equal(lim.allow('ip1', 100), true);
  assert.equal(lim.allow('ip1', 200), true);
  assert.equal(lim.allow('ip1', 300), false);
  assert.equal(lim.allow('ip2', 300), true);
  lim.prune(1200);
  assert.equal(lim.allow('ip1', 1200), true);
});

