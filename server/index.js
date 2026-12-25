import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Chess } from 'chess.js';
import { ChessDatabase } from './db.js';
import { createLogger } from './logger.js';
import { SESSION_COOKIE_NAME, buildSessionCookie, parseCookies } from './modules/auth.js';
import { EconomyError } from './modules/economy.js';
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
  sanitizeRoomDetail,
  setSecurityHeaders,
} from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 8080);
const ALLOWED_ORIGINS = parseAllowedOrigins();
const MAX_POST_BODY_BYTES = 8192;
const MAX_WS_PAYLOAD_BYTES = 16384;
const MAX_WAITING_ROOMS_PER_PLAYER = 5;
const HEARTBEAT_INTERVAL_MS = 30000;
const WS_REPLACED_CLOSE_CODE = 4001;
const ROOM_FINISHED_TTL_MS = Math.max(50, Number(process.env.ROOM_FINISHED_TTL_MS || 5 * 60 * 1000));
const ROOM_WAITING_TTL_MS = Math.max(50, Number(process.env.ROOM_WAITING_TTL_MS || 15 * 60 * 1000));
const CLOCK_INTERVAL_MS = Math.max(50, Number(process.env.CLOCK_INTERVAL_MS || 1000));
const ABANDON_GRACE_MS = Math.max(100, Number(process.env.ABANDON_GRACE_MS || 90_000));
const logger = createLogger('steppe-server');
const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.xml', '.txt', '.svg', '.gltf', '.glb']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2',
};

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeRoomCode = () => makeSecureRoomCode(CODE_ALPHABET, 6);

const cleanName = (s, fallback = 'Kỳ thủ') => String(s || fallback).trim().slice(0, 28) || fallback;
const clampTimeSec = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(60, Math.min(180 * 60, Math.floor(n)));
};
const clampIncSec = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(0, Math.min(60, Math.floor(n)));
};

function resolvePlayerCredentials(presentedToken) {
  if (isValidPlayerToken(presentedToken)) {
    return {
      playerKey: hashPlayerToken(presentedToken),
      issuedToken: null,
    };
  }
  const issuedToken = generatePlayerToken();
  return {
    playerKey: hashPlayerToken(issuedToken),
    issuedToken,
  };
}

function getClientIp(req) {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function countWaitingRoomsForPlayer(playerKey) {
  let count = 0;
  for (const room of activeRooms.values()) {
    if (room.status === 'waiting' && safeEqualString(room.whitePlayerId, playerKey)) {
      count += 1;
    }
  }
  return count;
}

function sendJsonHttp(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (!isOriginAllowed(origin, req.headers.host, ALLOWED_ORIGINS)) {
    return false;
  }
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return true;
}

const roomPostLimiter = createRateLimiter({ maxRequests: 10, windowMs: 60_000 });
const authLimiter = createRateLimiter({ maxRequests: 12, windowMs: 5 * 60_000 });
const wsMessageLimiter = createRateLimiter({ maxRequests: 20, windowMs: 1_000 });

function readJsonBody(req, res, maxBytes = MAX_POST_BODY_BYTES) {
  return new Promise((resolve) => {
    const chunks = [];
    let bodyBytes = 0;
    let done = false;
    req.on('data', (chunk) => {
      if (done) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bodyBytes += buf.length;
      if (bodyBytes > maxBytes) {
        done = true;
        sendJsonHttp(res, 413, { error: 'PAYLOAD_TOO_LARGE', message: 'Dữ liệu gửi lên quá lớn.' });
        req.resume();
        resolve(null);
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (done || res.writableEnded) return;
      done = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const data = JSON.parse(raw || '{}');
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          sendJsonHttp(res, 400, { error: 'VALIDATION_ERROR', message: 'Dữ liệu yêu cầu không hợp lệ.' });
          resolve(null);
          return;
        }
        resolve(data);
      } catch {
        sendJsonHttp(res, 400, { error: 'VALIDATION_ERROR', message: 'Dữ liệu yêu cầu không hợp lệ.' });
        resolve(null);
      }
    });
  });
}

function getSessionTokenFromReq(req) {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) return cookies[SESSION_COOKIE_NAME];
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

function isSecureCookieReq(req) {
  return process.env.NODE_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https';
}

const db = new ChessDatabase();
const activeRooms = new Map(); // code -> RoomState
const randomQueue = []; // [{ ws, playerId, name, timeLimitSec, timeIncSec }]

function createMemoryRoom({ code, visibility, timeLimitSec, timeIncSec, whitePlayerId, whiteName }) {
  const chess = new Chess();
  return {
    code,
    status: 'waiting',
    visibility: visibility === 'public' ? 'public' : 'private',
    timeLimitSec,
    timeIncSec,
    chess,
    fen: chess.fen(),
    turn: 'w',
    whitePlayerId,
    whiteName,
    blackPlayerId: null,
    blackName: null,
    whiteMs: timeLimitSec * 1000,
    blackMs: timeLimitSec * 1000,
    lastTickAt: null,
    winnerColor: null,
    endReason: null,
    moves: [],
    sockets: { w: null, b: null },
    disconnectedAt: { w: null, b: null },
    rematchVotes: { w: false, b: false },
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
    finishing: false,
  };
}

