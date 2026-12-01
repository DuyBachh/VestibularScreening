# Cấu hình Supabase cho Giai đoạn 2

Ứng dụng đã có mã tích hợp Supabase Auth thật, nhưng chưa thể kiểm thử đăng ký/email/login/reset vì bạn chưa tạo project. Không có tài khoản demo hoặc mật khẩu hardcode. Không cần tạo bảng bệnh nhân hoặc chạy SQL ở giai đoạn này.

## 1 Tạo project

1. Vào [Supabase Dashboard](https://supabase.com/dashboard), tạo tài khoản và đăng nhập bằng trình duyệt của bạn.
2. Chọn New project, tạo/chọn organization, đặt tên `VestibularScreening` và chọn khu vực phù hợp. Tạo database password mạnh và lưu riêng; mật khẩu này không dùng trong ứng dụng.
3. Chờ project sẵn sàng. Trong Connect hoặc Settings/API, lấy **Project URL** và **Publishable key**. Legacy `anon` key cũng được hỗ trợ. Không lấy `service_role`, `sb_secret_*`, database password hoặc JWT signing secret.
4. Trong Authentication → Sign In / Providers → Email, bật email/password signup và **Confirm email**. Tên menu có thể thay đổi theo giao diện Dashboard.
5. Cấu hình password policy tối thiểu 8 ký tự. App kiểm tra độ dài/khớp mật khẩu, Supabase quyết định chính sách đầy đủ.

## 2 Điền môi trường local

Chạy trong PowerShell:

```powershell
Set-Location 'D:\Code\React Native\VestibularScreening'
Copy-Item -LiteralPath '.env.example' -Destination '.env'
```

Chỉ chạy lệnh copy khi chưa có `.env`; không ghi đè cấu hình đã điền. Mở `.env` trong VS Code rồi thay hai giá trị mẫu:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
```

Nếu dùng legacy anon JWT, đặt JWT đó vào cùng biến `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. App từ chối key nhận diện là service role hoặc secret. Biến `EXPO_PUBLIC_*` được đóng vào bundle nên luôn được coi là công khai. `.env` đã được ignore; không commit hoặc dán khóa bí mật vào chat.

Sau khi lưu, nhấn Ctrl+C ở server cũ và chạy:

```powershell
npx expo start --clear
```

Quét QR mới bằng Expo Go SDK 58. Khi cấu hình hợp lệ, cảnh báo chưa kết nối biến mất và các nút đăng nhập/đăng ký được bật. Đây chỉ là xác nhận định dạng cấu hình; login thật mới kiểm tra được URL/key có đúng hay không.

## 3 Cấu hình email xác thực

Đăng ký dùng mã một lần. Email khôi phục chứa liên kết mở app và mã dự phòng dùng trên Expo Go.

Trong Authentication → Email Templates, sửa hai mẫu sau và lưu. Giữ phần biến `{{ .Token }}` đúng như dưới đây.

**Confirm sign up**

```html
<h2>Xác nhận tài khoản VestibularScreening</h2>
<p>Mã xác nhận của bạn: <strong>{{ .Token }}</strong></p>
<p>Mở ứng dụng, chọn Đăng ký → Tôi đã có mã xác nhận và nhập mã.</p>
<p>Không chia sẻ mã này với người khác.</p>
```

**Reset password**

```html
<h2>Khôi phục mật khẩu VestibularScreening</h2>
<p><a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}">Mở ứng dụng để đặt mật khẩu mới</a></p>
<p>Nếu liên kết không mở được app, dùng mã <strong>{{ .Token }}</strong>.</p>
<p>Mở ứng dụng → Quên mật khẩu, nhập email và mã này để đặt mật khẩu mới.</p>
<p>Nếu không yêu cầu khôi phục, hãy bỏ qua email này. Không chia sẻ mã.</p>
```

Supabase có thể cấu hình độ dài/thời hạn OTP; giao diện chấp nhận 6–10 chữ số. Không bấm link xác nhận rồi dùng lại mã: token chỉ dùng một lần. Nút gửi lại có giới hạn chờ 60 giây ở app, dịch vụ còn có rate limit riêng.

Mặc định Supabase SMTP phục vụ kiểm thử bị giới hạn người nhận và tần suất. Nếu gặp lỗi email không được cho phép, dùng địa chỉ được phép theo cấu hình tổ chức hoặc cấu hình custom SMTP trong Authentication. Không tắt email confirmation để né lỗi gửi thư. Chưa xác minh khả năng nhận email cho project của bạn.

## 4 Luồng hoạt động

- Đăng ký: email/mật khẩu/họ tên → Supabase signUp → nhập mã email → verifyOtp loại email → phiên đã xác nhận.
- Đăng nhập: signInWithPassword → lưu phiên bằng Expo SecureStore trên iOS/Android → main tabs. Mật khẩu không được app lưu xuống thiết bị.
- Khôi phục: resetPasswordForEmail → email chứa liên kết và mã dự phòng → xác nhận liên kết hoặc nhập mã → verifyOtp loại recovery → màn hình mật khẩu mới → updateUser → khóa/xóa phiên local và yêu cầu đăng nhập lại.
- Hồ sơ: lưu tên/chuyên khoa/cơ sở trong Supabase user metadata. Chưa có logo phòng khám, phân quyền Admin hoặc bảng profile riêng. Metadata này không dùng làm bằng chứng phân quyền.
- Đăng xuất: khóa UI ngay, yêu cầu signOut scope local và xóa phiên local. Nếu mạng/storage lỗi, UI báo trạng thái khóa; không tuyên bố thu hồi server thành công.
- Không hoạt động 15 phút: khóa/đăng xuất và kiểm tra lại khi foreground hoặc mở app. Cần kiểm thử thời gian thực trên iPhone; không tự nhận FR-06 đã nghiệm thu.

SecureStore giữ phiên theo từng project, chia giá trị lớn thành các phần nhỏ để tránh giới hạn kích thước của Keychain. Không bật Face ID trong Expo Go. Web chỉ giữ phiên trong bộ nhớ, không tương đương lưu bền mobile. SecureStore không mã hóa SQLite hoặc dữ liệu bệnh nhân trong các giai đoạn sau.

## 5 Link reset và deep linking

Trong **Authentication → URL Configuration → Redirect URLs**, cho phép đường dẫn đặt lại mật khẩu của bản đang thử:

- **Bản dựng iOS:** thêm `vestibularscreening://reset-password`.
- **Expo Go:** lấy URL `exp://...` từ Metro rồi thêm `/--/reset-password` vào cuối. Dùng đúng IP/cổng của phiên Metro đang chạy. iPhone phải truy cập được Metro, và ứng dụng email phải cho phép mở URL `exp://`. Nếu không mở được, nhập mã dự phòng.

Sau khi yêu cầu email từ app, mở thư mới và chọn **Mở ứng dụng để đặt mật khẩu mới → Xác nhận liên kết**. Supabase xác minh token một lần khi bấm xác nhận trong app. Sau khi lưu mật khẩu mới, đăng nhập lại. Kiểm tra link cũ hoặc đã dùng báo lỗi và mật khẩu cũ không đăng nhập được. Nếu đang đăng nhập, đăng xuất trước khi xác nhận link.

Không đưa link chứa token lên log hoặc ảnh chụp gửi hỗ trợ. Kết quả email thật cần kiểm tra trên dự án Supabase đã cấu hình.

Nếu đóng app trong lúc mã hoặc liên kết đang được xác minh, mở lại mục **Quên mật khẩu** để yêu cầu mã mới. App chỉ khôi phục màn đặt mật khẩu khi máy chủ đã xác minh mã/liên kết, phiên trên máy thuộc cùng tài khoản và chưa quá 15 phút không hoạt động.

Để kiểm tra ngoại tuyến từ lúc khởi động, cần phân biệt tải bản ứng dụng với khôi phục phiên. Dùng một bản cài đã chứa ứng dụng để kiểm tra đóng hẳn rồi mở khi bật chế độ máy bay. Với Expo Go, nếu dự án chưa mở được khi Metro mất kết nối thì kết quả chỉ phản ánh việc tải ứng dụng. Sau khi app mở được, kiểm tra hồ sơ, lịch sử và PDF khi phiên còn hợp lệ, rồi thử mở lại sau khi phiên đã hết hạn.

## 6 Checklist nghiệm thu trên iPhone

| Trường hợp | Mong đợi | Hiện tại |
| --- | --- | --- |
| Không có env | Không crash, nút tài khoản bị khóa; Xem giao diện chỉ mở các màn hình giới thiệu | Cần kiểm thử iPhone bản mới |
| Email sai, mật khẩu ngắn/không khớp | Báo lỗi tiếng Việt, không gửi yêu cầu sai | Đã có validation và unit test |
| Đăng ký email mới | Nhận mã, chưa vào tài khoản trước xác nhận | Chờ project/email thật |
| Mã sai/hết hạn, resend | Báo lỗi; không tạo phiên giả | Chờ dịch vụ thật |
| Login sai/đúng | Báo lỗi hoặc vào tabs; hồ sơ hiện email thật | Chờ dịch vụ thật |
| Đóng/mở app trước timeout | Khôi phục đúng tài khoản | Chờ iPhone + SecureStore |
| Bỏ app hơn 15 phút | Về đăng nhập, không thấy hồ sơ | Chờ iPhone |
| Reset mật khẩu | Link hoặc mã recovery → đổi mật khẩu → đăng nhập lại bằng mật khẩu mới | Chờ project/email thật |
| Hủy reset, đóng/mở giữa reset | Không được truy cập main bằng phiên recovery | Chờ iPhone |
| Logout và mở lại | Không khôi phục phiên đã logout | Chờ iPhone |
| Tắt mạng | Báo lỗi và hết loading khi yêu cầu thất bại, không hiện thành công giả | Chờ iPhone |
| Dynamic Type/bàn phím | Đọc rõ, cuộn đến input và nút, ẩn/hiện mật khẩu hoạt động | Chờ iPhone |

## 7. FR-05 và FR-32

Chạy [migration phòng khám và sao lưu](../supabase/migrations/202612010001_clinic_backup.sql) một lần trong SQL Editor của đúng dự án Supabase. Migration tạo bảng phòng khám, thành viên và bản sao, cấp quyền qua RLS và các hàm RPC.

Tạo phòng khám và Admin đầu tiên bằng tài khoản ứng dụng đã xác nhận email. Thay địa chỉ mẫu bằng email đã xác nhận. Nếu email không khớp đúng một tài khoản hoặc đã có thành viên, toàn bộ thao tác sẽ dừng.

```sql
do $$
declare
  admin_id uuid;
  clinic_id uuid;
begin
  select id into strict admin_id from auth.users
    where lower(email) = lower('ADMIN@example.invalid') and email_confirmed_at is not null;
  insert into public.clinics (name) values ('Phòng khám đồ án') returning id into clinic_id;
  insert into public.clinic_members (user_id, clinic_id, role) values (admin_id, clinic_id, 'admin');
end $$;
```

1. Trên iPhone, đăng nhập Admin rồi vào **Cài đặt → Phòng khám và đám mây** để thêm email Clinician đã xác nhận. Tài khoản đăng ký mới chưa có quyền phòng khám.
2. Đăng nhập Clinician, tạo hồ sơ mẫu, bật sao lưu và chọn **Sao lưu ngay**. Kiểm tra Admin cùng phòng khám thấy bản sao. Clinician khác hoặc tài khoản ở phòng khám khác không được xem.
3. Trên thiết bị thử không có dữ liệu của Clinician đó, đăng nhập và chọn **Khôi phục**. Kiểm tra hồ sơ, ghi chú, lịch sử và PDF. Thiết bị đã có dữ liệu sẽ từ chối để tránh ghi đè.

Bản sao gồm dữ liệu đã lưu trên thiết bị và chuỗi đã kết thúc. Bản nháp, nhật ký, video và thông tin đăng nhập không được đưa lên. Sao lưu mặc định tắt và chạy theo yêu cầu của người dùng. Tắt sao lưu không xóa bản sao hiện có. Dữ liệu đám mây dành cho kiểm thử bằng hồ sơ giả lập.

## Nguồn tham khảo

- [Supabase Auth với React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native)
- [Email templates và Token](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Expo SecureStore SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/)
- [Giới hạn incoming links trong Expo Go](https://docs.expo.dev/linking/overview/)
