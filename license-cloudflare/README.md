# Cartoon Studio License Server + Web Admin (Cloudflare Workers + D1)

Máy chủ cấp phép Ed25519 và giao diện Web Admin quản lý key chạy **miễn phí trên Cloudflare Free Tier** (Workers + D1 + Static Assets).

## 1. Cài đặt & Chạy thử tại máy (Local)
```bash
cd license-cloudflare
npm install
npm run d1:migrate:local
```

Tạo tệp `.dev.vars` (đã gitignore) để chạy local với `npm run dev`:
```env
ADMIN_API_TOKEN="admin-secret-local"
LICENSE_SIGNING_PRIVATE_KEY_PEM="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
```
(Sinh cặp khóa Ed25519 bằng `cd ../license-server && npm run keygen -- 2026-12` rồi copy public key vào `../resources/license-public-keys.json`).

Khởi chạy local:
```bash
npm run dev
```
Mở Web Admin tại `http://127.0.0.1:8787`.

## 2. Deploy miễn phí lên Cloudflare
```bash
npx wrangler login
npx wrangler d1 create cartoon-studio-licenses
```
Copy `database_id` vào `wrangler.toml`, sau đó chạy:
```bash
npm run d1:migrate:remote
npx wrangler secret put ADMIN_API_TOKEN
npx wrangler secret put LICENSE_SIGNING_PRIVATE_KEY_PEM
npm run deploy
```

## 3. Bảo vệ trang Admin
- Bật **Cloudflare Zero Trust → Access** cho domain Worker của bạn (miễn phí tới 50 user) để chỉ email của bạn mới truy cập được giao diện Web Admin.
- Trên app `RenderVidTool`, đặt `LICENSE_SERVER_URL="https://<your-worker>.workers.dev"`.
