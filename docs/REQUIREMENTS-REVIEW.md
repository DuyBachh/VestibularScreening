# Đối chiếu đề cuối kỳ · 29/11/2026

Đã đọc cả phần FR-01–FR-42 và Clinical Protocol & Software Specification trong `đề thi cuối kì (1).docx`. Nội dung văn bản trích xuất khớp với bản (2). Đề gốc mô tả một sản phẩm iOS có đo chuyển động mắt; bản React Native hiện tại là nguyên mẫu học tập. Bảng này phân biệt luồng quản lý đã có với các yêu cầu đo lường còn thiếu. Không có thang điểm của giảng viên trong tài liệu, nên không thể tính hoặc bảo đảm điểm.

## Phạm vi triển khai

Ngày 01/12/2026, người dùng xác nhận Face ID/Touch ID nằm ngoài phạm vi đồ án. Đăng nhập và đăng xuất bằng email vẫn thuộc FR-02.

Theo xác nhận của người dùng sau khi hỏi lại giáo viên ngày 30/11/2026, đồ án không yêu cầu Apple Vision, ghi hình 240 fps hay đồng bộ timestamp của video 240 fps với thời điểm mục tiêu xuất hiện. FR-17 và FR-18 bên dưới ghi lại yêu cầu trong Word để đối chiếu. Phần theo dõi mắt thực hiện bằng MediaPipe trên Expo Go, còn các độ trễ hiển thị trong ứng dụng là ước tính theo thời gian xử lý khung.

Quy trình [kiểm chứng tín hiệu trên Windows](PHASE-0.md) đã xử lý clip iPhone 15 ở 60 fps. Có điểm mống mắt ở cả hai mắt trong 1.657/1.657 khung, và 6/6 lần đổi hướng phù hợp ở cả hai mắt sau khi đối chiếu âm mốc. Kết quả được trình bày trong PDF đính kèm bản nộp. Hiệu chỉnh chưa đạt kiểm tra độ ổn định, nên chưa báo cáo góc theo độ hoặc độ trễ.

- Phase 1 ưu tiên hai bài Smooth Pursuit và Horizontal Saccades, từ hướng dẫn và ghi mắt đến tính chỉ số, báo cáo và lưu trữ mã hóa. Đề yêu cầu kiểm tra chất lượng tín hiệu ở Phase 0 trước khi xác nhận khả năng đo.
- Full battery, so sánh theo thời gian và phát chậm video có lớp phủ nằm ở Phase 2. FR-22 ghi NPC là Must Have trong bảng, còn lộ trình xếp vào Phase 2 và phần protocol tiếng Anh ghi Future. Bảng dưới giữ đủ yêu cầu và ghi nhận khác biệt này.
- Màn Mô phỏng theo dõi mắt phục vụ FR-40 với hai bài mẫu, hiệu chỉnh năm điểm, phát lại, chỉ báo chất lượng và báo cáo mẫu. Các lượt demo chỉ giữ trong bộ nhớ màn hình. Đã gỡ nhập CSV thủ công khỏi app vì đề chỉ mô tả Research mode ở nhóm tương lai.
- Gaze-Evoked có năm vị trí giữa, trái, phải, trên và dưới. Lượt 60 giây giữ mỗi vị trí 12 giây.

## Đối chiếu 42 yêu cầu

Các mục **Có luồng** được tính là **pass phần code** cho tiến độ đồ án. Các bước kiểm thử còn lại trên iPhone được gom vào đợt nghiệm thu cuối. Các mục **Một phần** ghi nhận phần đã code và nêu rõ chức năng còn thiếu. Trạng thái tiến độ không xác nhận độ chính xác lâm sàng.

### Kiểm kê mục bắt buộc

Đề Word gốc có **28 Must Have**. Theo phạm vi đồ án đã xác nhận lại, FR-17 nằm ngoài phạm vi và phần bắt buộc dùng Apple Vision của FR-18 được thay bằng theo dõi mắt trên Expo Go.

