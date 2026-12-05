# MedPulse — Healthcare DSS N4

**Hệ thống hỗ trợ ra quyết định Điều phối Tải bệnh viện & Vật tư Y tế.**

Đồ án trình diễn với giao diện tiếng Việt, dữ liệu giả lập, cơ sở dữ liệu Cloudflare D1, các nghiệp vụ lưu trữ và thuật toán thống kê DSS giải thích được. Sử dụng cho học tập, không dùng trong điều hành y tế thật.

**Phân hệ:** Tổng quan · Điều phối giường · Nhân sự & ca trực · Kho thuốc/vật tư · Thiết bị y tế · Báo cáo DSS · Dự báo & đề xuất.

**Cấu trúc nguồn chính:**

- app/page.tsx — shell ứng dụng, điều hướng, hộp thoại nhập liệu.
- app/api/state/route.ts — API đọc và cập nhật dữ liệu.
- components/dss-dashboard.tsx — tổng quan, cảnh báo, dự báo, mô phỏng.
- components/dss-operations.tsx — các phân hệ vận hành và báo cáo.
- lib/dss.ts — các công thức dự báo, đánh giá rủi ro và gợi ý mua.
- lib/seed.ts — dữ liệu demo dùng khi cơ sở dữ liệu trống.
- db/schema.ts — 7 bảng D1/Drizzle.
- docs/do-an-N4.md — đặc tả đề tài, sơ đồ quan hệ, thuật toán và kế hoạch kiểm thử.

**Cài đặt cục bộ:** npm ci, npm run db:generate, npm run build. Áp migration trong drizzle/ bằng Wrangler D1 local trước khi chạy môi trường local. Khi dùng Sites, migration được áp trong quá trình xuất bản.

## Kết nối SQL Server cục bộ

API demo trong `sql-server-api/` dùng SQL Server Authentication, mặc định kết nối `localhost` và database `MedPulseHealthcareDSS`. Sao chép `sql-server-api/.env.example` thành `sql-server-api/.env`, điền mật khẩu SQL Server của bạn vào `DB_PASSWORD`, rồi chạy từ thư mục gốc:

```powershell
Copy-Item sql-server-api/.env.example sql-server-api/.env
node --env-file=sql-server-api/.env sql-server-api/server.cjs
```

`.env` không được đưa vào Git. Có thể thay `DB_SERVER`, `DB_DATABASE` hoặc `DB_USER` trong file này để khớp cấu hình SQL Server của bạn. Kết nối bật mã hóa và tin cậy chứng chỉ máy chủ cục bộ như trong cấu hình SSMS được cung cấp.

## Ghi chú về nền tảng Vinext/Sites

Dự án phát triển trên Vinext full-stack starter, dùng Cloudflare D1 và Drizzle.

## Prerequisites

- Node.js `>=22.13.0`
- Portable: Windows, macOS, or Linux; no Bash required
- Managed Linux: managed Linux runtime with Bash, `flock`, `curl`, `sha256sum`, and GNU `timeout`
- Git and `tar` (including Windows `tar.exe`) are required for publishing; portable publication does not require Bash

## Sites Lifecycle

The Sites initializer copies the shared starter and selects managed-linux only when `SITES_MANAGED_LINUX_CONTAINER=1`; otherwise it selects portable. It saves the selection only in ignored `.sites-runtime/execution-profile.json`. Both profiles copy/configure first, then use the plugin's separate `install-dependencies.mjs` step to measure installation independently. Edit source under `app/` and follow the Sites skill for installation, preview, builds, and publishing.

Run `node <plugin-root>/scripts/configure-execution-profile.mjs` only when the profile is unknown for the current checkout and environment. Profile changes do not alter tracked source or require reinstalling otherwise-valid dependencies; restart an existing preview to use the new selection. Do not commit or upload `.sites-runtime/`.

This starter does not use `wrangler.jsonc`.

Publish archives outside the source checkout or under its ignored `outputs/` directory. Local `.env*`, `.dev.vars*`, TypeScript build state, and tool runtime directories are ignored; keep the hosting manifest, migrations, and authored scripts in source control.

`install:ci` runs `npm ci` once against the shared lockfile, disables parent-workspace discovery, and includes required dev/optional dependencies despite production/omit settings. Sharp defaults to prebuilt binaries unless explicitly configured otherwise. Do not overlap installers.

- **Portable:** Preserve host HOME, npm cache, registry, proxy, temporary paths, retry/concurrency settings, and lifecycle-script policy. Use `--prefer-offline --no-audit --no-fund`.
- **Managed Linux:** Use the existing project-local HOME/cache/tmp setup and Linux install lock, tarball preflight, and timeout. Restore the image-seeded npm cache only when its lockfile hash matches; retain network fallback. Builds keep their existing timeout. These helpers are not invoked by the portable profile.