function hydrateRoomFromDb({ room, moves }) {
  const chess = new Chess();
  try {
    if (moves.length > 0) {
      for (const m of moves) {
        chess.move({ from: m.from_sq, to: m.to_sq, promotion: m.promotion || undefined });
      }
    } else if (room.fen) {
      chess.load(room.fen);
    }
  } catch {
    chess.load(room.fen || undefined);
  }
  return {
    code: room.code,
    status: room.status,
    visibility: room.visibility,
    timeLimitSec: Number(room.time_limit_sec) || 0,
    timeIncSec: Number(room.time_inc_sec) || 0,
    chess,
    fen: chess.fen(),
    turn: chess.turn(),
    whitePlayerId: room.white_player_id,
    whiteName: room.white_name || 'Anh Hùng',
    blackPlayerId: room.black_player_id,
    blackName: room.black_name || null,
    whiteMs: Number(room.white_ms) || 0,
    blackMs: Number(room.black_ms) || 0,
    lastTickAt: room.last_tick_at ? Number(room.last_tick_at) : null,
    winnerColor: room.winner_color || null,
    endReason: room.end_reason || null,
    moves: moves.map((m) => ({
      ply: m.ply,
      color: m.color,
      from: m.from_sq,
      to: m.to_sq,
      promotion: m.promotion || null,
      san: m.san,
      fenAfter: m.fen_after,
    })),
    sockets: { w: null, b: null },
    disconnectedAt: { w: null, b: null },
    rematchVotes: { w: false, b: false },
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
    finishing: false,
  };
}

function evictStaleRooms(now = Date.now()) {
  let evicted = 0;
  for (const [code, room] of activeRooms.entries()) {
    const hasOpenSocket =
      (room.sockets.w && room.sockets.w.readyState === 1) ||
      (room.sockets.b && room.sockets.b.readyState === 1);
    if (hasOpenSocket || room.finishing) continue;
    const idleMs = now - (room.lastActivityAt || room.createdAt || now);
    if (room.status === 'finished' && idleMs >= ROOM_FINISHED_TTL_MS) {
      activeRooms.delete(code);
      evicted += 1;
    } else if (room.status === 'waiting' && idleMs >= ROOM_WAITING_TTL_MS) {
      activeRooms.delete(code);
      evicted += 1;
    }
  }
  return evicted;
}

function tickRoomClock(room, now = Date.now()) {
  if (room.status !== 'playing' || room.timeLimitSec <= 0 || !room.lastTickAt) return null;
  const elapsed = Math.max(0, now - room.lastTickAt);
  room.lastTickAt = now;
  const active = room.chess.turn();
  if (active === 'w') room.whiteMs = Math.max(0, room.whiteMs - elapsed);
  else room.blackMs = Math.max(0, room.blackMs - elapsed);
  if (room.whiteMs <= 0) return 'b'; // black wins on timeout
  if (room.blackMs <= 0) return 'w';
  return null;
}

function serializeRoom(room) {
  return {
    code: room.code,
    status: room.status,
    visibility: room.visibility,
    timeLimitSec: room.timeLimitSec,
    timeIncSec: room.timeIncSec,
    fen: room.chess.fen(),
    turn: room.chess.turn(),
    whiteName: room.whiteName || 'Chờ đối thủ...',
    blackName: room.blackName || 'Chờ đối thủ...',
    whiteConnected: Boolean(room.sockets.w && room.sockets.w.readyState === 1),
    blackConnected: Boolean(room.sockets.b && room.sockets.b.readyState === 1),
    whiteDisconnectDeadline: room.disconnectedAt?.w ? room.disconnectedAt.w + ABANDON_GRACE_MS : null,
    blackDisconnectDeadline: room.disconnectedAt?.b ? room.disconnectedAt.b + ABANDON_GRACE_MS : null,
    whiteMs: Math.round(room.whiteMs),
    blackMs: Math.round(room.blackMs),
    winnerColor: room.winnerColor,
    endReason: room.endReason,
    moves: room.moves,
    rematchVotes: room.rematchVotes,
    serverNow: Date.now(),
  };
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(payload));
}

function broadcastRoom(room, payload) {
  sendJson(room.sockets.w, payload);
  sendJson(room.sockets.b, payload);
}

async function finishRoom(room, winnerColor, endReason) {
  if (room.status === 'finished' || room.finishing) return;
  const prev = {
    status: room.status,
    winnerColor: room.winnerColor,
    endReason: room.endReason,
    lastTickAt: room.lastTickAt,
  };
  room.finishing = true;
  room.status = 'finished';
  room.winnerColor = winnerColor;
  room.endReason = endReason;
  room.lastTickAt = null;
  room.lastActivityAt = Date.now();
  try {
    await db.recordMatchFinish({ room, pgn: room.chess.pgn(), totalMoves: room.moves.length });
    broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
  } catch (err) {
    Object.assign(room, prev);
    throw err;
  } finally {
    room.finishing = false;
  }
}

