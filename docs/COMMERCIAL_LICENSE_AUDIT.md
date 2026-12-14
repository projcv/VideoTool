# Đối chiếu Repository với Đặc tả Build Thương Mại & License (Mục 17)

Tài liệu này ghi nhận kết quả kiểm tra thực tế từng hạng mục trong **Mục 17** của đặc tả `CartoonStudio_Commercial_Build_License_Implementation_v2.md` trên mã nguồn hiện tại của dự án.

## 1. Branch, Package Manager, Node và Electron
- **Git branch trong workspace hiện tại:** *Chưa xác nhận* (môi trường workspace hiện tại không có thư mục `.git`; cần kiểm tra trực tiếp trên máy quản trị repo bằng `git rev-parse --abbrev-ref HEAD`).
- **Package manager / lockfile:** Có tệp `bun.lock`; các script trong `package.json` chạy bằng `npm` (`npm run dev`, `npm run build`, `npm run start`, `npm test`, `npm run lint`).
- **Node.js đang chạy:** `v22.23.5`.
- **Electron:** **Chưa có trong dự án.** Dự án hiện là ứng dụng **Node.js + Express (`server.ts`) + Vite + React + TypeScript + PixiJS v8 + Three.js + Remotion + FFmpeg + VieNeu-TTS (FastAPI Python)** chạy qua `tsx server.ts` ở cổng `3000` (mở trình duyệt qua `start-local.bat` trên Windows). Không có `electron`, `electron-builder`, `@electron/fuses`, `src/main` hay `src/preload`.

## 2. Công cụ Build & Đóng gói
- **Hiện tại:** `vite` (`vite build` xuất ra `dist/`), chạy server sản xuất bằng `NODE_ENV=production tsx server.ts`.
- **Electron Builder / Ký số Windows:** Chưa có sẵn trước khi tích hợp; đã bổ sung khung cấu hình `electron-builder.yml`, `scripts/build/fuses.ts`, `scripts/build/scan-secrets.ps1`, `scripts/build/verify-package.ps1` và `scripts/build/release.ps1` để sẵn sàng khi bọc vỏ Electron hoặc đóng gói thương mại Windows.

## 3. Backend HTTP nội bộ & Danh sách toàn bộ Route
- Dự án hiện dùng **Express HTTP nội bộ (`server.ts`)** — chưa có `ipcMain.handle/on` do chưa dùng Electron.
- **Toàn bộ API routes thực tế trong `server.ts`:**
  - Hệ thống & License (công khai theo allowlist):
    - `GET /api/health` *(mới bổ sung)*
    - `GET /api/system/capabilities`
    - `GET /api/license/status`, `POST /api/license/activate`, `POST /api/license/validate`, `POST /api/license/heartbeat`, `POST /api/license/deactivate` *(mới bổ sung)*
  - Dự án & Kho tài nguyên:
    - `GET/POST /api/projects`, `GET/PUT/DELETE /api/projects/:id`, `POST /api/projects/:id/duplicate`
    - `POST /api/projects/:id/backgrounds/upload`, `GET /api/projects/:id/backgrounds/:file`
    - `GET/PUT /api/library`, `POST /api/library/upload-asset`, `GET /api/library/assets/:file`
  - TTS (VieNeu local & Gemini dự phòng):
    - `POST /api/projects/:id/tts/check-cache`
    - `POST /api/projects/:id/tts/save-local`
    - `POST /api/projects/:id/tts/gemini`
    - `GET /api/projects/:id/audio/:file`
    - `GET /api/local-tts/health`, `GET /api/local-tts/voices`, `POST /api/local-tts/synthesize` *(proxy xác thực token mới bổ sung)*
  - Render & Export (FFmpeg + Remotion):
    - `POST /api/projects/:id/export/init`
    - `POST /api/projects/:id/export/:jobId/frame`
    - `POST /api/projects/:id/export/:jobId/frames`
    - `POST /api/projects/:id/export/:jobId/finish`
    - `POST /api/projects/:id/export/:jobId/cancel`
    - `POST /api/projects/:id/export/remotion/start`
    - `GET /api/projects/:id/export/remotion/:jobId/status`
    - `POST /api/projects/:id/export/remotion/:jobId/cancel`
    - `GET /api/projects/:id/out/:file`
- **Ghi chú:** Hàm `generateScriptWithGemini` và `extendScriptWithGemini` có tồn tại trong `src/server/geminiService.ts` nhưng hiện chưa gắn route HTTP riêng; kịch bản đang được nhập/tạo theo chuẩn JSON.

## 4. Vị trí đọc/lưu Gemini API Key & Lịch sử Git
- `GEMINI_API_KEY` **chỉ** được đọc phía server trong `src/server/geminiService.ts` (`process.env.GEMINI_API_KEY`) và kiểm tra tồn tại trong `src/server/ffmpegService.ts` (`detectCapabilities`).
- **Không** có biến `VITE_*` chứa secret, **không** hard-code khóa `AIza...` hay `PRIVATE KEY` nào trong mã nguồn đang hoạt động.
- **Lịch sử git / `gitleaks`:** *Chưa xác nhận* (container hiện không có `.git` và không cài `gitleaks` — chủ dự án cần chạy `gitleaks detect --source .` trên repo Git cục bộ/CI trước khi phát hành).

