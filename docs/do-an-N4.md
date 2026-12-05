# Đề tài N4 — Healthcare DSS

Hệ thống hỗ trợ ra quyết định điều phối tải bệnh viện và vật tư y tế.

## 1. Mục tiêu và phạm vi

Xây dựng một web app hỗ trợ ban quản lý bệnh viện theo dõi tiếp nhận bệnh nhân, công suất giường, nhân sự ca trực, tồn kho và thiết bị; đồng thời đưa ra cảnh báo, dự báo cùng đề xuất phân bổ nguồn lực.

**Phạm vi MVP:** ứng dụng có cơ sở dữ liệu và các thao tác cập nhật thật trên dữ liệu tổng hợp giả lập. Không dùng bệnh án hay thông tin nhận diện người bệnh. Dự báo là quy tắc thống kê minh họa, không phải mô hình AI đã được kiểm định. Không dùng để điều phối lâm sàng thực tế.

## 2. Các bài toán quyết định

1. Khoa nào có nguy cơ quá tải giường ngày mai?
2. Ca nào cần cân nhắc thêm bác sĩ hoặc điều dưỡng?
3. Vật tư nào không đủ dùng qua thời gian giao hàng, nên mua bao nhiêu?
4. Thiết bị nào sử dụng quá cao hoặc đang bảo trì?
5. Phân bố tiếp nhận theo khoa, ngày và ca trực ra sao?

## 3. Yêu cầu chức năng

| Mã | Phân hệ | Chức năng |
| --- | --- | --- |
| F01 | Tổng quan | 4 KPI, biểu đồ 14 ngày, tải giường, phân bố ca, cảnh báo, nhật ký |
| F02 | Giường bệnh | Theo dõi công suất hiện tại và dự kiến, cập nhật số giường đang dùng |
| F03 | Nhân sự | Lịch trực hôm nay/ngày mai, so nhu cầu mô phỏng, chỉnh số nhân sự phân công |
| F04 | Vật tư | Tìm kiếm, lọc, nhập/xuất, cảnh báo thiếu, tạo đơn mua, xử lý đơn |
| F05 | Thiết bị | Hiệu suất, trạng thái và lịch bảo trì |
| F06 | Báo cáo | Thống kê theo khoa/ca cho 7 hoặc 14 ngày, xuất CSV |
| F07 | DSS | Dự báo ngày mai, đề xuất theo ngưỡng và giải thích cơ sở |
| F08 | Kiểm toán | Dữ liệu lưu D1 và nhật ký thao tác |

## 4. Kiến trúc

- Giao diện: React + TypeScript, Vinext, Recharts, CSS responsive.
- Server: API route /api/state.
- CSDL: Cloudflare D1 (SQLite) + Drizzle ORM.
- Hosting: Sites/Cloudflare Workers, private.
- Có 7 bảng: departments, arrivals, shifts, supplies, equipment, purchase_orders, activities.

Quan hệ cơ sở dữ liệu:

- departments 1–N arrivals: mỗi khoa có nhiều thống kê tiếp nhận theo ngày và ca.
- departments 1–N shifts: mỗi khoa có nhiều ca trực.
- departments 1–N equipment: thiết bị thuộc khoa.
- supplies 1–N purchase_orders: mỗi loại vật tư có các đơn mua.
- activities lưu hành động đã thực hiện.

## 5. Công thức DSS

### 5.1. Dự báo lượt đến

Baseline = 0,65 × trung bình 3 ngày gần nhất + 0,35 × trung bình 7 ngày trước đó.

Lượt dự báo = làm tròn (baseline × hệ số thứ trong tuần). Hệ số giả lập: CN 0,94; T2 1,07; T3 1,03; T4 1,02; T5 1,05; T6 1,08; T7 0,96.

### 5.2. Dự báo giường

Nhập viện dự kiến = lượt đến dự báo × tỷ lệ nhập viện giả định.

Xuất viện dự kiến = số giường đang dùng / thời gian nằm trung bình.

Giường ngày mai = max(0, giường hiện tại + nhập viện dự kiến − xuất viện dự kiến).

Ngưỡng demo: dưới 85% bình thường; 85–94% theo dõi; từ 95% nguy cơ cao. Công suất dự báo có thể vượt 100% để thể hiện thiếu giường.

### 5.3. Nhân sự theo ca

Tỷ trọng lượt đến theo ca: Sáng 46%, Chiều 35%, Đêm 19%.

Tải ca quy đổi = lượt đến dự kiến theo ca + 70% số bệnh nhân đang nằm (hệ số giả định).

