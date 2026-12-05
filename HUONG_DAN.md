# Kết nối MedPulse N4 với SQL Server — Windows Authentication

Gói này dành cho bản MedPulse chạy cục bộ trong VS Code tại `http://127.0.0.1:5173`.
Không áp dụng trực tiếp cho website đã triển khai trên Cloudflare: website trên cloud không thể truy cập `localhost` ở máy Windows của bạn.

## Điều kiện

1. Đã chạy `medpulse_sqlserver.sql` trong SSMS và đã có dữ liệu mẫu.
2. Đã chạy thành công file kiểm tra `sql-server-api/test-sql.cjs` bằng Windows Authentication.
3. Node.js từ 22 trở lên; SQL Server `localhost`; database `MedPulseHealthcareDSS`.

## Bước 1 — Chép file backend

Giải nén gói này ngay tại thư mục gốc `medpulse-healthcare-dss-source`, giữ nguyên cấu trúc thư mục.
Sau đó phải có file:

`medpulse-healthcare-dss-source/sql-server-api/server.cjs`

Không xóa `test-sql.cjs`, `node_modules` hay `package.json` đã có của bạn.

## Bước 2 — Cài thư viện API

Trong Terminal ở thư mục `medpulse-healthcare-dss-source` chạy:

```powershell
cd sql-server-api
npm install express cors --fetch-retries=5 --fetch-timeout=300000
node server.cjs
```

Kỳ vọng: `✅ MedPulse SQL Server API đã kết nối thành công!`

Mở trình duyệt: http://127.0.0.1:3001/api/state

Nếu xuất hiện JSON với `departments`, `arrivals`, `supplies` thì backend đã đọc được SQL Server.

**Quan trọng:** Giữ nguyên Terminal này khi sử dụng web.

## Bước 3 — Chuyển frontend sang API SQL Server

Mở `app/page.tsx` ở thư mục gốc dự án (không phải `sql-server-api`).

**Sao lưu** file `app/page.tsx` trước khi sửa (Copy/Paste trong VS Code và giữ bản dự phòng ở ngoài thư mục `app`).

Nhấn `Ctrl+H` (Replace). Tìm chính xác:

```text
fetch("/api/state"
```

Thay thế bằng:

```text
fetch("http://127.0.0.1:3001/api/state"
```

Chọn **Replace All**. File gốc có đúng **4 vị trí** sử dụng lời gọi này. Nhấn `Ctrl+S`.

Việc thay URL chỉ dành cho bản web chạy trên máy bạn. Để quay lại D1, thay ngược lại.

## Bước 4 — Chạy cả API và website

- Terminal 1 ở `sql-server-api`: `node server.cjs` (cần giữ chạy).
- Terminal 2 ở thư mục `medpulse-healthcare-dss-source`: `npm run dev`.
- Trình duyệt: http://127.0.0.1:5173 — nhấn `Ctrl+Shift+R`.

Từ đây dashboard và các thao tác điều chỉnh giường, nhân sự, vật tư, thiết bị và đơn mua sẽ dùng SQL Server thông qua API Node.js.

## Bước 5 — Kiểm tra thay đổi có lưu

Trong web chọn **Điều phối giường**, thay đổi số giường đang sử dụng của một khoa, lưu lại.
Trong SSMS chạy:

```sql
USE MedPulseHealthcareDSS;
GO
SELECT id, name, beds, occupied FROM dbo.departments ORDER BY id;
SELECT TOP (5) action, detail, created_at FROM dbo.activities ORDER BY id DESC;
```

Nếu số giường và nhật ký thay đổi tương ứng, kết nối đọc/ghi đã hoạt động.

## Khi gặp lỗi

- `Cannot find module 'express'` hoặc `'cors'`: chạy `npm install express cors` bên trong `sql-server-api`.
- `ODBC Driver ... not found`: sửa `driver` trong `sql-server-api/server.cjs` để trùng tên driver đã dùng trong `test-sql.cjs`.
- `ERR_CONNECTION_REFUSED` ở `:3001`: Terminal API chưa chạy hoặc API báo lỗi khởi động.
- Browser báo `Failed to fetch`: kiểm tra Terminal API, địa chỉ `127.0.0.1:3001` và đã Replace All đủ 4 chỗ trong `app/page.tsx`.
- Dữ liệu không hiển thị: mở `http://127.0.0.1:3001/api/state` trước, đọc lỗi trên Terminal API.

**Bảo mật:** API chỉ nghe trên `127.0.0.1` và dùng Windows Authentication. Đây là bản demo trên máy cá nhân, chưa có xác thực người dùng API và không phù hợp triển khai public hoặc dùng với hồ sơ bệnh nhân thật.
