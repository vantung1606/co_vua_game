-- 001_initial.sql: Baseline schema matching existing Steppe Chess PostgreSQL tables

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