function removeFromQueue(ws) {
  const idx = randomQueue.findIndex((q) => q.ws === ws);
  if (idx !== -1) randomQueue.splice(idx, 1);
}

function detachSocketFromRoom(ws) {
  const code = ws.meta?.roomCode;
  if (!code) return;
  const room = activeRooms.get(code);
  if (!room) return;
  if (room.sockets.w === ws) {
    room.sockets.w = null;
    if (room.status === 'playing' && room.disconnectedAt) room.disconnectedAt.w = Date.now();
  }
  if (room.sockets.b === ws) {
    room.sockets.b = null;
    if (room.status === 'playing' && room.disconnectedAt) room.disconnectedAt.b = Date.now();
  }
  room.lastActivityAt = Date.now();
  ws.meta.roomCode = null;
  ws.meta.color = null;
  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
}

async function getOrLoadRoom(code) {
  const clean = String(code || '').toUpperCase().trim();
  if (!clean) return null;
  let room = activeRooms.get(clean);
  if (room) return room;
  const loaded = await db.getRoomWithMoves(clean);
  if (!loaded) return null;
  room = hydrateRoomFromDb(loaded);
  activeRooms.set(clean, room);
  return room;
}

function ensureWsPlayerKey(ws, presentedToken) {
  if (ws.meta.playerKey && (!presentedToken || (isValidPlayerToken(presentedToken) && safeEqualString(hashPlayerToken(presentedToken), ws.meta.playerKey)))) {
    return { playerKey: ws.meta.playerKey, issuedToken: null };
  }
  const creds = resolvePlayerCredentials(presentedToken);
  ws.meta.playerKey = creds.playerKey;
  return creds;
}

function replaceSeatSocket(room, seat, newWs) {
  const prev = room.sockets[seat];
  if (prev && prev !== newWs) {
    if (prev.meta) {
      prev.meta.roomCode = null;
      prev.meta.color = null;
    }
    if (prev.readyState === 1 || prev.readyState === 0) {
      try {
        prev.close(WS_REPLACED_CLOSE_CODE, 'Phiên đã được mở lại ở kết nối khác.');
      } catch {
        // Ignore close errors
      }
    }
  }
  room.sockets[seat] = newWs;
  if (room.disconnectedAt) room.disconnectedAt[seat] = null;
  room.lastActivityAt = Date.now();
}

async function createAndJoinRoom(ws, { playerKey, issuedToken = null, name, timeLimitSec, timeIncSec, visibility }) {
  removeFromQueue(ws);
  detachSocketFromRoom(ws);

  if (countWaitingRoomsForPlayer(playerKey) >= MAX_WAITING_ROOMS_PER_PLAYER) {
    sendJson(ws, { type: 'error', message: 'Bạn đang có quá nhiều phòng chờ. Vui lòng hủy bớt phòng cũ.' });
    return null;
  }

  let code = makeRoomCode();
  for (let i = 0; i < 6 && (activeRooms.has(code) || (await db.getRoomWithMoves(code))); i++) {
    code = makeRoomCode();
  }
  const tLim = clampTimeSec(timeLimitSec);
  const tInc = clampIncSec(timeIncSec);
  await db.upsertPlayer(playerKey, name);
  const room = createMemoryRoom({ code, visibility, timeLimitSec: tLim, timeIncSec: tInc, whitePlayerId: playerKey, whiteName: name });
  await db.createRoom(room);
  room.sockets.w = ws;
  activeRooms.set(code, room);

  ws.meta.playerKey = playerKey;
  ws.meta.roomCode = code;
  ws.meta.color = 'w';
  const payload = { type: 'room_joined', color: 'w', room: serializeRoom(room) };
  if (issuedToken) payload.playerToken = issuedToken;
  sendJson(ws, payload);
  return room;
}

