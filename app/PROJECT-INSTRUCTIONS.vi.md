# Hướng dẫn cập nhật Stride sau review v0.9

Review ngày 27/11/2026, trên commit `371c9904e1642c5ef59f1126c2105c5f74df5696`. Mục tiêu là giúp runner mở app biết hôm nay tập gì, ghi đúng buổi đã tập và hiểu vì sao giáo án đổi. Giữ nội dung sản phẩm bằng tiếng Anh. Các mục dưới đây là hướng dẫn cho bản tiếp theo.

## 1. Sửa lỗi có ảnh hưởng tới nhật ký trước

| Ưu tiên | Bằng chứng trong source và tác động | Việc cần làm và cách nghiệm thu |
|---|---|---|
| P0 · Khôi phục dữ liệu | Khi khởi động, `dist/app.mjs` đọc khóa `stride-training-v2`. Nếu JSON hỏng hoặc version khác 2, code tạo state mới rồi ghi ngay vào cùng khóa. Trên mobile, `native/entry.mjs` chép Preferences đè lên localStorage và bỏ qua lỗi ghi Preferences. Nếu lần ghi đó thất bại, lần mở sau có thể quay về nhật ký cũ. | Giữ bản gốc trước khi migrate hoặc phục hồi. Ghi revision vào mỗi lần lưu, chọn bản hợp lệ mới nhất khi khởi động, báo cho người dùng nếu chưa lưu bền vững. **Test** bằng backup v2 hợp lệ, JSON hỏng, version chưa hỗ trợ và hai bản lưu lệch revision. Giả lập lỗi ghi sau buổi thứ hai, khởi động lại, kiểm tra người dùng còn lấy được bản mới nhất đã ghi thành công và có thể export bản cần cứu. |
| P1 · Hai buổi cùng ngày | `workoutDetails` nhận session hoặc record ID, nhưng `toggleTimer` chỉ nhận ngày rồi mở lại buổi mặc định. `saveCompletedForm` xóa timer nếu trùng ngày. Ghi buổi sức mạnh có thể dừng timer của buổi chạy. | Truyền một khóa buổi ổn định xuyên suốt thao tác mở, start, pause, resume và save. Giữ ngày trong khóa đối với session chưa được log. **Test** mở buổi thứ hai, bật timer, ghi buổi thứ nhất rồi quay lại. Thời gian và màn hình chi tiết phải thuộc đúng buổi, cả sau reload. |
| P1 · Số liệu hiển thị | Hàm `pace` trong `dist/app.mjs` làm tròn phần giây riêng. Đầu vào 8 phút 59,8 giây cho ra **8:60**. Trong `progressView`, chiều cao cột lấy tổng phút theo ngày nhưng mẫu số lấy buổi đơn dài nhất trong bảy bản ghi gần nhất. Hai ngày có tổng khác nhau có thể đều hiện cột đầy. | Làm tròn tổng giây rồi chia phút. Tính một mảng tổng của đúng bảy ngày và dùng chính nó cho cả nhãn lẫn trục. **Test** pace trên hiển thị **9:00/km**. Ngày A chạy 40 phút và tập sức mạnh 30 phút, ngày B chạy 50 phút. Cột 70 phải cao hơn cột 50 theo đúng tỷ lệ. |

## 2. Làm sạch project theo từng thay đổi nhỏ

1. **Giữ được bản cũ.** Tạo nhánh từ commit đã review. Giữ ZIP khôi phục và lịch sử release ở ngoài cây source ứng dụng. Trước khi đổi schema hoặc storage, tạo fixture đã bỏ thông tin cá nhân cho một hồ sơ v2 có buổi chính, buổi phụ, check-in và lịch đã chỉnh.
2. **Tách giao diện theo luồng người dùng.** `dist/app.mjs` có 135.889 byte, gom cả HTML, lưu state, import, timer và điều hướng. Bắt đầu từ timer và lưu trữ ở mục 1. Tiếp đó tách lịch, form hoàn thành buổi và import thành các module riêng. Dùng lại `records.mjs` để lấy hoạt động và `engine.mjs` để tính lịch. Mỗi lần tách phải chạy được từ nút thật tương ứng và qua test hiện có.
3. **Phân biệt source và đầu ra build.** `dist/` hiện chứa source web viết tay mà build Worker và Capacitor đều đọc. Xóa cả thư mục sẽ mất source. Trong vòng đầu chỉ format và tổ chức các file viết tay. Quản lý phiên bản asset ở một nơi để sinh danh sách cache offline và entry mobile. Hiện `dist/sw.js` liệt kê module thủ công, còn `scripts/prepare-mobile.mjs` thay chuỗi có cứng phiên bản 0.9. Nghiệm thu bằng mở web offline sau lần tải đầu và kiểm tra bản mobile đã nạp đúng native entry sau khi tăng version.
4. **Làm pipeline nghiên cứu tái lập được.** Ở thư mục cha của app, `evaluate.py` import `train.py`, khiến việc import chạy fit và ghi artifact. Tách các hàm thuần khỏi lệnh train/evaluate. Khi chấm điểm, đọc model đã khóa và ghi kết quả vào thư mục run mới. Ghi hash nguồn, bộ lọc, split, phiên bản thư viện và hệ số đi kèm. `data/races.xlsx` là trang HTML tải lỗi, còn workbook thật là `data/races-source.xlsx`. Chỉ dùng file khớp hash ở `dataset-provenance.json`. Đưa file lỗi vào thư mục chẩn đoán sau khi đối chiếu. Nghiệm thu bằng hai lần evaluate độc lập cho cùng dự đoán, hash model không đổi.

