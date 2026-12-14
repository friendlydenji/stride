# v0.8: running performance and imported feedback

The existing numeric response model continues learning session effort and next-day responses from actual training, HRV and resting heart rate. User-file records are eligible as actual training after explicit review; API-derived Strava records remain excluded. Multi-activity daily aggregation is unchanged.

VDOT.md documents the separate race-equivalence model and its personal calibration. Confirmed road races/time trials with elapsed time establish the performance anchor. Ordinary easy training does not. Current equivalent finish times are not promised post-plan results. Cross-distance correction is fitted and tested chronologically before use; per-zone pace feedback is a bounded estimator with separate diagnostics. Workouts preserve pace/target snapshots when logged, so later learning does not rewrite what the runner was asked to do.

Activity imports preserve provenance and missing measurements. Whole-run average pace does not validate tempo, interval or marathon work. Lap structure and appropriate terrain are required for segment pace review. IMPORTS.md details the comparison rules. Model report exports use stable English keys. The interface supports English and Vietnamese.

## Training load (informational)

`training-load.mjs` turns the journal into daily load (minutes × RPE per session; several sessions on a day add up) and smooths it with exponential averages: fitness (42-day time constant) and fatigue (7-day), as in Banister's impulse-response model. Form is fitness minus fatigue as it stood before today's sessions. Weekly change is the fitness difference to seven days earlier. Fitness starts from zero, so under 42 days of history it is labelled "building" and the short-versus-long comparison is hidden; under 6 sessions or 14 days nothing is estimated.

Only logs that are not API-derived Strava records count, and strength and cross-training are included because the unit is perceived effort. Heart-rate TRIMP is not mixed in (different unit). The numbers are not a readiness score or an injury predictor and do not feed the response model, plan adjustments, VDOT or race forecasts. The 42/7-day constants are conventional, not fitted to this app's users.

---

# Stride v0.6 — học tải–đáp ứng cá nhân

## Phần đã triển khai

`dist/response-model.mjs` là mô hình hồi quy Ridge đa đầu vào, năm đầu ra độc lập, chạy trong trình duyệt và bundle native. Hệ số được ước lượng từ nhật ký của chính người dùng, không phải bảng hệ số sinh lý cố định hoặc bộ phân loại ghi chú. Không có dữ liệu dân số, dữ liệu giả lập hoặc kết quả do model tự đoán được dùng làm nhãn huấn luyện. Không gọi API hoặc gửi lịch sử ra ngoài thiết bị.

Đầu vào gồm liều thời lượng × RPE mục tiêu của buổi đang xét, loại chạy/sức mạnh, tải thực tế chạy/sức mạnh ba ngày trước, tải thực tế bảy ngày trước, mức mệt/đau mỏi/giấc ngủ buổi sáng, RHR lệch nền, log(HRV/nền), phản hồi chủ động và RPE so với mục tiêu của các buổi gần nhất, cùng số ngày đã ghi nhận hoạt động. Phần lịch sử tải sử dụng RPE thực tế; phần liều buổi tương lai sử dụng RPE mục tiêu vì chưa biết RPE thực tế. Đây là giả định dự báo cần lưu ý khi đánh giá kết quả.

Năm đầu ra:

| Đầu ra | Dữ liệu thật dùng làm nhãn | Khi được học |
| --- | --- | --- |
| RPE toàn buổi | RPE do người dùng nhập sau buổi | Ngay khi lưu buổi đã diễn ra |
| Mệt sáng hôm sau | Check-in fatigue 1–5 | Sau check-in hôm sau |
| Đau mỏi cơ sáng hôm sau | Check-in soreness 0–10 | Sau check-in hôm sau |
| RHR hôm sau lệch nền | RHR đo được, trừ nền cùng nguồn | Sau check-in hôm sau |
| HRV hôm sau so với nền | Log của HRV đo được / nền cùng thiết bị và chỉ số | Sau check-in hôm sau |

Không yêu cầu nhãn văn bản “Quá nhẹ/Quá nặng” để học năm đầu ra này. Nhãn đánh giá người dùng chọn vẫn có thể là một phần phản hồi đầu vào. Dự đoán nhãn của bộ Naive Bayes phụ không trở thành nhãn cho mô hình hồi quy.

## Ghép thời gian và dữ liệu thiếu

Buổi ngày D ghép check-in sáng D với kết quả buổi D và các chỉ số quan sát sáng D+1. Thiếu check-in không tạo ra số đo giả. Mỗi đầu ra có số mẫu riêng; chẳng hạn chỉ có HRV/RHR lịch sử vẫn có thể học đầu ra sinh trắc khi thiếu mức mệt, nhưng không tạo nhãn mệt/đau mỏi thay người dùng.

Không có log không đồng nghĩa ngày nghỉ. Chỉ coi là nghỉ khi người dùng xác nhận hoạt động hôm trước là nghỉ hoàn toàn. Log hoạt động thực tế luôn được ưu tiên khi có. Những ngày bệnh/dấu hiệu bất thường không dùng làm mẫu đáp ứng thông thường; vùng đau vẫn được xử lý bởi quy tắc bảo vệ riêng.