| FR | Ưu tiên trong đề | Trạng thái | Bằng chứng hoặc phần còn thiếu |
| --- | --- | --- | --- |
| 01 | Must Have | Có luồng | Đăng ký email/mật khẩu và xác nhận OTP Supabase. |
| 02 | Must Have | Có luồng | Đã có đăng nhập và đăng xuất bằng email. Face ID/Touch ID nằm ngoài phạm vi đã xác nhận. |
| 03 | Must Have | Có luồng | Có liên kết đặt lại bằng token hash và mã dự phòng. Supabase xác nhận trạng thái tồn tại của email. Người dùng đã xác nhận luồng đặt lại mật khẩu đạt trên iPhone. |
| 04 | Should Have | Có luồng | Tên, chuyên khoa, cơ sở, logo và dùng trên PDF. Logo chỉ cục bộ. |
| 05 | Should Have | Có luồng | Đã áp migration lên dự án Supabase, bật RLS trên ba bảng và cấp Admin đầu tiên theo xác nhận của người dùng. Quyền Clinician và giới hạn theo phòng khám đã qua kiểm thử PostgreSQL cục bộ. Cần nghiệm thu giao diện với hai tài khoản. |
| 06 | Must Have | Có luồng | Timeout 15 phút; chưa coi là kiểm chứng bảo mật độc lập. |
| 07 | Must Have | Có luồng | Hồ sơ, lịch ngày sinh, Nam/Nữ, mã và ghi chú. |
| 08 | Must Have | Có luồng | Tìm tên/mã khi nhập, hỗ trợ bỏ dấu. |
| 09 | Must Have | Có luồng | Lịch sử theo bệnh nhân, mới nhất trước. |
| 10 | Must Have | Có luồng | Sửa hồ sơ, validation và lọc owner. |
| 11 | Should Have | Một phần | Khôi phục trước mốc 30 ngày. Bản iOS cài riêng đăng ký dọn nền khi hệ điều hành cấp lượt chạy và có quyền mở cơ sở dữ liệu. iOS không bảo đảm lịch chạy hoặc chạy sau khi người dùng vuốt tắt app. Trên điện thoại, app dọn hồ sơ quá hạn của các tài khoản lưu trên máy khi mở hoặc quay lại app, kể cả trước đăng nhập, và kiểm tra mỗi phút khi đang mở. Tạo, xem và khôi phục bản sao bỏ qua hồ sơ được ghi là quá hạn cùng dữ liệu đi kèm. |
| 12 | Should Have | Có luồng | Không gắn hồ sơ và Demo riêng trong bộ nhớ. |
| 13 | Must Have | Có luồng | Sáu bài riêng/chuỗi, nghỉ chủ động và lưu từng phiên; từ 25/11 có tổng hợp chuỗi bền theo mã riêng, mở lại lịch sử và PDF chung. Không tự tiếp tục bài/chuỗi sau đóng app. NPC vẫn tương lai theo phần tiếng Anh. |
| 14 | Must Have | Có luồng | Hướng dẫn và mẫu trực quan cho sáu bài. |
| 15 | Must Have | Có luồng | Sáu bài camera có hiệu chỉnh theo độ tùy chọn. Anti-Saccade hiển thị trạng thái và sai số điểm đối chứng ngang, còn Gaze-Evoked có đối chứng riêng cho hai trục. Kết quả theo ảnh vẫn dùng được nếu bỏ qua hoặc điểm đối chứng chưa đạt. Cần kiểm tra bước mới trên iPhone. |
| 16 | Must Have | Một phần | Có thứ tự, thời lượng, cách di chuyển và đảo chiều theo đề. Khi nhập kích thước màn đo và khoảng cách, app lưu thông số góc mục tiêu tương ứng: độ lệch từ tâm, tốc độ trung bình của chấm Pursuit hoặc tốc độ dải OKN tại tâm. Các thông số mô tả lượt chạy; còn thiếu giá trị chuẩn lâm sàng được duyệt để đối chiếu. |
| 17 | Must Have trong Word gốc | Ngoài phạm vi đồ án | Ghi 240 fps và đồng bộ video 240 fps với mục tiêu được miễn theo xác nhận của giáo viên. |
| 18 | Must Have | Có luồng | Đã xác nhận camera trước, điểm mống mắt trực tiếp và tắt camera khi rời màn trên iPhone 15 qua Expo Go với MediaPipe. Apple Vision được miễn theo xác nhận của giáo viên. |
| 19 | Must Have | Có luồng | Pause/resume/hủy và điều phối dừng/xóa đoạn video. |
| 20 | Must Have | Có luồng | Bài camera riêng và trong chuỗi cho đo lại. Gợi ý đo lại khi có dưới 70% mẫu hợp lệ hoặc chưa đủ ba lượt đổi mục tiêu hợp lệ ở bài saccade. Chuỗi giữ nguyên số bài khi đo lại trước khi lưu. Ngưỡng phục vụ kiểm tra chất lượng dữ liệu, cần nghiệm thu trên iPhone. |
| 21 | Must Have | Có luồng | Chỉ báo xanh/vàng/đỏ dựa trên độ phủ, độ tối và chuyển động mặt nhiều khung. Khi thiết bị cấp quyền cảm biến, cảnh báo riêng lúc điện thoại rung hoặc xoay và loại mẫu trong lúc máy chưa ổn định. Trường hợp thiếu cảm biến dùng cảnh báo ảnh. Chưa đo lux hoặc xác định nguyên nhân cho mọi dạng chuyển động. |
| 22 | Must Have | Một phần | Có camera trước hỗ trợ gợi ý hai mốc mất hội tụ và hồi phục bằng tín hiệu hai mắt. Người thực hiện xác nhận mốc, đọc số cm bằng thước rồi lưu vào Lịch sử hoặc PDF. Mã trang camera v20 ước tính cm sau một lần hiệu chỉnh ở 30 cm và tự chốt hai mốc khi tín hiệu hội tụ duy trì đủ lâu và khoảng cách ổn định theo đúng chiều. Có nút xác nhận thủ công. Hai số được tự điền và ghi rõ nguồn trên PDF khi lưu. Cần xuất bản trang camera và đối chiếu số ước tính với thước trên thiết bị. Đề tiếng Anh ghi Future. |
| 23 | Must Have | Một phần | Expo Go lưu kết quả riêng từng bài. Smooth Pursuit ước tính số lần giật mắt bù khi đủ khung liên tiếp ở hai chiều. Gaze-Evoked ước tính pha chậm, tần số và hướng pha nhanh, kèm SPV theo độ/giây nếu trục tương ứng qua đối chứng và đủ mẫu. OKN ước tính gain, tốc độ quy chiếu màn hình, bất đối xứng và vận tốc pha chậm theo độ/giây khi qua đối chứng ngang và có ít nhất ba chu kỳ hợp lệ theo mỗi chiều. NPC có luồng ước tính sau hiệu chỉnh. Kiểm chứng độ chính xác của các phép đo vẫn còn thiếu. |
| 24 | Must Have | Một phần | Có đối chiếu theo nhóm, bài, chỉ số và đơn vị. Chưa cấu hình bộ ngưỡng đã xác minh cho quy trình đo của app. |
| 25 | Must Have | Một phần | Kết thúc lượt camera mở kết quả có chất lượng mẫu, số chỉ số chính đo được, gợi ý đo lại và đồ thị. Lịch sử hiển thị lại tóm tắt. Khi có nhóm tham chiếu phù hợp, màn kết quả và PDF ghi khoảng đối chiếu, kết quả và nguồn. Còn thiếu dữ liệu tham chiếu lâm sàng đã xác minh. |
| 26 | Must Have | Có luồng | PDF từng phiên và PDF chuỗi bài gồm hồ sơ, ngày giờ, số chỉ số chính đo được, số liệu và đồ thị chuẩn hóa của các lượt đã lưu nếu có. Luồng chuỗi dùng camera cần nghiệm thu trên iPhone. |
| 27 | Should Have | Có luồng | So sánh chỉ số đã lưu của hai phiên cùng hồ sơ và cùng bài. Biểu đồ tối đa tám lượt gần nhất có chỉ số được chọn. Các lượt cũ không có số liệu mắt vẫn xem được thời lượng và ghi chú. Cần nghiệm thu giao diện trên iPhone. |
| 28 | Should Have | Có luồng | Ghi chú trước lưu ở lượt luyện tập và lượt đo camera, cho cả bài riêng lẫn chuỗi. Sửa ghi chú sau lưu trong Lịch sử. |
| 29 | Should Have | Có luồng | Share sheet PDF, đích do người dùng chọn. |
| 30 | Should Have | Có luồng | Người dùng có thể chọn quay không tiếng trong lượt đo trực tiếp, phát video tạm ở 0,25× với vòng mống mắt theo thời gian và tua khi thiết bị cung cấp thời lượng. Rời lượt phát lại hoặc bấm xem kết quả sẽ giải phóng video. Còn cần nghiệm thu trên iPhone. |
| 31 | Must Have | Một phần | SQLite cục bộ/offline. Bản dựng riêng đã cấu hình SQLCipher và mở cơ sở dữ liệu bằng khóa; Expo Go tiếp tục dùng SQLite thường. |
| 32 | Should Have | Có luồng | Đã thử ghi và đọc lại bản sao mẫu trên Supabase thật trong giao dịch hoàn tác. Sao lưu mặc định tắt và chạy theo yêu cầu. Người dùng có thể khôi phục bản của mình khi thiết bị chưa có dữ liệu hoặc xóa bản trên máy chủ. Khôi phục SQLite đã qua kiểm thử cục bộ, còn chờ nghiệm thu trên iPhone. |
| 33 | Must Have | Một phần | Đã thêm mở cơ sở dữ liệu SQLCipher với khóa ngẫu nhiên 256 bit lưu trong SecureStore; mỗi kết nối ghi đều mở lại bằng khóa. Cần kiểm tra tệp, phiên và khôi phục trên bản dựng iOS riêng. Expo Go không hỗ trợ SQLCipher. |
| 34 | Should Have | Có luồng | Tùy chọn xóa dữ liệu local theo owner và đăng xuất, có xác nhận. |
| 35 | Should Have | Có luồng | SQLite chặn sửa/xóa riêng từng sự kiện, trừ quy trình xóa dữ liệu tài khoản. Sau đăng nhập, khi quay lại app hoặc khi mở nhật ký, app so sánh các bản ghi đã kiểm tra với mốc SHA-256 giữ riêng trong SecureStore và cảnh báo khi chúng bị đổi hoặc mất. Mốc đầu tiên lấy từ dữ liệu hiện có. |
| 36 | Must Have | Có luồng | Đo trực tiếp và nhập video đều lưu được chỉ số và đường theo dõi thay vì lưu video tạm. Nhập video tính độ phủ và tốc độ trung vị ngang/dọc theo tỷ lệ ảnh, chưa có mốc mục tiêu để tính độ trễ hoặc gain. App phát hành tệp tạm sau phân tích và dọn video cache khi mở lại. |
| 37 | Must Have | Có luồng | Việt/Anh, ghi nhớ lựa chọn, gồm màn phân tích và PDF mới. |
| 38 | Should Have | Một phần | Cài đặt có màn chọn nhóm tham chiếu và ghi nhớ riêng theo tài khoản. Danh sách lấy từ cấu hình được duyệt. |
| 39 | Must Have | Có luồng | Tài khoản lần đầu vào Trang chủ mở màn chuẩn bị gồm tư thế cầm máy, khoảng cách nhìn và ánh sáng bằng tiếng Việt/Anh. Mở lại từ từng bài qua nút Chuẩn bị trước khi đo hoặc xem hướng dẫn đầy đủ trong Cài đặt. Cần nghiệm thu luồng lần đầu trên iPhone. |
| 40 | Should Have | Có luồng | Demo không ghi SQLite; dữ liệu mẫu phân tích mới cũng chỉ trong bộ nhớ. |
| 41 | Nice to Have | Một phần | Soạn, xem lại và chia sẻ từ app. App ghi rõ khi chưa cấu hình địa chỉ hỗ trợ. Đặt hộp thư công khai trong `EXPO_PUBLIC_SUPPORT_EMAIL` rồi khởi động lại Metro để mở bản nháp có sẵn người nhận. Cần thử gửi từ iPhone và kiểm tra email đến hộp thư. |
| 42 | Must Have | Một phần | Người dùng xác nhận chạy bài, lưu và mở báo cáo ngoại tuyến trong phiên hợp lệ trên iPhone. Có gói camera iOS chứa trang đo, MediaPipe và mô hình tải trước, kiểm tra SHA-256 rồi lưu trên máy. Cần nghiệm thu quyền camera, kết quả và khởi động nguội trên iPhone. |

