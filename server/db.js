import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

import { sanitizeLeaderboardPlayer, sanitizeMatchPublic } from './security.js';
import { runMigrations } from './db/migrate.js';
import { JsonAccountRepository, upgradeAccountStore } from './repositories/jsonAccounts.js';
import { PgAccountRepository, PgAccountSession } from './repositories/pgAccounts.js';
import { rewardMatchPlayers } from './services/ledger.js';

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
    this.accounts = null; // account repository, chosen in init()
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
        this.accounts = new PgAccountRepository({ pool: this.pool, withTransaction: (fn) => this.withTransaction(fn) });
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
      this.store = upgradeAccountStore({
        players: {},
        rooms: {},
        roomMoves: {},
        matchHistory: [],
        nextMatchId: 1,
        nextMoveId: 1,
      });
      this.flushJsonNow();
    } else {
      upgradeAccountStore(this.store);
    }
    this.accounts = new JsonAccountRepository({ store: this.store, save: () => this.scheduleJsonSave() });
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

        await rewardMatchPlayers(new PgAccountSession(client), { room, matchId: matchHistoryId });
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

    await this.accounts.tx((session) => rewardMatchPlayers(session, { room, matchId }));
    this.scheduleJsonSave();
    return matchId;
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

