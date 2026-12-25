/**
 * Canonical product catalog. PostgreSQL is seeded from the same data through
 * migration 004 (kept in sync by tests/catalog.test.js); local-json mode reads it directly.
 *
 * metadata.key    -> key of the 3D builder on the client
 * metadata.starter -> equipped automatically on new accounts (one per slot)
 * metadata.accents -> two swatches used by the UI behind thumbnails
 */
const thumb = (id) => `/thumbs/${id}.webp`;

const item = (item_id, slot, name, description, rarity, price, opts = {}) => ({
  item_id,
  slot,
  name,
  description,
  rarity,
  price_coins: price,
  currency: opts.currency || 'gold',
  thumbnail_url: opts.thumb === null ? null : thumb(item_id),
  sort_order: opts.sort || 0,
  is_default: Boolean(opts.free),
  is_active: opts.active !== false,
  is_featured: Boolean(opts.featured),
  metadata: opts.meta || {},
});

const meta = (key, style, accents, extra = {}) => ({ key, style, accents, ...extra });

const CHESS_SETS = [
  item('set_medieval_kingdom', 'chess_set', 'Medieval Kingdom', 'Đội quân nhân vật có xương khớp: hiệp sĩ, pháp sư, chiến binh đối đầu quân đoàn xương. Có đủ hoạt cảnh đi, đánh và ngã.', 'legendary', 0, { free: true, sort: 1, meta: meta('medieval', 'Vương quốc trung cổ', ['#3f78a8', '#a5522f'], { starter: true }) }),
  item('set_classic_royal', 'chess_set', 'Classic Royal', 'Dáng Staunton cổ điển tiện từ gỗ hoàng dương và gỗ mun, chân đế viền đồng.', 'common', 0, { free: true, sort: 2, meta: meta('classic', 'Hoàng gia cổ điển', ['#d9b98a', '#3a241b']) }),
  item('set_crystal', 'chess_set', 'Crystal', 'Những khối tinh thể lục giác mài cạnh, trong như pha lê, bắt sáng theo từng mặt cắt.', 'rare', 0, { free: true, sort: 3, meta: meta('crystal', 'Pha lê', ['#bfe6f5', '#6d4aa8']) }),
  item('set_golden_empire', 'chess_set', 'Golden Empire', 'Mái vòm củ hành, thân tiện gân nổi và ngọc nạm của một đế chế dát vàng.', 'epic', 0, { free: true, sort: 4, meta: meta('golden', 'Đế chế hoàng kim', ['#e9b949', '#3b2a18']) }),
  item('set_dark_fantasy', 'chess_set', 'Dark Fantasy', 'Gai nhọn, sừng cong và những con mắt rực lửa nhìn ra từ sắt nguội.', 'epic', 0, { free: true, sort: 5, meta: meta('dark', 'Huyền bí', ['#b9ac97', '#4d1622']) }),
  item('set_ancient_civilization', 'chess_set', 'Ancient Civilization', 'Pharaoh, tượng đầu chó rừng, đài obelisk và cổng tháp khắc từ đá sa mạc.', 'rare', 0, { free: true, sort: 6, meta: meta('ancient', 'Văn minh cổ đại', ['#d8b679', '#2f3f4a']) }),
  item('set_ice_kingdom', 'chess_set', 'Ice Kingdom', 'Băng nhũ dựng ngược, chóp phủ tuyết và vương miện bông tuyết.', 'rare', 0, { free: true, sort: 7, meta: meta('ice', 'Vương quốc băng giá', ['#d7f0fb', '#2c6a94']) }),
  item('set_nature_spirit', 'chess_set', 'Nature Spirit', 'Nấm, nụ hoa, gốc cổ thụ và thần rừng mang gạc hươu.', 'rare', 0, { free: true, sort: 8, meta: meta('nature', 'Linh hồn thiên nhiên', ['#8cb35d', '#5a3b52']) }),
  item('set_cyber_future', 'chess_set', 'Cyber Future', 'Drone, tháp pháo và lõi năng lượng lơ lửng giữa các vành sáng.', 'epic', 0, { free: true, sort: 9, meta: meta('cyber', 'Công nghệ tương lai', ['#55d6e8', '#e0457b']) }),
  item('set_celestial', 'chess_set', 'Celestial', 'Mặt trời, trăng khuyết, hành tinh có vành và thiên mã giương cánh.', 'legendary', 0, { free: true, sort: 10, meta: meta('celestial', 'Thiên giới', ['#f2d489', '#3a3f86']) }),
];

