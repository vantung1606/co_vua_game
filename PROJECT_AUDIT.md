# Khảo sát dự án trước đợt nâng cấp giao diện, tài khoản và cửa hàng

Khảo sát trên nhánh `main` (`1024958`), ngày 25/12/2026. Đợt khảo sát hạ tầng trước đó nằm trong [AUDIT.md](AUDIT.md).

## Đã có và giữ lại

| Phần | Hiện trạng | Cách dùng lại |
|---|---|---|
| Luật cờ | `src/chess/rules.js` bọc `chess.js`: nhập thành, bắt tốt qua đường, phong cấp, hòa | Không đổi |
| AI | Ba cấp, chạy trong Web Worker | Giữ thuật toán, sửa lỗi AI đứng im khi menu mở đúng lượt của nó |
| Trực tuyến | Phòng riêng, công khai, ghép ngẫu nhiên, nối lại, xử thua khi bỏ trận | Không đổi giao thức |
| Hoạt cảnh | `combatAnimator.js`, `battleEffects.js` | Giữ nguyên |
| Mô hình | 9 nhân vật KayKit, 2 ngựa Quaternius, vũ khí, KayKit Medieval Hexagon (đều CC0) | Thành bộ quân Medieval Kingdom, 10 nhân vật và khung cảnh mặc định |
| Máy chủ | `node:http`, `ws`, PostgreSQL có migration, file JSON khi phát triển | Thêm lớp service và repository |

## Còn thiếu

- Màn hình khởi động có tiến độ và báo lỗi; menu chính có cảnh 3D; đường dẫn riêng cho từng trang.
- Email, quên mật khẩu, hồ sơ có cấp và hạng.
- Tiền tệ thứ hai (Ngọc), lịch sử giao dịch có lọc và phân trang.
- Mười bộ quân; nhân vật, bàn cờ, sân đấu, cảnh quan để bán; ảnh sản phẩm.
- Kho đồ có tìm kiếm, lọc, tháo trang bị; khung xem 3D.

## Thiết kế yếu

- Cửa hàng, kho đồ và đăng nhập chung một hộp thoại, dùng biểu tượng cảm xúc thay cho icon và ảnh.
- Vật phẩm `effect_royal_glow` được bán nhưng không có tác dụng trong ván đấu.
- Không có trạng thái đang tải, rỗng, lỗi. Trên điện thoại hộp thoại bị chật.

## Hiệu năng

- Shader biên dịch đồng bộ: hai lần đứng hình khoảng 2,5 giây khi mở game.
- Máy chủ nén gzip lại từng mô hình cho mỗi lượt tải.
- Mỗi quân cờ bị bỏ đi để lại texture khung xương trên GPU.
- Cảnh trung cổ cần khoảng 620 lệnh vẽ mỗi khung hình.

## Bảo mật

- Khóa chống trùng giao dịch là duy nhất trên toàn hệ thống dù do trình duyệt gửi lên. Cần tách theo từng tài khoản.
- Đăng nhập chỉ giới hạn theo IP, mà IP có thể giả qua `X-Forwarded-For`. Cần thêm giới hạn theo tài khoản.
- Đã tốt: `scrypt` cho mật khẩu, mã phiên lưu dạng băm, cookie `HttpOnly`, truy vấn có tham số, log che thông tin nhạy cảm.

## Kiến trúc bổ sung

```
Trình duyệt   src/app (trang, router, store) → src/game/wardrobe → src/scene/cosmetics, showroom
Máy chủ       server/routes → server/services → server/repositories (PostgreSQL | JSON)
Dùng chung    server/modules/catalog.js: một danh mục cho giao diện, máy chủ và migration
```