## Kiểm thử phạm vi demo trên iPhone

1. Mở **Cài đặt → Mô phỏng theo dõi mắt** hoặc mở từ **Hướng dẫn sử dụng**. Chọn bài và ghi năm điểm hiệu chỉnh.
2. Smooth Pursuit với tín hiệu ổn định cho gain **0,80**. Horizontal Saccades với tín hiệu ổn định cho hai đáp ứng, độ trễ **200 ms** và vận tốc đỉnh trung bình **187,5°/s**.
3. Chọn mất tín hiệu kéo dài, tua đến **3.500 ms** và kiểm tra chỉ báo **0%**. Sau khi phân tích, biểu đồ có khoảng trống và nút **Chạy lại** đưa về điểm đầu tiên.
4. Xuất PDF và kiểm tra nhãn **Dữ liệu mô phỏng · Demo**. Thoát khỏi màn rồi mở lại để xác nhận lượt cũ không xuất hiện trong demo hoặc lịch sử bệnh nhân.

## Kiểm thử FR-42 trên iPhone

Bản dựng EAS `preview` dùng phân phối nội bộ cho iPhone thật, nhúng bundle JavaScript và bật SQLCipher. Chạy `npx eas-cli@latest build --platform ios --profile preview` khi đã cấu hình dự án EAS, thông tin ký Apple và thiết bị. Trong môi trường EAS **preview**, đặt `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` và `EXPO_PUBLIC_EYE_CAMERA_URL`. Nếu cần email phản hồi hoặc nhóm tham chiếu, cấu hình thêm biến tương ứng trong `.env.example`. Tệp `.env` cục bộ bị Git bỏ qua.

