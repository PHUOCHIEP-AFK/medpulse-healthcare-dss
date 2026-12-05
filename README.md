# MedPulse Healthcare DSS

Hệ hỗ trợ ra quyết định điều phối tải bệnh viện, nhân sự và vật tư y tế. Xem phạm vi nghiệp vụ trong [tài liệu đồ án nhóm 4](docs/do-an-N4.md).

## Local SQL Server development

Requires Node.js >=22.13.0. Configure sql-server-api/.env using .env.example; preserve existing credentials. If dependencies are missing, run npm.cmd ci at the project root and npm.cmd --prefix sql-server-api ci.

```powershell
npm.cmd run db:check
npm.cmd run dev:sql
```

Stop the existing frontend with Ctrl+C before running dev:sql. This command starts the SQL API first, reuses an existing ready API when available, and starts the frontend at http://127.0.0.1:5173. The browser calls /api/sql/state; the local Vite proxy forwards GET and POST to 127.0.0.1:3001. This proxy applies to development only.

Alternatively, run npm.cmd run api and npm.cmd run dev in separate terminals. Restart the frontend after editing Vite configuration. Using npm.cmd avoids PowerShell execution policy restrictions on npm.ps1.

### Đăng nhập và phân quyền

Ở lần khởi động API đầu tiên, thêm `MEDPULSE_ADMIN_USER=admin` và `MEDPULSE_ADMIN_PASSWORD` vào `sql-server-api/.env`. Chọn mật khẩu từ 12 đến 128 ký tự. API dùng cấu hình này khi chưa có tài khoản trong SQL Server. Sau khi tạo tài khoản Ban điều hành, có thể xóa mật khẩu khởi tạo khỏi tệp. Đổi mật khẩu và phân quyền tại **Tài khoản & phân quyền**.

Người dùng mới chọn **Đăng ký tài khoản** ở trang đăng nhập. Sau đó, Ban điều hành mở **Tài khoản & phân quyền**, chọn **Cấp quyền** cho tài khoản đang chờ và lưu vai trò. Tài khoản có thể đăng nhập ngay sau khi được cấp quyền.

| Vai trò | Phạm vi nghiệp vụ |
| --- | --- |
| Ban điều hành | Xem đủ bảy nhóm nghiệp vụ, cấu hình tham số, quản lý tài khoản và duyệt mua |
| Trưởng khoa | Tổng quan, tiếp nhận, tải giường, xem thiết bị, báo cáo và dự báo |
| Điều dưỡng trưởng | Hồ sơ nhân sự, bố trí theo ca và đánh giá thiếu hụt |
| Thủ kho / bộ phận dược | Nhập xuất, định mức kho, lập đề xuất và xác nhận hàng đã duyệt |
| Quản lý thiết bị | Theo dõi trạng thái, mức sử dụng và lịch bảo trì |

SQL API tạo thêm bảng tài khoản, tham số và hồ sơ nhân sự khi cần. Mật khẩu lưu dưới dạng băm. Phiên đăng nhập hết hạn sau 8 giờ hoặc khi khởi động lại API. Tài khoản đổi vai trò hoặc mật khẩu cần đăng nhập lại.

SQL Server Authentication and TCP/IP must be enabled. DB_SERVER specifies the machine. Optionally set DB_PORT=1433 for a fixed port, or DB_INSTANCE=SQLEXPRESS for a named instance (requires SQL Browser); choose only one. DB_ENCRYPT and DB_TRUST_SERVER_CERTIFICATE default to true for local development.

The application reads existing database tables. An empty arrivals table gives zero arrivals and no historical arrival series. The API does not overwrite existing data or automatically seed SQL Server.
