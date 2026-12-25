-- 004_cosmetics_accounts.sql: email accounts, password reset, second currency, full cosmetic catalog.
-- Additive: existing users, balances, inventories and matches are kept.

-- ---- Accounts ----
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email VARCHAR(254),
  ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;

-- Accounts created before this migration have no email until the player adds one.
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users (LOWER(email)) WHERE email IS NOT NULL;

ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS remember BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens (user_id);

-- ---- Wallet: gold stays in "balance", gems are new ----
ALTER TABLE player_wallets
  ADD COLUMN IF NOT EXISTS gem_balance BIGINT NOT NULL DEFAULT 0 CHECK (gem_balance >= 0);

ALTER TABLE wallet_transactions
  ADD COLUMN IF NOT EXISTS currency VARCHAR(8) NOT NULL DEFAULT 'gold' CHECK (currency IN ('gold', 'gem')),
  ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'completed';

-- Idempotency keys come from clients, so they are only unique within one account.
ALTER TABLE wallet_transactions DROP CONSTRAINT IF EXISTS wallet_transactions_idempotency_key_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_tx_user_idempotency ON wallet_transactions (user_id, idempotency_key);

-- ---- Catalog ----
ALTER TABLE catalog_items
  ADD COLUMN IF NOT EXISTS currency VARCHAR(8) NOT NULL DEFAULT 'gold' CHECK (currency IN ('gold', 'gem')),
  ADD COLUMN IF NOT EXISTS thumbnail_url VARCHAR(255),
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_catalog_slot_sort ON catalog_items (slot, sort_order) WHERE is_active;

