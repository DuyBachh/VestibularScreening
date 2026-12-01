# Phase 0 · Kiểm chứng tín hiệu camera

Quay một clip ngắn bằng chế độ Slow Motion trên iPhone, với người tham gia tự nguyện và cùng một chuyển động mắt cho các điều kiện ánh sáng cần đối chiếu. Giữ bản gốc khi chuyển clip sang máy tính. Ghi lại mẫu iPhone, cài đặt fps, điều kiện ánh sáng và camera đã dùng.

## Windows với MediaPipe

Chuyển clip gốc từ iPhone sang Windows. Nếu quay thử clip mới, giữ máy ngang và kiểm tra hình đã đúng chiều. Lưu model Face Landmarker vào cùng thư mục với clip. [Model chính thức của Google](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)

Từ thư mục dự án, chạy PowerShell với Python 3.12:

```powershell
python -m venv "$env:LOCALAPPDATA\VestibularPhase0\venv"
$phase0Python = "$env:LOCALAPPDATA\VestibularPhase0\venv\Scripts\python.exe"
& $phase0Python -m pip install av mediapipe
& $phase0Python scripts/phase0-mediapipe.py "D:\Phase0\clip.mov" "D:\Phase0\face_landmarker.task" "D:\Phase0\trace.csv"
& $phase0Python scripts/phase0-plot.py "D:\Phase0\trace.csv" "D:\Phase0\trace.svg"
```

Thay đường dẫn mẫu bằng thư mục chứa clip và model. Với clip bị xoay trong dữ liệu giải mã, thêm `--rotate 90` hoặc `--rotate 270` để chỉnh về đúng chiều. Công cụ lấy tâm vòng điểm mống mắt theo từng khung, quy đổi về tọa độ chuẩn hóa gốc trái dưới và để trống mẫu khi không đủ landmark. Timestamp lấy từ video gốc. Dòng tóm tắt cho biết fps theo trung vị và khoảng trống lớn nhất. Đối chiếu điểm mống mắt với khung hình thật trước khi dùng để đánh giá vận tốc. [MediaPipe Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)

## macOS với Apple Vision

Trên macOS có Swift và command-line tools, chạy từ thư mục dự án:

```sh
swift scripts/phase0-video-trace.swift clip.mov > trace.csv
python3 scripts/phase0-plot.py trace.csv trace.svg
```

Dùng biểu đồ để đối chiếu bốn đường tọa độ mắt. Tọa độ chuẩn hóa theo ảnh đã xoay đúng hướng, gốc ở góc trái dưới. Ô trống là khung thiếu landmark. Dòng tóm tắt trên terminal ghi số khung, số khung có đủ hai landmark, fps khai báo của track, fps theo trung vị khoảng khung và khoảng trống lớn nhất. Chỉ dùng CSV khi lệnh Swift kết thúc thành công.