## 5. Cách khởi chạy Python TTS (VieNeu-TTS) & Model
- Khởi chạy tự động bởi `src/server/localTtsService.ts` bằng `spawn(pythonBin, ['-m', 'uvicorn', 'services.tts.app:app', '--host', host, '--port', String(port)], { shell: false, windowsHide: true })` (mặc định `127.0.0.1:8000`).
- Đường dẫn Python ưu tiên: `VIENEU_PYTHON_PATH` -> `services/tts/.venv/...` -> `.venv/...`.
- Model/assets VieNeu đặt trong `services/tts/vieneu/assets/` và cache tải về của HuggingFace/PyTorch (cần kiểm tra lại điều khoản thương mại của model weights trước khi phân phối).
- Đã tích hợp **token phiên nội bộ (`VIENEU_API_TOKEN`)** sinh ngẫu nhiên mỗi lần khởi động từ `localTtsService.ts`, truyền qua `env` tới `services/tts/app.py`, đồng thời hỗ trợ proxy qua `/api/local-tts/*` để token không lộ ra trình duyệt.

## 6. FFmpeg (Nguồn, Bản build, Cách gọi)
- Cách gọi: `spawn(getFfmpegBin(), args, { shell: false })` và `execFile` trong `src/server/ffmpegService.ts` (không dùng `fluent-ffmpeg`).
- Nguồn/loại build FFmpeg trên máy khách: lấy từ `FFMPEG_PATH` hoặc `ffmpeg` trong `PATH` hệ thống; mặc định bộ mã hóa dùng `libx264` (GPL) kèm hỗ trợ `h264_nvenc`, `h264_qsv`, `h264_videotoolbox`.
- **Lưu ý thương mại (Mục 14):** Nếu đóng gói kèm binary `ffmpeg.exe`, cần chốt sử dụng build **LGPL** (chuyển mặc định sang encoder phần cứng / `h264_mf` + fallback) hoặc tuân thủ đầy đủ nghĩa vụ GPL.

## 7. Sourcemap & Electron Renderer Security
- **Trước tích hợp:** `vite.config.ts` chưa khai báo tường minh `build.sourcemap: false`. **Đã cập nhật:** `build: { sourcemap: false, minify: 'esbuild' }`.
- `nodeIntegration` / `contextIsolation`: Chưa áp dụng vì dự án chưa bọc Electron (khi thêm Electron cần cấu hình bắt buộc `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` và chạy `scripts/build/fuses.ts`).

## 8. Cơ chế Cập nhật, Phiên bản & Changelog
- `package.json` hiện mang tên `react-example`, version `0.0.0` (chưa có `electron-updater` và chưa có `CHANGELOG.md`).
- Đã bổ sung hỗ trợ so sánh phiên bản tối thiểu (`minApp` semver) ngay trong bộ kiểm tra lease (`src/server/license/leaseVerifier.ts`) để sẵn sàng buộc nâng cấp khi phát hành bản thương mại.

## 9. `.gitignore` và Quét Secret
- Đã bổ sung đầy đủ các mẫu lọc bản build thương mại và tệp khóa bí mật vào `.gitignore`: `dist-commercial/`, `release/`, `out/`, `*.map`, `**/private.pem`, `**/*.p12`, `**/*.pfx`, `**/*.key`, `resources/tts/models/`, `.cartoon-studio/`.
- Kết quả quét tệp hiện tại: Không phát hiện khóa bí mật thật trong working tree. Quét toàn bộ lịch sử git bằng `gitleaks`: *Chưa xác nhận* (cần chạy trên máy chứa repo `.git`).

## 10. Các quyết định Chủ dự án cần chốt trước khi phát hành thương mại
1. **Hình thức đóng gói Windows:** Giữ mô hình Node.js + Local Web App hiện tại hay bọc vỏ **Electron (`electron-builder` + NSIS + Fuses)**?
2. **Chính sách Lease TTL (offline tối đa):** Chọn **72 giờ** (mặc định đang cấu hình) hay **24 giờ** (thu hồi nhanh hơn)?
3. **Mô hình Gemini AI:** Dùng **License Server Proxy** (đã hỗ trợ qua `LICENSE_AI_PROXY_ENABLED=1` & `license-server/src/routes/aiRoutes.ts`) hay **BYOK** (người dùng tự nhập API key)?
4. **Hạ tầng License Server:** Tên miền (`https://license.yourdomain.com`), VPS + PostgreSQL + Redis + chứng chỉ ký số Windows (OV/EV hoặc Azure Trusted Signing) — *chưa xác nhận*.
5. **Thanh toán tự động:** Có dùng webhook thanh toán không và chọn cổng thanh toán nào (SePay, PayOS, Stripe, Lemon Squeezy...) — *chưa xác nhận*.