## 3. Làm lịch dễ đọc trên điện thoại

**Màn hình đầu tiên sau khi đã có hồ sơ nên trả lời “Hôm nay tập gì?”** Hiện app luôn khởi đầu ở `program`. `programView` đặt giới thiệu, forecast và nhiều chỉ số trước danh sách tuần. `planView` có thêm các thẻ giải thích và đường quay lại roadmap. Đề xuất mở tuần hiện tại với ngày hôm nay được chọn. Người mới vẫn vào luồng thiết lập. Đưa phương pháp dự đoán, sai số và chi tiết mô hình sau nút **Why this estimate?**.

| Màn hình | Thông tin chính và hành động |
|---|---|
| Tuần | Mỗi ngày một dòng, có loại buổi, thời lượng hoặc cự ly, pace mục tiêu. Ví dụ **Tue · Easy run · 35 min · 8:20–8:50/km**. Với interval, mở chi tiết để thấy khởi động, số lần lặp, đoạn nghỉ và thả lỏng. Với strength, hiện bài lower/upper, số set × rep hoặc số giây giữ, cùng điều kiện lên biến thể kế tiếp. |
| Tháng | Giữ lưới bảy cột, đánh dấu ngày có buổi bằng ký hiệu kèm nhãn dễ đọc. Khi chọn một ngày, hiện danh sách đầy đủ phía dưới. Ngày nghỉ cũng có **Edit day** và ngày đã qua có **Add activity**. Ngày chạy và tập sức mạnh phải mở được từng buổi riêng. |
| Sau import | Cho xem mục tiêu đã lên lịch cạnh kết quả thực tế, làm nổi bật **Save activity**. Sau khi lưu, đưa người dùng đến hoạt động trong lịch và cho xem hệ quả với buổi kế tiếp. Ví dụ nghỉ thứ Bảy, chạy trail Chủ nhật thì vẫn xem lại được kế hoạch ban đầu, buổi thực tế và lý do điều chỉnh tải. |

