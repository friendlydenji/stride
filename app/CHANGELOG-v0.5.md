# Tóm tắt yêu cầu và quyết định — 25/11/2026

Người dùng yêu cầu sửa app đang có: cần lower rõ ràng, progression biến thể theo set/rep thực tế, phân tích mỗi cập nhật buổi tập, cân nhắc Strava và hướng tới Android/iOS. Các yêu cầu trước vẫn giữ: giáo án tổng quát 16 tuần có tăng tải/phục hồi, buổi chạy cụ thể, lịch tuần/tháng, không có thư viện bài tập. Số đo và đau gối trong cuộc trò chuyện là ví dụ review, không phải mặc định hồ sơ của mọi người.

## Đã sửa và lý do

1. Code cũ có lower ở A/B nhưng cờ lowerHold thay toàn bộ danh sách bằng upper/core. Đã bỏ đường lọc đó trong engine, giữ bài và nhóm lower/upper/core. Bài tác động vùng đau được đánh dấu hoãn; động tác khác chỉ mở 1 hiệp nhẹ nếu được xác nhận không đau trong đúng ngày. Không tự cho chạy lại khi đang bảo vệ.
2. Thêm progression cho từng bài, độc lập với giáo án gốc đóng băng. Sau 2 buổi thường đạt ít nhất 3×12, đúng kỹ thuật, không đau, RPE riêng bài <= 8, nâng một cấp và đặt lại 3×6. Push-up đi qua tường → nghiêng cao → nghiêng thấp → sàn → kê chân. Isometric dùng ngưỡng 3×40 giây và reset 3×15 giây. Đây là heuristic thiết kế; không gán cho tài liệu y khoa là một chuẩn đã kiểm chứng.
3. Form nhật ký có loại buổi/biến thể thực tế, rep hoặc giây từng hiệp, RPE và đau từng bài, kỹ thuật, thay đổi ngoài kế hoạch và ghi chú có nhãn. Nhật ký có thể sửa; tính lại từ lịch sử, giữ tối đa 5 revision của mỗi log. Không đoán rep cho log cũ.
4. Người dùng cho chọn API hoặc local model. Chọn local Naive Bayes kết hợp quy tắc để dùng offline và không cần API key. Chỉ học từ review manual có nhãn; mô tả rõ cold start, số mẫu và giới hạn. Kết quả nối vào giảm tải khi quá nặng lặp lại; progression vẫn cần bằng chứng thực tế. Một buổi phát sinh khác loại kế hoạch có thể chuyển buổi cùng loại ngay ngày sau thành hồi phục.
5. Thêm PWA và dự án Capacitor Android/iOS dùng cùng mã nguồn, thêm Preferences cho native. Chưa build/ký APK/IPA hoặc kiểm thử thiết bị.
6. Chưa tích hợp Strava: không có connector phù hợp và chính sách API hiện hành hạn chế AI/analytics. Không dựng tích hợp không có thật; hiện không lấy dữ liệu API Strava. Chi tiết trong MOBILE.md.

## Giữ nguyên

Giáo án gốc v1 và số liệu các block/tuần phục hồi vẫn giữ. Khóa dữ liệu v2, log cũ, UI tuần/tháng, xuất 16 tuần .ics và backup JSON vẫn giữ. Không tạo lại thư viện bài tập; tiến trình chỉ nằm trong chi tiết buổi và trang Tiến trình. Không sửa hai file Excel hoặc thư mục pet không liên quan.

## Xác minh và giới hạn

Kiểm tra giáo án, tính bất biến, đau/hồi phục, progression, sửa log, cold start/học local, loại dữ liệu Strava, thay đổi buổi phát sinh, form nhật ký và fallback offline. Các kiểm tra UI dùng DOM mô phỏng, chưa thay thế test layout/browser hoặc thiết bị. Công cụ browser của môi trường trước đó báo thiếu CODEX_CLI_PATH; không dùng browser automation khác để né giới hạn.

Bản trước chỉnh sửa được giữ riêng tại `/tmp/codex-stride/before-v0.5-progression-mobile.zip`; gói mã nguồn v0.5 được xuất riêng. Không ghi đè các gói v0.3/v0.4.