INSERT INTO catalog_items (item_id, slot, name, description, rarity, price_coins, currency, thumbnail_url, sort_order, is_default, is_active, is_featured, metadata)
VALUES
  ('char_knight', 'character', 'Hiệp Sĩ Aldric', 'Đội trưởng cận vệ, giáp tấm và khiên huy hiệu.', 'common', 0, 'gold', '/thumbs/char_knight.webp', 1, true, true, false, '{"key":"knight","style":"Cận vệ","accents":["#8fa7bd","#3d5a80"],"starter":true}'::jsonb),
  ('char_ranger', 'character', 'Thợ Săn Rừng Sâu', 'Mũ trùm kín mặt, nỏ nặng trên tay, không ai nghe thấy bước chân.', 'common', 100, 'gold', '/thumbs/char_ranger.webp', 2, false, true, false, '{"key":"ranger","style":"Thợ săn","accents":["#7f9a5c","#40523a"]}'::jsonb),
  ('char_bone_minion', 'character', 'Lính Xương', 'Tân binh hăng hái nhất nghĩa địa, dao cùn nhưng tinh thần cao.', 'common', 100, 'gold', '/thumbs/char_bone_minion.webp', 3, false, true, false, '{"key":"minion","style":"Quân đoàn xương","accents":["#d9cfb8","#6a5640"]}'::jsonb),
  ('char_barbarian', 'character', 'Chiến Binh Phương Bắc', 'Rìu hai tay, mũ lông gấu và tiếng cười át cả gió tuyết.', 'rare', 190, 'gold', '/thumbs/char_barbarian.webp', 4, false, true, true, '{"key":"barbarian","style":"Man tộc","accents":["#c98a5a","#6b3f2a"]}'::jsonb),
  ('char_shadow_rogue', 'character', 'Sát Thủ Song Đao', 'Hai lưỡi dao, một lần ra tay.', 'rare', 190, 'gold', '/thumbs/char_shadow_rogue.webp', 5, false, true, false, '{"key":"rogue","style":"Sát thủ","accents":["#b9855a","#4a3558"]}'::jsonb),
  ('char_bone_rogue', 'character', 'Xạ Thủ Hài Cốt', 'Mũ trùm rách, nỏ xương và đôi mắt cháy trong bóng tối.', 'rare', 200, 'gold', '/thumbs/char_bone_rogue.webp', 6, false, true, false, '{"key":"bonerogue","style":"Quân đoàn xương","accents":["#cbbfa6","#58405f"]}'::jsonb),
  ('char_archmage', 'character', 'Đại Pháp Sư', 'Trượng pha lê và cuốn cổ thư luôn mở đúng trang.', 'epic', 300, 'gold', '/thumbs/char_archmage.webp', 7, false, true, false, '{"key":"mage","style":"Pháp sư","accents":["#8c7bd0","#3b2f6b"]}'::jsonb),
  ('char_bone_warlord', 'character', 'Chúa Tể Xương', 'Giáp nặng, khiên lớn, rìu chưa từng hạ xuống.', 'epic', 320, 'gold', '/thumbs/char_bone_warlord.webp', 8, false, true, false, '{"key":"bonewarlord","style":"Quân đoàn xương","accents":["#a89c86","#7a2f22"]}'::jsonb),
  ('char_necromancer', 'character', 'Vu Sư Gọi Hồn', 'Người đánh thức cả một quân đoàn chỉ bằng cây trượng.', 'epic', 320, 'gold', '/thumbs/char_necromancer.webp', 9, false, true, false, '{"key":"necromancer","style":"Vu sư","accents":["#c5b99c","#4c2f6e"]}'::jsonb),
  ('char_royal_cavalier', 'character', 'Kỵ Sĩ Hoàng Gia', 'Cưỡi bạch mã, áo choàng lam, luôn dẫn đầu đợt xung phong.', 'legendary', 9, 'gem', '/thumbs/char_royal_cavalier.webp', 10, false, true, true, '{"key":"cavalier","style":"Kỵ binh","accents":["#f1ece0","#3f6fae"]}'::jsonb),
  ('set_medieval_kingdom', 'chess_set', 'Medieval Kingdom', 'Đội quân nhân vật có xương khớp: hiệp sĩ, pháp sư, chiến binh đối đầu quân đoàn xương. Có đủ hoạt cảnh đi, đánh và ngã.', 'legendary', 0, 'gold', '/thumbs/set_medieval_kingdom.webp', 1, true, true, false, '{"key":"medieval","style":"Vương quốc trung cổ","accents":["#3f78a8","#a5522f"],"starter":true}'::jsonb),
  ('set_classic_royal', 'chess_set', 'Classic Royal', 'Dáng Staunton cổ điển tiện từ gỗ hoàng dương và gỗ mun, chân đế viền đồng.', 'common', 0, 'gold', '/thumbs/set_classic_royal.webp', 2, true, true, false, '{"key":"classic","style":"Hoàng gia cổ điển","accents":["#d9b98a","#3a241b"]}'::jsonb),
  ('set_crystal', 'chess_set', 'Crystal', 'Những khối tinh thể lục giác mài cạnh, trong như pha lê, bắt sáng theo từng mặt cắt.', 'rare', 0, 'gold', '/thumbs/set_crystal.webp', 3, true, true, false, '{"key":"crystal","style":"Pha lê","accents":["#bfe6f5","#6d4aa8"]}'::jsonb),
  ('set_golden_empire', 'chess_set', 'Golden Empire', 'Mái vòm củ hành, thân tiện gân nổi và ngọc nạm của một đế chế dát vàng.', 'epic', 0, 'gold', '/thumbs/set_golden_empire.webp', 4, true, true, false, '{"key":"golden","style":"Đế chế hoàng kim","accents":["#e9b949","#3b2a18"]}'::jsonb),
  ('set_dark_fantasy', 'chess_set', 'Dark Fantasy', 'Gai nhọn, sừng cong và những con mắt rực lửa nhìn ra từ sắt nguội.', 'epic', 0, 'gold', '/thumbs/set_dark_fantasy.webp', 5, true, true, false, '{"key":"dark","style":"Huyền bí","accents":["#b9ac97","#4d1622"]}'::jsonb),
  ('set_ancient_civilization', 'chess_set', 'Ancient Civilization', 'Pharaoh, tượng đầu chó rừng, đài obelisk và cổng tháp khắc từ đá sa mạc.', 'rare', 0, 'gold', '/thumbs/set_ancient_civilization.webp', 6, true, true, false, '{"key":"ancient","style":"Văn minh cổ đại","accents":["#d8b679","#2f3f4a"]}'::jsonb),
  ('set_ice_kingdom', 'chess_set', 'Ice Kingdom', 'Băng nhũ dựng ngược, chóp phủ tuyết và vương miện bông tuyết.', 'rare', 0, 'gold', '/thumbs/set_ice_kingdom.webp', 7, true, true, false, '{"key":"ice","style":"Vương quốc băng giá","accents":["#d7f0fb","#2c6a94"]}'::jsonb),
  ('set_nature_spirit', 'chess_set', 'Nature Spirit', 'Nấm, nụ hoa, gốc cổ thụ và thần rừng mang gạc hươu.', 'rare', 0, 'gold', '/thumbs/set_nature_spirit.webp', 8, true, true, false, '{"key":"nature","style":"Linh hồn thiên nhiên","accents":["#8cb35d","#5a3b52"]}'::jsonb),
  ('set_cyber_future', 'chess_set', 'Cyber Future', 'Drone, tháp pháo và lõi năng lượng lơ lửng giữa các vành sáng.', 'epic', 0, 'gold', '/thumbs/set_cyber_future.webp', 9, true, true, false, '{"key":"cyber","style":"Công nghệ tương lai","accents":["#55d6e8","#e0457b"]}'::jsonb),
  ('set_celestial', 'chess_set', 'Celestial', 'Mặt trời, trăng khuyết, hành tinh có vành và thiên mã giương cánh.', 'legendary', 0, 'gold', '/thumbs/set_celestial.webp', 10, true, true, false, '{"key":"celestial","style":"Thiên giới","accents":["#f2d489","#3a3f86"]}'::jsonb),
  ('board_steppe_royal', 'board', 'Thảo Nguyên Hoàng Gia', 'Bàn cờ gỗ bạch dương và óc chó trên bệ đá sa thạch, viền đồng.', 'common', 0, 'gold', '/thumbs/board_steppe_royal.webp', 1, true, true, false, '{"key":"steppe","style":"Gỗ và sa thạch","accents":["#e2d3b0","#5a6a72"],"starter":true,"material":"Gỗ bạch dương, óc chó"}'::jsonb),
  ('board_ancient_wood', 'board', 'Ancient Wood', 'Ván sồi già ghép trên gốc cây nguyên khối, mép còn nguyên vỏ.', 'common', 90, 'gold', '/thumbs/board_ancient_wood.webp', 2, false, true, false, '{"key":"wood","style":"Mộc thủ công","accents":["#c79a62","#5b3620"],"material":"Gỗ sồi, vỏ cây"}'::jsonb),
  ('board_royal_marble', 'board', 'Royal Marble', 'Cẩm thạch Carrara và Nero Marquina, bệ ba bậc với bốn trụ tròn ở góc.', 'rare', 140, 'gold', '/thumbs/board_royal_marble.webp', 3, false, true, true, '{"key":"marble","style":"Cổ điển châu Âu","accents":["#f0ece4","#2b2d33"],"material":"Cẩm thạch"}'::jsonb),
  ('board_obsidian_dunes', 'board', 'Hoàng Sa Đêm Trăng', 'Đá hắc diệu và cát vàng. Khi dùng với Thảo Nguyên, trời chuyển sang đêm trăng sa mạc.', 'rare', 120, 'gold', '/thumbs/board_obsidian_dunes.webp', 4, false, true, false, '{"key":"dunes","style":"Sa mạc đêm","accents":["#d6b27a","#33293a"],"material":"Cát nén, hắc diệu thạch"}'::jsonb),
  ('board_emerald_forest', 'board', 'Emerald Forest', 'Ô cờ ngọc bích giữa khung đá phủ rêu, rễ cây ôm lấy bốn góc.', 'rare', 180, 'gold', '/thumbs/board_emerald_forest.webp', 5, false, true, false, '{"key":"forest","style":"Rừng ngọc","accents":["#cfe3b8","#1f6b4a"],"material":"Ngọc bích, đá rêu"}'::jsonb),
  ('board_ice_surface', 'board', 'Ice Surface', 'Mặt hồ đóng băng có vết nứt chìm, quanh bệ tua tủa băng nhũ.', 'rare', 200, 'gold', '/thumbs/board_ice_surface.webp', 6, false, true, false, '{"key":"ice","style":"Băng giá","accents":["#e6f6fc","#4a90b5"],"material":"Băng, tuyết"}'::jsonb),
  ('board_ancient_temple', 'board', 'Ancient Temple', 'Nền đền bậc thang khắc chữ tượng hình, bốn tháp nhỏ canh góc.', 'rare', 210, 'gold', '/thumbs/board_ancient_temple.webp', 7, false, true, false, '{"key":"temple","style":"Đền cổ","accents":["#e0c591","#8a5a3a"],"material":"Sa thạch khắc"}'::jsonb),
  ('board_dark_obsidian', 'board', 'Dark Obsidian', 'Phiến obsidian nứt để lộ dung nham, viền gai sắt.', 'epic', 280, 'gold', '/thumbs/board_dark_obsidian.webp', 8, false, true, false, '{"key":"obsidian","style":"Hắc ám","accents":["#6d5a63","#17131a"],"material":"Obsidian, dung nham"}'::jsonb),
  ('board_crystal_glass', 'board', 'Crystal Glass', 'Ô kính mờ và kính tím xếp nổi trên khung bạc, đáy là cụm tinh thể.', 'epic', 300, 'gold', '/thumbs/board_crystal_glass.webp', 9, false, true, true, '{"key":"crystal","style":"Pha lê","accents":["#d9eef7","#7a63b8"],"material":"Kính, bạc"}'::jsonb),
  ('board_cyber_grid', 'board', 'Cyber Grid', 'Tấm bo mạch bát giác nổi trên đệm từ, mép ô chạy lưới sáng.', 'epic', 320, 'gold', '/thumbs/board_cyber_grid.webp', 10, false, true, false, '{"key":"cyber","style":"Tương lai","accents":["#4fb6cc","#151b2c"],"material":"Hợp kim, đèn neon"}'::jsonb),
  ('board_golden_palace', 'board', 'Golden Palace', 'Men trắng ngà và gỗ hồng sắc trong khung vàng chạm, chân sư tử.', 'legendary', 480, 'gold', '/thumbs/board_golden_palace.webp', 11, false, true, false, '{"key":"golden","style":"Cung điện","accents":["#f7e6bd","#7d2a2a"],"material":"Vàng lá, men sứ"}'::jsonb),
  ('board_celestial_platform', 'board', 'Celestial Platform', 'Đài thiên văn tròn lơ lửng, vành hoàng đạo xoay chậm bên dưới.', 'legendary', 10, 'gem', '/thumbs/board_celestial_platform.webp', 12, false, true, false, '{"key":"celestial","style":"Thiên giới","accents":["#efe3c4","#2e3470"],"material":"Đá mặt trăng, đồng thau"}'::jsonb),
  ('arena_steppe_kingdom', 'arena', 'Hai Vương Quốc', 'Lâu đài xanh và thành đỏ đối mặt qua con đường lát đá, cờ trận hai phe.', 'common', 0, 'gold', '/thumbs/arena_steppe_kingdom.webp', 1, true, true, false, '{"key":"steppe","style":"Trung cổ","accents":["#5b8fb8","#b5533c"],"starter":true}'::jsonb),
  ('arena_ancient_castle', 'arena', 'Ancient Castle', 'Sân trong của pháo đài: tường thành răng cưa, bốn tháp tròn, cổng sắt.', 'common', 160, 'gold', '/thumbs/arena_ancient_castle.webp', 2, false, true, false, '{"key":"castle","style":"Pháo đài đá","accents":["#a49c8c","#5d3a2c"]}'::jsonb),
  ('arena_desert_palace', 'arena', 'Desert Palace', 'Hàng vòm móng ngựa, mái vòm lam ngọc và hồ nước dài giữa cát.', 'rare', 240, 'gold', '/thumbs/arena_desert_palace.webp', 3, false, true, false, '{"key":"desert","style":"Cung điện sa mạc","accents":["#e2b77a","#2e8c93"]}'::jsonb),
  ('arena_forest_sanctuary', 'arena', 'Forest Sanctuary', 'Vòng cự thạch phủ rêu, cây cổ thụ ngàn năm và nấm phát sáng.', 'rare', 240, 'gold', '/thumbs/arena_forest_sanctuary.webp', 4, false, true, false, '{"key":"sanctuary","style":"Thánh địa","accents":["#7da35c","#4b4033"]}'::jsonb),
  ('arena_ice_temple', 'arena', 'Ice Temple', 'Cột băng lục giác dựng quanh sàn gương, hai tượng tinh thể canh cổng.', 'rare', 260, 'gold', '/thumbs/arena_ice_temple.webp', 5, false, true, false, '{"key":"icetemple","style":"Đền băng","accents":["#cfeefa","#3f86b0"]}'::jsonb),
  ('arena_royal_hall', 'arena', 'Royal Hall', 'Đại sảnh hoàng gia: hai hàng cột cẩm thạch, thảm đỏ, ngai vàng và đèn chùm.', 'epic', 360, 'gold', '/thumbs/arena_royal_hall.webp', 6, false, true, true, '{"key":"hall","style":"Đại sảnh","accents":["#e8dcc2","#8c2f33"]}'::jsonb),
  ('arena_dark_fortress', 'arena', 'Dark Fortress', 'Thành gai trên hào dung nham, xích sắt căng giữa các tháp nhọn.', 'epic', 360, 'gold', '/thumbs/arena_dark_fortress.webp', 7, false, true, false, '{"key":"fortress","style":"Hắc thành","accents":["#5a4a52","#d1481f"]}'::jsonb),
  ('arena_crystal_palace', 'arena', 'Crystal Palace', 'Các chóp pha lê khổng lồ mọc thành vương miện quanh sàn kính.', 'epic', 380, 'gold', '/thumbs/arena_crystal_palace.webp', 8, false, true, false, '{"key":"crystalpalace","style":"Cung pha lê","accents":["#c8e6f4","#8a6cc4"]}'::jsonb),
  ('arena_floating_island', 'arena', 'Floating Island', 'Sàn đấu trên đảo đá treo giữa trời, nối các đảo con bằng cầu dây.', 'epic', 400, 'gold', '/thumbs/arena_floating_island.webp', 9, false, true, false, '{"key":"island","style":"Đảo treo","accents":["#93b868","#7f6a55"]}'::jsonb),
  ('arena_cyber_arena', 'arena', 'Cyber Arena', 'Đấu trường thép với khán đài bậc, cổng sáng và màn hình nổi.', 'epic', 420, 'gold', '/thumbs/arena_cyber_arena.webp', 10, false, true, false, '{"key":"cyberarena","style":"Đấu trường số","accents":["#46c6dc","#d8437a"]}'::jsonb),
  ('arena_celestial_garden', 'arena', 'Celestial Garden', 'Vườn mây với cổng tròn, cột xoắn và hỗn thiên nghi quay chậm.', 'legendary', 14, 'gem', '/thumbs/arena_celestial_garden.webp', 11, false, true, true, '{"key":"celestialgarden","style":"Vườn trời","accents":["#f3e6c4","#6a72c0"]}'::jsonb),
  ('env_steppe_meadow', 'environment', 'Thảo Nguyên', 'Đồng cỏ gió lùa, hồ nhỏ, mây trôi và dãy núi xa.', 'common', 0, 'gold', '/thumbs/env_steppe_meadow.webp', 1, true, true, false, '{"key":"steppe","style":"Đồng cỏ","accents":["#9ccb6a","#6ea6cf"],"starter":true}'::jsonb),
  ('env_garden', 'environment', 'Vườn Thượng Uyển', 'Hàng rào cắt tỉa, luống hoa theo ô và cánh hoa bay.', 'common', 110, 'gold', '/thumbs/env_garden.webp', 2, false, true, false, '{"key":"garden","style":"Khu vườn","accents":["#e59ab0","#6fa65a"]}'::jsonb),
  ('env_ancient_forest', 'environment', 'Rừng Cổ Đại', 'Thân cây khổng lồ chìm trong sương, đom đóm lập loè.', 'rare', 180, 'gold', '/thumbs/env_ancient_forest.webp', 3, false, true, false, '{"key":"forest","style":"Rừng già","accents":["#5d8a4f","#2d3d35"]}'::jsonb),
  ('env_snow_mountain', 'environment', 'Núi Tuyết', 'Đỉnh núi trắng, rừng thông phủ tuyết và tuyết rơi nhẹ.', 'rare', 180, 'gold', '/thumbs/env_snow_mountain.webp', 4, false, true, false, '{"key":"snow","style":"Núi tuyết","accents":["#eaf3f8","#7fa3bd"]}'::jsonb),
  ('env_ocean', 'environment', 'Biển Khơi', 'Đảo cát giữa đại dương dậy sóng, hàng dừa và đá ngầm.', 'rare', 200, 'gold', '/thumbs/env_ocean.webp', 5, false, true, false, '{"key":"ocean","style":"Biển và đại dương","accents":["#efdcae","#2c8fae"]}'::jsonb),
  ('env_waterfall', 'environment', 'Thung Lũng Thác', 'Vách đá dựng với năm dòng thác đổ vào hồ mù hơi nước.', 'rare', 220, 'gold', '/thumbs/env_waterfall.webp', 6, false, true, true, '{"key":"waterfall","style":"Thác nước","accents":["#a9dbe6","#4f7a55"]}'::jsonb),
  ('env_royal_palace', 'environment', 'Hoàng Cung', 'Quần thể mái vòm và tháp chuông lúc hoàng hôn, pháo hoa phía xa.', 'epic', 320, 'gold', '/thumbs/env_royal_palace.webp', 7, false, true, false, '{"key":"palace","style":"Hoàng cung","accents":["#f0bd7c","#8a4a5c"]}'::jsonb),
  ('env_starry_sky', 'environment', 'Trời Sao', 'Hồ muối phẳng như gương dưới dải Ngân Hà, sao băng vụt qua.', 'epic', 320, 'gold', '/thumbs/env_starry_sky.webp', 8, false, true, false, '{"key":"stars","style":"Bầu trời sao","accents":["#aeb9ea","#1d2450"]}'::jsonb),
  ('env_future_city', 'environment', 'Thành Phố Tương Lai', 'Rừng cao ốc sáng đèn trong mưa, xe bay nối thành dòng.', 'epic', 340, 'gold', '/thumbs/env_future_city.webp', 9, false, true, false, '{"key":"city","style":"Tương lai","accents":["#4fcadf","#c33f86"]}'::jsonb),
  ('env_floating_isles', 'environment', 'Quần Đảo Nổi', 'Hàng chục đảo đá phủ cỏ trôi lơ lửng trên biển mây.', 'epic', 340, 'gold', '/thumbs/env_floating_isles.webp', 10, false, true, false, '{"key":"isles","style":"Đảo nổi","accents":["#a6cf82","#8fb7dd"]}'::jsonb),
  ('env_deep_space', 'environment', 'Không Gian Vũ Trụ', 'Hành tinh có vành, vành đai thiên thạch và tinh vân tím.', 'legendary', 12, 'gem', '/thumbs/env_deep_space.webp', 11, false, true, false, '{"key":"space","style":"Vũ trụ","accents":["#d9a566","#4a2d78"]}'::jsonb),
  ('bundle_frozen_realm', 'bundle', 'Vương Quốc Băng', 'Bàn băng, đền băng và núi tuyết.', 'rare', 0, 'gold', '/thumbs/bundle_frozen_realm.webp', 1, false, true, false, '{"key":"bundle_frozen_realm","style":"Gói tiết kiệm","accents":["#d7f0fb","#3f86b0"],"discountPct":20,"items":["board_ice_surface","arena_ice_temple","env_snow_mountain"]}'::jsonb),
  ('bundle_deep_forest', 'bundle', 'Thần Rừng', 'Bàn ngọc bích, thánh địa cự thạch, rừng cổ đại và người thợ săn.', 'rare', 0, 'gold', '/thumbs/bundle_deep_forest.webp', 2, false, true, true, '{"key":"bundle_deep_forest","style":"Gói tiết kiệm","accents":["#8cb35d","#3b4a35"],"discountPct":20,"items":["board_emerald_forest","arena_forest_sanctuary","env_ancient_forest","char_ranger"]}'::jsonb),
  ('bundle_neon_age', 'bundle', 'Kỷ Nguyên Neon', 'Bàn lưới sáng, đấu trường thép và thành phố trong mưa.', 'epic', 0, 'gold', '/thumbs/bundle_neon_age.webp', 3, false, true, false, '{"key":"bundle_neon_age","style":"Gói tiết kiệm","accents":["#4fcadf","#c33f86"],"discountPct":25,"items":["board_cyber_grid","arena_cyber_arena","env_future_city"]}'::jsonb),
  ('bundle_bone_legion', 'bundle', 'Quân Đoàn Xương', 'Trọn bốn nhân vật hài cốt cùng Hắc thành.', 'epic', 0, 'gold', '/thumbs/bundle_bone_legion.webp', 4, false, true, false, '{"key":"bundle_bone_legion","style":"Gói tiết kiệm","accents":["#cbbfa6","#7a2f22"],"discountPct":25,"items":["char_bone_minion","char_bone_rogue","char_bone_warlord","char_necromancer","arena_dark_fortress"]}'::jsonb),
  ('bundle_royal_court', 'bundle', 'Triều Đình', 'Bàn cẩm thạch, đại sảnh và hoàng cung lúc hoàng hôn.', 'legendary', 0, 'gold', '/thumbs/bundle_royal_court.webp', 5, false, true, false, '{"key":"bundle_royal_court","style":"Gói tiết kiệm","accents":["#e8c77c","#8c2f33"],"discountPct":25,"items":["board_royal_marble","arena_royal_hall","env_royal_palace"]}'::jsonb),
  ('army_anh_hung', 'army_white', 'Liên Minh Anh Hùng (KayKit CC0)', 'Đã gộp vào bộ Medieval Kingdom.', 'common', 0, 'gold', NULL, 0, true, false, false, '{}'::jsonb),
  ('army_quan_xuong', 'army_black', 'Quân Đoàn Xương (KayKit CC0)', 'Đã gộp vào bộ Medieval Kingdom.', 'common', 0, 'gold', NULL, 0, true, false, false, '{}'::jsonb),
  ('effect_default_slash', 'effect', 'Kiếm Khí Cơ Bản', 'Hiệu ứng mặc định.', 'common', 0, 'gold', NULL, 0, true, false, false, '{}'::jsonb),
  ('effect_royal_glow', 'effect', 'Thánh Quang Hoàng Kim', 'Ngừng bán, đã hoàn xu.', 'rare', 80, 'gold', NULL, 0, false, false, false, '{}'::jsonb),
  ('army_elven_kingdom', 'army_white', 'Vương Quốc Tiên Tộc', 'Chưa từng mở bán.', 'epic', 240, 'gold', NULL, 0, false, false, false, '{}'::jsonb)