Nền RHR/HRV dùng trung vị của tối đa 28 ngày trước, cần ít nhất 7 số đo cùng nguồn. RHR tách theo trường rhrSource; HRV tách theo thiết bị và RMSSD/SDNN. Khi đổi nguồn, đầu vào khác nguồn được đánh dấu thiếu, đầu ra sinh trắc không trộn nguồn để fit. Không tự tăng liều khi dữ liệu sinh trắc từng có trong lịch sử nay thiếu hoặc chưa đủ nền cho thiết bị mới. Ngưỡng 7 này phục vụ đặc trưng của model; quy tắc HRV cũ dùng 14 ngày vẫn là một lớp riêng.

Giá trị thiếu được bù bằng trung bình của tập huấn luyện, kèm cờ thiếu dữ liệu; không coi thiếu là số 0 hoặc cơ thể đã hồi phục. Chuẩn hóa và bù thiếu được tính lại chỉ từ tập quá khứ cho từng lần kiểm tra.

## Học và kiểm tra

Ridge fit bằng nghiệm hệ phương trình có regularization alpha=8; intercept không bị phạt. Không có bước tải model được huấn luyện sẵn. Dùng tối đa 180 ngày lịch sử. Tham số ban đầu có thể được fit từ 4 quan sát; chưa dùng chúng để tự đổi tải.

Mỗi đầu ra cần ít nhất 24 quan sát, sau đó kiểm tra tám dự báo cuối theo kiểu mở rộng tập quá khứ. Khi dự đoán ngày D, chỉ fit trên buổi diễn ra trước D và nhãn đã quan sát được vào thời điểm sáng D. RPE thật của chính buổi D không được dùng để dự đoán RPE buổi D trong kiểm tra. Check-in sáng D của phản ứng sau buổi D−1 là thông tin đã biết và được phép sử dụng. Dữ liệu có ngày sau thời điểm đánh giá bị loại.

So sánh MAE với cả trung bình quá khứ và giá trị gần nhất/RPE mục tiêu. Chỉ bật đầu ra khi:

- Có đủ 8 dự báo được kiểm tra.
- MAE thấp hơn ít nhất 10% so với mốc đơn giản tốt nhất.
- MAE dưới giới hạn của app: RPE 1,25; fatigue 0,75; soreness 1,5; RHR 4 bpm; HRV 0,18 trên thang log.
- Đầu ra đó có quan sát mới trong 28 ngày qua.

Các số mẫu, ngưỡng sai số và thời hạn trên là lựa chọn triển khai, chưa phải ngưỡng được kiểm định lâm sàng. MAE là sai số hồi cứu theo thời gian, không phải xác suất đúng hoặc độ tin cậy y khoa. Một đầu ra có thể không bao giờ vượt mốc đơn giản; app sẽ hiển thị điều đó và không dùng nó để điều chỉnh tải.

## Từ dự báo tới giáo án

Giáo án gốc 16 tuần vẫn đóng băng. Khi có check-in đầy đủ của ngày hiện tại, engine dựng các phương án thực thi:

- Chạy: giữ buổi, rút thời lượng, tăng nhẹ trong giới hạn, hoặc chuyển tempo/interval sang easy.
- Sức mạnh: giữ buổi, giảm rep/giây giữ, bớt một hiệp mỗi bài, hoặc thêm một hiệp của một bài chính. Engine tính lại thời lượng từ đúng số hiệp/rep; không chỉ đổi con số phút trên thẻ.

Model dự báo các đầu ra đã vượt kiểm tra cho từng phương án, rồi bộ chọn liều so sánh với giới hạn của app. Khi tăng liều, dùng thêm một MAE làm biên thận trọng; không diễn giải biên này thành khoảng tin cậy xác suất. Không tăng nếu quan hệ liều–đáp ứng có dấu trái chiều đáng kể, không đủ lịch sử cùng loại, đầu vào ngoài vùng đã quan sát, có thiếu dữ liệu quan trọng hoặc kết quả không đủ rõ.

Tăng liều còn cần RPE và ít nhất một đầu ra hồi phục cùng vượt kiểm tra, ba buổi cùng loại gần nhất không đau/không quá sức, thể trạng hiện tại phù hợp và đủ lịch sử hoạt động. Giới hạn tăng thêm 5% giai đoạn đầu, 10% giai đoạn sau; buổi C không tự thêm tải. Tuần phục hồi, giới hạn rảnh, giai đoạn quay lại sau đau và các quy tắc bảo vệ không bị model hủy bỏ. Giảm tải bằng model không tự xác nhận hết đau hoặc cho chạy xuyên đau.