const BOARDS = [
  item('board_steppe_royal', 'board', 'Thảo Nguyên Hoàng Gia', 'Bàn cờ gỗ bạch dương và óc chó trên bệ đá sa thạch, viền đồng.', 'common', 0, { free: true, sort: 1, meta: meta('steppe', 'Gỗ và sa thạch', ['#e2d3b0', '#5a6a72'], { starter: true, material: 'Gỗ bạch dương, óc chó' }) }),
  item('board_ancient_wood', 'board', 'Ancient Wood', 'Ván sồi già ghép trên gốc cây nguyên khối, mép còn nguyên vỏ.', 'common', 90, { sort: 2, meta: meta('wood', 'Mộc thủ công', ['#c79a62', '#5b3620'], { material: 'Gỗ sồi, vỏ cây' }) }),
  item('board_royal_marble', 'board', 'Royal Marble', 'Cẩm thạch Carrara và Nero Marquina, bệ ba bậc với bốn trụ tròn ở góc.', 'rare', 140, { sort: 3, featured: true, meta: meta('marble', 'Cổ điển châu Âu', ['#f0ece4', '#2b2d33'], { material: 'Cẩm thạch' }) }),
  item('board_obsidian_dunes', 'board', 'Hoàng Sa Đêm Trăng', 'Đá hắc diệu và cát vàng. Khi dùng với Thảo Nguyên, trời chuyển sang đêm trăng sa mạc.', 'rare', 120, { sort: 4, meta: meta('dunes', 'Sa mạc đêm', ['#d6b27a', '#33293a'], { material: 'Cát nén, hắc diệu thạch' }) }),
  item('board_emerald_forest', 'board', 'Emerald Forest', 'Ô cờ ngọc bích giữa khung đá phủ rêu, rễ cây ôm lấy bốn góc.', 'rare', 180, { sort: 5, meta: meta('forest', 'Rừng ngọc', ['#cfe3b8', '#1f6b4a'], { material: 'Ngọc bích, đá rêu' }) }),
  item('board_ice_surface', 'board', 'Ice Surface', 'Mặt hồ đóng băng có vết nứt chìm, quanh bệ tua tủa băng nhũ.', 'rare', 200, { sort: 6, meta: meta('ice', 'Băng giá', ['#e6f6fc', '#4a90b5'], { material: 'Băng, tuyết' }) }),
  item('board_ancient_temple', 'board', 'Ancient Temple', 'Nền đền bậc thang khắc chữ tượng hình, bốn tháp nhỏ canh góc.', 'rare', 210, { sort: 7, meta: meta('temple', 'Đền cổ', ['#e0c591', '#8a5a3a'], { material: 'Sa thạch khắc' }) }),
  item('board_dark_obsidian', 'board', 'Dark Obsidian', 'Phiến obsidian nứt để lộ dung nham, viền gai sắt.', 'epic', 280, { sort: 8, meta: meta('obsidian', 'Hắc ám', ['#6d5a63', '#17131a'], { material: 'Obsidian, dung nham' }) }),
  item('board_crystal_glass', 'board', 'Crystal Glass', 'Ô kính mờ và kính tím xếp nổi trên khung bạc, đáy là cụm tinh thể.', 'epic', 300, { sort: 9, featured: true, meta: meta('crystal', 'Pha lê', ['#d9eef7', '#7a63b8'], { material: 'Kính, bạc' }) }),
  item('board_cyber_grid', 'board', 'Cyber Grid', 'Tấm bo mạch bát giác nổi trên đệm từ, mép ô chạy lưới sáng.', 'epic', 320, { sort: 10, meta: meta('cyber', 'Tương lai', ['#4fb6cc', '#151b2c'], { material: 'Hợp kim, đèn neon' }) }),
  item('board_golden_palace', 'board', 'Golden Palace', 'Men trắng ngà và gỗ hồng sắc trong khung vàng chạm, chân sư tử.', 'legendary', 480, { sort: 11, meta: meta('golden', 'Cung điện', ['#f7e6bd', '#7d2a2a'], { material: 'Vàng lá, men sứ' }) }),
  item('board_celestial_platform', 'board', 'Celestial Platform', 'Đài thiên văn tròn lơ lửng, vành hoàng đạo xoay chậm bên dưới.', 'legendary', 10, { currency: 'gem', sort: 12, meta: meta('celestial', 'Thiên giới', ['#efe3c4', '#2e3470'], { material: 'Đá mặt trăng, đồng thau' }) }),
];