**Sửa độ tương phản ngay trên token màu.** Từ `dist/style.css`, chữ trắng trên nút coral `#fb603d` đạt **3,07:1** và chữ phụ `#7c8389` trên nền trắng đạt **3,84:1**. Chữ kích thước thường cần ít nhất **4,5:1** theo [WCAG 2.2 SC 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Có thể dùng `#ab351b` cho nút có chữ trắng (6,45:1) và `#59626a` cho chữ phụ trên nền trắng (6,21:1), giữ coral sáng cho điểm nhấn. Kiểm tra riêng trạng thái focus, selected và hover. Dùng chữ hoặc biểu tượng để phân biệt Completed, Planned và Adjusted.

**Nghiệm thu UI.** Trên viewport 360 px, 390 px và desktop, thử bằng chuột, cảm ứng và bàn phím. Từ lịch tuần, mở hôm nay, đọc prescription, ghi và tìm lại buổi vừa lưu. Từ lịch tháng, sửa một ngày nghỉ và kiểm tra sau reload. Kiểm tra khi chữ phóng to, focus quay lại nút mở dialog, số pace không bị cắt và bố cục không tràn ngang. Dùng ảnh trước/sau cùng bộ dữ liệu để duyệt.

## 4. Cải thiện model bằng đúng kết quả muốn dự đoán

| Chức năng | Điều đã có | Thử nghiệm tiếp theo |
|---|---|---|
| Ước lượng thời gian race | `dist/race-population.mjs` hiệu chỉnh VDOT cho HM/FM bằng pace race ngắn và km/tuần. Trong test giữ riêng theo runner, MAE HM giảm từ 6,92 xuống 6,35 phút (254 người), FM từ 17,98 xuống 12,07 phút (307 người). Khảo sát thiếu thứ tự ngày race và pace từng buổi. | Giữ v0.9 làm đối chứng. Thu cặp **lịch sử có ngày trước race → kết quả race thực tế**. Lưu mã runner, ngày, loại buổi, cự ly, thời lượng, loại pace, long run và ngày/cự ly/elapsed time của race. Ghi rõ trường thiếu, nguồn và quyền dùng để train. Dùng file thiết bị được đóng góp đúng mục đích hoặc bộ dữ liệu có quyền phù hợp. Loại dữ liệu API Strava và dữ liệu dẫn xuất của nguồn này khỏi cả train lẫn test theo [Strava API Policy §5.3](https://www.strava.com/legal/api_policy). |
| Hiệu chỉnh race cho từng người | `conversionCalibration` chấm điểm cá nhân so với VDOT thuần. Trong `raceEstimate`, bản cá nhân đã bật có quyền thay dự báo quần thể. Một model có thể thắng VDOT nhưng vẫn thua v0.9. | Tại mỗi race lịch sử, dựng lại cả hai dự báo từ dữ liệu biết **trước** race đó. So với đúng model sẽ bị thay thế, trên cùng tập race. Chấm cả sai số lớn. Hiện `conversionSamples` loại các cặp có độ lệch log vượt ngưỡng cả trước bước đánh giá. Báo cáo số bị loại và sai số trên toàn bộ race hợp lệ. Chỉ bật hiệu chỉnh khi có đủ dự báo đối chiếu và mức cải thiện đã định trước. |
| Hồi phục và điều chỉnh buổi sau | `dist/response-model.mjs` dùng ridge, ít nhất 24 mẫu và cửa sổ đánh giá 8 mẫu. Code so với giá trị trung bình và giá trị gần nhất, có điều kiện chặn tăng tải khi đau hoặc ốm. | Đo riêng từng đầu ra sáng hôm sau, ví dụ nhịp tim nghỉ bằng bpm, HRV theo cùng chỉ số và thiết bị. Chạy hai bản có/không có HRV trên cùng ngày đủ dữ liệu, đồng thời báo tỷ lệ ngày dùng được model. Kiểm tra các ngày thiếu cảm biến và có nhiều buổi. Dự đoán hồi phục đúng hơn chỉ đủ để thử quyết định tải ở chế độ quan sát trước khi cho phép đổi lịch thật. |
| Tiến bộ calisthenics | `dist/progression.mjs` đã có thang bài nhóm lower, upper và core, gồm squat, hinge, bridge và calf. | Hiện điều kiện chuyển cấp trong chi tiết bài và ghi thực tế từng set. Theo dõi liệu người dùng hoàn thành biến thể mới ở buổi sau, RPE và phản hồi đau. Dùng dữ liệu này để đánh giá quy tắc tăng cấp riêng cho từng bài. |

**Quy trình quyết định đưa model lên app**

1. Chọn trước mốc dự báo, ví dụ 7 ngày trước race. Chỉ dùng thông tin có trước mốc đó, kể cả volume hồ sơ. Lưu snapshot dự báo gồm phiên bản model, đầu vào, kết quả và lý do fallback. Khi sửa hồ sơ về sau, bản dự báo cũ vẫn đối chiếu được với kết quả thật.
2. Để một nhóm runner mới làm test cuối. Trong lịch sử từng runner, đánh giá theo thứ tự thời gian. Trên phần phát triển, thử lần lượt volume 28 ngày, độ đều giữa các tuần, long run dài nhất và pace ở các buổi tương đương. So với VDOT và v0.9 trên cùng race để biết biến nào tạo khác biệt.
3. Báo MAE theo phút, bias nhanh/chậm, tỷ lệ dùng fallback và độ phủ của khoảng dự đoán theo cự ly. Khoảng danh nghĩa 80% của v0.9 hiện phủ 75,8% HM và 78,8% FM trong khảo sát. Tách kết quả nhóm chạy ít km, nhóm pace chậm và nhóm thiếu dữ liệu. Kèm số runner để đọc được mức chắc chắn.
4. Chốt tiêu chí trước khi mở test cuối. Đề xuất cho race model mới là giảm MAE so với v0.9 trên cự ly định phát hành, khoảng tin cậy bootstrap theo runner của mức giảm nằm trên 0, đồng thời xem xét bias và coverage. Nếu chỉ FM đạt, phát hành riêng FM. Đối chiếu output Python và hàm `forecastFor` của app ở từng trường hợp, kể cả thiếu benchmark, chỉnh hồ sơ và có nhiều hoạt động cùng ngày.

Nguồn đối chiếu cho v0.9 là [nghiên cứu Vickers & Vertosick](https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509/), `app/RACE-MODEL-VALIDATION.json` và `test-results.json` trong thư mục nghiên cứu. Sai số trên mô tả phép quy đổi giữa các cự ly trong cùng khảo sát. Dữ liệu có ngày ở bước 1 dùng để đánh giá câu hỏi khác là dự báo race sắp tới.

## Thứ tự bàn giao

1. **Bản vá nhật ký** hoàn tất các ca nghiệm thu P0/P1 và mở lại được backup v2.
2. **Bản lịch dễ dùng** hoàn tất luồng tuần, tháng và import trên màn hình hẹp, sau đó tách dần code tương ứng. Kiểm tra build web, offline và đồng bộ Capacitor sau lần đổi cấu trúc.
3. **Bản thử model** bàn giao tập dữ liệu đủ quyền, snapshot trước race, báo cáo so với v0.9 và kết quả chạy qua app. Dùng model hiện hành làm mặc định tới khi ứng viên đạt tiêu chí.

Trong lượt review này, lệnh Node chạy toàn bộ test của app báo **19/19 tệp pass**. Đã đối chiếu mã nguồn, màu CSS và kết quả đánh giá lưu cùng project. Bộ test UI được kiểm tra dùng DOM giả lập. Trình duyệt của môi trường review không khởi tạo được, nên phần bố cục và cảm ứng cần xác nhận bằng render thật khi thực hiện mục 3.
