# v0.8: user-selected exports are the primary activity path

Use Profile & imports → Import activity file to load a GPX, TCX or CSV exported by Strava or another recorder. This parses a file on your device and does not call the Strava API, use its OAuth credentials, or require a Developer App. Review the date, sport, workout match and measurements, then explicitly supply feedback and save. File source/fingerprint and the original target are retained. FIT/ZIP are not parsed directly. See IMPORTS.md.

The optional API implementation remains unconfigured/display-only. It is not used as a fallback to fetch or train on imported data. The retained v0.7 API setup/lifecycle notes below describe a separate integration, not a requirement for file import. Live provider testing, lifecycle webhooks and native OAuth remain incomplete.

---

# Strava trong Stride v0.7

## Trạng thái hiện tại

Người dùng xác nhận chưa có Strava Developer App. Runtime hiện chưa có Client ID/Secret. Đã chuẩn bị và kiểm tra bằng provider giả lập luồng OAuth liên kết tài khoản, xem 20 hoạt động gần nhất của chính tài khoản đó và hủy liên kết. **Chưa đăng nhập hoặc đọc được tài khoản Strava thật trong phiên này.** Không hiển thị “đã kết nối” khi thiếu cấu hình.

Liên kết này là phiên Strava trong trình duyệt, không thay thế các đường đăng nhập do Sites quản lý. Chính sách chia sẻ Site được giữ nguyên. Lịch sử và giáo án Stride vẫn ở thiết bị; chưa có đồng bộ tài khoản/giáo án nhiều máy. Không có backend chia sẻ lịch sử sức khỏe giữa người dùng.

## Cấu hình sau khi có ứng dụng đăng ký