async function handleJoinRoom(ws, { presentedToken, playerKey: overrideKey = null, issuedToken: overrideIssued = null, name, code }) {
  removeFromQueue(ws);
  const cleanCode = String(code || '').toUpperCase().trim();
  const room = await getOrLoadRoom(cleanCode);
  if (!room) {
    sendJson(ws, { type: 'error', message: `Không tìm thấy phòng mã "${cleanCode}".` });
    return;
  }

  const presentedKey = overrideKey || (isValidPlayerToken(presentedToken) ? hashPlayerToken(presentedToken) : null);
  let seat = null;
  let assignedKey = null;
  let issuedToken = overrideIssued;

  // Reconnect existing seat ONLY if the secret playerToken hash matches via timingSafeEqual
  if (presentedKey && safeEqualString(room.whitePlayerId, presentedKey)) {
    seat = 'w';
    assignedKey = presentedKey;
    room.whiteName = name;
  } else if (presentedKey && safeEqualString(room.blackPlayerId, presentedKey)) {
    seat = 'b';
    assignedKey = presentedKey;
    room.blackName = name;
  } else if (!room.blackPlayerId && room.status === 'waiting') {
    seat = 'b';
    if (presentedKey) {
      assignedKey = presentedKey;
    } else {
      const creds = resolvePlayerCredentials(null);
      assignedKey = creds.playerKey;
      issuedToken = creds.issuedToken;
    }
    room.blackPlayerId = assignedKey;
    room.blackName = name;
    room.status = 'playing';
    room.lastTickAt = room.timeLimitSec > 0 ? Date.now() : null;
  } else {
    sendJson(ws, { type: 'error', message: 'Phòng này đã đủ 2 người chơi hoặc đã kết thúc.' });
    return;
  }

  await db.upsertPlayer(assignedKey, name);
  detachSocketFromRoom(ws);
  replaceSeatSocket(room, seat, ws);

  ws.meta.playerKey = assignedKey;
  ws.meta.roomCode = room.code;
  ws.meta.color = seat;
  await db.updateRoom(room);

  const joined = { type: 'room_joined', color: seat, room: serializeRoom(room) };
  if (issuedToken) joined.playerToken = issuedToken;
  sendJson(ws, joined);
  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
}

// Periodically check active room clocks on server (guarded against overlaps & DB errors)
let clockTickBusy = false;
const clockInterval = setInterval(async () => {
  if (clockTickBusy) return;
  clockTickBusy = true;
  try {
    const now = Date.now();
    for (const room of activeRooms.values()) {
      if (room.status !== 'playing') continue;
      // Abandon check (works even for unlimited timeLimitSec === 0 games!)
      if (room.disconnectedAt) {
        if (room.disconnectedAt.w && now - room.disconnectedAt.w >= ABANDON_GRACE_MS) {
          await finishRoom(room, 'b', 'ABANDON');
          continue;
        }
        if (room.disconnectedAt.b && now - room.disconnectedAt.b >= ABANDON_GRACE_MS) {
          await finishRoom(room, 'w', 'ABANDON');
          continue;
        }
      }
      if (room.timeLimitSec > 0) {
        const winner = tickRoomClock(room, now);
        if (winner) {
          await finishRoom(room, winner, 'TIMEOUT');
        }
      }
    }
    roomPostLimiter.prune(now);
    authLimiter.prune(now);
    wsMessageLimiter.prune(now);
    evictStaleRooms(now);
  } catch (err) {
    console.error('[CLOCK TICK ERROR]', err);
  } finally {
    clockTickBusy = false;
  }
}, CLOCK_INTERVAL_MS);

