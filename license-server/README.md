# Cartoon Studio License Server (Standalone)

Thư mục này là khung máy chủ cấp phép độc lập (tách riêng khỏi bản cài đặt khách hàng) theo đặc tả `CartoonStudio_Commercial_Build_License_Implementation_v2.md`.

## Triển khai nhanh trên VPS riêng (PostgreSQL + HTTPS)
1. Cài dependencies trong thư mục này:
   ```bash
   cd license-server
   npm install
   ```
2. Khởi tạo cơ sở dữ liệu PostgreSQL:
   ```bash
   psql "$DATABASE_URL" -f db/schema.sql
   ```
   Khóa quyền sửa/xóa trên bảng audit `license_events`:
   ```sql
   REVOKE UPDATE, DELETE ON license_events FROM <app_role>;
   ```
3. Sinh cặp khóa Ed25519 (chỉ chạy trong môi trường tin cậy, không commit `*-private.pem`):
   ```bash
   npm run keygen -- 2026-12
   ```
   - Đặt nội dung private key vào biến môi trường `LICENSE_SIGNING_PRIVATE_KEY_PEM` (hoặc KMS) trên VPS.
   - Chép nội dung file `keys-output/2026-12-public-entry.json` vào `resources/license-public-keys.json` của ứng dụng Cartoon Studio.
4. Cấu hình biến môi trường trên VPS:
   - `DATABASE_URL=postgres://...`
   - `LICENSE_SIGNING_KID=2026-12`
   - `LICENSE_SIGNING_PRIVATE_KEY_PEM="-----BEGIN PRIVATE KEY-----\n..."`
   - `ADMIN_API_TOKEN=<mã quản trị mạnh, bảo vệ sau VPN/IP allowlist + MFA>`
   - `LEASE_TTL_HOURS=72` (hoặc `24`)
   - `LEASE_REFRESH_HOURS=12`
   - `MIN_APP_VERSION=1.0.0`
5. Chạy sau Reverse Proxy HTTPS (Caddy/Nginx) và cấu hình `LICENSE_SERVER_URL=https://license.yourdomain.com`, `LICENSE_ENFORCEMENT=required` trên bản phát hành thương mại của Cartoon Studio.
