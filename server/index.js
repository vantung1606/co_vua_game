import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Chess } from 'chess.js';
import { ChessDatabase } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 8080);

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
function makeRoomCode() {
  let out = '';
  for (let i = 0; i < 6; i++) out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return out;
}

const cleanName = (s, fallback = 'Kỳ thủ') => String(s || fallback).trim().slice(0, 28) || fallback;
const cleanPlayerId = (s) => {
  const id = String(s || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return id.length >= 4 ? id : `p_${Math.random().toString(36).slice(2, 12)}`;
};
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
    rematchVotes: { w: false, b: false },
    createdAt: Date.now(),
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
    rematchVotes: { w: false, b: false },
    createdAt: Date.now(),
  };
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
  if (room.status === 'finished') return;
  room.status = 'finished';
  room.winnerColor = winnerColor;
  room.endReason = endReason;
  room.lastTickAt = null;
  await db.updateRoom(room);
  await db.recordMatchFinish({ room, pgn: room.chess.pgn(), totalMoves: room.moves.length });
  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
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
  if (room.sockets.w === ws) room.sockets.w = null;
  if (room.sockets.b === ws) room.sockets.b = null;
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

async function createAndJoinRoom(ws, { playerId, name, timeLimitSec, timeIncSec, visibility }) {
  removeFromQueue(ws);
  detachSocketFromRoom(ws);

  let code = makeRoomCode();
  for (let i = 0; i < 6 && (activeRooms.has(code) || (await db.getRoomWithMoves(code))); i++) {
    code = makeRoomCode();
  }
  const tLim = clampTimeSec(timeLimitSec);
  const tInc = clampIncSec(timeIncSec);
  await db.upsertPlayer(playerId, name);
  const room = createMemoryRoom({ code, visibility, timeLimitSec: tLim, timeIncSec: tInc, whitePlayerId: playerId, whiteName: name });
  room.sockets.w = ws;
  activeRooms.set(code, room);
  await db.createRoom(room);

  ws.meta.roomCode = code;
  ws.meta.color = 'w';
  sendJson(ws, { type: 'room_joined', color: 'w', room: serializeRoom(room) });
  return room;
}

async function handleJoinRoom(ws, { playerId, name, code }) {
  removeFromQueue(ws);
  const cleanCode = String(code || '').toUpperCase().trim();
  const room = await getOrLoadRoom(cleanCode);
  if (!room) {
    sendJson(ws, { type: 'error', message: `Không tìm thấy phòng mã "${cleanCode}".` });
    return;
  }
  await db.upsertPlayer(playerId, name);
  detachSocketFromRoom(ws);

  // Reconnect existing seat cleanly if playerId matches!
  let seat = null;
  if (room.whitePlayerId === playerId) {
    seat = 'w';
    room.whiteName = name;
  } else if (room.blackPlayerId === playerId) {
    seat = 'b';
    room.blackName = name;
  } else if (!room.blackPlayerId && room.status === 'waiting') {
    seat = 'b';
    room.blackPlayerId = playerId;
    room.blackName = name;
    room.status = 'playing';
    room.lastTickAt = room.timeLimitSec > 0 ? Date.now() : null;
  } else {
    sendJson(ws, { type: 'error', message: 'Phòng này đã đủ 2 người chơi hoặc đã kết thúc.' });
    return;
  }

  room.sockets[seat] = ws;
  ws.meta.roomCode = room.code;
  ws.meta.color = seat;
  await db.updateRoom(room);

  sendJson(ws, { type: 'room_joined', color: seat, room: serializeRoom(room) });
  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
}

// Periodically check active room clocks on server (authoritative timeout!)
setInterval(async () => {
  const now = Date.now();
  for (const room of activeRooms.values()) {
    if (room.status === 'playing' && room.timeLimitSec > 0) {
      const winner = tickRoomClock(room, now);
      if (winner) {
        await finishRoom(room, winner, 'TIMEOUT');
      }
    }
  }
}, 1000);