Đối chiếu fps thực từ timestamp với cài đặt 240 fps và kiểm tra khoảng trống cùng hình dạng đường đo trước khi quyết định dùng tín hiệu để tính vận tốc. Bản chia sẻ Slow Motion có thể đã thay đổi trục thời gian. Apple lưu ý landmark đồng tử có thể sai lúc chớp mắt. Kiểm chứng độ sạch tín hiệu cần xem lại clip và dữ liệu theo từng điều kiện ánh sáng. [Apple Vision](https://developer.apple.com/documentation/vision/vnfacelandmarks2d/leftpupil)

Giữ clip và biểu đồ thử trong thư mục cục bộ, ngoài kho mã nguồn. Quy trình này dùng video có sẵn. Đồng bộ stimulus, hiệu chỉnh sang độ và chạy theo thời gian thực thuộc phần triển khai iOS tiếp theo.

## Kiểm chứng trên clip iPhone 15

MediaPipe trên Windows trả về điểm mốc của cả hai mống mắt ở 1.217/1.217 khung. File thử có tốc độ 30 fps theo timestamp. Khoảng cách lớn nhất giữa hai khung là 33,33 ms. Kiểm tra trực quan 11 khung rải dọc clip cho thấy các dấu nằm trong vùng mống mắt. Chưa có nhãn tọa độ đối chứng hoặc timestamp của mục tiêu để đo sai số, xác nhận hướng nhìn hay tính độ trễ. Mốc 240 fps của FR-17 chưa được nghiệm thu.

## Bước xử lý cho Horizontal Saccades

### Thử camera trực tiếp trong Expo Go

Trong **Kiểm tra**, mở bài riêng hoặc chuỗi bài, bật **Theo dõi mắt bằng camera** rồi bấm **Bắt đầu bài kiểm tra**. Expo Go mở trang `web/eye-camera/` qua WebView. Trang xin quyền camera trước, chạy MediaPipe trên iPhone và vẽ hai dấu mống mắt. Camera tắt khi bấm **Dừng camera**, rời màn hoặc chuyển app xuống nền. Trang tải thư viện và mô hình qua mạng, còn khung hình được xử lý trên thiết bị.

Địa chỉ cố định là [trang camera trên GitHub Pages](https://duybachh.github.io/VestibularScreening/). Đặt địa chỉ này trong `EXPO_PUBLIC_EYE_CAMERA_URL` của `.env` và khởi động lại Metro. GitHub Pages phục vụ nhánh `codex/eye-camera-pages`, gồm đúng các tệp của `web/eye-camera/` ở gốc nhánh và `.nojekyll`. Khi cập nhật trang, đồng bộ các tệp đó lên nhánh triển khai rồi kiểm tra lại trên iPhone.

Để thử thay đổi cục bộ trước khi triển khai, có thể tạo URL thử tạm trên Windows:

1. Trong terminal thứ nhất chạy `node scripts/serve-eye-camera.mjs`. Máy chủ phục vụ các tệp của màn camera trên cổng 8765.
2. Trong terminal thứ hai chạy `cloudflared tunnel --url http://127.0.0.1:8765` nếu dùng Cloudflare Quick Tunnel. Có thể dùng `ssh -T -R 80:127.0.0.1:8765 nokey@localhost.run -- --output json` để lấy tên miền HTTPS trong trường `address`. Địa chỉ HTTPS tạm có thể đổi và phụ thuộc vào hai tiến trình. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) · [localhost.run](https://localhost.run/docs/cli)
3. Điền URL chính xác, gồm dấu `/` cuối nếu dùng trang gốc, vào `EXPO_PUBLIC_EYE_CAMERA_URL` trong `.env`. Khởi động lại Metro bằng `npx expo start --clear` và mở Expo Go.
4. Mở màn thử và bấm **Bật camera trước**. Kiểm tra thấy hình và hai vòng tròn bám vùng mắt. Bấm **Dừng camera**, rồi thử mở lại và thoát màn để xác nhận đèn báo camera tắt.

Cả sáu bài hiệu chỉnh năm điểm giữa, trái, phải, trên và dưới rồi tự chạy mục tiêu. Màn kết quả hiển thị số liệu theo từng bài, chất lượng mẫu và đồ thị vị trí mắt chuẩn hóa. Các lượt hoàn tất khi đã đăng nhập được lưu trong lịch sử và có thể xuất PDF từng phiên hoặc theo chuỗi.

### Thử với Expo Go và Windows

Mở `scripts/phase1-cues.html` bằng Edge hoặc Chrome trên Windows. Dùng loa máy tính. Đặt iPhone tựa chắc gần màn hình máy tính sao cho camera trước thấy cả hai mắt khi bạn nhìn chấm. Mở **Camera → Video** trên iPhone rồi bắt đầu quay có tiếng trước khi bấm **Bắt đầu bài thử** trên máy tính. Giữ đầu và điện thoại ổn định, nhìn giữ từng chấm cho đến khi chấm đổi vị trí. Điểm đối chứng giữ 3,2 giây. Dừng quay khi trang báo hoàn tất, sau khoảng 27 giây.

Chạy `python scripts/phase1-detect-cues.py clip.mov --settled > cues.json` trong môi trường Python đã cài PyAV và MediaPipe ở trên (PowerShell 5 có thể dùng `| Set-Content -Encoding utf8 cues.json` thay cho dấu chuyển hướng). Công cụ tìm 13 âm mốc gồm 6 mốc hiệu chỉnh/đối chứng và 7 mốc chạy bài. Dùng cùng clip với `phase0-mediapipe.py` để thu đường điểm mắt. Hai đầu ra có chung gốc thời gian. Clip hiệu chỉnh khoảng 24 giây dùng `--calibrated`. Clip cũ chỉ có 7 mốc chạy lệnh không kèm cờ.

Chạy `python scripts/phase1-check-calibration.py trace.csv cues.json` để kiểm tra riêng mỗi mắt. Với lịch mới, công cụ lấy mẫu từ 950–1.550 ms sau mỗi mốc hiệu chỉnh và 1.200–2.000 ms sau mốc đối chứng. Cửa sổ cần ít nhất 8 mẫu hợp lệ và chênh phân vị 90–10 không quá 0,025 của trục khóe mắt. Điểm thứ sáu dùng để đối chứng độc lập. Sai số tính trên trục màn hình tương đối từ −1 đến 1. Giới hạn kỹ thuật vẫn là 0,20 cho sai số khớp và sai số đối chứng.

Trong lượt thử có hiệu chỉnh ở 60 fps, cả 1.343 khung có tọa độ tương đối của hai mắt. Bốn âm tần số cao yếu được xác định bằng phổ âm thanh trong cửa sổ theo lịch bài. Cả sáu lần đổi hướng có tín hiệu đúng chiều ở hai mắt. Sai số kiểm tra độc lập là 0,71 ở mắt trái và 0,41 ở mắt phải, đều vượt giới hạn 0,20. Lượt này dùng để minh họa theo dõi hướng nhìn. Hiệu chỉnh chưa đạt để báo cáo góc.

Âm mốc là tín hiệu đối chiếu gần đúng. Độ trễ loa, mic và màn hình vẫn cần đo riêng trước khi dùng kết quả như độ trễ chuyển động mắt. Vị trí trái, giữa và phải của trang chưa được đổi sang độ. Bước này phục vụ kiểm chứng thứ tự và thời điểm tương đối trên Windows.

Một lượt thử thật ở 60 fps có tọa độ cả hai mống mắt trong 1.104/1.104 khung và đủ 7 âm mốc. So sánh trung vị tọa độ ngang của hai mắt trong cửa sổ 450–850 ms sau mỗi mốc cho thấy 5/6 lần đổi vị trí cùng chiều dự kiến ở cả hai mắt. Lần đầu từ phải về giữa cho kết quả khác chiều giữa hai mắt. Đây là kiểm tra tương đối trên tọa độ ảnh. Hai âm mốc hướng phải yếu hơn, nên chưa dùng thời điểm phát hiện âm để báo cáo latency.

Khi chiếu tâm mỗi mống mắt lên trục nối hai khóe của mắt đó, cả 1.104 khung có tọa độ tương đối hợp lệ. So sánh lại cùng các cửa sổ 450–850 ms cho kết quả 4/6 lần đổi vị trí cùng chiều dự kiến ở cả hai mắt. Hai lần đầu chưa xác nhận được từ tọa độ tương đối. Hai cột `left_eye_x` và `right_eye_x` trong CSV là tỷ lệ dọc theo trục khóe mắt, chưa quy đổi sang độ.

### Thử bằng bản dựng iOS riêng

Bản dựng iOS có mô-đun `ExpoEyeTiming` sẽ hiện **Kiểm tra → Horizontal Saccades → Thử đồng bộ camera và chấm**. Sau khi cấp quyền camera, chấm di chuyển trong khoảng 5 giây. Mô-đun quy đổi timestamp khung từ đồng hồ AVCaptureSession sang đồng hồ hệ thống iOS và dùng cùng đồng hồ đó cho yêu cầu đổi chấm. Kết quả hiện số khung, fps trung vị, khoảng khung lớn nhất và số mốc chấm nằm trong thời gian camera đang thu. Vision đọc điểm đồng tử theo viền từng mắt, giữ trống tọa độ khi thiếu landmark và báo tỷ lệ khung có đủ hai mắt cùng trung vị thời gian xử lý Vision. Trong lúc thử, app cập nhật tỷ lệ khung đủ hai mắt khoảng bốn lần mỗi giây, dùng cửa sổ 500 ms và hiển thị dấu vị trí từng mắt. Ảnh tối và khuôn mặt dịch chuyển là cảnh báo kỹ thuật dựa trên ảnh. Nếu lượt thiếu điểm mắt hoặc mốc chấm, app đề nghị chạy lại. Dữ liệu thử chỉ giữ trong bộ nhớ; mô-đun không ghi file video. Mốc yêu cầu đổi chấm còn cần đối chiếu với thời điểm chấm xuất hiện thực tế trên màn hình.

Để thử FR-15 trong bản dựng iOS, đo khoảng cách giữa hai vạch và từ mắt tới màn hình, nhập cm rồi chọn **Bắt đầu hiệu chỉnh**. App thu 5 điểm và 1 điểm đối chứng. Giới hạn kỹ thuật trong màn thử là 2° cho sai số RMS và sai số đối chứng mỗi mắt.

Để nghiệm thu, tạo development build có mô-đun native và thử trên iPhone 15. Xác nhận bốn mốc chấm đều nằm trong thời gian thu và camera đóng khi dừng thử hoặc thoát màn. Kiểm tra có tọa độ cả hai mắt khi mặt nằm rõ trong khung ảnh. Mốc tọa độ đó cần được kiểm chứng trên máy thật trước khi dùng để thu điểm hiệu chỉnh. Công cụ thử chưa được biên dịch bằng Xcode hoặc chạy trên iPhone tại thời điểm ghi tài liệu.

Khi có dữ liệu camera đã hiệu chỉnh và mốc đổi chấm từ cùng đồng hồ, chạy `node scripts/phase1-saccades.mjs synchronized-run.json`. JSON có hai mảng:

- `frames`: mỗi khung có `timeMs` và `eyeDeg`. Dùng `null` khi mất điểm mắt.
- `cues`: vị trí ban đầu và từng mốc đổi chấm, mỗi mốc có `timeMs` và `targetDeg`. Hai mảng phải tăng theo thời gian. Cần mốc đầu ở hoặc trước khung đầu tiên.

Kết quả chứa chuỗi góc mắt và mục tiêu trên cùng trục thời gian, chất lượng mẫu và các đáp ứng đạt điều kiện. Độ trễ tính từ mốc đổi chấm gốc. Ở 30 fps, thời điểm mắt bắt đầu chuyển động vẫn bị giới hạn bởi khoảng khung khoảng 33 ms. Clip hiện tại chưa có mốc chấm hoặc góc đã hiệu chỉnh nên chưa thể tính độ trễ từ clip đó.

Nếu đầu vào mới chỉ có vị trí mống mắt tương đối theo mắt, thêm đối tượng `calibration` và dùng `eyeX` thay cho `eyeDeg` trong các khung. Dùng cùng hệ tọa độ cho khung và hiệu chỉnh. `calibration.points` có 5–9 cặp `{eyeX, targetDeg}`, `calibration.check` có một cặp tại góc khác trong phạm vi đã đo. `maxErrorDeg` là giới hạn kỹ thuật do người thử đặt cho sai số RMS và sai số tại điểm đối chứng. Góc mục tiêu cần được xác định từ hình học màn hình và khoảng cách đo. Công cụ từ chối mục tiêu ngoài phạm vi hiệu chỉnh và đánh dấu khung có vị trí mắt ngoài phạm vi là mất mẫu.
