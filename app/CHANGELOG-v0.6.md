# Yêu cầu và quyết định — Stride v0.6, 25/11/2026

Người dùng yêu cầu sửa để app thực sự học từ lịch sử tập, HRV, nhịp tim nghỉ và phản hồi nhằm điều chỉnh giáo án; cho phép dùng API agent nếu local không đủ. Người dùng nhắn “continue” trong khi công việc đang diễn ra; tiếp tục cùng yêu cầu, không thay mục tiêu.

Đã triển khai hồi quy Ridge cá nhân cho RPE thực tế và bốn chỉ số phản ứng sáng hôm sau. Các tham số được fit từ số liệu người dùng, kiểm tra dự báo bằng quá khứ, so với mốc đơn giản trước khi dùng để chọn liều. Đây là phần học số liệu mới; bộ Naive Bayes phân loại ghi chú cũ được giữ làm tính năng phụ.

Chọn local: không cần API cho mô hình số liệu nhỏ này. Không dựng nút API hoặc nói đã kết nối agent khi không có backend/credentials. Không gửi dữ liệu ra ngoài, không dùng dữ liệu Strava API, không cho model mở lại vùng đau hoặc hủy tuần phục hồi. Khung giáo án 16 tuần và progression từng bài được giữ.

Đã thêm ghép buổi D với phản hồi sáng D+1, xác nhận ngày nghỉ, nguồn RHR, dữ liệu thiếu và tách thiết bị/chỉ số HRV. Có sửa/bổ sung check-in cũ; không yêu cầu người dùng bịa mức mệt/đau mỏi đã quên. RPE được học ngay sau khi lưu buổi đã tập; phản ứng hôm sau chỉ học khi thực sự có dữ liệu. Không dùng dữ liệu tương lai trong kiểm tra.

UI có số mẫu, sai số, trạng thái từng đầu ra, hệ số, dự đoán so với thực tế, các liều đã so sánh, xuất báo cáo và tắt/bật tự điều chỉnh. Với lịch sử thiếu, cũ hoặc dự báo kém, app giữ giáo án nền. Lịch tương lai vẫn hiện đủ và được xét lại theo check-in đúng ngày.

Chi tiết thuật toán và giới hạn trong MODEL.md. Kiểm tra dùng dữ liệu giả lập tách khỏi app; không đánh giá độ chính xác thực tế trên lịch sử nằm trong trình duyệt người dùng. Browser QA chưa xác minh vì công cụ báo thiếu CODEX_CLI_PATH. Dự án Android/iOS dùng cùng mã nguồn; chưa build/ký APK/IPA hay chạy thiết bị.

Bản trước được giữ riêng ở `/tmp/codex-stride/before-v0.6-personal-response.zip`; không ghi đè gói v0.5 hoặc backup trước đó. Không sửa hai file Excel tham khảo, không sửa thư mục pet không liên quan.
