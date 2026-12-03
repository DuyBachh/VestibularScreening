# VestibularScreening

Ứng dụng Expo và React Native dùng để thực hành quy trình sàng lọc tiền đình. Ứng dụng hỗ trợ hồ sơ, sáu bài theo dõi mắt, đo hội tụ gần (NPC), lịch sử và báo cáo PDF. Camera trước dùng MediaPipe để ước tính chuyển động mắt. Kết quả phục vụ học tập.

## Chạy trên máy

Yêu cầu Node.js 24.3 trở lên trong dòng 24, npm và Expo Go tương thích SDK 58.

```sh
git clone https://github.com/DuyBachh/VestibularScreening.git
cd VestibularScreening
npm ci
npm start
```

Kết nối iPhone và máy tính cùng Wi-Fi, rồi quét mã QR bằng camera iPhone để mở trong Expo Go. Từ màn đăng nhập, chọn **Thử demo** để dùng hồ sơ mẫu và chạy bài không camera mà không cần cấu hình Supabase.

### Chạy với tài khoản thử

1. Sao chép `.env.example` thành `.env`. Điền **Project URL** và **publishable key** của dự án Supabase thử nghiệm, rồi khởi động lại Expo.
2. Bật đăng nhập qua email và cấu hình thư xác nhận và khôi phục. Luồng nhập mã trong app cần mẫu thư có mã OTP.
3. Trên dự án mới, bật hỗ trợ `pg_cron` cho lịch dọn thùng rác và áp dụng các tệp trong `supabase/migrations/` theo thứ tự tên. Để thử phân quyền, tạo một phòng khám và gán một tài khoản thử đã xác nhận email làm Admin trong `clinic_members`. Với cấu hình một phòng khám, tài khoản đăng ký sau đó được gán Clinician khi xác nhận email.
4. Dùng Clinician tạo hồ sơ giả lập, chọn hồ sơ khi chạy bài, lưu lượt và chọn **Cài đặt → Phòng khám và đám mây → Sao lưu ngay**. Dùng Admin mở hồ sơ đó và kiểm tra lịch sử. Tài khoản và dữ liệu thử được tạo trong môi trường của người chấm.

Giữ khóa quản trị và thông tin xác thực riêng ngoài ứng dụng. Chỉ nhập dữ liệu bệnh nhân giả lập.

## Camera và ngoại tuyến

Camera trực tuyến dùng trang HTTPS trong `EXPO_PUBLIC_EYE_CAMERA_URL`. Mã của trang nằm trong `web/eye-camera/`. Trên iPhone, tải gói ngoại tuyến v12 từ màn camera khi còn mạng, sau đó chọn **Mở đo mắt ngoại tuyến**. Máy chủ camera cần phục vụ gói có kích thước và SHA-256 khớp với manifest trong mã nguồn.

Bản iOS cài riêng với profile EAS `preview` bật SQLCipher và nhúng gói camera ngoại tuyến trong lúc build.

### Nhóm tham chiếu

Cấu hình mẫu để trống bộ ngưỡng. Khi thiếu bộ dữ liệu phù hợp hoặc lượt đo thiếu chỉ số hợp lệ, kết quả và PDF hiển thị **Chưa đủ dữ liệu tham chiếu**. Muốn kiểm thử đối chiếu theo ngưỡng, cấu hình bộ có nguồn và đơn vị phù hợp qua `EXPO_PUBLIC_EYE_REFERENCE_GROUPS`, rồi thực hiện lượt camera mới.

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