// HTTP server serving REST API + built Vite dist/
const server = http.createServer(async (req, res) => {
  setSecurityHeaders(res);
  const parsedReq = parseRequestUrl(req.url, req.headers.host);
  if (!parsedReq) {
    sendJsonHttp(res, 400, { error: 'INVALID_URL', message: 'Yêu cầu URL không hợp lệ.' });
    return;
  }
  const { url, pathname } = parsedReq;

  const isApi = pathname.startsWith('/api/');
  const originOk = applyCorsHeaders(req, res);
  if (isApi && !originOk) {
    sendJsonHttp(res, 403, { error: 'FORBIDDEN_ORIGIN', message: 'Nguồn truy cập không được phép.' });
    return;
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(originOk ? 204 : 403);
    res.end();
    return;
  }

  try {
    // ---- v1 Auth, Profile, Wallet, Shop & Inventory API ----
    if (pathname === '/api/v1/auth/register' && req.method === 'POST') {
      const ip = getClientIp(req);
      if (!authLimiter.allow(`reg:${ip}`)) {
        sendJsonHttp(res, 429, { error: 'RATE_LIMITED', message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau.' });
        return;
      }
      const data = await readJsonBody(req, res);
      if (!data) return;
      try {
        const created = await db.registerUser({
          username: data.username,
          password: data.password,
          displayName: data.displayName,
          guestPlayerToken: data.guestPlayerToken || null,
        });
        res.setHeader('Set-Cookie', buildSessionCookie(created.sessionToken, { secure: isSecureCookieReq(req) }));
        logger.info('auth_register', { userId: created.user.id });
        sendJsonHttp(res, 201, { user: created.user });
      } catch (err) {
        if (err instanceof EconomyError) {
          sendJsonHttp(res, err.status, { error: err.code, message: err.message });
        } else {
          throw err;
        }
      }
      return;
    }

    if (pathname === '/api/v1/auth/login' && req.method === 'POST') {
      const ip = getClientIp(req);
      const data = await readJsonBody(req, res);
      if (!data) return;
      if (!authLimiter.allow(`login:${ip}:${String(data.username || '').toLowerCase()}`)) {
        sendJsonHttp(res, 429, { error: 'RATE_LIMITED', message: 'Thử đăng nhập quá nhiều lần, vui lòng chờ vài phút.' });
        return;
      }
      try {
        const logged = await db.loginUser({ username: data.username, password: data.password });
        res.setHeader('Set-Cookie', buildSessionCookie(logged.sessionToken, { secure: isSecureCookieReq(req) }));
        logger.info('auth_login', { userId: logged.user.id });
        sendJsonHttp(res, 200, { user: logged.user });
      } catch (err) {
        if (err instanceof EconomyError) {
          sendJsonHttp(res, err.status, { error: err.code, message: err.message });
        } else {
          throw err;
        }
      }
      return;
    }

    if (pathname === '/api/v1/auth/logout' && req.method === 'POST') {
      const token = getSessionTokenFromReq(req);
      await db.revokeSession(token);
      res.setHeader('Set-Cookie', buildSessionCookie('', { secure: isSecureCookieReq(req), clear: true }));
      sendJsonHttp(res, 200, { ok: true });
      return;
    }

    if (pathname === '/api/v1/users/me' && req.method === 'GET') {
      const user = await db.getUserBySession(getSessionTokenFromReq(req));
      if (!user) {
        sendJsonHttp(res, 401, { error: 'UNAUTHORIZED', message: 'Chưa đăng nhập.' });
        return;
      }
      sendJsonHttp(res, 200, { user });
      return;
    }

    if (pathname === '/api/v1/catalog' && req.method === 'GET') {
      const user = await db.getUserBySession(getSessionTokenFromReq(req));
      const items = await db.listCatalogForUser(user?.id || null);
      sendJsonHttp(res, 200, { items });
      return;
    }

    if (pathname === '/api/v1/wallet' && req.method === 'GET') {
      const user = await db.getUserBySession(getSessionTokenFromReq(req));
      if (!user) {
        sendJsonHttp(res, 401, { error: 'UNAUTHORIZED', message: 'Vui lòng đăng nhập.' });
        return;
      }
      const wallet = await db.getWalletWithTransactions(user.id);
      sendJsonHttp(res, 200, wallet);
      return;
    }

    if (pathname === '/api/v1/shop/purchases' && req.method === 'POST') {
      const user = await db.getUserBySession(getSessionTokenFromReq(req));
      if (!user) {
        sendJsonHttp(res, 401, { error: 'UNAUTHORIZED', message: 'Vui lòng đăng nhập để mua vật phẩm.' });
        return;
      }
      const data = await readJsonBody(req, res);
      if (!data) return;
      const idemKey = req.headers['idempotency-key'] || data.idempotencyKey;
      try {
        const receipt = await db.purchaseItem({ userId: user.id, itemId: data.itemId, idempotencyKey: idemKey });
        logger.info('shop_purchase', { userId: user.id, itemId: receipt.itemId, duplicate: receipt.duplicate });
        sendJsonHttp(res, receipt.duplicate ? 200 : 201, receipt);
      } catch (err) {
        if (err instanceof EconomyError) {
          sendJsonHttp(res, err.status, { error: err.code, message: err.message });
        } else {
          throw err;
        }
      }
      return;
    }

    if (pathname === '/api/v1/inventory' && req.method === 'GET') {
      const user = await db.getUserBySession(getSessionTokenFromReq(req));
      if (!user) {
        sendJsonHttp(res, 401, { error: 'UNAUTHORIZED', message: 'Vui lòng đăng nhập.' });
        return;
      }
      const inv = await db.getInventoryForUser(user.id);
      sendJsonHttp(res, 200, inv);
      return;
    }

    if (pathname === '/api/v1/inventory/equip' && req.method === 'POST') {
      const user = await db.getUserBySession(getSessionTokenFromReq(req));
      if (!user) {
        sendJsonHttp(res, 401, { error: 'UNAUTHORIZED', message: 'Vui lòng đăng nhập.' });
        return;
      }
      const data = await readJsonBody(req, res);
      if (!data) return;
      try {
        const equipped = await db.equipItem({ userId: user.id, itemId: data.itemId });
        sendJsonHttp(res, 200, { equipped });
      } catch (err) {
        if (err instanceof EconomyError) {
          sendJsonHttp(res, err.status, { error: err.code, message: err.message });
        } else {
          throw err;
        }
      }
      return;
    }

    if (pathname === '/api/health') {
      sendJsonHttp(res, 200, {
        ok: true,
        db: db.mode,
        roomsActive: activeRooms.size,
        matchmakingWaiting: randomQueue.length,
      });
      return;
    }

    if (pathname === '/api/rooms' && req.method === 'GET') {
      const waiting = await db.listPublicWaitingRooms();
      sendJsonHttp(res, 200, { rooms: waiting, db: db.mode });
      return;
    }

    if (pathname.startsWith('/api/rooms/') && req.method === 'GET') {
      const code = pathname.split('/')[3];
      const data = await db.getRoomWithMoves(code);
      if (!data) {
        sendJsonHttp(res, 404, { error: 'ROOM_NOT_FOUND', message: 'Không tìm thấy phòng.' });
        return;
      }
      sendJsonHttp(res, 200, sanitizeRoomDetail(data));
      return;
    }

    if (pathname === '/api/matches' && req.method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 15);
      const matches = await db.listRecentMatches(limit);
      sendJsonHttp(res, 200, { matches, db: db.mode });
      return;
    }

    if (pathname === '/api/leaderboard' && req.method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 15);
      const players = await db.getLeaderboard(limit);
      sendJsonHttp(res, 200, { players, db: db.mode });
      return;
    }

    if (pathname === '/api/rooms' && req.method === 'POST') {
      const ip = getClientIp(req);
      if (!roomPostLimiter.allow(ip)) {
        sendJsonHttp(res, 429, { error: 'RATE_LIMITED', message: 'Bạn tạo phòng quá nhanh, vui lòng thử lại sau.' });
        return;
      }
      const chunks = [];
      let bodyBytes = 0;
      let rejected = false;
      req.on('data', (chunk) => {
        if (rejected) return;
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        bodyBytes += buf.length;
        if (bodyBytes > MAX_POST_BODY_BYTES) {
          rejected = true;
          sendJsonHttp(res, 413, { error: 'PAYLOAD_TOO_LARGE', message: 'Dữ liệu gửi lên quá lớn.' });
          req.resume();
          return;
        }
        chunks.push(buf);
      });
      req.on('end', async () => {
        if (rejected || res.writableEnded) return;
        try {
          const raw = Buffer.concat(chunks).toString('utf8');
          const data = JSON.parse(raw || '{}');
          if (!data || typeof data !== 'object' || Array.isArray(data)) {
            sendJsonHttp(res, 400, { error: 'VALIDATION_ERROR', message: 'Dữ liệu yêu cầu không hợp lệ.' });
            return;
          }
          const { playerKey, issuedToken } = resolvePlayerCredentials(data.playerToken);
          if (countWaitingRoomsForPlayer(playerKey) >= MAX_WAITING_ROOMS_PER_PLAYER) {
            sendJsonHttp(res, 429, { error: 'TOO_MANY_ROOMS', message: 'Bạn đang có quá nhiều phòng chờ.' });
            return;
          }
          const name = cleanName(data.name, 'Anh Hùng');
          let code = makeRoomCode();
          for (let i = 0; i < 6 && (activeRooms.has(code) || (await db.getRoomWithMoves(code))); i++) code = makeRoomCode();
          await db.upsertPlayer(playerKey, name);
          const room = createMemoryRoom({
            code,
            visibility: data.visibility === 'public' ? 'public' : 'private',
            timeLimitSec: clampTimeSec(data.timeLimitSec),
            timeIncSec: clampIncSec(data.timeIncSec),
            whitePlayerId: playerKey,
            whiteName: name,
          });
          await db.createRoom(room);
          activeRooms.set(code, room);
          const resp = { code, room: serializeRoom(room) };
          if (issuedToken) resp.playerToken = issuedToken;
          sendJsonHttp(res, 201, resp);
        } catch (err) {
          console.error('[POST /api/rooms ERROR]', err.message);
          sendJsonHttp(res, 400, { error: 'VALIDATION_ERROR', message: 'Dữ liệu yêu cầu không hợp lệ.' });
        }
      });
      return;
    }

    if (isApi) {
      sendJsonHttp(res, 404, { error: 'RESOURCE_NOT_FOUND', message: 'Không tìm thấy endpoint.' });
      return;
    }
  } catch (err) {
    console.error('[API ERROR]', err);
    sendJsonHttp(res, 500, { error: 'INTERNAL_SERVER_ERROR', message: 'Lỗi xử lý máy chủ.' });
    return;
  }

  // Static serving from dist/ (production Railway container)
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Steppe Chess API running (run npm run build to generate dist/).');
    return;
  }
  const resolved = resolveStaticPath(
    DIST_DIR,
    pathname,
    (p) => fs.existsSync(p),
    (p) => fs.statSync(p).isDirectory()
  );
  if (resolved.status === 'forbidden') {
    sendJsonHttp(res, 403, { error: 'FORBIDDEN', message: 'Truy cập bị từ chối.' });
    return;
  }
  if (resolved.status === 'not_found') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const filePath = resolved.filePath;
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  if (ext === '.html') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
  } else if (ext) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const useGzip = COMPRESSIBLE_EXTS.has(ext) && /\bgzip\b/.test(acceptEnc);
  res.setHeader('Vary', 'Accept-Encoding');
  if (useGzip) {
    res.writeHead(200, { 'Content-Type': mime, 'Content-Encoding': 'gzip' });
    fs.createReadStream(filePath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(filePath).pipe(res);
  }
});

