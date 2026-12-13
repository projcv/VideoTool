# Cartoon Studio (RenderVideoTool)

Công cụ sản xuất tự động video hoạt hình & giải thích nguyên lý dạng dọc **9:16 (1080×1920, 30 fps)** bằng tiếng Việt. Ứng dụng kết hợp **Gemini AI** (viết kịch bản có kiểm duyệt schema), **VieNeu-TTS Local** (tự động dự phòng Gemini TTS), engine dựng cảnh 2D tất định **PixiJS v8** (khẩu hình RMS, chuyển động nhân vật, đạo cụ động, bảng biểu giải thích nguyên lý) và xuất video **MP4 / WebM** kèm báo cáo QA & phụ đề `.srt`.

---

## Tính năng chính

1. **Tab Dự án & Pipeline 1 chạm**
   - Quản lý nhiều dự án, hỗ trợ hàng đợi sản xuất hàng loạt (Batch Queue).
   - Thiết lập số cảnh mục tiêu từ **5 đến 30 cảnh** mỗi video.
   - Chạy tự động chuỗi bước: *Viết kịch bản → Tạo nhân vật → Tổng hợp giọng đọc TTS → Dựng timeline & đồng bộ khẩu hình → Sẵn sàng xuất video*.
   - Cấu hình trực tiếp địa chỉ **VieNeu-TTS FastAPI Local**, chọn model Gemini và bật/tắt dự phòng Gemini TTS.

2. **Tab Kịch bản (hỗ trợ tối đa 30 cảnh)**
   - Tạo kịch bản tự động bằng Gemini theo chủ đề và số cảnh mục tiêu, có kiểm tra cấu trúc bằng **Zod** và tự sửa lỗi JSON.
   - Chỉnh sửa chi tiết từng cảnh: bối cảnh dựng sẵn (`studio-board`, văn phòng, quán cà phê, phòng ngủ, đường phố, nhà bếp, công viên...), góc máy, hiệu ứng chuyển cảnh.
   - Hỗ trợ **cảnh giải thích nguyên lý (0 nhân vật — chỉ thuyết minh)**, các **đồ họa giải thích động** (`counter`, `bar-chart`, `flow-steps`, `compare`) và **đạo cụ chuyển động** (`float`, `spin`, `bounce`, `pulse`, `move-to`).
   - Tổng hợp giọng đọc cho từng câu thoại hoặc toàn bộ kịch bản ngay trên giao diện.

3. **Tab Nhân vật**
   - Tạo và tùy biến nhân vật 2D vector từ seed tất định: tỷ lệ cơ thể, kiểu tóc, trang phục, phụ kiện, bảng màu da/tóc/áo/quần.
   - Xem trước biểu cảm & tư thế trực tiếp trên canvas PixiJS và xuất ảnh PNG nhân vật.

4. **Tab Xem trước (Preview)**
   - Phát thử video thời gian thực chuẩn 9:16 với âm thanh ghép nối, phụ đề tự động và đồng bộ khẩu hình theo biên độ âm thanh (RMS).
   - Thanh timeline hỗ trợ cuộn ngang mượt mà cho kịch bản dài tới **30 cảnh**, bấm nhảy trực tiếp tới từng cảnh hoặc từng khung hình.

5. **Tab Xuất video & Kiểm định QA**
   - Xuất video định dạng **MP4 (H.264 + AAC qua FFmpeg phía server)** hoặc **WebM**, kèm tệp phụ đề `.srt` và gói dữ liệu dự án.
   - Kiểm tra tính tất định (determinism hash) và báo cáo QA tự động (độ phân giải, FPS, thời lượng, đồng bộ âm thanh).

---

## Kiến trúc & Cấu trúc thư mục