const ARENAS = [
  item('arena_steppe_kingdom', 'arena', 'Hai Vương Quốc', 'Lâu đài xanh và thành đỏ đối mặt qua con đường lát đá, cờ trận hai phe.', 'common', 0, { free: true, sort: 1, meta: meta('steppe', 'Trung cổ', ['#5b8fb8', '#b5533c'], { starter: true }) }),
  item('arena_ancient_castle', 'arena', 'Ancient Castle', 'Sân trong của pháo đài: tường thành răng cưa, bốn tháp tròn, cổng sắt.', 'common', 160, { sort: 2, meta: meta('castle', 'Pháo đài đá', ['#a49c8c', '#5d3a2c']) }),
  item('arena_desert_palace', 'arena', 'Desert Palace', 'Hàng vòm móng ngựa, mái vòm lam ngọc và hồ nước dài giữa cát.', 'rare', 240, { sort: 3, meta: meta('desert', 'Cung điện sa mạc', ['#e2b77a', '#2e8c93']) }),
  item('arena_forest_sanctuary', 'arena', 'Forest Sanctuary', 'Vòng cự thạch phủ rêu, cây cổ thụ ngàn năm và nấm phát sáng.', 'rare', 240, { sort: 4, meta: meta('sanctuary', 'Thánh địa', ['#7da35c', '#4b4033']) }),
  item('arena_ice_temple', 'arena', 'Ice Temple', 'Cột băng lục giác dựng quanh sàn gương, hai tượng tinh thể canh cổng.', 'rare', 260, { sort: 5, meta: meta('icetemple', 'Đền băng', ['#cfeefa', '#3f86b0']) }),
  item('arena_royal_hall', 'arena', 'Royal Hall', 'Đại sảnh hoàng gia: hai hàng cột cẩm thạch, thảm đỏ, ngai vàng và đèn chùm.', 'epic', 360, { sort: 6, featured: true, meta: meta('hall', 'Đại sảnh', ['#e8dcc2', '#8c2f33']) }),
  item('arena_dark_fortress', 'arena', 'Dark Fortress', 'Thành gai trên hào dung nham, xích sắt căng giữa các tháp nhọn.', 'epic', 360, { sort: 7, meta: meta('fortress', 'Hắc thành', ['#5a4a52', '#d1481f']) }),
  item('arena_crystal_palace', 'arena', 'Crystal Palace', 'Các chóp pha lê khổng lồ mọc thành vương miện quanh sàn kính.', 'epic', 380, { sort: 8, meta: meta('crystalpalace', 'Cung pha lê', ['#c8e6f4', '#8a6cc4']) }),
  item('arena_floating_island', 'arena', 'Floating Island', 'Sàn đấu trên đảo đá treo giữa trời, nối các đảo con bằng cầu dây.', 'epic', 400, { sort: 9, meta: meta('island', 'Đảo treo', ['#93b868', '#7f6a55']) }),
  item('arena_cyber_arena', 'arena', 'Cyber Arena', 'Đấu trường thép với khán đài bậc, cổng sáng và màn hình nổi.', 'epic', 420, { sort: 10, meta: meta('cyberarena', 'Đấu trường số', ['#46c6dc', '#d8437a']) }),
  item('arena_celestial_garden', 'arena', 'Celestial Garden', 'Vườn mây với cổng tròn, cột xoắn và hỗn thiên nghi quay chậm.', 'legendary', 14, { currency: 'gem', sort: 11, featured: true, meta: meta('celestialgarden', 'Vườn trời', ['#f3e6c4', '#6a72c0']) }),
];