Lịch tương lai vẫn hiện đủ giáo án nền. Model xét lại liều khi có check-in của đúng ngày; không giả tạo HRV hoặc mức hồi phục của các tuần chưa diễn ra. Model dự báo đáp ứng ngắn hạn, không được mô tả là đã tìm được tải tối ưu cho thành tích, khả năng chịu đựng của gân/khớp, hoặc nguy cơ chấn thương.

## Kiểm tra và theo dõi trên app

Trang Bộ điều chỉnh hiện số mẫu của từng đầu ra, tình trạng được dùng/chưa được dùng, sai số model và mốc so sánh, tám dự báo/thực tế gần nhất, các hệ số học được và những liều đã xét. Có xuất báo cáo JSON gồm tham số và kiểm tra. Không hiển thị “sẵn sàng 95%”.

Mỗi lần lưu dữ liệu, model được tính lại từ lịch sử; không cộng mẫu trùng khi sửa log/check-in. Có bổ sung/sửa check-in lịch sử với trường không biết được để trống. Dữ liệu v2 cũ vẫn đọc được; backup mới có check-in partial cần v0.6 trở lên để khôi phục. Giữ tối đa 5 revision của mỗi log/check-in. Tự điều chỉnh có thể tắt, trong khi lịch sử vẫn được giữ.

Kiểm tra tự động bao gồm nghiệm Ridge đối chiếu công thức, không nhìn trước tương lai, đổi thiết bị/chỉ số, dữ liệu thiếu, dữ liệu Strava bị loại, mô hình kém hơn baseline bị từ chối, hai lịch sử đáp ứng khác nhau dẫn tới liều khác nhau, thay riêng HRV/RHR đổi dự báo, sửa dữ liệu làm đổi hệ số, lịch sử cũ không tự cấp thêm tải, liều strength thực sự đổi số hiệp/rep, form lịch sử, báo cáo và tắt/bật model. Dữ liệu giả lập chỉ nằm trong test/, không được seed vào app. Chưa đánh giá hiệu quả hoặc độ chính xác trên dữ liệu thật của người dùng trong phiên này; lịch sử thật nằm trên thiết bị người dùng.

## Nguồn đã đối chiếu ngày 25/11/2026

- [Ridge regression — tài liệu chính thức scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Ridge.html): thuật toán hồi quy có regularization.
- [TimeSeriesSplit — tài liệu chính thức](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html): lý do giữ thứ tự thời gian khi kiểm tra. App triển khai vòng kiểm tra theo ngày quan sát, không gọi trực tiếp thư viện.
- [DummyRegressor — tài liệu chính thức](https://scikit-learn.org/stable/modules/generated/sklearn.dummy.DummyRegressor.html): mốc đơn giản để so sánh.
- [Rothschild và cộng sự, 2024](https://pubmed.ncbi.nlm.nih.gov/38900201/): nghiên cứu dự báo hồi phục/HRV cho thấy hiệu quả khác nhau nhiều theo người. Nghiên cứu không xác thực thuật toán, ngưỡng hoặc bộ chọn liều của app này.

Chọn local vì mô hình bảng số liệu này chạy được trực tiếp trên thiết bị, tham số có thể kiểm tra và không cần chuyển dữ liệu sức khỏe ra API. API agent hiện không được dùng hoặc quảng cáo là đã kết nối.

## Bổ sung v0.7: nhiều hoạt động và phân vai

Nguồn log giờ gồm logs[date] cũ và extraLogs[id] có date riêng. Một ngày có nhiều hoạt động được gộp thành một quan sát cho mô hình hồi phục; các kênh liều chạy/sức mạnh/bổ trợ được cộng riêng. RPE của ngày nhiều buổi là trung bình có trọng số thời lượng, không phải kết luận các môn tạo cùng đáp ứng sinh lý. Dự báo một phương án biết cả các buổi còn lại trong ngày qua dayContext. Tổng thời gian rảnh được chia cho cả ngày, không cấp toàn bộ ngân sách riêng cho từng buổi.

activity-role.mjs là mô hình khác phục vụ đối chiếu vai trò thực tế, chỉ dùng dữ liệu manual. Người dùng có thể xác nhận easy/long/quality; từ 12 nhãn chạy và hai vai trò, Gaussian Naive Bayes học theo thời lượng tương đối, RPE, độ cao và nhịp tim nếu có mốc do người dùng cung cấp. Trước đó dùng quy tắc được ghi rõ. Nhãn tự đoán không tự thành dữ liệu dạy; không dùng mẫu cùng ngày/tương lai để phân loại lại chính mẫu đó.

Bộ đối chiếu hoạt động có thể làm nhẹ lịch tương lai sau hoạt động phát sinh nặng trong 2–3 ngày, trong khi mô hình Ridge vẫn đợi check-in đúng ngày để xét liều cá nhân. Các giới hạn và ngưỡng mới là tham số thiết kế, không được xác thực lâm sàng. Dữ liệu API Strava bị loại khỏi cả hai bộ phân tích; OAuth đọc để hiển thị riêng không đồng nghĩa được phép đưa vào AI. Xem STRAVA.md.