// WebSocket Server at /ws (Origin check + maxPayload + heartbeat + rate limit)
let nextSocketId = 1;
const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: MAX_WS_PAYLOAD_BYTES,
  verifyClient: ({ origin, req }, done) => {
    if (isOriginAllowed(origin, req.headers.host, ALLOWED_ORIGINS)) {
      done(true);
      return;
    }
    done(false, 403, 'Forbidden Origin');
  },
});

const heartbeatInterval = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    client.ping();
  }
}, HEARTBEAT_INTERVAL_MS);

function isSocketSeatOwner(ws, room) {
  if (!room || !ws.meta.color || !ws.meta.playerKey) return false;
  const seatKey = ws.meta.color === 'w' ? room.whitePlayerId : room.blackPlayerId;
  return safeEqualString(seatKey, ws.meta.playerKey);
}

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.meta = { id: nextSocketId++, playerKey: null, name: 'Kỳ thủ', roomCode: null, color: null };
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', async (raw) => {
    if (!wsMessageLimiter.allow(`ws:${ws.meta.id}`)) {
      sendJson(ws, { type: 'error', message: 'Bạn thao tác quá nhanh, vui lòng chậm lại.' });
      return;
    }
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    const type = msg.type;
    if (msg.name) ws.meta.name = cleanName(msg.name);

    try {
      if (type === 'create_room') {
        const { playerKey, issuedToken } = ensureWsPlayerKey(ws, msg.playerToken);
        await createAndJoinRoom(ws, {
          playerKey,
          issuedToken,
          name: ws.meta.name,
          timeLimitSec: msg.timeLimitSec,
          timeIncSec: msg.timeIncSec,
          visibility: msg.visibility || 'private',
        });
      } else if (type === 'join_room') {
        await handleJoinRoom(ws, {
          presentedToken: msg.playerToken,
          name: ws.meta.name,
          code: msg.code,
        });
      } else if (type === 'find_random') {
        removeFromQueue(ws);
        const { playerKey, issuedToken } = ensureWsPlayerKey(ws, msg.playerToken);
        const name = ws.meta.name;
        if (issuedToken) {
          sendJson(ws, { type: 'session_token', playerToken: issuedToken });
        }
        await db.upsertPlayer(playerKey, name);

        // Try matching with an existing queued player first!
        while (randomQueue.length > 0) {
          const opp = randomQueue.shift();
          if (opp.ws.readyState !== 1 || safeEqualString(opp.playerKey, playerKey)) continue;
          const room = await createAndJoinRoom(opp.ws, {
            playerKey: opp.playerKey,
            name: opp.name,
            timeLimitSec: msg.timeLimitSec ?? opp.timeLimitSec ?? 600,
            timeIncSec: msg.timeIncSec ?? opp.timeIncSec ?? 0,
            visibility: 'public',
          });
          if (!room) continue;
          await handleJoinRoom(ws, { playerKey, name, code: room.code });
          return;
        }
        // Or join an open public waiting room in memory!
        for (const r of activeRooms.values()) {
          if (r.status === 'waiting' && r.visibility === 'public' && !safeEqualString(r.whitePlayerId, playerKey) && !r.blackPlayerId) {
            await handleJoinRoom(ws, { playerKey, name, code: r.code });
            return;
          }
        }
        // Fallback: check persisted public waiting rooms in DB (e.g. after server restart!)
        const dbWaiting = await db.listPublicWaitingRooms();
        for (const wr of dbWaiting) {
          const loaded = await getOrLoadRoom(wr.code);
          if (loaded && loaded.status === 'waiting' && !loaded.blackPlayerId && !safeEqualString(loaded.whitePlayerId, playerKey)) {
            await handleJoinRoom(ws, { playerKey, name, code: loaded.code });
            return;
          }
        }
        // Otherwise join random queue AND create no orphan room yet
        randomQueue.push({
          ws,
          playerKey,
          name,
          timeLimitSec: clampTimeSec(msg.timeLimitSec ?? 600),
          timeIncSec: clampIncSec(msg.timeIncSec ?? 0),
        });
        sendJson(ws, { type: 'matchmaking_waiting', queueSize: randomQueue.length });
      } else if (type === 'cancel_random') {
        removeFromQueue(ws);
        sendJson(ws, { type: 'matchmaking_cancelled' });
      } else if (type === 'make_move') {
        const room = activeRooms.get(ws.meta.roomCode);
        if (!room || room.status !== 'playing' || !isSocketSeatOwner(ws, room)) return;
        // Idempotent duplicate protection: if client retried an already-applied move ply, resync safely
        if (Number.isInteger(msg.expectedPly) && msg.expectedPly !== room.moves.length) {
          sendJson(ws, { type: 'room_state', room: serializeRoom(room) });
          return;
        }
        if (room.chess.turn() !== ws.meta.color) {
          sendJson(ws, { type: 'error', message: 'Chưa tới lượt bạn!' });
          return;
        }
        const winnerOnTime = tickRoomClock(room);
        if (winnerOnTime) {
          await finishRoom(room, winnerOnTime, 'TIMEOUT');
          return;
        }
        let moved;
        try {
          moved = room.chess.move({ from: msg.from, to: msg.to, promotion: msg.promotion || 'q' });
        } catch {
          moved = null;
        }
        if (!moved) {
          sendJson(ws, { type: 'error', message: 'Nước đi không hợp lệ.' });
          return;
        }
        if (room.timeLimitSec > 0 && room.timeIncSec > 0) {
          if (moved.color === 'w') room.whiteMs += room.timeIncSec * 1000;
          else room.blackMs += room.timeIncSec * 1000;
        }
        room.fen = room.chess.fen();
        room.turn = room.chess.turn();
        const entry = {
          ply: room.moves.length + 1,
          color: moved.color,
          from: moved.from,
          to: moved.to,
          promotion: moved.promotion || null,
          san: moved.san,
          fenAfter: room.fen,
        };
        room.moves.push(entry);
        room.lastActivityAt = Date.now();
        try {
          await db.recordMoveAndUpdateRoom(room.code, entry, room);
        } catch (err) {
          room.moves.pop();
          throw err;
        }

        broadcastRoom(room, {
          type: 'move_applied',
          move: entry,
          room: serializeRoom(room),
        });

        if (room.chess.isCheckmate()) {
          await finishRoom(room, moved.color, 'CHECKMATE');
        } else if (room.chess.isStalemate()) {
          await finishRoom(room, null, 'STALEMATE');
        } else if (room.chess.isDraw()) {
          await finishRoom(room, null, 'DRAW');
        }
      } else if (type === 'resign') {
        const room = activeRooms.get(ws.meta.roomCode);
        if (!room || room.status !== 'playing' || !isSocketSeatOwner(ws, room)) return;
        const winner = ws.meta.color === 'w' ? 'b' : 'w';
        await finishRoom(room, winner, 'RESIGN');
      } else if (type === 'rematch') {
        const room = activeRooms.get(ws.meta.roomCode);
        if (!room || room.status !== 'finished' || !isSocketSeatOwner(ws, room)) return;
        room.rematchVotes[ws.meta.color] = true;
        if (room.rematchVotes.w && room.rematchVotes.b) {
          // Swap colors cleanly & reset board!
          const oldW = { id: room.whitePlayerId, name: room.whiteName, sock: room.sockets.w };
          const oldB = { id: room.blackPlayerId, name: room.blackName, sock: room.sockets.b };
          room.whitePlayerId = oldB.id;
          room.whiteName = oldB.name;
          room.sockets.w = oldB.sock;
          room.blackPlayerId = oldW.id;
          room.blackName = oldW.name;
          room.sockets.b = oldW.sock;
          if (room.sockets.w) room.sockets.w.meta.color = 'w';
          if (room.sockets.b) room.sockets.b.meta.color = 'b';
          room.chess = new Chess();
          room.fen = room.chess.fen();
          room.turn = 'w';
          room.moves = [];
          room.status = 'playing';
          room.winnerColor = null;
          room.endReason = null;
          room.whiteMs = room.timeLimitSec * 1000;
          room.blackMs = room.timeLimitSec * 1000;
          room.lastTickAt = room.timeLimitSec > 0 ? Date.now() : null;
          room.rematchVotes = { w: false, b: false };
          if (room.disconnectedAt) room.disconnectedAt = { w: null, b: null };
          room.lastActivityAt = Date.now();
          await db.resetRoomForRematch(room);
          if (room.sockets.w) sendJson(room.sockets.w, { type: 'room_joined', color: 'w', room: serializeRoom(room) });
          if (room.sockets.b) sendJson(room.sockets.b, { type: 'room_joined', color: 'b', room: serializeRoom(room) });
        } else {
          broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        }
      } else if (type === 'leave_room') {
        removeFromQueue(ws);
        detachSocketFromRoom(ws);
      }
    } catch (err) {
      console.error('[WS ERROR]', err);
      sendJson(ws, { type: 'error', message: 'Lỗi xử lý máy chủ.' });
    }
  });

  ws.on('close', () => {
    removeFromQueue(ws);
    detachSocketFromRoom(ws);
  });
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`[Steppe Chess Server] Shutting down (${signal})...`);
  clearInterval(clockInterval);
  clearInterval(heartbeatInterval);
  const failsafe = setTimeout(() => process.exit(1), 5000);
  failsafe.unref();
  try {
    for (const client of wss.clients) {
      try {
        client.close(1001, 'Server shutting down');
      } catch {
        // Ignore close errors
      }
    }
    await new Promise((resolve) => wss.close(() => resolve()));
    await new Promise((resolve) => server.close(() => resolve()));
    await db.close();
    clearTimeout(failsafe);
    process.exit(0);
  } catch (err) {
    console.error('[SHUTDOWN ERROR]', err);
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

try {
  await db.init();
} catch (err) {
  console.error('[FATAL] Database initialization failed:', err.message);
  process.exit(1);
}
server.listen(PORT, '0.0.0.0', () => {
  console.info(`[Steppe Chess Server] Listening on http://0.0.0.0:${PORT} (DB: ${db.mode})`);
});