Người dùng xác nhận luồng chạy bài, lưu, mở lịch sử và báo cáo ngoại tuyến trên iPhone đã đạt. Khởi động nguội trên bản dựng iOS vẫn là một kiểm thử riêng.

1. Khi còn mạng, đăng nhập, tạo một hồ sơ mẫu và kiểm tra lịch sử. Với Expo Go, tải app từ Metro trước khi thử ngắt mạng. Dùng bản dựng iOS có sẵn bundle để kiểm tra khởi động nguội trong chế độ máy bay.
2. Trong khi phiên đăng nhập vẫn hợp lệ, bật chế độ máy bay và tắt Wi-Fi. Mở hồ sơ mẫu, chạy một bài, lưu ghi chú rồi mở lại phiên trong Lịch sử. Kiểm tra PDF bằng **Xem / in báo cáo** hoặc **Lưu vào Tệp**.
3. Với bản dựng có sẵn bundle, đóng hẳn rồi mở lại ngay. Kiểm tra dữ liệu vẫn mở được khi phiên lưu trên máy còn hiệu lực. Phiên hết hạn hoặc đã bị khóa cần kết nối lại để đăng nhập.
4. Với EAS Preview trên iOS, gói camera được tải, xác minh bằng SHA-256 và đưa vào bản cài trong quá trình dựng. Bật chế độ máy bay và tắt Wi-Fi trước lần mở màn camera đầu tiên, rồi chọn **Mở đo mắt ngoại tuyến**. Với Expo Go, chọn **Tải gói đo mắt ngoại tuyến** khi còn mạng, sau đó mới ngắt mạng. Cho phép camera, hiệu chỉnh và chạy hết một bài. Lưu rồi kiểm tra lịch sử và PDF trong cùng phiên. Ghi riêng kết quả này với kết quả khởi động nguội.