`scripts/sites-env.mjs` preserves the caller's HOME, npm cache, proxy, XDG, and temporary-directory configuration while defaulting Wrangler and Miniflare state to the checkout. If npm reports an unwritable cache, select a writable path with `npm_config_cache` for that install. The `dev` and `start` scripts also keep Wrangler logs inside the checkout. Generated `.sites-runtime/` and `.wrangler/` directories are disposable and ignored by Git.

On portable, `npm run dev` uses `vinext dev` with HMR, starting at port 5173. Vinext records the running server in ignored `.vinext/` state, rejects an ordinary duplicate launch, and recovers stale state after a stopped process; exactly simultaneous starts can race. Pass `--port <port>` or `--hostname <host>` after `npm run dev --` when needed; keep portable previews on loopback.

For managed Linux browser QA, follow the Sites skill's managed preview reference. The daemon runs the project's Vite dev script with `--host 0.0.0.0 --port 4173 --strictPort`; use the CLI's returned URL. The ignored local profile survives the daemon's cleared environment.

The portable profile simulates ChatGPT sign-in only for loopback development requests. Visit `/signin-with-chatgpt?return_to=/` to sign in as `local_seedy` (`seedy@sites.test`, display name `Seedy`) and `/signout-with-chatgpt?return_to=/` to sign out. The development cookie preserves that identity across server restarts. Mock auth is disabled in the managed-linux profile and is not included in production builds; hosted authentication remains dispatch-owned.

The Worker uses `vinext/server/fetch-handler`, including Vinext's config-aware image handling. After building, `npm start` runs that Worker locally through Wrangler on `127.0.0.1`, sharing `.wrangler/state` with dev preview and local D1 migrations; it does not deploy the site or simulate sign-in. Use the URL printed by the server. Pass `npm start -- --port <port>` to select a different built-preview port.

Local previews use Miniflare's placeholder `Request.cf` metadata without a network lookup. Set `CLOUDFLARE_CF_FETCH_ENABLED=true` to opt into fetching preview metadata; this setting does not change hosted request metadata.

Local tool usage metrics are disabled by default. Set `WRANGLER_SEND_METRICS=true` to opt in.

## Included Shape

- edit site code under `app/`
- `app/chatgpt-auth.ts` provides optional dispatch-owned ChatGPT sign-in helpers
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `worker/index.ts` is the production Worker entrypoint and preserves request-scoped connector bindings
- `scripts/vite/` contains the maintained Vite integrations and the vendored Sites plugin license
- `scripts/connector-preview/` contains the local connector preview Worker and session helpers
- the remaining `scripts/` files select execution profiles and run installation, development, and builds; the plugin's helpers orchestrate the Sites lifecycle
- `dist/` contains generated deployment output; `.vinext/`, `.wrangler/`, and `.sites-runtime/` contain ignored local tool state
- `db/index.ts` reads the D1 binding from the Cloudflare Worker environment
- `db/schema.ts` starts intentionally empty
- `@cloudflare/workers-types` provides Worker types; `cloudflare-env.d.ts` declares optional `DB`/`BUCKET` bindings—update these declarations if binding names change
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Use it as the durable user key; use email and name for display or contact purposes.

SIWC-authenticated workspace sites may also receive `oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty `name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by `oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use the returned `userId` as the stable user key for user-owned records; do not use email as a durable identifier.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send anonymous visitors through Sign in with ChatGPT.
- In a Server Component, start sign-in with `<a href={chatGPTSignInPath(returnTo)} target="_top">`. The auth helper module is server-only; do not import it into a Client Component.
- Do not use `fetch`, XHR, a client-side router, or a framework link that can prefetch the sign-in route. SIWC must start as a top-level navigation.
- Never request the AuthAPI authorization endpoint directly. The dispatch-owned `/signin-with-chatgpt` route must start the SIWC flow.
- Use `chatGPTSignOutPath(returnTo)` for browser sign-out links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the OAuth cookies, and identity header injection. Do not implement app routes for those reserved paths. Routes that do not import and call the helper remain anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the Sites hosting platform's access policy controls for workspace-wide restrictions, or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write actions tied to the current ChatGPT user. Leave public content anonymous.

## Local D1 migrations

For a D1-backed local preview, generate SQL with `npm run db:generate`. Build once through the Sites skill's build entrypoint (or `npm run build` for standalone use) to generate `dist/server/wrangler.json`, rebuilding if bindings change. From the project root, apply each pending migration in order:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
```

Replace the filename with the pending migration and `DB` with your D1 binding name if different. Use `.wrangler/state`, not `.wrangler/state/v3`; Wrangler adds the versioned directories. Do not replay migrations already applied locally. This updates only the preview database; publishing applies production migrations separately.

## Diagnostic Commands

- `npm run install:ci`: perform the one locked dependency install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: preview the built Worker locally with D1/R2 support
- `npm run db:generate`: generate Drizzle migrations after schema changes

When using the Sites plugin, follow its skill instructions for installation, builds, and publishing. These npm commands remain available for standalone use.

The portable build runs Vinext directly without a host `timeout` command. The managed-linux build uses `scripts/build-verified.sh` and its existing `SITES_BUILD_TIMEOUT` setting.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)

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
