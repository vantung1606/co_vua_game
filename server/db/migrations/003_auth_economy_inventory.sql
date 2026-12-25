-- 003_auth_economy_inventory.sql: Accounts, sessions, play-earned wallet, shop catalog, inventory & equipment

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(24) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name VARCHAR(48) NOT NULL,
  player_id VARCHAR(64) NOT NULL UNIQUE REFERENCES players(player_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id
  ON user_sessions (user_id);

CREATE TABLE IF NOT EXISTS player_wallets (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance BIGINT NOT NULL DEFAULT 150 CHECK (balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL,
  balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
  tx_type VARCHAR(32) NOT NULL,
  ref_id VARCHAR(128),
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_user_created
  ON wallet_transactions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS catalog_items (
  item_id VARCHAR(64) PRIMARY KEY,
  slot VARCHAR(24) NOT NULL,
  name VARCHAR(80) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  rarity VARCHAR(16) NOT NULL DEFAULT 'common',
  price_coins BIGINT NOT NULL DEFAULT 0 CHECK (price_coins >= 0),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id VARCHAR(64) NOT NULL REFERENCES catalog_items(item_id),
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source VARCHAR(24) NOT NULL DEFAULT 'purchase',
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS equipped_items (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot VARCHAR(24) NOT NULL,
  item_id VARCHAR(64) NOT NULL REFERENCES catalog_items(item_id),
  equipped_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, slot)
);

INSERT INTO catalog_items (item_id, slot, name, description, rarity, price_coins, is_default, is_active, metadata)
VALUES
  ('army_anh_hung', 'army_white', 'Liên Minh Anh Hùng (KayKit CC0)', 'Bộ quân mặc định phe Trắng với Hiệp Sĩ, Pháp Sư, Sát Thủ, Chiến Binh và Kỵ Sĩ.', 'common', 0, TRUE, TRUE, '{"factionKey":"kaykit-heroes","license":"CC0"}'),
  ('army_quan_xuong', 'army_black', 'Quân Đoàn Xương (KayKit CC0)', 'Bộ quân mặc định phe Đen gồm Skeleton Warrior, Mage, Rogue và Minion.', 'common', 0, TRUE, TRUE, '{"factionKey":"kaykit-skeletons","license":"CC0"}'),
  ('board_steppe_royal', 'board', 'Thảo Nguyên Hoàng Gia', 'Bàn cờ gỗ bạch dương – óc chó giữa đồng cỏ xanh, lâu đài và ánh nắng chiều.', 'common', 0, TRUE, TRUE, '{"themeKey":"steppe-royal"}'),
  ('board_obsidian_dunes', 'board', 'Hoàng Sa Đêm Trăng', 'Bàn cờ đá hắc diệu – cát vàng dưới bầu trời trăng sao và đuốc lửa hổ phách.', 'rare', 120, FALSE, TRUE, '{"themeKey":"obsidian-dunes"}'),
  ('effect_default_slash', 'effect', 'Kiếm Khí Cơ Bản', 'Hiệu ứng giao chiến kiếm khí mặc định theo bảng màu.', 'common', 0, TRUE, TRUE, '{"effectKey":"default"}'),
  ('effect_royal_glow', 'effect', 'Thánh Quang Hoàng Kim', 'Tăng cường sắc thái ánh vàng/lam cho hiệu ứng chiến đấu (chỉ trang trí).', 'rare', 80, FALSE, TRUE, '{"effectKey":"royal-glow"}'),
  ('army_elven_kingdom', 'army_white', 'Vương Quốc Tiên Tộc (Sắp ra mắt)', 'Ô dự trữ phe thứ 3 — chờ asset 3D CC0/bản quyền chính thức, chưa mở bán.', 'epic', 240, FALSE, FALSE, '{"status":"pending_assets"}')
ON CONFLICT (item_id) DO NOTHING;