ON CONFLICT (item_id) DO UPDATE SET
  name = EXCLUDED.name, description = EXCLUDED.description, rarity = EXCLUDED.rarity, price_coins = EXCLUDED.price_coins,
  currency = EXCLUDED.currency, thumbnail_url = EXCLUDED.thumbnail_url, sort_order = EXCLUDED.sort_order,
  is_default = EXCLUDED.is_default, is_active = EXCLUDED.is_active, is_featured = EXCLUDED.is_featured, metadata = EXCLUDED.metadata;

-- ---- effect_royal_glow was sold but never changed anything in game: refund it once and retire it ----
WITH owners AS (
  SELECT i.user_id, -t.amount AS paid
  FROM inventory_items i
  JOIN wallet_transactions t ON t.user_id = i.user_id AND t.tx_type = 'purchase' AND t.ref_id = i.item_id
  WHERE i.item_id = 'effect_royal_glow'
), credited AS (
  UPDATE player_wallets w SET balance = w.balance + o.paid, updated_at = NOW()
  FROM owners o WHERE w.user_id = o.user_id
  RETURNING w.user_id, w.balance, o.paid
)
INSERT INTO wallet_transactions (user_id, amount, balance_after, tx_type, ref_id, idempotency_key, currency)
SELECT user_id, paid, balance, 'refund', 'effect_royal_glow', 'refund:effect_royal_glow', 'gold' FROM credited;

DELETE FROM equipped_items WHERE slot IN ('army_white', 'army_black', 'effect');
DELETE FROM inventory_items WHERE item_id = 'effect_royal_glow';

-- Accounts that predate gems receive the same starting gems as new ones.
WITH credited AS (
  UPDATE player_wallets SET gem_balance = gem_balance + 5, updated_at = NOW() RETURNING user_id, gem_balance
)
INSERT INTO wallet_transactions (user_id, amount, balance_after, tx_type, ref_id, idempotency_key, currency)
SELECT user_id, 5, gem_balance, 'starter_grant', 'signup', 'starter:gem', 'gem' FROM credited;
