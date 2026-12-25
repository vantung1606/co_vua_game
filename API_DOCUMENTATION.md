# API

Gốc: cùng tên miền với game. Phiên đăng nhập nằm trong cookie `HttpOnly`; các lệnh dưới đây không cần gửi mã phiên thủ công.

## Dạng trả lời

```json
{ "success": true, "data": {}, "meta": {} }
{ "success": false, "error": { "code": "INSUFFICIENT_BALANCE", "message": "…", "field": "email" } }
```

`meta` chỉ có ở danh sách phân trang, `field` chỉ có khi lỗi thuộc về một ô nhập. `message` là tiếng Việt, hiển thị được cho người chơi.

Mã HTTP: `400` dữ liệu sai, `401` chưa đăng nhập, `403` không có quyền, `404` không tìm thấy, `409` xung đột, `429` thao tác quá nhanh.

## Tài khoản

| Lệnh | Gửi | Ghi chú |
|---|---|---|
| `POST /api/auth/register` | `username, email, password, acceptTerms`, tùy chọn `displayName, guestPlayerToken` | `201`, tạo ví và bộ khởi đầu |
| `POST /api/auth/login` | `login` (email hoặc tên), `password`, `remember` | |
| `POST /api/auth/logout` | | Hủy phiên ở máy chủ |
| `POST /api/auth/refresh` | | Đổi mã phiên |
| `POST /api/auth/forgot-password` | `email` | Luôn `202`, không cho biết email có tồn tại hay không |
| `POST /api/auth/reset-password` | `token, password` | Mã có hạn 30 phút, dùng một lần; đăng xuất mọi thiết bị |
| `GET /api/auth/me`, `GET /api/profile` | | Hồ sơ, cấp, hạng, thống kê, ví, đồ đang trang bị |
| `PUT /api/profile` | `displayName`; đổi `email` cần `currentPassword` | |

## Cửa hàng và ví

| Lệnh | Gửi | Ghi chú |
|---|---|---|
| `GET /api/shop/products` | `?category=` | Khách cũng xem được; giá gói tính theo món còn thiếu |
| `GET /api/shop/products/:id` | | |
| `GET /api/shop/categories` | | |
| `POST /api/shop/purchase` | `itemId`, header `Idempotency-Key` (8–128 ký tự) | `201`; gửi lại cùng khóa nhận `200`, không trừ tiền lần hai. Giá luôn lấy từ máy chủ |
| `GET /api/shop/transactions` | `?type=&currency=&page=&limit=` (tối đa 50) | `meta` chứa số trang và tổng |
| `GET /api/wallet` | | |
| `POST /api/wallet/daily` | | Một lần mỗi ngày, tính theo giờ UTC |

## Kho đồ

| Lệnh | Gửi |
|---|---|
| `GET /api/inventory`, `GET /api/inventory/:category` | |
| `POST /api/inventory/equip` | `itemId`, phải đang sở hữu |
| `POST /api/inventory/unequip` | `slot`, trở về món khởi đầu |

`category` và `slot`: `character`, `chess_set`, `board`, `arena`, `environment`; cửa hàng có thêm `bundle`.

## Ván đấu và hệ thống

`GET /api/health`, `/api/rooms`, `/api/rooms/:code`, `/api/matches`, `/api/leaderboard` và WebSocket `/ws` giữ nguyên. Các đường dẫn `/api/v1/*` cũ vẫn chạy với dạng trả lời cũ.

## Mã lỗi

`VALIDATION_ERROR`, `UNAUTHORIZED`, `ACCOUNT_DISABLED`, `USERNAME_TAKEN`, `EMAIL_TAKEN`, `WRONG_PASSWORD`, `INVALID_RESET_TOKEN`, `RESOURCE_NOT_FOUND`, `ITEM_UNAVAILABLE`, `ITEM_ALREADY_OWNED`, `ITEM_NOT_OWNED`, `INSUFFICIENT_BALANCE`, `IDEMPOTENCY_KEY_REUSED`, `ALREADY_CLAIMED`, `RATE_LIMITED`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`.

## Giới hạn tần suất

| Nhóm | Giới hạn |
|---|---|
| Đăng ký | 12 lần / 5 phút / IP |
| Đăng nhập | 12 lần / 5 phút / IP + tài khoản; 40 lần / 15 phút / tài khoản; 60 lần / 5 phút / IP |
| Quên và đặt lại mật khẩu | 6 lần / 15 phút / IP |
| Mua, trang bị, sửa hồ sơ, nhận quà | 60 lần / phút / tài khoản |