## Thuật toán và dữ liệu minh chứng

Bộ mô phỏng và ca kiểm thử nội bộ dùng định dạng `time_ms,eye_deg,target_deg,valid`. Timestamp tăng nghiêm ngặt và `valid=0` biểu thị mẫu mất.

Các điều kiện kỹ thuật do đồ án chọn: median rate ≥20 Hz, valid ≥80%, gap lớn nhất ≤250 ms, không tính sai phân qua khoảng trên 100 ms. Không áp các điều kiện này như normative data hoặc tracking score.

- Vận tốc: `(góc_i − góc_(i−1)) / Δt` bằng độ/giây. Không lọc bandpass hoặc khôi phục chớp mắt.
- RMS: căn trung bình bình phương `eye − target` trên mẫu hợp lệ; bao gồm sai số trễ và lệch gốc, không phải chẩn đoán.
- Gain vận tốc: `Σ(v_eye × v_target × Δt) / Σ(v_target² × Δt)`. Đây là hồi quy qua gốc do đồ án chọn để xử lý hai hướng. Loại target dưới 0,5/trên 40°/s và eye trên 50°/s cùng khoảng lân cận; yêu cầu ≥500 ms dùng được. Không đồng nhất phép ước tính này với một pipeline pursuit lâm sàng đã validation.
- Saccade: target step ≥2°, nền ≥50 ms dưới 10°/s; onset là đầu khoảng đầu tiên trong hai khoảng liên tiếp ≥30°/s cùng hướng; offset khi tốc độ dưới 15°/s, trong tối đa 1 giây hoặc trước mục tiêu kế tiếp. Thiếu mẫu trước khi xác định offset làm loại trial. Latency = onset − target onset. Peak là đỉnh sai phân trong chuyển động đầu tiên; gain biên độ = dịch chuyển mắt/chuyển mục tiêu. Không tách corrective saccades hoặc chấm Anti-Saccade.