Đăng ký Developer App tại [Strava API Settings](https://www.strava.com/settings/api) theo [hướng dẫn chính thức](https://developers.strava.com/docs/getting-started/). Callback Domain phải là tên miền của Stride; callback URL của mã nguồn này là:

`https://stride-hybrid-training-nov26.mobilejive4.chatgpt.site/api/strava/callback`

Đặt biến runtime trong cấu hình bảo mật của Site, không trong JavaScript, Git, hosting.json hoặc chat:

| Biến | Ý nghĩa |
| --- | --- |
| STRAVA_CLIENT_ID | Client ID của Developer App |
| STRAVA_CLIENT_SECRET | Client Secret của Developer App, cấu hình secret |
| STRAVA_COOKIE_SECRET | Tùy chọn: secret ngẫu nhiên riêng >=32 ký tự để mã hóa cookie; nếu bỏ trống dùng HKDF từ Client Secret |
| STRAVA_REDIRECT_URI | Tùy chọn: phải đúng callback HTTPS cùng origin nêu trên; khác origin bị từ chối |

Không tạo token mẫu hoặc giả vờ đã có cấu hình. Đổi Client ID hoặc Cookie Secret làm các cookie cũ không giải mã được; khi không dùng Cookie Secret riêng, đổi Client Secret cũng làm điều này. Người dùng liên kết lại sau thay đổi đó. Thử nghiệm native vẫn cần callback/browsing flow phù hợp Android/iOS và kiểm thử thiết bị, chưa hoàn tất trong bản nguồn này.

## Endpoint đã đối chiếu ngày 26/11/2026

Backend giữ API base `https://www.strava.com/api/v3` cho `/athlete` và `/athlete/activities`. [Changelog chính thức](https://developers.strava.com/docs/changelog/) công bố host `https://api-v3.strava.com` sẽ bắt đầu hoạt động ngày **04/01/2027**; không chuyển sớm chỉ vì thông báo nằm trong mục 01/06/2026. Cần đối chiếu lại tài liệu trước khi đổi host sau mốc này.

Theo [tài liệu OAuth](https://developers.strava.com/docs/authentication/), web authorization và token vẫn lần lượt dùng `https://www.strava.com/oauth/authorize`, `https://www.strava.com/oauth/token`. Hủy quyền đã dùng endpoint mới được khuyến nghị `https://www.strava.com/oauth/revoke`, với HTTP Basic từ Client ID/Secret và refresh token trong body. Endpoint cũ `/oauth/deauthorize` sẽ ngừng được hỗ trợ ngày 01/06/2027; mã nguồn này không dùng endpoint cũ.

## Các route đã làm

- GET `/api/strava/status`: thông báo configured/connected, thông tin tên/id tối thiểu và quyền đọc hoạt động. Khi có cookie, kiểm tra lại với provider; không đưa token vào JSON.
- GET `/api/strava/connect`: chuyển hướng top-level tới Strava OAuth. Mặc định xin `read,activity:read`; `?private=1` xin `activity:read_all` sau lựa chọn rõ ràng của người dùng.
- GET `/api/strava/callback`: xác minh state và phạm vi, đổi code ở máy chủ, rồi chuyển về root. Không đưa token vào URL.
- GET `/api/strava/activities`: đọc một trang cố định tối đa 20 hoạt động của chủ token. Chỉ trả trường hiển thị; bỏ map, tọa độ, tài khoản khác và các trường không cần thiết. Bỏ qua tham số endpoint/per_page từ trình duyệt để không thành proxy tùy ý.
- POST `/api/strava/revoke`: bắt buộc Origin cùng Site. Gọi endpoint revoke của Strava, luôn xóa cookie trên thiết bị; nếu provider không xác nhận thì trả `providerRevoked:false`, không tuyên bố đã hủy quyền ở Strava.

Cookie Secure/HttpOnly/SameSite=Lax, giới hạn host, được mã hóa AES-GCM với nonce ngẫu nhiên và HKDF tách mục đích state/session. State hết hạn sau 10 phút; cookie phiên tối đa 7 ngày mỗi lần xác minh. Cookie còn được ràng buộc với Sites identity khi request có identity. Token hết hạn được refresh ở server; refresh token xoay vòng không trả về client JavaScript. Không có lưu token trong localStorage hoặc asset bundle.

Response API có `Cache-Control: private, no-store`. Hoạt động Strava chỉ ở bộ nhớ giao diện đang xem, không lưu thành dataset, không ghi vào nhật ký Stride, không export sang bộ học. Không có cơ chế đồng bộ nền khi app đóng.

## Phần chưa hoàn tất trước khi mở rộng sử dụng

Chưa có cấu hình thật, cấp quyền thật, kiểm thử trực tiếp với Strava, hoặc phê duyệt phạm vi sử dụng. Tài liệu Strava yêu cầu webhooks để theo dõi thu hồi quyền và thay đổi hoạt động; bản này **chưa đăng ký hoặc vận hành lifecycle webhook**. Không có route webhook giả trả thành công nhưng không xử lý.

Với kiến trúc cookie không có kho dữ liệu server, mỗi lần dùng đều kiểm tra quyền với provider và xóa phiên khi provider báo quyền hết hiệu lực. Tuy vậy, điều đó không thay thế webhook cho triển khai rộng. Cần hoàn thiện quy trình deauthorization/deletion/provider review phù hợp trước khi xem đây là tích hợp Strava production hoàn chỉnh. Đăng ký app/cấu hình key chỉ cho phép bắt đầu kiểm thử luồng, không đồng nghĩa các bước đó đã xong.

## Dữ liệu Strava không chạy qua model

[API Policy có hiệu lực 01/06/2026](https://www.strava.com/legal/api_policy), mục 5.3 hạn chế cả việc vận hành AI bằng dữ liệu API hoặc dữ liệu phái sinh; đổi sang một model khác không thay đổi điều này. Mục 5.4 còn hạn chế analytics/kết hợp dữ liệu. Ngoại lệ MCP chính thức có phạm vi riêng và không phải kết nối đang có trong bản này.

Vì vậy response luôn có `analysisAllowed:false` và `automaticPlanChangesAllowed:false`; từng hoạt động có `origin:'strava'`. Luồng hiện tại chỉ xem hoạt động. Không chuyển âm thầm số liệu API thành “manual” để đưa vào model hoặc bộ đối chiếu tải. Phân tích trail/đối chiếu long trong Stride dùng hoạt động do người dùng ghi trực tiếp, không dùng kết quả API Strava.

## Build và xác minh

Chạy `node scripts/build-worker.mjs` (Node >=22, esbuild đã thuộc devDependencies). Script nhúng toàn bộ asset công khai từ dist/ vào Worker, loại dist/server và dist/.openai, rồi tạo `dist/server/index.js` cùng manifest Worker. Source `.openai/hosting.json` giữ project_id và bỏ static; không tạo Site mới.

Đã có test cho cấu hình thiếu, state sai/hết hạn, đổi identity/origin, callback server-side, dữ liệu JSON không có token, cookie mã hóa, refresh/rotation, danh sách giới hạn và bỏ trường riêng tư, revoke/CSRF/provider failure, đường dẫn không thành proxy, MIME và HEAD asset. Provider trong test hoàn toàn giả lập; không thực hiện OAuth thật.

Nguồn đối chiếu: [OAuth](https://developers.strava.com/docs/authentication/), [Getting Started và yêu cầu webhook](https://developers.strava.com/docs/getting-started/), [API Policy](https://www.strava.com/legal/api_policy). Các nguồn không phải xác nhận Strava đã phê duyệt ứng dụng này.
