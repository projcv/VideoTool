# Cartoon Studio (RenderVideoTool)

Công cụ sản xuất video hoạt hình & giải thích nguyên lý dạng dọc **9:16 (1080×1920, 30 fps)** bằng tiếng Việt hoàn toàn **tất định (deterministic)**. Phiên bản **v3.2** tích hợp hệ sinh thái **Style Pack đa Look** (6 phong cách hình ảnh từ Tầng 0 đến Tầng 3), **âm thanh 48kHz dùng chung có auto-ducking & SFX**, **phụ đề Karaoke tiếng Việt từng từ**, **16 bối cảnh (gồm 7 bối cảnh Việt Nam chuyên biệt)**, **6 hiệu ứng thời tiết** và **hệ thống QA mở rộng**.

---

## Tính năng chính (v3.2)

1. **Tab Tạo video & Studio Phong cách (`StyleStudioPanel`)**
   - Chọn nhanh **4 Combo phong cách 1-chạm** hoặc tự phối **6 Look** (`classic`, `paper-cut`, `diagram-math`, `riso`, `painted-depth`, `crosshatch`), **9 chủ đề nội dung**, **5 công thức kể chuyện**, **4 gói Camera**, **6 kiểu phụ đề**, **6 gói nhạc nền** và **SFX tự động**.
   - Xem trước ảnh thu nhỏ render bằng chính engine PixiJS v8 và cảnh báo xung đột gói tức thì.
   - Xuất tệp yêu cầu `.txt` chuẩn v3.2 (nhúng đầy đủ dàn nhịp kể chuyện & hướng dẫn chủ đề) và chạy pipeline 1-chạm từ JSON tới video hoàn chỉnh.

2. **Tab Kịch bản (v3.2 · tối đa 30 cảnh)**
   - Nạp nhanh **3 kịch bản mẫu v3.2 ≥ 60 giây** (đa Look, có sẵn `claims[]`, bối cảnh Việt Nam, thời tiết, chuyển cảnh liên-look và SFX).
   - Chỉnh chi tiết từng cảnh: **16 bối cảnh dựng sẵn** (gồm 7 bối cảnh Việt Nam: nhà cấp 4, chợ quê, trà đá vỉa hè, cổng trường, cánh đồng lúa, phố cổ, phòng trọ) + bối cảnh tùy biến, chọn Look riêng theo cảnh, thời tiết (`rain`, `snow`, `leaves`, `sunbeams`, `fireworks`, `night-vignette`), mốc SFX riêng theo cảnh, chuyển cảnh liên-look (`paper-wipe`, `color-flash`, `whip-pan`), sơ đồ nguyên lý và đạo cụ chuyển động.
   - **Bảng kiểm duyệt dữ kiện & số liệu (`claims[]`)**: thêm, sửa nguồn và đánh dấu xác minh trước khi xuất video.

3. **Tab Nhân vật (Rig 2D chuẩn đời sống Việt Nam)**
   - 5 lứa tuổi, 6 kiểu râu ria, 10 kiểu tóc, 7 kiểu áo (gồm áo ba lỗ, áo bà ba, áo dài, áo khoác), 5 kiểu quần/váy, 6 kiểu giày/dép (gồm dép tổ ong, dép tông), 10 phụ kiện (nón lá, khăn quàng đỏ...) và 5 mẫu nhanh 1-chạm.
   - Tự động gắn giọng đọc VieNeu-TTS Local / Gemini TTS khớp giới tính Nam/Nữ.

4. **Tab Xem trước (Preview 9:16)**
   - Phát thử thời gian thực đồng bộ âm thanh 48kHz (Voice + nhạc nền tự giảm âm + SFX), khẩu hình RMS và **phụ đề Karaoke từng từ tiếng Việt**.
   - **Nút so sánh nhanh A/B (`Classic` ↔ `Phong cách đang chọn`)** ngay trên khung Preview.

5. **Tab Xuất video, QA & Đo hiệu năng**
   - Xuất **MP4 (H.264 + AAC 48kHz + loudnorm -14 LUFS qua FFmpeg)** hoặc **WebM trên trình duyệt**, kèm `.srt` và `qa-report.json`.
   - **Bảng kiểm tra QA trước khi xuất** (thời lượng ≥ 60s, nhất quán đa Look, nhịp đọc tiếng Việt WPM, dữ kiện `claims[]` chưa xác minh).
   - **Công cụ kiểm chứng tích hợp**: Kiểm chứng tất định RGBA, Golden Frames WebGL (lưu GPU/driver + ngưỡng sai số pixel) và Đo hiệu năng 6 Look ở `540×960` (tối ưu GPU 4GB VRAM).

---

## Cài đặt & Chạy cục bộ (Local)

```bash
# 1. Cài đặt dependencies
npm install

# 2. Tạo tệp cấu hình môi trường
cp .env.example .env

# 3. Khởi chạy chế độ phát triển (http://localhost:3000)
npm run dev
```

---

## Các lệnh phát triển & kiểm thử

```bash
npm run dev      # Chạy server Express + Vite dev middleware tại cổng 3000
npm test         # Chạy toàn bộ bộ kiểm thử Vitest (Lõi + Style Packs Giai đoạn 2→10)
npm run lint     # Kiểm tra kiểu TypeScript nghiêm ngặt (tsc --noEmit)
npm run build    # Đóng gói bản sản xuất vào thư mục dist/
npm start        # Chạy máy chủ Express với bản build sản xuất
```

---

## Tài liệu tham khảo trong dự án

- `SCRIPT_JSON_GUIDE.md` — Đặc tả JSON kịch bản trọn gói v3.2 (tự đồng bộ từ code).
- `PROJECT_ARCHITECTURE.md` — Sơ đồ kiến trúc và danh mục chức năng đầy đủ.
- `docs/STYLE_PACK_DESIGN.md` — Thiết kế kiến trúc Style Pack.
- `docs/WRITING_STYLE_PACKS.md` — Hướng dẫn lập trình viên mở rộng Look, Camera, Weather, SFX mới.
- `THIRD_PARTY_NOTICES.md` — Thông tin bản quyền MIT / OFL / Apache-2.0.
