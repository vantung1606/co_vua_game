import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

import { sanitizeLeaderboardPlayer, sanitizeMatchPublic } from './security.js';
import { runMigrations } from './db/migrate.js';
import {
  SESSION_TTL_MS,
  STARTING_WALLET_COINS,
  deriveUserPlayerId,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  normalizeUsername,
  sanitizeUserProfile,
  validateCredentials,
  verifyPassword,
} from './modules/auth.js';
import {
  DEFAULT_CATALOG_ITEMS,
  EconomyError,
  MATCH_REWARDS,
  VALID_SLOTS,
  formatCatalogItem,
} from './modules/economy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');

const { Pool } = pg;

export function resolvePgSslConfig(env = process.env) {
  if (env.DATABASE_SSL === 'false') return false;
  if (env.DATABASE_CA_CERT) {
    return {
      ca: env.DATABASE_CA_CERT.replace(/\\n/g, '\n'),
      rejectUnauthorized: true,
    };
  }
  if (env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false') {
    console.warn('[DB] TLS certificate verification disabled via DATABASE_SSL_REJECT_UNAUTHORIZED=false');
    return { rejectUnauthorized: false };
  }
  if (env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true') {
    return { rejectUnauthorized: true };
  }
  if (env.DATABASE_URL) {
    try {
      const host = new URL(env.DATABASE_URL).hostname.toLowerCase();
      if (host.endsWith('.railway.internal')) {
        return false;
      }
      if (host.endsWith('.rlwy.net') || host.endsWith('.railway.app')) {
        console.warn('[DB] Railway managed proxy detected — using TLS with rejectUnauthorized: false (set DATABASE_CA_CERT to enforce verification).');
        return { rejectUnauthorized: false };
      }
    } catch {
      // Fall through to strict default
    }
  }
  return { rejectUnauthorized: true };
}

export class ChessDatabase {
  constructor() {
    this.mode = process.env.DATABASE_URL ? 'postgres' : 'local-json';
    this.dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : DEFAULT_DATA_DIR;
    this.jsonPath = path.join(this.dataDir, 'chess_db.json');
    this.pool = null;
    this.store = null;
    this.saveTimer = null;
  }

  async withTransaction(fn) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async init() {
    if (this.mode === 'postgres') {
      try {
        this.pool = new Pool({
          connectionString: process.env.DATABASE_URL,
          ssl: resolvePgSslConfig(process.env),
          max: 10,
        });
        await this.pool.query('SELECT 1');
        const applied = await runMigrations(this.pool);
        console.info(`[DB] Connected to PostgreSQL (migrations applied: ${applied.length}).`);
        return;
      } catch (err) {
        const allowFallback =
          process.env.NODE_ENV !== 'production' && process.env.ALLOW_JSON_FALLBACK === 'true';
        if (this.pool) {
          await this.pool.end().catch(() => {});
          this.pool = null;
        }
        if (!allowFallback) {
          throw new Error(`PostgreSQL initialization failed (fail-fast): ${err.message}`);
        }
        console.warn('[DB] PostgreSQL unavailable, falling back to local-json (dev opt-in):', err.message);
        this.mode = 'local-json';
      }
    }

    fs.mkdirSync(this.dataDir, { recursive: true });
    if (fs.existsSync(this.jsonPath)) {
      try {
        this.store = JSON.parse(fs.readFileSync(this.jsonPath, 'utf8'));
      } catch {
        this.store = null;
      }
    }
    if (!this.store) {
      this.store = {
        players: {},
        rooms: {},
        roomMoves: {},
        matchHistory: [],
        users: {},
        sessions: {},
        wallets: {},
        walletTransactions: [],
        inventory: {},
        equipped: {},
        nextMatchId: 1,
        nextMoveId: 1,
        nextUserId: 1,
        nextTxId: 1,
      };
      this.flushJsonNow();
    } else {
      // Upgrade older local-json stores safely without losing existing games
      this.store.users ||= {};
      this.store.sessions ||= {};
      this.store.wallets ||= {};
      this.store.walletTransactions ||= [];
      this.store.inventory ||= {};
      this.store.equipped ||= {};
      this.store.nextUserId ||= 1;
      this.store.nextTxId ||= 1;
    }
    console.info(`[DB] Using persistent local JSON store at ${this.jsonPath}`);
  }

