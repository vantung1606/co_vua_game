import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

import { sanitizeLeaderboardPlayer, sanitizeMatchPublic } from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');

const { Pool } = pg;

export class ChessDatabase {
  constructor() {
    this.mode = process.env.DATABASE_URL ? 'postgres' : 'local-json';
    this.dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : DEFAULT_DATA_DIR;
    this.jsonPath = path.join(this.dataDir, 'chess_db.json');
    this.pool = null;
    this.store = null;
    this.saveTimer = null;
  }

  async init() {
    if (this.mode === 'postgres') {
      try {
        this.pool = new Pool({
          connectionString: process.env.DATABASE_URL,
          ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
          max: 10,
        });
        await this.pool.query('SELECT 1');
        await this.createPostgresSchema();
        console.info('[DB] Connected to PostgreSQL and verified schema.');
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
      this.store = { players: {}, rooms: {}, roomMoves: {}, matchHistory: [], nextMatchId: 1, nextMoveId: 1 };
      this.flushJsonNow();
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
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS players (
        player_id VARCHAR(64) PRIMARY KEY,
        display_name VARCHAR(48) NOT NULL,
        wins INT NOT NULL DEFAULT 0,
        losses INT NOT NULL DEFAULT 0,
        draws INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS rooms (
        code VARCHAR(8) PRIMARY KEY,
        status VARCHAR(16) NOT NULL DEFAULT 'waiting',
        visibility VARCHAR(12) NOT NULL DEFAULT 'private',
        time_limit_sec INT NOT NULL DEFAULT 600,
        time_inc_sec INT NOT NULL DEFAULT 0,
        fen TEXT NOT NULL,
        turn VARCHAR(1) NOT NULL DEFAULT 'w',
        white_player_id VARCHAR(64),
        white_name VARCHAR(48),
        black_player_id VARCHAR(64),
        black_name VARCHAR(48),
        white_ms INT NOT NULL DEFAULT 600000,
        black_ms INT NOT NULL DEFAULT 600000,
        last_tick_at BIGINT,
        winner_color VARCHAR(1),
        end_reason VARCHAR(32),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_rooms_waiting_public
        ON rooms (status, visibility, created_at DESC);

      CREATE TABLE IF NOT EXISTS room_moves (
        id BIGSERIAL PRIMARY KEY,
        room_code VARCHAR(8) NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
        ply INT NOT NULL,
        color VARCHAR(1) NOT NULL,
        from_sq VARCHAR(2) NOT NULL,
        to_sq VARCHAR(2) NOT NULL,
        promotion VARCHAR(1),
        san VARCHAR(16) NOT NULL,
        fen_after TEXT NOT NULL,
        played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_room_moves_code_ply
        ON room_moves (room_code, ply);

      CREATE TABLE IF NOT EXISTS match_history (
        id BIGSERIAL PRIMARY KEY,
        room_code VARCHAR(8) NOT NULL,
        white_player_id VARCHAR(64),
        white_name VARCHAR(48) NOT NULL,
        black_player_id VARCHAR(64),
        black_name VARCHAR(48) NOT NULL,
        winner_color VARCHAR(1),
        end_reason VARCHAR(32) NOT NULL,
        total_moves INT NOT NULL DEFAULT 0,
        pgn TEXT,
        time_control VARCHAR(24),
        finished_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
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

  async updateRoom(room) {
    if (this.mode === 'postgres') {
      await this.pool.query(
        `UPDATE rooms SET
          status=$2, visibility=$3, time_limit_sec=$4, time_inc_sec=$5, fen=$6, turn=$7,
          white_player_id=$8, white_name=$9, black_player_id=$10, black_name=$11,
          white_ms=$12, black_ms=$13, last_tick_at=$14, winner_color=$15, end_reason=$16,
          updated_at=NOW()
         WHERE code=$1`,
        [
          room.code, room.status, room.visibility, room.timeLimitSec, room.timeIncSec,
          room.fen, room.turn, room.whitePlayerId, room.whiteName,
          room.blackPlayerId, room.blackName, Math.max(0, Math.round(room.whiteMs)),
          Math.max(0, Math.round(room.blackMs)), room.lastTickAt,
          room.winnerColor || null, room.endReason || null,
        ]
      );
      return;
    }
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
    const timeControl = room.timeLimitSec > 0
      ? `${Math.floor(room.timeLimitSec / 60)}+${room.timeIncSec}`
      : '∞';

    if (this.mode === 'postgres') {
      await this.pool.query(
        `INSERT INTO match_history (
          room_code, white_player_id, white_name, black_player_id, black_name,
          winner_color, end_reason, total_moves, pgn, time_control
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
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
      if (room.winnerColor === 'w') {
        if (room.whitePlayerId) await this.pool.query('UPDATE players SET wins = wins + 1 WHERE player_id=$1', [room.whitePlayerId]);
        if (room.blackPlayerId) await this.pool.query('UPDATE players SET losses = losses + 1 WHERE player_id=$1', [room.blackPlayerId]);
      } else if (room.winnerColor === 'b') {
        if (room.blackPlayerId) await this.pool.query('UPDATE players SET wins = wins + 1 WHERE player_id=$1', [room.blackPlayerId]);
        if (room.whitePlayerId) await this.pool.query('UPDATE players SET losses = losses + 1 WHERE player_id=$1', [room.whitePlayerId]);
      } else {
        if (room.whitePlayerId) await this.pool.query('UPDATE players SET draws = draws + 1 WHERE player_id=$1', [room.whitePlayerId]);
        if (room.blackPlayerId) await this.pool.query('UPDATE players SET draws = draws + 1 WHERE player_id=$1', [room.blackPlayerId]);
      }
      return;
    }

    this.store.matchHistory.unshift({
      id: this.store.nextMatchId++,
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
    this.scheduleJsonSave();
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