```text
├── server.ts                  # Máy chủ Express + gắn Vite dev middleware & các route /api/*
├── src/
│   ├── App.tsx                # Khung ứng dụng 5 tab responsive & điều phối pipeline
│   ├── character/             # Bộ dựng nhân vật 2D tất định (PixiJS) & biến thể tạo hình
│   ├── scene/                 # Bộ dựng bối cảnh, đạo cụ động & đồ họa ExplainerBlock
│   ├── render/                # Pipeline render khung hình tất định, timeline & khẩu hình RMS
│   ├── renderer/components/   # 5 màn hình chính (Project, Script, Characters, Preview, Export)
│   ├── server/                # Dịch vụ Gemini, cầu nối TTS, lưu trữ dự án & FFmpeg muxer
│   └── shared/                # Schema Zod, kiểu dữ liệu chung, PRNG tất định & bộ test Vitest
├── services/tts/              # Cầu nối mẫu FastAPI cho VieNeu-TTS local
├── projects/                  # Thư mục lưu dữ liệu dự án JSON (file media/cache đã được gitignore)
└── .env.example               # Mẫu biến môi trường
```

---

## Yêu cầu môi trường

- **Node.js** `>= 20.x` và `npm`
- **Gemini API Key** (để sinh kịch bản AI và làm nguồn TTS dự phòng)
- **FFmpeg** (tùy chọn — cần thiết nếu muốn ghép và xuất định dạng `.mp4` phía máy chủ)
- **Python 3.10+** (tùy chọn — chỉ cần nếu chạy dịch vụ cầu nối `services/tts/app.py` cho VieNeu-TTS local)

---

## Cài đặt & Chạy cục bộ (Local)

```bash
# 1. Cài đặt dependencies
npm install

# 2. Tạo tệp cấu hình môi trường
cp .env.example .env
```

Mở tệp `.env` và điền các biến cần thiết:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
VIENEU_TTS_URL="http://127.0.0.1:8000"
FFMPEG_PATH=""
```

Khởi chạy ứng dụng ở chế độ phát triển:

```bash
npm run dev
```

Truy cập giao diện tại: `http://localhost:3000`

---

## Kết nối dịch vụ VieNeu-TTS Local

Trong tab **Dự án → Kết nối VieNeu-TTS Local**, nhập URL dịch vụ FastAPI local (mặc định `http://127.0.0.1:8000`). Dịch vụ cần đáp ứng 3 endpoint sau:

| Phương thức | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/health` | Trả về `{ "status": "ok" }` để kiểm tra kết nối |
| `GET` | `/voices` | Trả về danh sách giọng đọc khả dụng |
| `POST` | `/synthesize` | Nhận `{ "text", "voice", "speed" }`, trả về `audio/wav` hoặc JSON chứa `audio_base64` |

Nếu cần chạy cầu nối mẫu đi kèm trong kho mã nguồn:

```bash
pip install -r services/tts/requirements.txt
uvicorn services.tts.app:app --host 127.0.0.1 --port 8000
```

> Khi máy chủ local ngoại tuyến, ứng dụng có thể tự động chuyển sang **Gemini TTS** nếu tùy chọn dự phòng được bật.

---

## Quy trình xử lý & tạo 1 video chuẩn

1. **Khởi tạo dự án** ở tab **Dự án**: nhập chủ đề, chọn số cảnh mục tiêu (5–30 cảnh), kiểm tra kết nối VieNeu-TTS.
2. **Sinh hoặc biên tập kịch bản** ở tab **Kịch bản**: chọn bối cảnh, thêm nhân vật hoặc bật chế độ *Chỉ thuyết minh* kèm *Đồ họa giải thích* / *Đạo cụ chuyển động*, sau đó bấm tổng hợp giọng đọc cho toàn bộ cảnh.
3. **Tinh chỉnh nhân vật** ở tab **Nhân vật**: đổi màu sắc, kiểu tóc, tỷ lệ cơ thể nếu cần.
4. **Duyệt hình ảnh & nhịp thoại** ở tab **Xem trước**: kiểm tra chuyển cảnh, đồ họa, phụ đề và khẩu hình trên timeline.
5. **Xuất thành phẩm** ở tab **Xuất video**: chọn MP4/WebM, kiểm tra bảng QA và tải video cùng tệp phụ đề `.srt`.

---

## Các lệnh phát triển & kiểm thử

```bash
npm run dev      # Chạy server Express + Vite dev middleware tại cổng 3000
npm test         # Chạy bộ kiểm thử Vitest (schema, PRNG, kiểm tra tất định, WAV, timeline)
npm run lint     # Kiểm tra kiểu TypeScript nghiêm ngặt (tsc --noEmit)
npm run build    # Đóng gói bản sản xuất vào thư mục dist/
npm start        # Chạy máy chủ Express với bản build sản xuất
```