Nhu cầu bác sĩ/điều dưỡng = làm tròn lên (tải ca quy đổi / định mức mô phỏng).

Định mức demo: một bác sĩ cho 11 lượt, một điều dưỡng cho 6 lượt; ICU là 6 và 3 lượt. Thiếu hụt = max(0, nhu cầu − nhân sự phân công). Đây **không phải tiêu chuẩn định biên y tế chính thức**.

### 5.4. Mua vật tư

Số ngày đủ dùng = tồn kho / tiêu hao trung bình/ngày.

Tồn mục tiêu = max(tồn tối thiểu, tiêu hao trung bình × (thời gian giao hàng + 5 ngày dự phòng)).

Số lượng đề xuất = max(0, làm tròn lên (tồn mục tiêu − tồn hiện tại)).

Chi phí = số lượng đề xuất × đơn giá giả lập. Đơn mua chỉ là đề xuất nội bộ, không chuyển đến nhà cung cấp.

## 6. Các thao tác API

| Phương thức | Thao tác | Kết quả |
| --- | --- | --- |
| GET /api/state | Đọc | Toàn bộ dữ liệu tổng hợp phục vụ dashboard |
| POST seed | Khởi tạo | Nạp dữ liệu mô phỏng một lần khi CSDL trống |
| POST beds | Cập nhật | Số giường đã dùng; chặn vượt tổng giường |
| POST shift | Cập nhật | Số bác sĩ/điều dưỡng của ca |
| POST stock | Giao dịch | Nhập/xuất kho; chặn số lượng tồn âm |
| POST order | Tạo | Đề xuất mua sắm chờ duyệt |
| POST approve | Xử lý | Duyệt, nhận, hủy; khi nhận hàng cộng tồn |
| POST equipment | Cập nhật | Hiệu suất và tình trạng máy |

## 7. Kiểm thử chấp nhận

| Mã | Kịch bản | Mong đợi |
| --- | --- | --- |
| T01 | Mở lần đầu | Tự sinh dữ liệu mẫu, hiển thị dashboard |
| T02 | Cập nhật giường khoa Cấp cứu | KPI, công suất, cảnh báo, nhật ký thay đổi |
| T03 | Nhập 100 khẩu trang N95 | Tồn tăng 100, cảnh báo tính lại |
| T04 | Xuất vượt tồn | API từ chối, không âm kho |
| T05 | Đề xuất mua 200 đơn vị | Đơn chờ duyệt, đúng số lượng và chi phí |
| T06 | Duyệt → nhận hàng | Trạng thái chuyển, tồn cộng đúng một lần |
| T07 | Điều chỉnh ca ngày mai | Thiếu hụt nhân lực tính lại |
| T08 | Chuyển máy sang bảo trì | Tạo cảnh báo thiết bị |
| T09 | Xuất báo cáo 7 ngày | CSV đúng các cột và dữ liệu Unicode |
| T10 | Màn hình điện thoại | Menu, bảng, modal hiển thị phù hợp |

## 8. Giới hạn và hướng phát triển

- Bản hiện tại chỉ dùng số liệu tổng hợp giả lập và không kết nối hệ thống quản lý bệnh viện.
- Dự báo chưa được huấn luyện và đánh giá trên dữ liệu thực; bổ sung pipeline dữ liệu, chia tập theo thời gian, đo MAE/WAPE và so với baseline trước khi gọi là AI dự báo.
- Lịch trực mới mô hình hóa số người, chưa có ràng buộc danh tính, kỹ năng, ngày nghỉ, ca liên tiếp hoặc quy định làm việc.
- Trước vận hành thực tế cần phân quyền nghiệp vụ, xác thực API, cơ chế audit bất biến, transaction chống cập nhật đồng thời và kiểm định an toàn.
- Cần báo cáo khoảng bất định, hiệu chỉnh theo tình hình dịch bệnh và quy trình phê duyệt bởi con người.

## 9. Dàn ý báo cáo đồ án

1. Mở đầu: bối cảnh, mục tiêu và phạm vi.
2. Cơ sở lý thuyết DSS, quản trị tài nguyên, dự báo và tồn kho.
3. Phân tích yêu cầu, actor, use case và luồng nghiệp vụ.
4. Thiết kế hệ thống, ERD, API, giao diện và quy tắc DSS.
5. Hiện thực chức năng và công nghệ.
6. Kiểm thử, kết quả đánh giá, sai số dự báo, hạn chế.
7. Kết luận và hướng phát triển tích hợp AI.
