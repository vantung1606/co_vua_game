-- 002_integrity_indexes.sql: Additive indexes & duplicate-ply protection
-- NOTE: Before applying to an existing production DB, verify there are no duplicate
-- (room_code, ply) rows in room_moves:
--   SELECT room_code, ply, COUNT(*) FROM room_moves GROUP BY 1,2 HAVING COUNT(*) > 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_room_moves_code_ply
  ON room_moves (room_code, ply);

CREATE INDEX IF NOT EXISTS idx_match_history_finished_at
  ON match_history (finished_at DESC);

CREATE INDEX IF NOT EXISTS idx_players_leaderboard
  ON players (wins DESC, draws DESC, losses ASC);