// HTTP server serving REST API + built Vite dist/
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        ok: true,
        db: db.mode,
        roomsActive: activeRooms.size,
        matchmakingWaiting: randomQueue.length,
      }));
      return;
    }

    if (pathname === '/api/rooms' && req.method === 'GET') {
      const waiting = await db.listPublicWaitingRooms();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ rooms: waiting, db: db.mode }));
      return;
    }

    if (pathname.startsWith('/api/rooms/') && req.method === 'GET') {
      const code = pathname.split('/')[3];
      const data = await db.getRoomWithMoves(code);
      if (!data) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Room not found' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
      return;
    }

    if (pathname === '/api/matches' && req.method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 15);
      const matches = await db.listRecentMatches(limit);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ matches, db: db.mode }));
      return;
    }

    if (pathname === '/api/leaderboard' && req.method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 15);
      const players = await db.getLeaderboard(limit);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ players, db: db.mode }));
      return;
    }

    if (pathname === '/api/rooms' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 8192) req.destroy(); });
      req.on('end', async () => {
        try {
          const data = JSON.parse(body || '{}');
          const playerId = cleanPlayerId(data.playerId);
          const name = cleanName(data.name, 'Anh Hùng');
          let code = makeRoomCode();
          for (let i = 0; i < 6 && (activeRooms.has(code) || (await db.getRoomWithMoves(code))); i++) code = makeRoomCode();
          await db.upsertPlayer(playerId, name);
          const room = createMemoryRoom({
            code,
            visibility: data.visibility === 'public' ? 'public' : 'private',
            timeLimitSec: clampTimeSec(data.timeLimitSec),
            timeIncSec: clampIncSec(data.timeIncSec),
            whitePlayerId: playerId,
            whiteName: name,
          });
          activeRooms.set(code, room);
          await db.createRoom(room);
          res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ code, room: serializeRoom(room) }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: err.message }));
        }
      });
      return;
    }
  } catch (err) {
    console.error('[API ERROR]', err);
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Internal server error' }));
    return;
  }

  // Static serving from dist/ (production Railway container)
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Steppe Chess API running (run npm run build to generate dist/).');
    return;
  }
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  if (ext === '.html') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  } else if (ext) {
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
  }
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(filePath).pipe(res);
});

// WebSocket Server at /ws
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => {
  ws.meta = { playerId: null, name: 'Kỳ thủ', roomCode: null, color: null };

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    const type = msg?.type;
    if (msg.playerId) ws.meta.playerId = cleanPlayerId(msg.playerId);
    if (msg.name) ws.meta.name = cleanName(msg.name);

    try {
      if (type === 'create_room') {
        await createAndJoinRoom(ws, {
          playerId: ws.meta.playerId || cleanPlayerId(''),
          name: ws.meta.name,
          timeLimitSec: msg.timeLimitSec,
          timeIncSec: msg.timeIncSec,
          visibility: msg.visibility || 'private',
        });
      } else if (type === 'join_room') {
        await handleJoinRoom(ws, {
          playerId: ws.meta.playerId || cleanPlayerId(''),
          name: ws.meta.name,
          code: msg.code,
        });
      } else if (type === 'find_random') {
        removeFromQueue(ws);
        const playerId = ws.meta.playerId || cleanPlayerId('');
        const name = ws.meta.name;
        ws.meta.playerId = playerId;
        await db.upsertPlayer(playerId, name);

        // Try matching with an existing queued player first!
        while (randomQueue.length > 0) {
          const opp = randomQueue.shift();
          if (opp.ws.readyState !== 1 || opp.playerId === playerId) continue;
          const room = await createAndJoinRoom(opp.ws, {
            playerId: opp.playerId,
            name: opp.name,
            timeLimitSec: msg.timeLimitSec ?? opp.timeLimitSec ?? 600,
            timeIncSec: msg.timeIncSec ?? opp.timeIncSec ?? 0,
            visibility: 'public',
          });
          await handleJoinRoom(ws, { playerId, name, code: room.code });
          return;
        }
        // Or join an open public waiting room in DB/memory!
        for (const r of activeRooms.values()) {
          if (r.status === 'waiting' && r.visibility === 'public' && r.whitePlayerId !== playerId && !r.blackPlayerId) {
            await handleJoinRoom(ws, { playerId, name, code: r.code });
            return;
          }
        }
        // Otherwise join random queue AND create no orphan room yet
        randomQueue.push({
          ws,
          playerId,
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
        if (!room || room.status !== 'playing') return;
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
        await db.appendMove(room.code, entry);
        await db.updateRoom(room);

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
        if (!room || room.status !== 'playing' || !ws.meta.color) return;
        const winner = ws.meta.color === 'w' ? 'b' : 'w';
        await finishRoom(room, winner, 'RESIGN');
      } else if (type === 'rematch') {
        const room = activeRooms.get(ws.meta.roomCode);
        if (!room || room.status !== 'finished' || !ws.meta.color) return;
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
          await db.clearRoomMoves(room.code);
          await db.updateRoom(room);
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

await db.init();
server.listen(PORT, '0.0.0.0', () => {
  console.info(`[Steppe Chess Server] Listening on http://0.0.0.0:${PORT} (DB: ${db.mode})`);
});

