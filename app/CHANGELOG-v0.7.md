# Stride v0.7 — lịch linh hoạt và hoạt động thực tế

Người dùng yêu cầu bỏ giới hạn 3 buổi chạy, chọn ngày có thể tập/ngày bắt đầu/ngày long run; sửa được mọi ngày kể cả ngày nghỉ; ghi nhận việc nghỉ thứ Bảy rồi chạy trail Chủ nhật như một hoạt động bền dài nặng hơn và làm nhẹ các buổi sau. Người dùng muốn liên kết Strava nếu thực hiện được, và xác nhận chưa có Strava Developer App.

## Đã triển khai

- Chọn 1–7 buổi chạy, các thứ có thể tập, thứ long run, ngày bắt đầu và 0–3 buổi sức mạnh. Tần suất tăng không nhân tổng số km; khối lượng vẫn theo nền ban đầu và chu kỳ tăng/giảm tải. Mức nền rất thấp có thể chưa đủ thời lượng cho số buổi yêu cầu; số buổi thực tế/giới hạn được hiển thị. Khi thiếu ngày trống, lịch có cả chạy và sức mạnh trong cùng ngày, thời gian tách riêng và chỉnh được.
- Giáo án mới có phiên bản hybrid-16-v2; snapshot v1 cũ tiếp tục đọc nguyên vẹn. Phản hồi và chỉnh từng ngày không ghi đè bản gốc 16 tuần.
- Mỗi ngày chỉnh riêng được, tối đa bốn hoạt động trong lịch, hoặc để nghỉ. Ghi thêm hoạt động thực tế không ghi đè buổi khác cùng ngày. Mỗi record có ID và sửa độc lập; kế hoạch và việc thực sự đã tập được giữ riêng.
- Có môn trail/road/treadmill/strength/hike/ride…, thời lượng, RPE, quãng đường, độ cao tăng/giảm, nhịp tim tùy chọn và vai trò do người dùng xác nhận. Bộ phân vai chạy dùng quy tắc khi khởi đầu và Gaussian Naive Bayes khi có >=12 nhãn vai trò thực tế thuộc >=2 nhóm; không giả vờ đã được huấn luyện khi chưa có mẫu.
- Buổi trail không mặc nhiên là long hoặc nặng. Thời lượng được đối chiếu buổi dài dự kiến; tải phút×RPE và địa hình đã ghi nhận giúp đánh dấu buổi nặng. Đây là heuristic, không phải quy đổi km đường nhựa hay kết luận nguy cơ chấn thương.
- Hoạt động phát sinh nặng có thể làm nhẹ 2–3 ngày sau, gồm lịch tương lai: đổi chất lượng sang easy và giảm liều sức mạnh. Không giảm chồng nhiều lần cùng một tín hiệu, không làm mất các buổi chạy vĩnh viễn. Một buổi dài thực tế tránh thêm long quá sát trong bốn ngày; trường hợp Chủ nhật trail vẫn giữ long thứ Bảy tuần sau nếu không còn điều kiện hạn chế khác.
- Mô hình tải–đáp ứng cộng mọi hoạt động manual trong ngày, dùng RPE trung bình theo thời lượng cho ngày có nhiều buổi và chỉ một hàng nhãn hồi phục/ngày. Không đếm buổi đôi thành hai sáng hồi phục hoặc hai ngày đạt progression. Đau ở buổi sau cùng ngày không bị thành tích buổi trước che mất.

## Strava

Chuẩn bị backend OAuth server-side và giao diện trạng thái/xem hoạt động/hủy liên kết; thiếu cấu hình hiển thị rõ. Chưa có Client ID/Secret và chưa đăng nhập Strava thật. Cần đăng ký Developer App, cấu hình secret an toàn và kiểm thử provider thực tế; chưa hoàn tất webhook/lifecycle để phát hành rộng.

API Policy Strava hiện hạn chế cả vận hành AI và analytics trên dữ liệu API/phái sinh; đổi model không giải quyết giới hạn đó. Không tìm thấy connector MCP chính thức phù hợp trong phiên. Vì vậy dữ liệu API chỉ hiển thị tạm thời cho đúng chủ tài khoản, không chuyển vào log, bộ phân vai, hồi quy hoặc thay đổi lịch. Cơ chế trail/đối chiếu tải hoạt động với dữ liệu người dùng nhập trực tiếp. Chi tiết và nguồn chính thức ở STRAVA.md.

Site được chuyển từ static build sang Worker để có route OAuth, giữ nguyên project ID và audience hiện tại do công cụ trả về (public); không đổi chia sẻ. Không chuyển lịch sử sức khỏe local lên backend, không có tuyên bố đã đồng bộ giáo án nhiều máy.

## Xác minh / khôi phục

Kiểm tra gồm lịch khả dụng/thứ long/tần suất/ngày bắt đầu, ngân sách phút và tuần phục hồi, buổi đôi, mọi ngày chỉnh được, nhiều log độc lập, trail và giới hạn hồi phục, ML học vai trò, nguồn Strava bị loại, dự báo không nhìn tương lai, và OAuth bằng provider giả lập. Browser/thiết bị và provider thật chưa được xác minh.

Bản trước sửa giữ riêng tại `/home/ubuntu/Documents/ChatGPT/pet/stride-delivery-v0.7-2026-11-26/stride-source-v0.6-restore.zip`; gói mã nguồn mới xuất riêng. Không sửa hai file Excel hoặc thư mục pet không liên quan. MODEL.md và các changelog trước được giữ làm lịch sử thiết kế; các thay đổi v0.7 ở đây cập nhật cách gộp dữ liệu nhiều hoạt động.

Kiểm tra cuối 26/11/2026: toàn bộ 12 tệp kiểm thử logic/UI mô phỏng đạt; bundle native và Capacitor sync Android/iOS đạt; Worker trả trang v0.7, asset đúng MIME và trạng thái Strava chưa cấu hình. Công cụ CUA vẫn báo thiếu CODEX_CLI_PATH, nên chưa xác minh giao diện browser thật. Chưa compile/ký native hoặc thử thiết bị. Đã thêm kiểm tra offline không chặn OAuth/API, dữ liệu liều hợp lệ, giữ bài chất lượng khi sửa giờ, và UID lịch cho nhiều nhật ký.