  async close() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.mode === 'local-json') {
      this.flushJsonNow();
      return;
    }
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }

  async createPostgresSchema() {
    return runMigrations(this.pool);
  }

  scheduleJsonSave() {
    if (this.mode !== 'local-json') return;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushJsonNow();
    }, 150);
  }

  flushJsonNow() {
    if (this.mode !== 'local-json' || !this.store) return;
    try {
      const tmp = `${this.jsonPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2));
      fs.renameSync(tmp, this.jsonPath);
    } catch (err) {
      console.error('[DB] Failed writing JSON store:', err.message);
    }
  }

  async upsertPlayer(playerId, displayName) {
    const cleanName = String(displayName || 'Kỳ thủ').trim().slice(0, 32) || 'Kỳ thủ';
    if (this.mode === 'postgres') {
      await this.pool.query(
        `INSERT INTO players (player_id, display_name, last_seen_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (player_id) DO UPDATE SET display_name = EXCLUDED.display_name, last_seen_at = NOW()`,
        [playerId, cleanName]
      );
      return;
    }
    const existing = this.store.players[playerId];
    if (existing) {
      existing.display_name = cleanName;
      existing.last_seen_at = new Date().toISOString();
    } else {
      this.store.players[playerId] = {
        player_id: playerId,
        display_name: cleanName,
        wins: 0,
        losses: 0,
        draws: 0,
        created_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
      };
    }
    this.scheduleJsonSave();
  }

  async createRoom(room) {
    if (this.mode === 'postgres') {
      await this.pool.query(
        `INSERT INTO rooms (
          code, status, visibility, time_limit_sec, time_inc_sec, fen, turn,
          white_player_id, white_name, black_player_id, black_name,
          white_ms, black_ms, last_tick_at, winner_color, end_reason
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          room.code, room.status, room.visibility, room.timeLimitSec, room.timeIncSec,
          room.fen, room.turn, room.whitePlayerId, room.whiteName,
          room.blackPlayerId, room.blackName, room.whiteMs, room.blackMs,
          room.lastTickAt, room.winnerColor || null, room.endReason || null,
        ]
      );
      return;
    }
    this.store.rooms[room.code] = {
      code: room.code,
      status: room.status,
      visibility: room.visibility,
      time_limit_sec: room.timeLimitSec,
      time_inc_sec: room.timeIncSec,
      fen: room.fen,
      turn: room.turn,
      white_player_id: room.whitePlayerId,
      white_name: room.whiteName,
      black_player_id: room.blackPlayerId,
      black_name: room.blackName,
      white_ms: room.whiteMs,
      black_ms: room.blackMs,
      last_tick_at: room.lastTickAt,
      winner_color: room.winnerColor || null,
      end_reason: room.endReason || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.store.roomMoves[room.code] = [];
    this.scheduleJsonSave();
  }

  applyUpdateRoomMemory(room) {
    const existing = this.store.rooms[room.code];
    if (!existing) return;
    Object.assign(existing, {
      status: room.status,
      visibility: room.visibility,
      time_limit_sec: room.timeLimitSec,
      time_inc_sec: room.timeIncSec,
      fen: room.fen,
      turn: room.turn,
      white_player_id: room.whitePlayerId,
      white_name: room.whiteName,
      black_player_id: room.blackPlayerId,
      black_name: room.blackName,
      white_ms: Math.max(0, Math.round(room.whiteMs)),
      black_ms: Math.max(0, Math.round(room.blackMs)),
      last_tick_at: room.lastTickAt,
      winner_color: room.winnerColor || null,
      end_reason: room.endReason || null,
      updated_at: new Date().toISOString(),
    });
  }

  getUpdateRoomSql() {
    return `UPDATE rooms SET
      status=$2, visibility=$3, time_limit_sec=$4, time_inc_sec=$5, fen=$6, turn=$7,
      white_player_id=$8, white_name=$9, black_player_id=$10, black_name=$11,
      white_ms=$12, black_ms=$13, last_tick_at=$14, winner_color=$15, end_reason=$16,
      updated_at=NOW()
     WHERE code=$1`;
  }

  getUpdateRoomParams(room) {
    return [
      room.code, room.status, room.visibility, room.timeLimitSec, room.timeIncSec,
      room.fen, room.turn, room.whitePlayerId, room.whiteName,
      room.blackPlayerId, room.blackName, Math.max(0, Math.round(room.whiteMs)),
      Math.max(0, Math.round(room.blackMs)), room.lastTickAt,
      room.winnerColor || null, room.endReason || null,
    ];
  }

  async updateRoom(room) {
    if (this.mode === 'postgres') {
      await this.pool.query(this.getUpdateRoomSql(), this.getUpdateRoomParams(room));
      return;
    }
    this.applyUpdateRoomMemory(room);
    this.scheduleJsonSave();
  }

  async recordMoveAndUpdateRoom(code, move, room) {
    if (this.mode === 'postgres') {
      await this.withTransaction(async (client) => {
        await client.query(
          `INSERT INTO room_moves (room_code, ply, color, from_sq, to_sq, promotion, san, fen_after)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [code, move.ply, move.color, move.from, move.to, move.promotion || null, move.san, move.fenAfter]
        );
        await client.query(this.getUpdateRoomSql(), this.getUpdateRoomParams(room));
      });
      return;
    }
    if (!this.store.roomMoves[code]) this.store.roomMoves[code] = [];
    this.store.roomMoves[code].push({
      id: this.store.nextMoveId++,
      room_code: code,
      ply: move.ply,
      color: move.color,
      from_sq: move.from,
      to_sq: move.to,
      promotion: move.promotion || null,
      san: move.san,
      fen_after: move.fenAfter,
      played_at: new Date().toISOString(),
    });
    this.applyUpdateRoomMemory(room);
    this.scheduleJsonSave();
  }

  async resetRoomForRematch(room) {
    if (this.mode === 'postgres') {
      await this.withTransaction(async (client) => {
        await client.query('DELETE FROM room_moves WHERE room_code=$1', [room.code]);
        await client.query(this.getUpdateRoomSql(), this.getUpdateRoomParams(room));
      });
      return;
    }
    this.store.roomMoves[room.code] = [];
    this.applyUpdateRoomMemory(room);
    this.scheduleJsonSave();
  }

  async clearRoomMoves(code) {
    if (this.mode === 'postgres') {
      await this.pool.query('DELETE FROM room_moves WHERE room_code=$1', [code]);
      return;
    }
    this.store.roomMoves[code] = [];
    this.scheduleJsonSave();
  }

  async appendMove(code, move) {
    if (this.mode === 'postgres') {
      await this.pool.query(
        `INSERT INTO room_moves (room_code, ply, color, from_sq, to_sq, promotion, san, fen_after)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [code, move.ply, move.color, move.from, move.to, move.promotion || null, move.san, move.fenAfter]
      );
      return;
    }
    if (!this.store.roomMoves[code]) this.store.roomMoves[code] = [];
    this.store.roomMoves[code].push({
      id: this.store.nextMoveId++,
      room_code: code,
      ply: move.ply,
      color: move.color,
      from_sq: move.from,
      to_sq: move.to,
      promotion: move.promotion || null,
      san: move.san,
      fen_after: move.fenAfter,
      played_at: new Date().toISOString(),
    });
    this.scheduleJsonSave();
  }

  async getRoomWithMoves(code) {
    const clean = String(code || '').toUpperCase();
    if (this.mode === 'postgres') {
      const rr = await this.pool.query('SELECT * FROM rooms WHERE code=$1', [clean]);
      if (!rr.rows.length) return null;
      const mr = await this.pool.query(
        'SELECT ply, color, from_sq, to_sq, promotion, san, fen_after, played_at FROM room_moves WHERE room_code=$1 ORDER BY ply ASC',
        [clean]
      );
      return { room: rr.rows[0], moves: mr.rows };
    }
    const room = this.store.rooms[clean];
    if (!room) return null;
    return { room, moves: this.store.roomMoves[clean] || [] };
  }

  async listPublicWaitingRooms() {
    if (this.mode === 'postgres') {
      const r = await this.pool.query(
        `SELECT code, visibility, time_limit_sec, time_inc_sec, white_name, created_at
         FROM rooms
         WHERE status='waiting' AND visibility='public'
         ORDER BY created_at DESC
         LIMIT 20`
      );
      return r.rows;
    }
    return Object.values(this.store.rooms)
      .filter((r) => r.status === 'waiting' && r.visibility === 'public')
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, 20)
      .map((r) => ({
        code: r.code,
        visibility: r.visibility,
        time_limit_sec: r.time_limit_sec,
        time_inc_sec: r.time_inc_sec,
        white_name: r.white_name,
        created_at: r.created_at,
      }));
  }

  async recordMatchFinish({ room, pgn, totalMoves }) {
    // Note: total_moves currently persists ply count (room.moves.length) for backward compatibility.
    const timeControl = room.timeLimitSec > 0
      ? `${Math.floor(room.timeLimitSec / 60)}+${room.timeIncSec}`
      : '∞';

    if (this.mode === 'postgres') {
      let matchHistoryId = null;
      await this.withTransaction(async (client) => {
        await client.query(this.getUpdateRoomSql(), this.getUpdateRoomParams(room));
        const mhRes = await client.query(
          `INSERT INTO match_history (
            room_code, white_player_id, white_name, black_player_id, black_name,
            winner_color, end_reason, total_moves, pgn, time_control
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
          RETURNING id`,
          [
            room.code,
            room.whitePlayerId || null,
            room.whiteName || 'Anh Hùng',
            room.blackPlayerId || null,
            room.blackName || 'Quân Xương',
            room.winnerColor || null,
            room.endReason || 'FINISHED',
            totalMoves,
            pgn || '',
            timeControl,
          ]
        );
        matchHistoryId = mhRes.rows[0]?.id ?? null;
        if (room.winnerColor === 'w') {
          if (room.whitePlayerId) await client.query('UPDATE players SET wins = wins + 1 WHERE player_id=$1', [room.whitePlayerId]);
          if (room.blackPlayerId) await client.query('UPDATE players SET losses = losses + 1 WHERE player_id=$1', [room.blackPlayerId]);
        } else if (room.winnerColor === 'b') {
          if (room.blackPlayerId) await client.query('UPDATE players SET wins = wins + 1 WHERE player_id=$1', [room.blackPlayerId]);
          if (room.whitePlayerId) await client.query('UPDATE players SET losses = losses + 1 WHERE player_id=$1', [room.whitePlayerId]);
        } else {
          if (room.whitePlayerId) await client.query('UPDATE players SET draws = draws + 1 WHERE player_id=$1', [room.whitePlayerId]);
          if (room.blackPlayerId) await client.query('UPDATE players SET draws = draws + 1 WHERE player_id=$1', [room.blackPlayerId]);
        }

        // Server-authoritative play-earned coin rewards (idempotent per match_history.id)
        const rewardEntries = [
          [room.whitePlayerId, room.winnerColor === 'w' ? 'win' : room.winnerColor === 'b' ? 'loss' : 'draw'],
          [room.blackPlayerId, room.winnerColor === 'b' ? 'win' : room.winnerColor === 'w' ? 'loss' : 'draw'],
        ];
        for (const [pid, outcome] of rewardEntries) {
          if (!pid) continue;
          const uRes = await client.query('SELECT id FROM users WHERE player_id = $1', [pid]);
          const userId = uRes.rows[0]?.id;
          if (!userId) continue;
          await this.applyWalletDeltaTx(client, {
            userId,
            amount: MATCH_REWARDS[outcome] || MATCH_REWARDS.loss,
            txType: `match_${outcome}`,
            refId: `${room.code}#${matchHistoryId}`,
            idempotencyKey: `match_reward:${matchHistoryId}:${userId}`,
          });
        }
      });
      return matchHistoryId;
    }

    this.applyUpdateRoomMemory(room);
    const matchId = this.store.nextMatchId++;
    this.store.matchHistory.unshift({
      id: matchId,
      room_code: room.code,
      white_player_id: room.whitePlayerId || null,
      white_name: room.whiteName || 'Anh Hùng',
      black_player_id: room.blackPlayerId || null,
      black_name: room.blackName || 'Quân Xương',
      winner_color: room.winnerColor || null,
      end_reason: room.endReason || 'FINISHED',
      total_moves: totalMoves,
      pgn: pgn || '',
      time_control: timeControl,
      finished_at: new Date().toISOString(),
    });
    if (this.store.matchHistory.length > 200) this.store.matchHistory.length = 200;

    const bump = (pid, field) => {
      if (pid && this.store.players[pid]) this.store.players[pid][field] += 1;
    };
    if (room.winnerColor === 'w') { bump(room.whitePlayerId, 'wins'); bump(room.blackPlayerId, 'losses'); }
    else if (room.winnerColor === 'b') { bump(room.blackPlayerId, 'wins'); bump(room.whitePlayerId, 'losses'); }
    else { bump(room.whitePlayerId, 'draws'); bump(room.blackPlayerId, 'draws'); }

    const rewardEntries = [
      [room.whitePlayerId, room.winnerColor === 'w' ? 'win' : room.winnerColor === 'b' ? 'loss' : 'draw'],
      [room.blackPlayerId, room.winnerColor === 'b' ? 'win' : room.winnerColor === 'w' ? 'loss' : 'draw'],
    ];
    for (const [pid, outcome] of rewardEntries) {
      if (!pid) continue;
      const user = Object.values(this.store.users).find((u) => u.player_id === pid);
      if (!user) continue;
      this.applyWalletDeltaJson({
        userId: user.id,
        amount: MATCH_REWARDS[outcome] || MATCH_REWARDS.loss,
        txType: `match_${outcome}`,
        refId: `${room.code}#${matchId}`,
        idempotencyKey: `match_reward:${matchId}:${user.id}`,
      });
    }
    this.scheduleJsonSave();
    return matchId;
  }

  // ---- Auth, Wallet, Shop & Inventory (PostgreSQL transactional + local-json parity) ----

  getDefaultEquippedMap() {
    const out = {};
    for (const item of DEFAULT_CATALOG_ITEMS) {
      if (item.is_default) out[item.slot] = item.item_id;
    }
    return out;
  }

  async applyWalletDeltaTx(client, { userId, amount, txType, refId = null, idempotencyKey }) {
    const existing = await client.query(
      'SELECT id, amount, balance_after, tx_type, ref_id, created_at FROM wallet_transactions WHERE idempotency_key = $1',
      [idempotencyKey]
    );
    if (existing.rows.length > 0) {
      return { duplicate: true, tx: existing.rows[0] };
    }
    const wRes = await client.query(
      'SELECT balance FROM player_wallets WHERE user_id = $1 FOR UPDATE',
      [userId]
    );
    const curBal = Number(wRes.rows[0]?.balance ?? 0);
    const nextBal = curBal + Number(amount);
    if (nextBal < 0) {
      throw new EconomyError('INSUFFICIENT_BALANCE', 'Không đủ xu để mua vật phẩm này.', 409);
    }
    await client.query(
      'UPDATE player_wallets SET balance = $2, updated_at = NOW() WHERE user_id = $1',
      [userId, nextBal]
    );
    const txRes = await client.query(
      `INSERT INTO wallet_transactions (user_id, amount, balance_after, tx_type, ref_id, idempotency_key)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, amount, balance_after, tx_type, ref_id, created_at`,
      [userId, amount, nextBal, txType, refId, idempotencyKey]
    );
    return { duplicate: false, tx: txRes.rows[0] };
  }

  applyWalletDeltaJson({ userId, amount, txType, refId = null, idempotencyKey }) {
    const existing = this.store.walletTransactions.find((t) => t.idempotency_key === idempotencyKey);
    if (existing) {
      return { duplicate: true, tx: existing };
    }
    const wallet = this.store.wallets[userId];
    const curBal = Number(wallet?.balance ?? 0);
    const nextBal = curBal + Number(amount);
    if (nextBal < 0) {
      throw new EconomyError('INSUFFICIENT_BALANCE', 'Không đủ xu để mua vật phẩm này.', 409);
    }
    this.store.wallets[userId] = { user_id: userId, balance: nextBal, updated_at: new Date().toISOString() };
    const tx = {
      id: this.store.nextTxId++,
      user_id: userId,
      amount: Number(amount),
      balance_after: nextBal,
      tx_type: txType,
      ref_id: refId,
      idempotency_key: idempotencyKey,
      created_at: new Date().toISOString(),
    };
    this.store.walletTransactions.unshift(tx);
    if (this.store.walletTransactions.length > 1000) this.store.walletTransactions.length = 1000;
    return { duplicate: false, tx };
  }

  async registerUser({ username, password, displayName, guestPlayerToken = null }) {
    const check = validateCredentials({ username, password, displayName });
    if (!check.ok) throw new EconomyError(check.code, check.message, 400);

    const passwordHash = hashPassword(check.password);
    const rawSessionToken = generateSessionToken();
    const sessionHash = hashSessionToken(rawSessionToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    if (this.mode === 'postgres') {
      const result = await this.withTransaction(async (client) => {
        const dup = await client.query('SELECT id FROM users WHERE username = $1', [check.username]);
        if (dup.rows.length > 0) {
          throw new EconomyError('USERNAME_TAKEN', 'Tên đăng nhập đã được sử dụng.', 409);
        }
        let playerId = deriveUserPlayerId(check.username, guestPlayerToken);
        const pidTaken = await client.query('SELECT id FROM users WHERE player_id = $1', [playerId]);
        if (pidTaken.rows.length > 0) {
          playerId = deriveUserPlayerId(check.username, null);
        }
        await client.query(
          `INSERT INTO players (player_id, display_name, last_seen_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (player_id) DO UPDATE SET display_name = EXCLUDED.display_name, last_seen_at = NOW()`,
          [playerId, check.displayName]
        );
        const uRes = await client.query(
          `INSERT INTO users (username, password_hash, display_name, player_id)
           VALUES ($1, $2, $3, $4)
           RETURNING id, username, display_name, player_id, created_at`,
          [check.username, passwordHash, check.displayName, playerId]
        );
        const user = uRes.rows[0];
        await client.query(
          'INSERT INTO player_wallets (user_id, balance) VALUES ($1, $2)',
          [user.id, STARTING_WALLET_COINS]
        );
        await client.query(
          `INSERT INTO wallet_transactions (user_id, amount, balance_after, tx_type, ref_id, idempotency_key)
           VALUES ($1, $2, $2, 'starter_grant', 'signup', $3)`,
          [user.id, STARTING_WALLET_COINS, `starter:${user.id}`]
        );
        const defaults = this.getDefaultEquippedMap();
        for (const [slot, itemId] of Object.entries(defaults)) {
          await client.query(
            `INSERT INTO inventory_items (user_id, item_id, source) VALUES ($1, $2, 'default') ON CONFLICT DO NOTHING`,
            [user.id, itemId]
          );
          await client.query(
            `INSERT INTO equipped_items (user_id, slot, item_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [user.id, slot, itemId]
          );
        }
        await client.query(
          'INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
          [sessionHash, user.id, expiresAt]
        );
        const pStats = await client.query('SELECT wins, losses, draws FROM players WHERE player_id = $1', [playerId]);
        return {
          sessionToken: rawSessionToken,
          user: sanitizeUserProfile(user, STARTING_WALLET_COINS, pStats.rows[0], defaults),
        };
      });
      return result;
    }

    if (Object.values(this.store.users).some((u) => u.username === check.username)) {
      throw new EconomyError('USERNAME_TAKEN', 'Tên đăng nhập đã được sử dụng.', 409);
    }
    let playerId = deriveUserPlayerId(check.username, guestPlayerToken);
    if (Object.values(this.store.users).some((u) => u.player_id === playerId)) {
      playerId = deriveUserPlayerId(check.username, null);
    }
    if (!this.store.players[playerId]) {
      this.store.players[playerId] = {
        player_id: playerId,
        display_name: check.displayName,
        wins: 0,
        losses: 0,
        draws: 0,
        created_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
      };
    } else {
      this.store.players[playerId].display_name = check.displayName;
    }
    const id = this.store.nextUserId++;
    const user = {
      id,
      username: check.username,
      password_hash: passwordHash,
      display_name: check.displayName,
      player_id: playerId,
      created_at: new Date().toISOString(),
    };
    this.store.users[id] = user;
    this.store.wallets[id] = { user_id: id, balance: STARTING_WALLET_COINS, updated_at: new Date().toISOString() };
    this.store.walletTransactions.unshift({
      id: this.store.nextTxId++,
      user_id: id,
      amount: STARTING_WALLET_COINS,
      balance_after: STARTING_WALLET_COINS,
      tx_type: 'starter_grant',
      ref_id: 'signup',
      idempotency_key: `starter:${id}`,
      created_at: new Date().toISOString(),
    });
    const defaults = this.getDefaultEquippedMap();
    this.store.inventory[id] = Object.values(defaults);
    this.store.equipped[id] = { ...defaults };
    this.store.sessions[sessionHash] = {
      token_hash: sessionHash,
      user_id: id,
      expires_at: expiresAt.toISOString(),
      revoked_at: null,
    };
    this.scheduleJsonSave();
    return {
      sessionToken: rawSessionToken,
      user: sanitizeUserProfile(user, STARTING_WALLET_COINS, this.store.players[playerId], defaults),
    };
  }

  async loginUser({ username, password }) {
    const normUser = normalizeUsername(username);
    const pwd = String(password || '');
    if (!normUser || !pwd) {
      throw new EconomyError('UNAUTHORIZED', 'Sai tên đăng nhập hoặc mật khẩu.', 401);
    }
    const rawSessionToken = generateSessionToken();
    const sessionHash = hashSessionToken(rawSessionToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    if (this.mode === 'postgres') {
      const r = await this.pool.query(
        `SELECT u.id, u.username, u.password_hash, u.display_name, u.player_id, u.created_at,
                p.wins, p.losses, p.draws, w.balance
         FROM users u
         LEFT JOIN players p ON p.player_id = u.player_id
         LEFT JOIN player_wallets w ON w.user_id = u.id
         WHERE u.username = $1`,
        [normUser]
      );
      const user = r.rows[0];
      if (!user || !verifyPassword(pwd, user.password_hash)) {
        throw new EconomyError('UNAUTHORIZED', 'Sai tên đăng nhập hoặc mật khẩu.', 401);
      }
      await this.pool.query(
        'INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [sessionHash, user.id, expiresAt]
      );
      const equipped = await this.getEquippedMap(user.id);
      return {
        sessionToken: rawSessionToken,
        user: sanitizeUserProfile(user, user.balance ?? 0, user, equipped),
      };
    }

    const user = Object.values(this.store.users).find((u) => u.username === normUser);
    if (!user || !verifyPassword(pwd, user.password_hash)) {
      throw new EconomyError('UNAUTHORIZED', 'Sai tên đăng nhập hoặc mật khẩu.', 401);
    }
    this.store.sessions[sessionHash] = {
      token_hash: sessionHash,
      user_id: user.id,
      expires_at: expiresAt.toISOString(),
      revoked_at: null,
    };
    this.scheduleJsonSave();
    return {
      sessionToken: rawSessionToken,
      user: sanitizeUserProfile(
        user,
        this.store.wallets[user.id]?.balance ?? 0,
        this.store.players[user.player_id],
        this.store.equipped[user.id] || this.getDefaultEquippedMap()
      ),
    };
  }

  async revokeSession(rawToken) {
    if (!rawToken) return;
    const sessionHash = hashSessionToken(rawToken);
    if (this.mode === 'postgres') {
      await this.pool.query('UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = $1', [sessionHash]);
      return;
    }
    if (this.store.sessions[sessionHash]) {
      this.store.sessions[sessionHash].revoked_at = new Date().toISOString();
      this.scheduleJsonSave();
    }
  }

  async getUserBySession(rawToken) {
    if (!rawToken) return null;
    const sessionHash = hashSessionToken(rawToken);
    if (this.mode === 'postgres') {
      const r = await this.pool.query(
        `SELECT u.id, u.username, u.display_name, u.player_id, u.created_at,
                p.wins, p.losses, p.draws, w.balance, s.expires_at, s.revoked_at
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN players p ON p.player_id = u.player_id
         LEFT JOIN player_wallets w ON w.user_id = u.id
         WHERE s.token_hash = $1`,
        [sessionHash]
      );
      const row = r.rows[0];
      if (!row || row.revoked_at || new Date(row.expires_at).getTime() <= Date.now()) return null;
      const equipped = await this.getEquippedMap(row.id);
      return sanitizeUserProfile(row, row.balance ?? 0, row, equipped);
    }
    const sess = this.store.sessions[sessionHash];
    if (!sess || sess.revoked_at || new Date(sess.expires_at).getTime() <= Date.now()) return null;
    const user = this.store.users[sess.user_id];
    if (!user) return null;
    return sanitizeUserProfile(
      user,
      this.store.wallets[user.id]?.balance ?? 0,
      this.store.players[user.player_id],
      this.store.equipped[user.id] || this.getDefaultEquippedMap()
    );
  }

  async getEquippedMap(userId) {
    const defaults = this.getDefaultEquippedMap();
    if (this.mode === 'postgres') {
      const r = await this.pool.query('SELECT slot, item_id FROM equipped_items WHERE user_id = $1', [userId]);
      const out = { ...defaults };
      for (const row of r.rows) out[row.slot] = row.item_id;
      return out;
    }
    return { ...defaults, ...(this.store.equipped[userId] || {}) };
  }

  async listCatalogForUser(userId = null) {
    let rows = DEFAULT_CATALOG_ITEMS;
    const ownedSet = new Set();
    let equippedMap = this.getDefaultEquippedMap();
    if (this.mode === 'postgres') {
      const cRes = await this.pool.query('SELECT * FROM catalog_items ORDER BY price_coins ASC, item_id ASC');
      if (cRes.rows.length > 0) rows = cRes.rows;
      if (userId) {
        const iRes = await this.pool.query('SELECT item_id FROM inventory_items WHERE user_id = $1', [userId]);
        for (const r of iRes.rows) ownedSet.add(r.item_id);
        equippedMap = await this.getEquippedMap(userId);
      }
    } else if (userId) {
      for (const id of this.store.inventory[userId] || []) ownedSet.add(id);
      equippedMap = await this.getEquippedMap(userId);
    }
    return rows.map((row) => formatCatalogItem(row, ownedSet, equippedMap));
  }

  async getWalletWithTransactions(userId, limit = 20) {
    const safeLimit = Math.max(1, Math.min(50, Number(limit) || 20));
    if (this.mode === 'postgres') {
      const wRes = await this.pool.query('SELECT balance, updated_at FROM player_wallets WHERE user_id = $1', [userId]);
      const tRes = await this.pool.query(
        `SELECT id, amount, balance_after, tx_type, ref_id, created_at
         FROM wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
        [userId, safeLimit]
      );
      return {
        balance: Number(wRes.rows[0]?.balance ?? 0),
        transactions: tRes.rows,
      };
    }
    return {
      balance: Number(this.store.wallets[userId]?.balance ?? 0),
      transactions: this.store.walletTransactions
        .filter((t) => t.user_id === userId)
        .slice(0, safeLimit)
        .map(({ id, amount, balance_after, tx_type, ref_id, created_at }) => ({
          id, amount, balance_after, tx_type, ref_id, created_at,
        })),
    };
  }

  async purchaseItem({ userId, itemId, idempotencyKey }) {
    const cleanItemId = String(itemId || '').trim();
    const cleanIdem = String(idempotencyKey || '').trim().slice(0, 128);
    if (!cleanItemId) throw new EconomyError('VALIDATION_ERROR', 'Thiếu mã vật phẩm.', 400);
    if (!cleanIdem || cleanIdem.length < 8) {
      throw new EconomyError('VALIDATION_ERROR', 'Thiếu idempotencyKey hợp lệ (tối thiểu 8 ký tự).', 400);
    }

    if (this.mode === 'postgres') {
      return this.withTransaction(async (client) => {
        const dup = await client.query(
          'SELECT id, amount, balance_after, tx_type, ref_id, created_at FROM wallet_transactions WHERE idempotency_key = $1 AND user_id = $2',
          [cleanIdem, userId]
        );
        if (dup.rows.length > 0) {
          return { duplicate: true, itemId: cleanItemId, balance: Number(dup.rows[0].balance_after), transaction: dup.rows[0] };
        }
        const iRes = await client.query('SELECT * FROM catalog_items WHERE item_id = $1', [cleanItemId]);
        const item = iRes.rows[0];
        if (!item) throw new EconomyError('RESOURCE_NOT_FOUND', 'Không tìm thấy vật phẩm.', 404);
        if (!item.is_active) throw new EconomyError('ITEM_UNAVAILABLE', 'Vật phẩm chưa mở bán.', 400);

        const own = await client.query(
          'SELECT 1 FROM inventory_items WHERE user_id = $1 AND item_id = $2',
          [userId, cleanItemId]
        );
        if (own.rows.length > 0 || item.is_default) {
          throw new EconomyError('ITEM_ALREADY_OWNED', 'Bạn đã sở hữu vật phẩm này.', 409);
        }

        const price = Number(item.price_coins);
        const debit = await this.applyWalletDeltaTx(client, {
          userId,
          amount: -price,
          txType: 'purchase',
          refId: cleanItemId,
          idempotencyKey: cleanIdem,
        });
        await client.query(
          'INSERT INTO inventory_items (user_id, item_id, source) VALUES ($1, $2, $3)',
          [userId, cleanItemId, 'purchase']
        );
        return {
          duplicate: debit.duplicate,
          itemId: cleanItemId,
          balance: Number(debit.tx.balance_after),
          transaction: debit.tx,
        };
      });
    }

    const existingTx = this.store.walletTransactions.find(
      (t) => t.idempotency_key === cleanIdem && t.user_id === userId
    );
    if (existingTx) {
      return { duplicate: true, itemId: cleanItemId, balance: Number(existingTx.balance_after), transaction: existingTx };
    }
    const item = DEFAULT_CATALOG_ITEMS.find((c) => c.item_id === cleanItemId);
    if (!item) throw new EconomyError('RESOURCE_NOT_FOUND', 'Không tìm thấy vật phẩm.', 404);
    if (!item.is_active) throw new EconomyError('ITEM_UNAVAILABLE', 'Vật phẩm chưa mở bán.', 400);
    const owned = this.store.inventory[userId] || [];
    if (owned.includes(cleanItemId) || item.is_default) {
      throw new EconomyError('ITEM_ALREADY_OWNED', 'Bạn đã sở hữu vật phẩm này.', 409);
    }
    const debit = this.applyWalletDeltaJson({
      userId,
      amount: -Number(item.price_coins),
      txType: 'purchase',
      refId: cleanItemId,
      idempotencyKey: cleanIdem,
    });
    owned.push(cleanItemId);
    this.store.inventory[userId] = owned;
    this.scheduleJsonSave();
    return {
      duplicate: debit.duplicate,
      itemId: cleanItemId,
      balance: Number(debit.tx.balance_after),
      transaction: debit.tx,
    };
  }

  async equipItem({ userId, itemId }) {
    const cleanItemId = String(itemId || '').trim();
    if (!cleanItemId) throw new EconomyError('VALIDATION_ERROR', 'Thiếu mã vật phẩm.', 400);

    if (this.mode === 'postgres') {
      return this.withTransaction(async (client) => {
        const iRes = await client.query('SELECT item_id, slot, is_default, is_active FROM catalog_items WHERE item_id = $1', [cleanItemId]);
        const item = iRes.rows[0];
        if (!item) throw new EconomyError('RESOURCE_NOT_FOUND', 'Không tìm thấy vật phẩm.', 404);
        if (!VALID_SLOTS.has(item.slot)) throw new EconomyError('VALIDATION_ERROR', 'Loại vật phẩm không hợp lệ.', 400);
        if (!item.is_default) {
          const own = await client.query('SELECT 1 FROM inventory_items WHERE user_id = $1 AND item_id = $2', [userId, cleanItemId]);
          if (own.rows.length === 0) {
            throw new EconomyError('ITEM_NOT_OWNED', 'Bạn chưa sở hữu vật phẩm này.', 403);
          }
        }
        await client.query(
          `INSERT INTO equipped_items (user_id, slot, item_id, equipped_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (user_id, slot) DO UPDATE SET item_id = EXCLUDED.item_id, equipped_at = NOW()`,
          [userId, item.slot, cleanItemId]
        );
        return this.getEquippedMap(userId);
      });
    }

    const item = DEFAULT_CATALOG_ITEMS.find((c) => c.item_id === cleanItemId);
    if (!item) throw new EconomyError('RESOURCE_NOT_FOUND', 'Không tìm thấy vật phẩm.', 404);
    if (!VALID_SLOTS.has(item.slot)) throw new EconomyError('VALIDATION_ERROR', 'Loại vật phẩm không hợp lệ.', 400);
    const owned = this.store.inventory[userId] || [];
    if (!item.is_default && !owned.includes(cleanItemId)) {
      throw new EconomyError('ITEM_NOT_OWNED', 'Bạn chưa sở hữu vật phẩm này.', 403);
    }
    this.store.equipped[userId] = { ...(this.store.equipped[userId] || this.getDefaultEquippedMap()), [item.slot]: cleanItemId };
    this.scheduleJsonSave();
    return { ...this.store.equipped[userId] };
  }

  async getInventoryForUser(userId) {
    const items = await this.listCatalogForUser(userId);
    const equipped = await this.getEquippedMap(userId);
    return {
      owned: items.filter((i) => i.owned),
      equipped,
    };
  }

  async listRecentMatches(limit = 15) {
    const safeLimit = Math.max(1, Math.min(50, Number(limit) || 15));
    if (this.mode === 'postgres') {
      const r = await this.pool.query(
        `SELECT id, room_code, white_name, black_name, winner_color, end_reason, total_moves, time_control, finished_at
         FROM match_history ORDER BY finished_at DESC LIMIT $1`,
        [safeLimit]
      );
      return r.rows.map(sanitizeMatchPublic);
    }
    return this.store.matchHistory.slice(0, safeLimit).map(sanitizeMatchPublic);
  }

  async getLeaderboard(limit = 15) {
    const safeLimit = Math.max(1, Math.min(50, Number(limit) || 15));
    if (this.mode === 'postgres') {
      const r = await this.pool.query(
        `SELECT display_name, wins, losses, draws, last_seen_at
         FROM players
         WHERE (wins + losses + draws) > 0
         ORDER BY wins DESC, draws DESC, losses ASC
         LIMIT $1`,
        [safeLimit]
      );
      return r.rows.map(sanitizeLeaderboardPlayer);
    }
    return Object.values(this.store.players)
      .filter((p) => p.wins + p.losses + p.draws > 0)
      .sort((a, b) => b.wins - a.wins || b.draws - a.draws || a.losses - b.losses)
      .slice(0, safeLimit)
      .map(sanitizeLeaderboardPlayer);
  }
}

