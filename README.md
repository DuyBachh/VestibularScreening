# VestibularScreening

Ứng dụng Expo và React Native dùng để thực hành quy trình sàng lọc tiền đình. Ứng dụng hỗ trợ hồ sơ, sáu bài theo dõi mắt, đo hội tụ gần (NPC), lịch sử và báo cáo PDF. Camera trước dùng MediaPipe để ước tính chuyển động mắt. Kết quả phục vụ học tập.

## Chạy trên máy

Yêu cầu Node.js 24.3 trở lên trong dòng 24, npm và Expo Go tương thích SDK 58 trên iPhone.

1. Chạy `npm ci` ở thư mục gốc.
2. Sao chép `.env.example` thành `.env` và điền URL dự án Supabase cùng publishable key.
3. Chạy `npm start`. Kết nối iPhone và máy tính cùng Wi-Fi, rồi quét mã QR để mở trong Expo Go.

Để chạy luồng tài khoản, bật đăng nhập bằng email và cấu hình email xác nhận trong Supabase. Để dùng tính năng phòng khám, áp dụng các migration trong `supabase/migrations/` theo thứ tự tên tệp trên dự án Supabase đã liên kết. Khóa quản trị Supabase thuộc về môi trường máy chủ.

## Camera và ngoại tuyến

Camera trực tuyến dùng địa chỉ trong `EXPO_PUBLIC_EYE_CAMERA_URL`. Khi còn mạng, tải gói ngoại tuyến v11 từ màn camera trước khi ngắt Wi-Fi. Ứng dụng kiểm tra kích thước và SHA-256 của gói theo manifest trong mã nguồn.

Expo Go hỗ trợ chạy thử các bài camera. Bản iOS cài riêng với profile EAS `preview` bật SQLCipher và nhúng gói camera ngoại tuyến trong lúc build.

## Kiểm tra mã nguồn

```sh
npm run lint
npm run typecheck
npm test
```

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `src/app/` | Màn hình và điều hướng Expo Router |
| `src/features/` | Luồng nghiệp vụ và giao diện theo tính năng |
| `src/services/` | SQLite, Supabase và xuất báo cáo |
| `web/eye-camera/` | Hiệu chỉnh, xử lý tín hiệu và giao diện đo mắt |
| `supabase/migrations/` | Lược đồ và phân quyền Supabase |
| `tests/` | Kiểm thử tự động |

Giấy phép của kho mã nguồn nằm trong [LICENSE](LICENSE).