Mẫu Pursuit được tạo với `eye = 0,8 × target`, chạy hai chiều. Mẫu Saccades có hai bước +10°/−20°, delay 200 ms, thời gian chuyển 80 ms; đỉnh sai phân 125/250°/s. Có file CSV tương ứng trong `docs/samples`; dữ liệu hoàn toàn tổng hợp, không có thông tin người bệnh.

Tài liệu nền cho định nghĩa và phương pháp, không phải chứng nhận thuật toán đồ án:

- [Heinen và cộng sự, A foveal target increases catch-up saccade frequency during smooth pursuit](https://pmc.ncbi.nlm.nih.gov/articles/PMC4808105/): nghiên cứu tính gain từ vận tốc mắt và mục tiêu, dùng phát hiện saccade ngoại tuyến. Cách lấy cửa sổ trong đồ án khác nghiên cứu.
- [Saccade Latency Indexes Exogenous and Endogenous Object-Based Attention](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014680/): latency từ onset mục tiêu tới onset saccade; phát hiện dựa trên nhiều ngưỡng. Đồ án chỉ thực hiện mô hình vận tốc giản lược, không sao chép đầy đủ thiết bị/thuật toán nghiên cứu.

## Phần cần môi trường hoặc bằng chứng bổ sung

**Mã hóa cơ sở dữ liệu:** Bản dựng riêng bật `useSQLCipher` và dùng tệp cơ sở dữ liệu riêng. Expo Go và bản dựng riêng có vùng lưu trữ tách biệt. Muốn chuyển dữ liệu mẫu có sẵn từ Expo Go sang bản dựng riêng, đăng nhập cùng tài khoản rồi sao lưu và khôi phục qua luồng có sẵn. Khóa mất hoặc bản dựng thiếu SQLCipher sẽ chặn mở cơ sở dữ liệu. Face ID/Touch ID, mốc 240 fps, đồng bộ của bản ghi 240 fps và Apple Vision nằm ngoài phạm vi đồ án đã xác nhận.

**Đầu vào lâm sàng:** protocol, tham số, normative dataset, population và nghiên cứu đối chiếu VNG/VOG. Không suy ra độ chính xác 9–15%, lỗi SPV dưới 2°/s, điều kiện ≥300 lux hay độ trễ dưới 33 ms từ bộ dữ liệu tổng hợp.

`EXPO_PUBLIC_EYE_REFERENCE_GROUPS` nhận mảng JSON. Mỗi nhóm có `id`, `name`, `source` và `ranges`. Mỗi khoảng có `test`, `metric`, `unit`, `min`, `max`. Dùng chuỗi rỗng cho đại lượng không có đơn vị. Chỉ cấu hình khoảng đã được xác minh cho đúng quy trình và đơn vị trong app. Kết quả thiếu tín hiệu để kết luận chất lượng không được tô theo khoảng tham chiếu.

**Backend:** phân quyền phòng khám cần server/RLS thực thi, cloud backup cần consent/cấu hình và thử khôi phục. Không dùng user_metadata tự gán role như cơ chế phân quyền. Không coi thêm một công tắc Sync là hoàn thành.

**Độ bền và nền tảng:** đã bổ sung [checkpoint/ghi chú và khôi phục bản nháp](DRAFT-RECOVERY.md). Chỉ khôi phục dữ liệu đã ghi, không tiếp tục stimulus/camera hoặc toàn bộ chuỗi sau crash. Chưa kiểm chứng iOS 16/iPhone 12 theo yêu cầu gốc, chưa chứng nhận mã hóa/tuân thủ. Nên trình bày trung thực phần làm được, kết quả kiểm thử và kế hoạch kỹ thuật, thay vì đưa số liệu mẫu thành kết quả đo thật.