const ENVIRONMENTS = [
  item('env_steppe_meadow', 'environment', 'Thảo Nguyên', 'Đồng cỏ gió lùa, hồ nhỏ, mây trôi và dãy núi xa.', 'common', 0, { free: true, sort: 1, meta: meta('steppe', 'Đồng cỏ', ['#9ccb6a', '#6ea6cf'], { starter: true }) }),
  item('env_garden', 'environment', 'Vườn Thượng Uyển', 'Hàng rào cắt tỉa, luống hoa theo ô và cánh hoa bay.', 'common', 110, { sort: 2, meta: meta('garden', 'Khu vườn', ['#e59ab0', '#6fa65a']) }),
  item('env_ancient_forest', 'environment', 'Rừng Cổ Đại', 'Thân cây khổng lồ chìm trong sương, đom đóm lập loè.', 'rare', 180, { sort: 3, meta: meta('forest', 'Rừng già', ['#5d8a4f', '#2d3d35']) }),
  item('env_snow_mountain', 'environment', 'Núi Tuyết', 'Đỉnh núi trắng, rừng thông phủ tuyết và tuyết rơi nhẹ.', 'rare', 180, { sort: 4, meta: meta('snow', 'Núi tuyết', ['#eaf3f8', '#7fa3bd']) }),
  item('env_ocean', 'environment', 'Biển Khơi', 'Đảo cát giữa đại dương dậy sóng, hàng dừa và đá ngầm.', 'rare', 200, { sort: 5, meta: meta('ocean', 'Biển và đại dương', ['#efdcae', '#2c8fae']) }),
  item('env_waterfall', 'environment', 'Thung Lũng Thác', 'Vách đá dựng với năm dòng thác đổ vào hồ mù hơi nước.', 'rare', 220, { sort: 6, featured: true, meta: meta('waterfall', 'Thác nước', ['#a9dbe6', '#4f7a55']) }),
  item('env_royal_palace', 'environment', 'Hoàng Cung', 'Quần thể mái vòm và tháp chuông lúc hoàng hôn, pháo hoa phía xa.', 'epic', 320, { sort: 7, meta: meta('palace', 'Hoàng cung', ['#f0bd7c', '#8a4a5c']) }),
  item('env_starry_sky', 'environment', 'Trời Sao', 'Hồ muối phẳng như gương dưới dải Ngân Hà, sao băng vụt qua.', 'epic', 320, { sort: 8, meta: meta('stars', 'Bầu trời sao', ['#aeb9ea', '#1d2450']) }),
  item('env_future_city', 'environment', 'Thành Phố Tương Lai', 'Rừng cao ốc sáng đèn trong mưa, xe bay nối thành dòng.', 'epic', 340, { sort: 9, meta: meta('city', 'Tương lai', ['#4fcadf', '#c33f86']) }),
  item('env_floating_isles', 'environment', 'Quần Đảo Nổi', 'Hàng chục đảo đá phủ cỏ trôi lơ lửng trên biển mây.', 'epic', 340, { sort: 10, meta: meta('isles', 'Đảo nổi', ['#a6cf82', '#8fb7dd']) }),
  item('env_deep_space', 'environment', 'Không Gian Vũ Trụ', 'Hành tinh có vành, vành đai thiên thạch và tinh vân tím.', 'legendary', 12, { currency: 'gem', sort: 11, meta: meta('space', 'Vũ trụ', ['#d9a566', '#4a2d78']) }),
];

const CHARACTERS = [
  item('char_knight', 'character', 'Hiệp Sĩ Aldric', 'Đội trưởng cận vệ, giáp tấm và khiên huy hiệu.', 'common', 0, { free: true, sort: 1, meta: meta('knight', 'Cận vệ', ['#8fa7bd', '#3d5a80'], { starter: true }) }),
  item('char_ranger', 'character', 'Thợ Săn Rừng Sâu', 'Mũ trùm kín mặt, nỏ nặng trên tay, không ai nghe thấy bước chân.', 'common', 100, { sort: 2, meta: meta('ranger', 'Thợ săn', ['#7f9a5c', '#40523a']) }),
  item('char_bone_minion', 'character', 'Lính Xương', 'Tân binh hăng hái nhất nghĩa địa, dao cùn nhưng tinh thần cao.', 'common', 100, { sort: 3, meta: meta('minion', 'Quân đoàn xương', ['#d9cfb8', '#6a5640']) }),
  item('char_barbarian', 'character', 'Chiến Binh Phương Bắc', 'Rìu hai tay, mũ lông gấu và tiếng cười át cả gió tuyết.', 'rare', 190, { sort: 4, featured: true, meta: meta('barbarian', 'Man tộc', ['#c98a5a', '#6b3f2a']) }),
  item('char_shadow_rogue', 'character', 'Sát Thủ Song Đao', 'Hai lưỡi dao, một lần ra tay.', 'rare', 190, { sort: 5, meta: meta('rogue', 'Sát thủ', ['#b9855a', '#4a3558']) }),
  item('char_bone_rogue', 'character', 'Xạ Thủ Hài Cốt', 'Mũ trùm rách, nỏ xương và đôi mắt cháy trong bóng tối.', 'rare', 200, { sort: 6, meta: meta('bonerogue', 'Quân đoàn xương', ['#cbbfa6', '#58405f']) }),
  item('char_archmage', 'character', 'Đại Pháp Sư', 'Trượng pha lê và cuốn cổ thư luôn mở đúng trang.', 'epic', 300, { sort: 7, meta: meta('mage', 'Pháp sư', ['#8c7bd0', '#3b2f6b']) }),
  item('char_bone_warlord', 'character', 'Chúa Tể Xương', 'Giáp nặng, khiên lớn, rìu chưa từng hạ xuống.', 'epic', 320, { sort: 8, meta: meta('bonewarlord', 'Quân đoàn xương', ['#a89c86', '#7a2f22']) }),
  item('char_necromancer', 'character', 'Vu Sư Gọi Hồn', 'Người đánh thức cả một quân đoàn chỉ bằng cây trượng.', 'epic', 320, { sort: 9, meta: meta('necromancer', 'Vu sư', ['#c5b99c', '#4c2f6e']) }),
  item('char_royal_cavalier', 'character', 'Kỵ Sĩ Hoàng Gia', 'Cưỡi bạch mã, áo choàng lam, luôn dẫn đầu đợt xung phong.', 'legendary', 9, { currency: 'gem', sort: 10, featured: true, meta: meta('cavalier', 'Kỵ binh', ['#f1ece0', '#3f6fae']) }),
];

