# Hướng dẫn thay model 3D người thật (`.glb`) cho Cờ Vua Thảo Nguyên

Chỉ cần thả file **`.glb`** vào chính thư mục này (`public/models/`), **F5 lại trình duyệt** là game **tự động nạp model thật** (tự căn chiều cao, tự đặt chân sát mặt cỏ `y = 0`, tự nhân bản cho cả bàn cờ bằng `SkeletonUtils`, tự nhận animation nếu file có xương!).

## Tên file hỗ trợ
### Cách 1: Dùng chung 1 file cho cả 2 phe (nhanh nhất — game tự phân biệt màu Trắng/Đen)
- `pawn.glb` — **Tốt** (Trường Thương Binh)
- `rook.glb` — **Xe** (Đại Đao Tướng)
- `knight.glb` — **Mã** (Thiết Kỵ / Kỵ Binh)
- `bishop.glb` — **Tịnh** (Quân Sư)
- `queen.glb` — **Hậu** (Phượng Hậu / Nữ Tướng)
- `king.glb` — **Vua** (Hoàng Đế)

### Cách 2: Riêng từng phe (đẹp nhất!)
Thêm hậu tố `_w` (Trắng) hoặc `_b` (Đen):
- `pawn_w.glb`, `pawn_b.glb`
- `rook_w.glb`, `rook_b.glb`
- `knight_w.glb`, `knight_b.glb`
- `bishop_w.glb`, `bishop_b.glb`
- `queen_w.glb`, `queen_b.glb`
- `king_w.glb`, `king_b.glb`

*(Chưa có file nào thì quân đó vẫn chạy bản tạm để game không bao giờ lỗi.)*

## Animation (nếu tải từ Mixamo / Sketchfab có xương)
Game tự động dò tên clip không phân biệt hoa thường:
- **Đứng thở:** `idle`, `stand`, `breath`
- **Di chuyển / chạy:** `walk`, `run`, `gallop`, `charge`, `move`
- **Tấn công:** `attack`, `slash`, `swing`, `strike`, `thrust`, `cast`
- **Bị đánh / ngã gục:** `death`, `die`, `dead`, `fall`, `collapse`

## Nguồn tải miễn phí khuyên dùng
- **Sketchfab:** https://sketchfab.com (bật *Downloadable* + *Free*, tìm *Ancient Chinese Warrior*, *Three Kingdoms*, *Guan Yu*, *Lu Bu*, *Chinese Emperor*)
- **Meshy AI / Tripo3D:** tải trực tiếp `.glb` từ ảnh mẫu nhân vật bạn thích
- **Mixamo (Adobe):** upload file `.fbx`/`.obj` tĩnh để tự gắn xương + động tác đánh nhau miễn phí

