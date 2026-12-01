# Retest lần 3

Bản mã nguồn Expo SDK 58. Camera trực tuyến v23 và gói ngoại tuyến v11. Tab Retest lần 3 là nơi ghi kết quả thực tế trên iPhone.

## Thay đổi theo FR

- **FR-13** Chặn bấm kết thúc liên tiếp. Khi lượt chưa lưu, chọn ở lại để lưu hoặc giữ bản nháp trước khi kết thúc.
- **FR-15** Camera v22 đối chiếu độ lệch với mẫu giữa và độ nhiễu trước khi nhận điểm lệch. Điểm thứ hai phải ở phía đối diện điểm thứ nhất.
- **FR-16** Thêm lối mở danh sách bài ngay từ hướng dẫn mục tiêu. Chưa có thông số chuẩn được duyệt để đối chiếu.
- **FR-18** Thêm thao tác quan sát dấu mắt và mở thẳng bài Horizontal Saccades từ hướng dẫn.
- **FR-20** Thiếu độ lệch thì giữ nguyên điểm. Hết thời gian được thử lại điểm đang thiếu. Chỉ hiệu chỉnh các trục bài sử dụng.
- **FR-22** Dùng cùng thẻ Chọn bài với các bài khác. Đưa nút camera lên trước, tách cách dùng thước và hai ô nhập.
- **FR-23** Màn kết quả Anti-Saccade giải thích hai chuyển động cần ghi để tính độ trễ sửa sai.
- **FR-24** Đưa Nhóm tham chiếu vào nhóm cài đặt dữ liệu. Mẫu A/B làm nổi lựa chọn đang dùng. Chờ khoảng chuẩn được duyệt.
- **FR-30** Có đường mở bài thật từ hướng dẫn theo dõi/phát chậm. Bật quay trước hiệu chỉnh để có video thử.
- **FR-31** Giữ minh chứng đọc hồ sơ offline đã đạt lần 2.
- **FR-32** Thêm bước tạo và đối chiếu cùng mã hồ sơ, cùng lượt sau khôi phục.
- **FR-33** Bổ sung bước đối chiếu Ảnh trước/sau. SQLCipher cần bản iOS cài riêng.
- **FR-36** Thêm kiểm tra lịch sử và Ảnh sau khi xóa. Kiểm tra cache kỹ thuật vẫn cần quyền đọc vùng riêng.
- **FR-38** Phân biệt lựa chọn A/B bằng màu nút. Phần nhóm thật cần bộ chuẩn được duyệt.
- **FR-42** Bổ sung thứ tự kiểm tra mất mạng. Tải gói ngoại tuyến v11 trước khi ngắt Wi-Fi.

## Giao diện camera v23

- Sáu bài giữ vùng mục tiêu ở đầu màn hình, với điều khiển và phản hồi bên dưới. Hình xem trước mặc định ẩn trong lúc hiệu chỉnh và đo. Có thể bật hình trước khi bắt đầu để quan sát dấu bám mắt.
- NPC đặt chấm giữa khung và ẩn hình khuôn mặt sau khi chốt mốc 30 cm.

## Chạy và kiểm tra

1. Cài phụ thuộc bằng `npm ci`. Sao chép `.env.example` sang `.env` rồi điền cấu hình dự án.
2. Chạy `npm run lint`, `npm run typecheck` và `npm test`.
3. Chạy `npm start` rồi mở bằng Expo Go. Tải gói ngoại tuyến v11 khi còn mạng trước khi test FR-42.

Độ thoải mái, độ bám mắt và luồng ngoại tuyến cần xác nhận trên iPhone. Phần đối chiếu chuẩn của FR-16, FR-24 và FR-38 cần thông số được duyệt. SQLCipher cần bản iOS cài riêng.