const bundle = (id, name, description, rarity, discountPct, items, accents, sort, featured = false) =>
  item(id, 'bundle', name, description, rarity, 0, { sort, featured, meta: { key: id, style: 'Gói tiết kiệm', accents, discountPct, items } });

const BUNDLES = [
  bundle('bundle_frozen_realm', 'Vương Quốc Băng', 'Bàn băng, đền băng và núi tuyết.', 'rare', 20, ['board_ice_surface', 'arena_ice_temple', 'env_snow_mountain'], ['#d7f0fb', '#3f86b0'], 1),
  bundle('bundle_deep_forest', 'Thần Rừng', 'Bàn ngọc bích, thánh địa cự thạch, rừng cổ đại và người thợ săn.', 'rare', 20, ['board_emerald_forest', 'arena_forest_sanctuary', 'env_ancient_forest', 'char_ranger'], ['#8cb35d', '#3b4a35'], 2, true),
  bundle('bundle_neon_age', 'Kỷ Nguyên Neon', 'Bàn lưới sáng, đấu trường thép và thành phố trong mưa.', 'epic', 25, ['board_cyber_grid', 'arena_cyber_arena', 'env_future_city'], ['#4fcadf', '#c33f86'], 3),
  bundle('bundle_bone_legion', 'Quân Đoàn Xương', 'Trọn bốn nhân vật hài cốt cùng Hắc thành.', 'epic', 25, ['char_bone_minion', 'char_bone_rogue', 'char_bone_warlord', 'char_necromancer', 'arena_dark_fortress'], ['#cbbfa6', '#7a2f22'], 4),
  bundle('bundle_royal_court', 'Triều Đình', 'Bàn cẩm thạch, đại sảnh và hoàng cung lúc hoàng hôn.', 'legendary', 25, ['board_royal_marble', 'arena_royal_hall', 'env_royal_palace'], ['#e8c77c', '#8c2f33'], 5),
];

/** Retired rows stay in the catalog so old ledger entries still resolve to a name. */
const RETIRED = [
  item('army_anh_hung', 'army_white', 'Liên Minh Anh Hùng (KayKit CC0)', 'Đã gộp vào bộ Medieval Kingdom.', 'common', 0, { free: true, active: false, thumb: null }),
  item('army_quan_xuong', 'army_black', 'Quân Đoàn Xương (KayKit CC0)', 'Đã gộp vào bộ Medieval Kingdom.', 'common', 0, { free: true, active: false, thumb: null }),
  item('effect_default_slash', 'effect', 'Kiếm Khí Cơ Bản', 'Hiệu ứng mặc định.', 'common', 0, { free: true, active: false, thumb: null }),
  item('effect_royal_glow', 'effect', 'Thánh Quang Hoàng Kim', 'Ngừng bán, đã hoàn xu.', 'rare', 80, { active: false, thumb: null }),
  item('army_elven_kingdom', 'army_white', 'Vương Quốc Tiên Tộc', 'Chưa từng mở bán.', 'epic', 240, { active: false, thumb: null }),
];

export const CATALOG_ITEMS = Object.freeze([
  ...CHARACTERS, ...CHESS_SETS, ...BOARDS, ...ARENAS, ...ENVIRONMENTS, ...BUNDLES, ...RETIRED,
]);

export const CATEGORIES = Object.freeze([
  { id: 'character', name: 'Nhân vật' },
  { id: 'chess_set', name: 'Bộ quân cờ' },
  { id: 'board', name: 'Bàn cờ' },
  { id: 'arena', name: 'Sân đấu' },
  { id: 'environment', name: 'Cảnh quan' },
  { id: 'bundle', name: 'Gói' },
]);
