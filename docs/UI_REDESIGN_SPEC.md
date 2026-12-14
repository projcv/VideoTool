# Đặc tả Thiết kế lại Giao diện & Trải nghiệm Người dùng (UI/UX Redesign Spec) — Cartoon Studio

> **Giai đoạn:** U0 — Audit & Đặc tả (Chưa chỉnh sửa mã nguồn UI)  
> **Phạm vi:** Thiết kế lại toàn diện giao diện `src/renderer/` và `src/App.tsx` theo hướng thân thiện, chuẩn hóa bằng một hệ thống thiết kế duy nhất (Tailwind CSS v4 CSS-first), responsive đầy đủ từ điện thoại đến màn hình lớn, hỗ trợ Sáng/Tối, bảo toàn 100% logic lõi và toàn bộ tính năng v3.2 (6 Look, 4 Combo, 9 Chủ đề, 5 Công thức, 16 Bối cảnh, 6 Thời tiết, Karaoke, 7 SFX, `claims[]`, Golden Frames, Look Benchmark).

---

## 1. Mục tiêu & Ràng buộc bất biến

### 1.1 Mục tiêu trải nghiệm
1. **Dễ dùng cho người mới, đủ sâu cho người chuyên:** Mỗi màn hình chỉ có **một hành động chính nổi bật nhất**; tùy chọn cơ bản hiện sẵn, tùy chọn kỹ thuật nằm gọn trong khối **"Nâng cao"** có thể mở/đóng.
2. **Luôn biết mình đang ở đâu & bước tiếp theo là gì:** Điều hướng 5 bước có huy hiệu trạng thái thực tế (*Chưa làm / Cần chú ý / Hoàn tất*) tính từ dữ liệu thật của dự án; mọi tác vụ dài đều có tiến độ, ước lượng thời gian còn lại (ETA) và nút Hủy.
3. **Một Design System duy nhất:** Loại bỏ toàn bộ mã màu cứng `#0B0E14`, `#151A26`, `#232B3D` rải rác; thay bằng biến ngữ nghĩa Light/Dark thống nhất chuẩn WCAG 2.2 AA.
4. **Responsive thật sự ở 4 cỡ màn hình:** `<640px` (Điện thoại), `640–1023px` (Máy tính bảng), `1024–1439px` (Laptop), `≥1440px` (Màn hình lớn). Không cuộn ngang toàn trang ở mọi kích thước; vùng chạm tối thiểu `44×44px` trên màn hình cảm ứng.

### 1.2 Ràng buộc bất biến (Hard Invariants)
| Ràng buộc | Cam kết áp dụng xuyên suốt U1–U7 |
| :--- | :--- |
| **Logic lõi bất biến** | Không thay đổi hành vi trong `src/shared/`, `src/render/`, `src/scene/`, `src/character/`, `src/server/`. Hàm suy luận mới (trạng thái bước, ánh xạ lỗi, định dạng ETA, stack Undo/Redo) viết dạng **thuần TypeScript, tất định** kèm unit test. |
| **Tương thích API & JSON** | Giữ nguyên 100% REST API (`/api/*`), Zod schemas, Script JSON v3.1 & v3.2, và đảm bảo `SCRIPT_JSON_GUIDE.md` khớp từng byte với `buildScriptGuideMarkdown()`. |
| **Bảo toàn 100% tính năng** | Không xóa bất kỳ tính năng nào đang hoạt động (kể cả kiểm chứng RGBA, Golden Frames WebGL, Benchmark 6 Look, A/B Look Switcher, trình chỉnh sửa `claims[]`, SFX theo cảnh, xuất PNG nhân vật) — chỉ tái cấu trúc vị trí hợp lý hơn. |
| **Local-first, không CDN** | Gỡ bỏ Google Fonts CDN khỏi `index.html`; tự đóng gói font tiếng Việt giấy phép **OFL** (tập con `latin + vietnamese`, định dạng `.woff2`) trong `public/fonts/`. |
| **0 dependency mới khi chưa duyệt** | Tận dụng React 19 + Tailwind CSS v4 + Lucide React đang cài sẵn; tự viết các primitive truy cập được (`Dialog`, `Drawer`, `BottomSheet`, `Tooltip`, `Tabs`, `Accordion`) gọn nhẹ, có bẫy focus & điều hướng bàn phím. Nếu cần cài gói mới (ví dụ gói font hoặc thư viện primitive), luôn hỏi trước (nêu rõ lý do, giấy phép, dung lượng). |
| **Ngân sách hiệu năng Preview** | Giữ ổn định **≥ 24 fps** ở chế độ 50% (`540×960`) trên cấu hình tham chiếu **Acer Nitro 5 (GTX 1650)**; không tạo lại PixiJS renderer khi đổi kích thước cửa sổ. |
| **Kiểm thử tự động** | `npm test` (hiện 51/51 bài test xanh) phải tiếp tục xanh sau **mỗi** giai đoạn U1 → U7, cộng thêm unit test cho logic UI thuần mới. |

---

## 2. Audit Giao diện hiện tại & Điểm đau

### 2.1 Kiểm kê 100% tính năng hiện có (bắt buộc bảo toàn)

| File hiện tại (số dòng) | Các tính năng & tương tác thực tế cần giữ nguyên 100% |
| :--- | :--- |
| `src/App.tsx` (712 dòng) | • Tải dự án chính qua `studioApi.getBootstrap()`, đồng bộ `capabilities` (FFmpeg, Gemini) và kiểm tra sức khỏe VieNeu-TTS cục bộ + danh sách giọng Nam/Nữ.<br>• 5 tab chính (`Tạo video`, `Kịch bản`, `Nhân vật`, `Xem trước`, `Xuất video`), nút **Hướng dẫn JSON** (xem `SCRIPT_JSON_GUIDE.md`, sao chép, tải `.md`).<br>• Pipeline 1-chạm 5 bước (`validate` → `tts` → `timeline` → `render` → `qa`) có nút **Hủy** qua `AbortController`, hiển thị trạng thái từng bước, tự chuyển sang tab Xuất video khi hoàn tất.<br>• Thông báo nhanh (`toast`) thành công/lỗi, tổng hợp toàn bộ giọng đọc (`synthesizeWholeScript`), xuất video (`exportProjectVideo`). |
| `src/renderer/components/ProjectTab.tsx` (740 dòng) | • Khối kiểm tra máy chủ VieNeu-TTS cục bộ (URL, kiểm tra lại, công tắc ưu tiên local & dự phòng Gemini, chọn giọng Nam/Nữ mặc định, thanh tốc độ đọc `ttsSpeed`).<br>• Thiết lập chủ đề, số cảnh (`5–30`), ghi chú đạo diễn, tải file prompt `.txt` (`buildScriptPromptSpec`).<br>• Nhúng `StyleStudioPanel` (4 Combo, 6 Look, 9 Chủ đề, 5 Công thức, 4 Camera, 6 Phụ đề, 6 Nhạc nền, SFX, cảnh báo xung đột).<br>• Nạp kịch bản JSON (dán văn bản hỗ trợ khối ```` ```json ```` hoặc chọn file `.json`, hiển thị báo cáo lỗi/cảnh báo, giữ/nạp nhân vật mới và áp dụng vào dự án).<br>• Nút chạy trọn quy trình 1-chạm, bảng tiến độ 5 giai đoạn, hiển thị lỗi chi tiết và nút thử lại. |
| `src/renderer/components/StyleStudioPanel.tsx` (578 dòng) | • 4 thẻ **Combo cài sẵn** render ảnh xem trước thật bằng `renderStylePreviewDataUrl()` (PixiJS v8).<br>• Chọn Look chính (`defaultLook`), danh sách Look phụ cho phép (`allowedLooks`), chế độ tự chuyển Look theo loại cảnh (`allowPerShotLook`), 9 Chủ đề (`topicPack`), 5 Công thức kể chuyện (`storyFormula`).<br>• Chọn 4 gói Camera, 6 kiểu Phụ đề, 6 gói Nhạc nền + âm lượng + công tắc SFX + thanh trượt mức độ phong cách (`intensity`), bật/tắt HUD mã cảnh.<br>• Hiển thị bảng cảnh báo xung đột (`getStyleCompatibilityWarnings`). |
| `src/renderer/components/ScriptTab.tsx` (1.483 dòng) | • Nạp nhanh 3 kịch bản mẫu v3.2 ≥ 60s (`SAMPLE_SCRIPTS_V32`) và bảng kiểm duyệt khẳng định sự thật `claims[]` (xác minh / bỏ xác minh / thêm / xóa nguồn).<br>• Thêm/xóa/di chuyển cảnh, chỉnh tiêu đề, `sceneType`, bối cảnh (16 bối cảnh chuẩn + `customBackgrounds`), thời tiết (`weatherFx`), Look riêng cho cảnh (`lookOverride`), Camera, chuyển cảnh (`transition`), SFX đầu cảnh (`sfx`).<br>• Quản lý nhân vật trong cảnh (vị trí `slot`, hướng mặt, tư thế, cảm xúc, chuyển động vào/ra, tỷ lệ), đạo cụ (`props` chuẩn + `customObjects` kèm chuyển động & vị trí X/Y), sơ đồ giải thích (`explainer`: `counter`, `bar-chart`, `flow-steps`, `compare`).<br>• Quản lý từng câu thoại (`lines`: người nói, nội dung, cảm xúc, tư thế, nghe thử WAV đã tạo, tổng hợp lại 1 câu hoặc cả kịch bản), lưu kịch bản. |
| `src/renderer/components/CharactersTab.tsx` (835 dòng) | • Sân khấu xem trước PixiJS v8 kích thước nội bộ `460×600` (`autoStart: false`) với đổi tư thế/cảm xúc xem thử trực tiếp.<br>• 5 mẫu nhân vật Việt Nam 1-chạm (Thanh niên, Chị công sở, Chú trung niên, Ông lão, Học sinh).<br>• Tạo mới, nhân đôi, xóa nhân vật, ngẫu nhiên theo `seed` (hiển thị số seed), xuất ảnh `.png` nền trong suốt.<br>• Chỉnh danh tính (tên, mã, giới tính, lứa tuổi, giọng đọc), đầu & phụ kiện (10 kiểu tóc, 6 kiểu râu, 10 phụ kiện), trang phục (7 áo, 5 quần/váy, 6 giày dép), 6 màu sắc (da, tóc, áo, quần, giày, điểm nhấn), 3 tỷ lệ hình thể (chiều cao, đầu, vai). |
| `src/renderer/components/PreviewTab.tsx` (599 dòng) | • Sân khấu PixiJS v8 dọc 9:16 nội bộ `540×960` (`DeterministicFrameRenderer`) đồng bộ âm thanh WAV đã trộn.<br>• Phát/tạm dừng, tua thanh thời gian, nhảy theo từng cảnh, lặp lại cảnh đang chọn, bước từng khung hình (`±1 frame`), khóa vùng an toàn UI TikTok/Shorts (`safeArea`), bật/tắt âm thanh.<br>• Bộ chuyển đổi nhanh A/B Look (`classic` ↔ Look đang chọn) và đổi kiểu phụ đề trực tiếp không ghi đè gốc.<br>• Xem chi tiết trạng thái khung hình đang phát (cảnh, câu thoại, khẩu hình, đạo cụ, Look thực tế). |
| `src/renderer/components/ExportTab.tsx` (680 dòng) | • Bảng kiểm duyệt trước khi xuất (thời lượng ≥ 60s, tỷ lệ phủ WAV, 6 kiểm tra QA mở rộng gồm WPM, auto-ducking, nhất quán đa Look, `claims[]` chưa xác minh).<br>• Tùy chọn xuất: preset độ phân giải (`final-1080p` / `preview-540p`), nhúng phụ đề, tốc độ khung hình, bộ mã hóa (`libx264`/WebM), `crf`, mục tiêu âm lượng `loudnessTargetLufs`.<br>• Nút **Xuất video**, tiến độ theo khung hình + ETA + nút Hủy, tải file kết quả (`.mp4`/`.webm`, `.srt`, `qa-report.json`), hiển thị báo cáo QA.<br>• 3 công cụ kiểm chứng kỹ thuật: Kiểm chứng tất định RGBA (`verifyDeterminismOnProject`), Golden Frames WebGL (lưu mốc & so sai số pixel), Đo hiệu năng 6 Look ở `540×960`. |

### 2.2 Danh sách điểm đau trọng yếu phát hiện khi Audit

1. **Màu sắc & hệ thống thiết kế rời rạc (`index.css`, toàn bộ 7 file UI):**
   - Toàn bộ mã nguồn lặp lại hàng trăm chuỗi màu tối cố định (`bg-[#0B0E14]`, `bg-[#0F131C]`, `bg-[#151A26]`, `border-[#232B3D]`, `text-[#94A3B8]`), **không có chế độ Sáng (Light)** và không dùng biến ngữ nghĩa `@theme`.
   - Nhiều chỗ lồng thẻ trong thẻ (`card` bên trong `card` có viền & đổ bóng chồng chéo), làm giao diện nặng và khó phân biệt cấp bậc thông tin.
   - `index.html` đang nạp Google Fonts qua CDN (`fonts.googleapis.com`), vi phạm yêu cầu local-first không CDN.
2. **Mất phương hướng cho người mới (`App.tsx`, `ProjectTab.tsx`):**
   - Người dùng lần đầu vào thẳng `ProjectTab` dài 740 dòng: cột trái trên cùng lại là **cấu hình máy chủ FastAPI TTS (`http://127.0.0.1:8000`)** thay vì ô nhập chủ đề video!
   - Không có màn hình **"Bắt đầu"** (Onboarding) và nút trải nghiệm nhanh dự án mẫu.
   - 5 tab điều hướng chỉ là chữ phẳng, không có **huy hiệu trạng thái** nên người dùng không biết bước nào xong, bước nào còn lỗi hay thiếu giọng đọc.
   - Không có thanh trạng thái hệ thống tập trung (FFmpeg / VieNeu-TTS / Gemini key) kèm gợi ý khắc phục cụ thể ở mọi màn hình.
3. **Thiếu an toàn thao tác & phản hồi liên tục:**
   - Không có **tự lưu (autosave)** kèm chỉ báo *"Đã lưu / Đang lưu… / Lỗi lưu"* trên thanh đầu trang; phải bấm nhiều nút "Lưu" rải rác ở từng tab.
   - Không có **Hoàn tác / Làm lại (`Ctrl+Z` / `Ctrl+Shift+Z`)** khi sửa kịch bản hoặc nhân vật.
   - Các thao tác phá hủy (xóa cảnh, xóa nhân vật, xóa câu thoại, nạp kịch bản mới ghi đè `audioMap`) diễn ra ngay lập tức, **không có `ConfirmDialog`**.
   - Lỗi Zod / lỗi nạp JSON hiện danh sách chuỗi kỹ thuật thô bằng font monospace, không chỉ rõ cách sửa và **không có nút nhảy tới đúng cảnh/trường bị lỗi**.
4. **Hạn chế Responsive & Cảm ứng:**
   - Trên điện thoại, điều hướng dùng dải tab trượt ngang dưới header (`h-12 + h-10`), chiếm không gian trên cùng và khó với bằng ngón cái; nhiều nút chỉ cao `32px` (`h-8`), nhỏ hơn chuẩn cảm ứng `44×44px`.
   - `ScriptTab` dàn phẳng tối đa 30 cảnh trên một trang cuộn dọc khổng lồ (~1.483 dòng code), rất khó thao tác trên mobile/tablet.
   - `StyleStudioPanel` xếp 4 Combo vào lưới `md:grid-cols-3`, tạo ra 1 hàng lẻ cô đơn ở desktop.
   - `ExportTab` hiển thị bảng QA dạng `table` có `min-w-[480px]` gây cuộn ngang trên màn hình `360px`.
5. **Điểm nghẽn hiệu năng ở `PreviewTab.tsx`:**
   - Hiện tại vòng lặp `requestAnimationFrame` trong `PreviewTab.tsx` gọi trực tiếp `setCurrentTimeMs(nextMs)` ~60 lần/giây, kéo toàn bộ cây React (599 dòng, `resolveStateAt`, danh sách 30 cảnh) re-render liên tục mỗi khung hình. Cần tách đồng hồ phát sang `ref` + cập nhật DOM scrubber trực tiếp / đồng bộ state tiết chế (~10Hz) để đảm bảo **≥ 24 fps** trên GTX 1650.
6. **Thiếu chuẩn truy cập (Accessibility):**
   - Hộp thoại Hướng dẫn JSON trong `App.tsx` chưa có `role="dialog"`, `aria-modal="true"`, chưa có bẫy focus và chưa đóng bằng phím `Esc`.
   - Toast chưa có `aria-live="polite"`; nhiều ô nhập thiếu cặp `label[htmlFor]` + `input[id]` + `aria-describedby` gắn tới thông báo lỗi.
   - Chưa có cơ chế tắt chuyển động theo `prefers-reduced-motion`.

---

## 3. Kiến trúc Thông tin (IA), App Shell & Hành trình Người dùng mới

### 3.1 Cấu trúc Khung ứng dụng (App Shell)
1. **Thanh đầu trang (Top Header — cố định, chiều cao `56px` desktop / `52px` mobile):**
   - **Trái:** Logo nhỏ + **Tên dự án chỉnh sửa tại chỗ** (nhấp để đổi tên inline, `Enter` lưu, `Esc` hủy; trên mobile cắt gọn `truncate max-w-[140px]`) + **Chỉ báo tự lưu** (`Đã lưu` · `Đang lưu…` · `Chưa lưu` · `Lỗi lưu` kèm nút thử lại).
   - **Phải (tối đa 1 CTA chính + các nút phụ gọn):**
     - Nút phụ: **Hướng dẫn JSON** (biểu tượng `BookOpen`, ẩn chữ trên `<640px`).
     - **Hành động chính toàn cục:** **Chạy trọn quy trình** (`Button variant="primary"`, hiển thị trạng thái đang chạy + `%` khi pipeline hoạt động).
     - Menu cài đặt (`Popover` từ biểu tượng `Settings` / `SlidersHorizontal`): Chế độ **Sáng / Tối / Theo hệ thống**, mở bảng **Phím tắt (`?`)**, mở lại **Hướng dẫn bắt đầu**.
2. **Thanh trạng thái hệ thống (System Status Bar — có thể thu gọn, mặc định mở gọn 1 dòng khi có cảnh báo, tự thu gọn thành pill 1-chạm khi cả 3 dịch vụ đều sẵn sàng):**
   - Gồm 3 mục thật từ `/api/bootstrap` & `/health` (tuyệt đối không có số liệu giả lập):
     1. **FFmpeg:** Sẵn sàng / Thiếu → gợi ý: *"Chưa tìm thấy FFmpeg. Cài FFmpeg hoặc cấu hình `FFMPEG_PATH` trong `.env` để xuất MP4; tạm thời vẫn xuất được WebM trên trình duyệt."*
     2. **VieNeu-TTS cục bộ:** Đang chạy (`:8000` / `:8123`, số giọng) / Ngoại tuyến → gợi ý: *"Chưa kết nối TTS cục bộ. Chạy `start-tts.bat` (Windows) hoặc kiểm tra URL máy chủ TTS trong bước Tạo video."*
     3. **Gemini dự phòng:** Đã cấu hình khóa / Chưa có khóa → gợi ý: *"Không bắt buộc nếu đã bật VieNeu-TTS cục bộ. Thêm `GEMINI_API_KEY` để dùng giọng đọc dự phòng."*
   - Kèm nút **"Kiểm tra lại"** gọi `refreshLocalTts` & làm mới capabilities.
3. **Điều hướng 5 bước theo hành trình (cố định thứ tự):**
   1. **Tạo video** (`Sparkles`) — Lên ý tưởng, chọn phong cách, cấu hình giọng đọc, nạp kịch bản & chạy pipeline.
   2. **Kịch bản** (`FileText`) — Chỉnh sửa từng cảnh, lời thoại, bối cảnh, đạo cụ, sơ đồ, `claims[]` & JSON nâng cao.
   3. **Nhân vật** (`Users`) — Tùy biến dàn nhân vật 2D, 5 mẫu nhanh, seed & xuất PNG.
   4. **Xem trước** (`PlaySquare`) — Phát 9:16 đồng bộ WAV, dải timeline, A/B Look, kiểm tra vùng an toàn.
   5. **Xuất video** (`Clapperboard`) — Preflight checklist, xuất MP4/SRT/QA, báo cáo QA dạng thẻ.

### 3.2 Quy tắc suy ra Huy hiệu trạng thái 5 bước (thuần TS, tất định)
Đặt tại `src/renderer/lib/stepStatus.ts` (kèm unit test đầy đủ). Mỗi bước trả về:
```ts
export type StepBadgeState = 'pending' | 'attention' | 'done';
export interface StepStatusSummary {
  stepId: TabId;
  state: StepBadgeState;
  badgeLabel: 'Chưa làm' | 'Cần chú ý' | 'Hoàn tất';
  reason: string;       // Giải thích tiếng Việt ngắn gọn (tooltip / banner khi bước chưa sẵn sàng)
  issueCount: number;   // Số lỗi hoặc cảnh báo thực tế
  canProceed: boolean;  // Bước chưa mở vẫn cho xem, nhưng hiển thị banner giải thích lý do
}
```

| Bước | Điều kiện `Hoàn tất` (`done`) | Điều kiện `Cần chú ý` (`attention`) | Điều kiện `Chưa làm` (`pending`) |
| :--- | :--- | :--- | :--- |
| **1. Tạo video** | Chủ đề không rỗng, có `≥ 1` cảnh trong kịch bản và không có xung đột nghiêm trọng ở cấu hình Phong cách. | Đã nhập chủ đề nhưng có cảnh báo xung đột Phong cách hoặc cả VieNeu-TTS lẫn Gemini dự phòng đều chưa sẵn sàng. | Chưa nhập chủ đề và dự án chưa có kịch bản hợp lệ. |
| **2. Kịch bản** | `parseAndValidateScriptJson` không có lỗi (`errors.length === 0`), có `≥ 1` cảnh và không có `claims[]` chưa xác minh hoặc cảnh báo nghiêm trọng. | Kịch bản hợp lệ một phần nhưng có lỗi cần sửa, có lời thoại rỗng, tổng thời lượng ước tính `< 60s`, hoặc còn `claims[]` chưa xác minh. | Chưa có cảnh nào (`shots.length === 0`). |
| **3. Nhân vật** | Dự án có `≥ 1` nhân vật và **100% mã `speaker` / `characterId`** trong kịch bản đều khớp với một nhân vật tồn tại. | Có ít nhất 1 nhân vật nhưng có `speaker` hoặc `characterId` trong kịch bản bị thiếu/chưa gán đúng giới tính giọng đọc. | Danh sách nhân vật rỗng (`characters.length === 0`). |
| **4. Xem trước** | Đã dựng được timeline (`totalDurationMs > 0`) và tất cả câu thoại đều đã có file WAV khớp trong `audioMap` (100% phủ giọng). | Đã có timeline xem được hình ảnh nhưng thiếu một phần hoặc toàn bộ giọng đọc WAV (vẫn mở xem trước được kèm banner giải thích + nút "Tạo giọng đọc còn thiếu"). | Chưa có timeline (`shots.length === 0`). |
| **5. Xuất video** | Đã xuất video thành công trong phiên hiện tại **hoặc** đạt đủ toàn bộ mục bắt buộc của Preflight (≥ 60s, 100% WAV, không lỗi kiểm duyệt, FFmpeg sẵn sàng). | Đã có kịch bản nhưng còn mục Preflight chưa đạt (thiếu WAV, dưới 60s, thiếu FFmpeg, hoặc còn cảnh báo QA). | Chưa có kịch bản hợp lệ để kiểm tra xuất. |

> **Quy tắc mở khóa thân thiện:** Không khóa cứng tab! Người dùng vẫn nhấn vào bất kỳ bước nào để xem trước bố cục; nếu bước đó chưa đủ dữ liệu (ví dụ vào *Xem trước* khi chưa có WAV), đầu màn hình hiển thị 1 `InlineBanner` giải thích rõ nguyên nhân + 1 nút hành động đưa ngay về bước cần bổ sung.

### 3.3 Hành trình người dùng mới — Màn hình "Bắt đầu" (Onboarding)
- **Khi nào hiện:** Lần đầu mở ứng dụng trên trình duyệt (`localStorage.getItem('cartoon_studio_onboarded_v1') !== '1'`) và người dùng chưa tự chỉnh sửa dự án. Có thể mở lại bất kỳ lúc nào từ menu cài đặt ở Header.
- **Nội dung ngắn gọn, 1 màn hình không rối:**
  - Tiêu đề: *"Tạo video hoạt hình dọc 9:16 trong 3 bước rõ ràng"*
  - Thẻ 3 bước trực quan: **(1) Chọn chủ đề & phong cách** → **(2) Lấy & chỉnh kịch bản** → **(3) Xem trước & xuất video**.
  - **Hành động chính:** `Bắt đầu với dự án mẫu` (nạp sẵn dự án *Lương 10 triệu mua nhà* hoặc chọn nhanh 1 trong 3 kịch bản mẫu v3.2 ≥ 60s, đưa thẳng tới bước *Tạo video* hoặc *Xem trước*).
  - **Hành động phụ:** `Tạo dự án từ ý tưởng của tôi` (đánh dấu đã xem và mở bước 1 *Tạo video* với ô chủ đề được focus sẵn).
- **Người dùng quay lại:** Tự động nhớ tab đang làm dở trong `sessionStorage` và vào thẳng màn hình đó.

---

## 4. Chiến lược Responsive & Sơ đồ khung (ASCII Wireframes 3 cỡ)

### 4.1 Điểm ngắt (Breakpoints) & Quy tắc chung
- **Mobile:** `< 640px` (`default`) — 1 cột, điều hướng thanh dưới cố định (Bottom Nav, tôn trọng `env(safe-area-inset-bottom)`), hộp thoại mở dạng `BottomSheet`.
- **Tablet:** `640px – 1023px` (`sm:` / `md:`) — 1–2 cột, điều hướng **rail trái thu gọn `64px`** (icon + chấm trạng thái + tooltip), Inspector/Danh sách phụ mở dạng `Drawer`, hộp thoại dạng `Dialog` giữa màn hình.
- **Laptop:** `1024px – 1439px` (`lg:` / `xl:`) — Sidebar trái cố định `232px` (nhãn đầy đủ + huy hiệu trạng thái), bố cục 2–3 cột tối ưu cho `1280×720`.
- **Màn hình lớn:** `≥ 1440px` (`2xl:`) — Sidebar trái `248px`, khung nội dung tối đa `1440px` căn giữa (trừ màn hình *Xem trước* dùng tối đa không gian ngang cho 3 cột).
- **Container Queries (`@container`):** Áp dụng cho `StyleStudioPanel`, thẻ Combo, thẻ Shot và lưới thuộc tính Nhân vật để component tự xếp 1/2/3 cột theo độ rộng cột chứa thay vì chỉ theo viewport.
- **An toàn hiển thị:** Sử dụng `min-h-dvh` / `h-dvh`, cấm `overflow-x` cấp trang; bảng dữ liệu hoặc khung JSON dài cuộn ngang độc lập trong vùng chứa có viền rõ; mọi nút bấm trên `<1024px` đạt tối thiểu `min-h-[44px] min-w-[44px]`.

---

### 4.2 Wireframe 0: Khung ứng dụng (App Shell) & Màn hình "Bắt đầu"

#### Điện thoại (`<640px`, ví dụ `360×800`)
```text
+--------------------------------------+
| [Logo] Luong 10 tr... [v]  [?] [Chay]|  <- Header 52px (Ten inline + Luu dot + CTA)
+--------------------------------------+
| (!) TTS: Tat  FFmpeg: OK      [Mo v] |  <- System Status Bar thu gon 1 dong
+--------------------------------------+
|                                      |
|   NOI DUNG MAN HINH HIEN TAI         |  <- 1 cot, cuon doc, padding 16px
|   (Hoac Man hinh "Bat dau" lan dau:  |
|    - Buoc 1 / Buoc 2 / Buoc 3        |
|    - [Dung du an mau (Chinh)]        |
|    - [Tu tao tu y tuong moi])        |
|                                      |
|                                      |
+--------------------------------------+
| [Tao] [Kich] [Nhan] [Xem] [Xuat]     |  <- Bottom Nav co dinh 60px + safe-area
|  (o)   (!)    (v)    (-)    (-)      |     44x44px touch target + cham trang thai
+--------------------------------------+
```

#### Máy tính bảng (`640–1023px`, ví dụ `768×1024`)
```text
+------+----------------------------------------------------+
|      | [Logo] Luong 10 trieu mua nha (Da luu) [HD] [Chay] | <- Header 56px
|      +----------------------------------------------------+
| Rail | (v) FFmpeg OK · (!) TTS chua bat [Huong dan]  [x]  | <- Status Bar
| 64px +----------------------------------------------------+
| [1]o |                                                    |
| [2]! |     NOI DUNG MAN HINH HIEN TAI                     |
| [3]v |     (1-2 cot linh hoat, Drawer khi can)            |
| [4]- |                                                    |
| [5]- |     [Man hinh "Bat dau": The trung tam 560px       |
|      |      3 buoc ngang + 2 nut hanh dong]               |
| [☀]  |                                                    |
+------+----------------------------------------------------+
```

#### Laptop / Màn hình lớn (`≥1024px`, ví dụ `1280×720` & `1920×1080`)
```text
+--------------------+--------------------------------------------------------------------+
| [Logo] Cartoon     | Luong 10 trieu mua nha [Sua] · Da luu    [Huong dan JSON] [Chay >] |
|        Studio      +--------------------------------------------------------------------+
|                    | (v) FFmpeg  ·  (v) VieNeu-TTS (12 giong)  ·  (i) Gemini   [Thu gon]|
+--------------------+--------------------------------------------------------------------+
| HANH TRINH 5 BUOC  |                                                                    |
|                    |                                                                    |
| > 1. Tao video [v] |              NOI DUNG MAN HINH HIEN TAI                            |
|   2. Kich ban  [!] |              (Toi da 2-3 cot tuy man hinh,                         |
|   3. Nhan vat  [v] |               khong long card trong card)                          |
|   4. Xem truoc [!] |                                                                    |
|   5. Xuat video[-] |                                                                    |
|                    |                                                                    |
| ------------------ |                                                                    |
| [☀ Sang/Toi] [?]   |                                                                    |
+--------------------+--------------------------------------------------------------------+
```

---

### 4.3 Wireframe 1: Màn hình "Tạo video" (thay `ProjectTab`)

Thiết kế dạng **5 thẻ bước dọc đánh số rõ ràng** theo đúng trình tự tự nhiên của người làm nội dung (đưa cấu hình kỹ thuật TTS URL vào ngăn *"Nâng cao"* trong Thẻ 3).

#### Điện thoại (`<640px`)
```text
+--------------------------------------+
| 1. Chu de & so canh            [v]   |
| [O nhap chu de video...............] |
| So canh: [ 12 ]  Ghi chu: [.......]  |
+--------------------------------------+
| 2. Phong cach (Style Studio)   [v]   |
| Combo 1-cham (1 cot @container):     |
| +----------------------------------+ |
| | [Anh Pixi] Co dien · Classic     | |
| +----------------------------------+ |
| | [Anh Pixi] Giay cat · Paper-Cut  | |
| +----------------------------------+ |
| Look chinh [v] · Chu de [v]          |
| > Tuy chon nang cao (Camera/Nhac) [v]|
+--------------------------------------+
| 3. Giong doc                   [!]   |
| Trang thai: VieNeu Local (Da ket noi)|
| Nam [Minh v] [Nghe thu]              |
| Nu  [Lan  v] [Nghe thu]              |
| > Cau hinh may chu & toc do [v]      |
+--------------------------------------+
| 4. Lay & nap kich ban JSON     [!]   |
| [Tai file yeu cau (.txt)]            |
| +----------------------------------+ |
| | Keo-tha file .json hoac bam chon | |
| +----------------------------------+ |
| [Dan JSON / ```json``` vao day...]   |
| [Nap kich ban]                       |
| Bang kiem duyet: 1 Loi · 2 Canh bao  |
|  - SH002 thieu thoai   [Den cho loi] |
+--------------------------------------+
| 5. Chay tron quy trinh               |
| Tom tat: 7 canh · ~64s · 0 loi       |
| [======= Chay tron quy trinh ======] |
| Tien do 5 buoc + nut [Huy]           |
+--------------------------------------+
```

#### Máy tính bảng (`640–1023px`)
```text
+----------------------------------------------------------+
| 1. Chu de & so canh                                [v]   |
| [Chu de video (2/3)................] [So canh: 12 (1/3)] |
| [Ghi chu dao dien (tuy chon)...........................] |
+----------------------------------------------------------+
| 2. Phong cach (4 Combo luoi 2x2 voi preview Pixi that)   |
| +-------------------------+ +--------------------------+ |
| | [Pixi] Classic          | | [Pixi] Paper-Cut         | |
| +-------------------------+ +--------------------------+ |
| | [Pixi] Diagram Math     | | [Pixi] Painted Depth     | |
| +-------------------------+ +--------------------------+ |
| [Look chinh v] [Chu de v] [Cong thuc v]  [Nang cao v]    |
+----------------------------------------------------------+
| 3. Giong doc [v]              | 4. Lay & nap JSON [v]    |
| Nam [v][Nghe] · Nu [v][Nghe]  | [Tai prompt .txt]        |
| > May chu TTS & toc do [v]    | [Vung keo-tha / Dan JSON]|
|                               | Bang Loi/Canh bao + Nhay |
+-------------------------------+--------------------------+
| 5. Chay tron quy trinh                                   |
| Tom tat: 7 canh · 64s · 100% hop le   [Chay tron quy trinh]
| [1.Kiem tra] -> [2.TTS] -> [3.Timeline] -> [4.Render] -> [5.QA]
+----------------------------------------------------------+
```

#### Laptop / Màn hình lớn (`≥1024px`)
```text
+------------------------------------------------------------------+
| (1) Chu de & so canh                                     [Xong]  |
|  [Chu de: Luong 10 trieu mua nha?........] [So canh: 10]         |
|  [Ghi chu dao dien: Phong cach gan gui, de hieu........]         |
+------------------------------------------------------------------+
| (2) Phong cach & Khong khi                               [Xong]  |
|  [Combo 1: Classic] [Combo 2: Paper] [Combo 3: Math] [Combo 4]   | <- 4 cot @container
|  [Look chinh v] [Chu de v] [Cong thuc v] [Phu de v]              |
|  > Nang cao (Look phu, Camera, Nhac nen, SFX, Muc do) [Mo v]     |
|  (!) Canh bao xung dot (neu co)                                  |
+------------------------------------------------------------------+
| (3) Giong doc               [Xong] | (4) Lay & nap kich ban  [!] |
|  Nguon: VieNeu Local (OK)          |  Buoc A: [Tai prompt .txt]  |
|  Giong Nam: [v] [▶ Nghe thu]       |  Buoc B: +----------------+ |
|  Giong Nu : [v] [▶ Nghe thu]       |          | Keo-tha .json  | |
|  > Nang cao (URL, du phong, toc do)|          +----------------+ |
|                                    |  Hoac dan JSON -> [Nap]     |
|                                    |  Bang kiem duyet [Den loi]  |
+------------------------------------+-----------------------------+
| (5) Chay tron quy trinh tu dong                                  |
|  Tom tat: 7 canh · ~64s · 2 nhan vat · 0 loi · Uoc tinh ~1p20s   |
|  [======== CHAY TRON QUY TRINH ========]   [Huy (khi dang chay)] |
|  (v) Kiem tra  (o) Giong doc 6/14  (-) Timeline  (-) Render  (-) QA
+------------------------------------------------------------------+
```

---

### 4.4 Wireframe 2: Màn hình "Kịch bản" (thay `ScriptTab`)

Chuyển từ danh sách phẳng khổng lồ sang **Master–Detail (Danh sách + Chi tiết)**, có tab chuyển đổi **Biểu mẫu ↔ JSON nâng cao**, thanh công cụ **Hoàn tác / Làm lại (`Ctrl+Z` / `Ctrl+Shift+Z`)**, và ngăn kiểm duyệt `claims[]`.

#### Điện thoại (`<640px`)
```text
+--------------------------------------+
| [Bieu mau | JSON]  [↶] [↷]  [+ Canh] | <- Thanh cong cu co dinh
+--------------------------------------+
| [Canh 2/7: Boc tach chi phi...  v]   | <- Nut mo BottomSheet chon/loc/sap xep canh
| (! 1 canh bao)  [Thu giong] [Kich mau]
+--------------------------------------+
| CHI TIET CANH SH002                  |
| [v] Loi thoai (2 cau)                | <- Accordion (chi mo 1-2 nhom cung luc)
|     - Anh Minh: "Tien phong tro..."  |
|     - [▶ Nghe] [Tao lai WAV] [Xoa]   |
| [>] Nhan vat (0)                     |
| [>] Boi canh & Thoi tiet             |
| [>] Dao cu (2)                       |
| [>] So do giai thich (Bar-chart)     |
| [>] Camera, Chuyen canh & SFX        |
| [>] Phong cach theo canh (Look)      |
| [>] Kiem duyet su that (claims: 2)   |
+--------------------------------------+
```

#### Máy tính bảng (`640–1023px`)
```text
+----------------------------------------------------------+
| [Bieu mau | JSON nang cao] [↶][↷] [Claims (2)] [Kich mau]|
+----------------------------------------------------------+
| [Danh sach canh (Drawer) ☰]  SH002 · 9.4s · [↑][↓][Nhan][X]
+----------------------------------------------------------+
| CHI TIET CANH SH002 (2 cot linh hoat)                    |
| [v] Loi thoai (2 cau)                     [+ Them thoai] |
|   [Nguoi noi v] [Cam xuc v] [Tu the v]                   |
|   [Noi dung cau thoai.............................]      |
| [v] Boi canh & Thoi tiet      | [>] Nhan vat (0)         |
| [>] Dao cu (2)                | [>] So do giai thich     |
| [>] Camera & Chuyen canh & SFX| [>] Phong cach rieng     |
+----------------------------------------------------------+
```

#### Laptop / Màn hình lớn (`≥1024px`)
```text
+-------------------------------------------------------------------+
| [Bieu mau | JSON nang cao]  [↶ Hoan tac][↷ Lam lai]  [Claims (2)] |
|                               [Nap kich ban mau v] [Tao toan bo WAV]
+------------------------+------------------------------------------+
| DANH SACH CANH (7)     | CHI TIET CANH: SH002 (9.4s · 2 cau)      |
| [Tim kiem canh...    ] | [Nhan doi] [Xoa canh]                    |
| [Tat ca | Co loi (!)]  +------------------------------------------+
| [+ Them canh moi]      | [v] Loi thoai (2 cau)       [+ Them cau] |
| ---------------------- |   1. [Anh Minh v][Buon v][Noi v] [▶][↻]  |
| [Img] SH001 · 8.2s [v] |      "Tien phong tro dien nuoc..."       |
|       Cau hoi mo dau   | ---------------------------------------- |
| >[Img] SH002 · 9.4s[!]| [v] Boi canh & Thoi tiet                 |
|       Boc tach chi phi |   Boi canh [Bang giai thich v] [Mua v]   |
|       [↑] [↓] [⋮]      | ---------------------------------------- |
| [Img] SH003 · 7.8s [v] | [>] Nhan vat trong canh (0)              |
| ... (Keo-tha hoac nut) | [>] Dao cu & Vat the dong (2)            |
|                        | [>] So do giai thich (Bar-chart)         |
|                        | [>] Camera, Chuyen canh & SFX            |
|                        | [>] Phong cach rieng theo canh (Look)    |
+------------------------+------------------------------------------+
```

> **Chế độ "JSON nâng cao":** Chiếm toàn chiều rộng vùng làm việc; bên trái (desktop) hoặc phía trên là trình soạn JSON có số dòng, nút **Định dạng lại**, **Sao chép**; bên phải / bên dưới là bảng kiểm duyệt trực tiếp (`parseAndValidateScriptJson`) cập nhật tức thời, có nút **"Áp dụng sang biểu mẫu"** khi hợp lệ và tự giữ trạng thái an toàn khi còn lỗi cú pháp.

---

### 4.5 Wireframe 3: Màn hình "Nhân vật" (thay `CharactersTab`)

#### Điện thoại (`<640px`)
```text
+--------------------------------------+
| [Anh Minh (Nam) v]  [+ Moi] [↶] [↷]  | <- Chon nhan vat (BottomSheet) + Undo
+--------------------------------------+
|         +------------------+         |
|         |  SAN KHAU PIXI   |         | <- Co gian CSS giu ti le 460:600
|         |    (460x600)     |         |    (max-h-[300px], khong tao lai)
|         +------------------+         |
| [Tu the v] [Cam xuc v] [🎲 Seed] [PNG]
+--------------------------------------+
| Mau 1-cham (cuon ngang rieng):       |
| [Thanh nien][Cong so][Chu][Ong][HS]  |
+--------------------------------------+
| [v] Ngoai hinh (Ten, Tuoi, Toc, Rau) | <- 5 nhom Accordion ro rang
| [>] Trang phuc (Ao, Quan, Giay, PK)  |
| [>] Mau sac (ColorSwatchPicker 6 o)  |
| [>] Ty le hinh the (3 thanh truot)   |
| [>] Giong doc (Gioi tinh & Voice ID) |
+--------------------------------------+
```

#### Máy tính bảng (`640–1023px`)
```text
+----------------------------------------------------------+
| [Nhan vat: Anh Minh v] [+ Moi] [Nhan doi] [Xoa]  [↶][↷] |
+---------------------------+------------------------------+
|  SAN KHAU PIXI (sticky)   | Mau 1-cham (5 nut gon)       |
|  +---------------------+  | ---------------------------- |
|  |     (460 x 600)     |  | [v] Ngoai hinh               |
|  +---------------------+  | [v] Trang phuc               |
|  [Tu the v] [Cam xuc v]   | [>] Mau sac (Swatch)         |
|  Seed: 1042 [🎲 Ngau nhien]| [>] Ty le hinh the          |
|  [Xuat PNG]               | [>] Giong doc                |
+---------------------------+------------------------------+
```

#### Laptop / Màn hình lớn (`≥1024px`)
```text
+--------------------+------------------------+-----------------------------+
| DANH SACH (2)      | SAN KHAU XEM TRUOC     | TUY CHINH NHAN VAT  [↶][↷]  |
| [+ Them nhan vat]  |                        |                             |
| ------------------ |   +----------------+   | Thu vien 5 mau 1-cham:      |
| > [Av] Anh Minh    |   |                |   | [TN][Cong so][Chu][Ong][HS] |
|   Nam · Truong th. |   |   PIXI 460x600 |   | --------------------------- |
|                    |   | (co gian CSS)  |   | [v] Ngoai hinh              |
|   [Av] Chi Lan     |   |                |   |  Ten · Gioi tinh · Lua tuoi |
|   Nu · Truong th.  |   +----------------+   |  Kieu toc · Kieu rau        |
|                    |                        | [v] Trang phuc              |
|                    | [Tu the v][Cam xuc v]  |  Ao · Quan · Giay · Phu kien|
|                    | Seed: 1042 [🎲 Doi]    | [v] Mau sac (6 SwatchPicker)|
|                    | [Nhan doi] [Xuat PNG]  | [>] Ty le (Cao/Dau/Vai)     |
|                    | [Xoa nhan vat]         | [>] Giong doc               |
+--------------------+------------------------+-----------------------------+
```

---

### 4.6 Wireframe 4: Màn hình "Xem trước" (thay `PreviewTab`)

Bố cục **3 cột** chuẩn studio trên desktop (`≥1024px`), dùng Drawer trên tablet, và ghim sân khấu 9:16 trên cùng ở mobile. Sân khấu giữ cố định bộ đệm nội bộ `540×960` và chỉ scale bằng CSS.

#### Điện thoại (`<640px`)
```text
+--------------------------------------+
|  [Ghim san khau]   [50%|100%]   [?]  | <- Thanh nho tren san khau
|       +--------------------+         |
|       |   SAN KHAU 9:16    |         | <- aspect-[9/16], max-h-[44dvh]
|       |     (540x960)      |         |    (co the ghim sticky top)
|       +--------------------+         |
| [⏮][◀][▶ Phat][▶|][⏭] 00:12 / 01:04 | <- Transport (nut 44x44px)
| [======●================]            | <- Scrubber danh dau ranh gioi canh
+--------------------------------------+
| Dai timeline (cuon ngang trong khung)|
| [SH001 8s][>SH002 9s][SH003 7s]...   |
+--------------------------------------+
| [Cong tac & Look A/B v]  [Canh (7) v]| <- Mo BottomSheet Inspector / List
+--------------------------------------+
```

#### Máy tính bảng (`640–1023px`)
```text
+----------------------------------------------------------+
| [☰ Danh sach canh]   SH002 · 00:12.4 / 01:04.0  [⚙ Tuy chon]
+----------------------------------------------------------+
|                  +--------------------+                  |
|                  |                    |                  |
|                  |   SAN KHAU 9:16    |  (Drawer trai:   |
|                  |     (540x960)      |   Danh sach canh)|
|                  |                    |  (Drawer phai:   |
|                  +--------------------+   Inspector/A-B) |
|  [⏮][◀-1f][▶ Phat][+1f▶][⏭]  [🔁 Lap]  [🔊]  [?]       |
|  [========|=====●====|=========|========]                |
|  [SH001 8.2s][>SH002 9.4s][SH003 7.8s][SH004 8.5s]...    |
+----------------------------------------------------------+
```

#### Laptop / Màn hình lớn (`≥1024px`)
```text
+------------------+-------------------------------+-------------------------+
| CANH (7)         |      SAN KHAU 9:16            | KIEM TRA & HIEN THI     |
|                  |      +-----------------+      |                         |
| [v] SH001 · 8.2s |      |                 |      | Hien thi & Go loi:      |
|  Cau hoi mo dau  |      |   PIXI 540x960  |      |  [x] Vung an toan 9:16  |
| >[!] SH002 · 9.4s|      |   (CSS scale)   |      |  [ ] Go loi Lip-sync    |
|  Boc tach chi phi|      |                 |      |  Chat luong: [50%|100%] |
| [v] SH003 · 7.8s |      +-----------------+      |                         |
| [v] SH004 · 8.5s | [⏮][◀][▶][▶][⏭] 00:12 / 01:04| So sanh A/B nhanh:      |
| [v] SH005 · 9.1s | [=====|===●===|====|====]     |  Look: [Goc|Classic|...] |
| [v] SH006 · 9.8s | [🔁 Lap canh] [🔊 Am] [?]     |  Phu de: [Karaoke v]    |
| [v] SH007 · 8.0s | ----------------------------- |                         |
|                  | DAI TIMELINE CAC CANH         | Khung hinh hien tai:    |
|                  | [SH01][>SH02][SH03][SH04]...  |  Canh: SH002 (Look:...) |
|                  |                               |  Thoai: "Tien phong..." |
+------------------+-------------------------------+-------------------------+
```

---

### 4.7 Wireframe 5: Màn hình "Xuất video" (thay `ExportTab`)

#### Điện thoại (`<640px`)
```text
+--------------------------------------+
| KIEM TRA TRUOC KHI XUAT (4/5 dat)    |
| (v) Thoi luong: 64.0s (>= 60s)       |
| (v) Giong doc WAV: 14/14 (100%)      |
| (v) FFmpeg: San sang                 |
| (!) 1 khang dinh chua xac minh [Sua] |
+--------------------------------------+
| TUY CHON XUAT                        |
| Dinh dang: [MP4 (1080p) v]           |
| [x] Nhung phu de vao video           |
| > Tuy chon nang cao (FPS, CRF, LUFS) |
|                                      |
| [=========== XUAT VIDEO ===========] |
| Dang xuat: 48% · 920/1920f · ~28s [X]|
+--------------------------------------+
| KET QUA TAI XUONG                    |
| [⬇ Tai MP4 (18.4 MB)]                |
| [⬇ Tai SRT]   [⬇ Tai QA JSON]       |
+--------------------------------------+
| BAO CAO QA (Dang the doc de hieu)    |
| [DAT] Do phan giai 1080x1920 @ 30fps |
| [CANH BAO] Nhip doc 185 WPM -> ...   |
| [Xem JSON tho]                       |
+--------------------------------------+
| > Kiem chung ky thuat (RGBA/Golden)  | <- Thu gon mac dinh
+--------------------------------------+
```

#### Máy tính bảng (`640–1023px`)
```text
+----------------------------------------------------------+
| KIEM TRA TRUOC KHI XUAT (Preflight Checklist)            |
| (v) >= 60s · (v) WAV 100% · (v) FFmpeg · (!) Claims [Sua]|
+----------------------------+-----------------------------+
| TUY CHON CO BAN            | XUAT & TIEN DO              |
| Dinh dang [MP4 1080p v]    | [====== XUAT VIDEO ======]  |
| [x] Nhung phu de           | [████████░░] 82% · ~11s [Huy]
| > Nang cao (FPS/CRF/LUFS)  | The tai: [MP4] [SRT] [QA]   |
+----------------------------+-----------------------------+
| BAO CAO QA (Luoi the 2 cot)             [Xem JSON tho]   |
| [DAT] 1080x1920 · 30fps    | [DAT] Auto-ducking <= -6dB  |
| [DAT] Thoi luong 64.0s     | [CANH BAO] Claims chua duyet|
+----------------------------------------------------------+
| > Kiem chung ky thuat (RGBA · Golden Frames · Benchmark) |
+----------------------------------------------------------+
```

#### Laptop / Màn hình lớn (`≥1024px`)
```text
+----------------------------------+----------------------------------+
| KIEM TRA TRUOC KHI XUAT          | TUY CHON & XUAT VIDEO            |
| (v) Thoi luong >= 60s (64.0s)    | Dinh dang: [MP4 H.264 1080p v]   |
| (v) Giong doc WAV: 14/14 (100%)  | [x] Nhung phu de Karaoke         |
| (v) FFmpeg: San sang             | > Nang cao (FPS, CRF, Encoder,   |
| (v) Khong tran chu phu de        |             Loudness -14 LUFS)   |
| (!) 1 claims chua xac minh [Sua] |                                  |
|                                  | [========= XUAT VIDEO =========] |
|                                  | Tien do: 1240/1920f · 64% · ~19s |
|                                  | [Huy xuat]                       |
|                                  |                                  |
|                                  | KET QUA: [MP4] [SRT] [QA JSON]   |
+----------------------------------+----------------------------------+
| BAO CAO CHAT LUONG (QA REPORT)                       [Xem JSON tho] |
| [DAT] Do phan giai  [DAT] Thoi luong  [DAT] Am thanh  [CB] Claims   |
|       1080x1920/30        64.0 giay         -14 LUFS        1 muc   |
+---------------------------------------------------------------------+
| > Kiem chung ky thuat (RGBA · Golden Frames WebGL · Benchmark 6 Look)
+---------------------------------------------------------------------+
```

---

## 5. Hệ thống Thiết kế (Design System — Tailwind v4 CSS-first)

### 5.1 Token khai báo bằng Tailwind v4 (`src/index.css`)
Sử dụng `@import "tailwindcss";`, `@custom-variant dark (&:where(.dark, .dark *));` và khối `@theme` ánh xạ trực tiếp tới biến CSS ngữ nghĩa của `:root` (Sáng) và `.dark` (Tối). Không dùng màu hex trực tiếp trong JSX.

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  /* Màu ngữ nghĩa */
  --color-canvas: var(--cs-canvas);
  --color-surface: var(--cs-surface);
  --color-surface-raised: var(--cs-surface-raised);
  --color-surface-subtle: var(--cs-surface-subtle);
  --color-border: var(--cs-border);
  --color-border-strong: var(--cs-border-strong);
  --color-text: var(--cs-text);
  --color-text-muted: var(--cs-text-muted);
  --color-text-subtle: var(--cs-text-subtle);

  --color-primary: var(--cs-primary);
  --color-primary-hover: var(--cs-primary-hover);
  --color-primary-soft: var(--cs-primary-soft);
  --color-primary-fg: var(--cs-primary-fg);

  --color-success: var(--cs-success);
  --color-success-soft: var(--cs-success-soft);
  --color-warning: var(--cs-warning);
  --color-warning-soft: var(--cs-warning-soft);
  --color-danger: var(--cs-danger);
  --color-danger-soft: var(--cs-danger-soft);
  --color-info: var(--cs-info);
  --color-info-soft: var(--cs-info-soft);

  /* Phông chữ tự đóng gói (không CDN) */
  --font-sans: "Be Vietnam Pro", system-ui, -apple-system, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;

  /* Bán kính (Radius) */
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --radius-xl: 18px;

  /* Đổ bóng tinh gọn (Single-elevation) */
  --shadow-sm: 0 1px 2px rgb(15 23 42 / 0.06);
  --shadow-md: 0 8px 24px -6px rgb(15 23 42 / 0.14);
  --shadow-lg: 0 18px 40px -10px rgb(15 23 42 / 0.24);

  /* Chuyển động */
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --duration-fast: 120ms;
  --duration-base: 180ms;
  --duration-slow: 260ms;
}
```

### 5.2 Bảng màu ngữ nghĩa Sáng & Tối (đạt WCAG 2.2 AA)

| Token ngữ nghĩa | Chế độ Sáng (`:root`) | Chế độ Tối (`.dark`) | Mục đích & Tương phản kiểm chứng |
| :--- | :--- | :--- | :--- |
| `--cs-canvas` | `#F8FAFC` | `#0B0F17` | Nền trang tổng thể |
| `--cs-surface` | `#FFFFFF` | `#111827` | Nền thẻ, thanh bên, header |
| `--cs-surface-raised` | `#FFFFFF` | `#182234` | Dialog, Drawer, Popover, Dropdown |
| `--cs-surface-subtle` | `#F1F5F9` | `#161F30` | Ô nhập, hàng chọn nhẹ, vùng dropzone |
| `--cs-border` | `#E2E8F0` | `#243045` | Viền đơn tầng 1px (`single-elevation`) |
| `--cs-border-strong` | `#CBD5E1` | `#334155` | Viền hover, phân cách chính |
| `--cs-text` | `#0F172A` | `#F1F5F9` | Chữ chính (≥ 14:1 trên `surface`) |
| `--cs-text-muted` | `#475569` | `#94A3B8` | Mô tả phụ, nhãn phụ (≥ 6.4:1 Light / ≥ 6.1:1 Dark) |
| `--cs-text-subtle` | `#64748B` | `#7C8EA6` | Gợi ý nhập liệu, dấu phân cách (≥ 4.6:1) |
| `--cs-primary` | `#2563EB` *(mặc định)* | `#3B82F6` | Hành động chính (chữ trắng `#FFFFFF` ≥ 5.1:1 Light / ≥ 4.5:1 Dark trên nút đậm) |
| `--cs-primary-hover` | `#1D4ED8` | `#2563EB` | Hover nút chính |
| `--cs-primary-soft` | `#EFF6FF` | `#172554` | Nền mục đang chọn, huy hiệu nhẹ |
| `--cs-success` | `#15803D` | `#22C55E` | Hoàn tất, đạt QA (tương phản chữ ≥ 5:1) |
| `--cs-warning` | `#B45309` | `#F59E0B` | Cần chú ý, cảnh báo QA |
| `--cs-danger` | `#DC2626` | `#F87171` | Lỗi chặn, thao tác xóa |
| `--cs-info` | `#0369A1` | `#38BDF8` | Ghi chú hệ thống, mẹo sử dụng |

> **Cơ chế chuyển Sáng / Tối:** Mặc định **Theo hệ thống (`system`)** lắng nghe `window.matchMedia('(prefers-color-scheme: dark)')`, cho phép người dùng chọn thủ công (`Sáng / Tối / Theo hệ thống`) và lưu tại `localStorage['cartoon_studio_theme']`. Thêm 1 đoạn script nội tuyến nhỏ trong `index.html` để áp class `.dark` trước khi React mount nhằm **chống chớp trắng/đen (FOUC)**.

### 5.3 Phông chữ tự đóng gói (Local-first, không CDN) & Thang chữ
- **Phương án đóng gói:** Tải bộ file `.woff2` cắt gọn tập con **`latin` + `vietnamese`** đặt trong `/public/fonts/`, khai báo `@font-face` (`font-display: swap`) trong `src/index.css`, và **gỡ bỏ hoàn toàn** thẻ `<link href="https://fonts.googleapis.com/...">` trong `index.html`.
  - **Phương án A (khuyên dùng cho tiếng Việt):** **Be Vietnam Pro** (400, 500, 600, 700 — giấy phép **SIL OFL 1.1**, tổng dung lượng ~85 KB) + **JetBrains Mono** (400, 500, 600 — **SIL OFL 1.1**, ~55 KB).
  - **Phương án B:** **Plus Jakarta Sans** (400, 500, 600, 700 — **SIL OFL 1.1**, ~90 KB) + **JetBrains Mono** (OFL 1.1).
  - Ghi nhận đầy đủ giấy phép trong `THIRD_PARTY_NOTICES.md`.
- **Thang chữ & `tabular-nums`:**
  - `text-page-title`: `22px / 1.3` (`font-bold tracking-tight`)
  - `text-section-title`: `16px / 1.35` (`font-semibold`)
  - `text-card-title`: `14px / 1.4` (`font-semibold`)
  - `text-body`: `14px / 1.5` (`font-normal`)
  - `text-caption`: `12px / 1.4` (`font-medium`)
  - **Bắt buộc `tabular-nums` (`font-variant-numeric: tabular-nums`)** cho mọi chỉ số thời gian (`00:12.4 / 01:04.0`), FPS, số khung hình, phần trăm tiến độ, WPM, số cảnh, số seed để tránh rung giật bố cục.

### 5.4 Khoảng cách, Icon & Chuyển động
- **Thang khoảng cách 4px:** dùng chuẩn `4 / 8 / 12 / 16 / 20 / 24 / 32px` (`gap-1` → `gap-8`, `p-4` cho thẻ mobile, `p-5` cho thẻ desktop).
- **Quy tắc bề mặt phẳng (Single-elevation):** Thẻ chính dùng `bg-surface border border-border rounded-lg`; không bọc thẻ con có viền đậm + bóng đổ bên trong thẻ cha — thay bằng đường ngăn `divide-y divide-border` hoặc khối `bg-surface-subtle rounded-md`.
- **Icon:** 100% Lucide React, chuẩn 3 kích thước: `16px` (`w-4 h-4`, trong nút/nhãn), `18px` (`w-[18px] h-[18px]`, điều hướng), `20px` (`w-5 h-5`, đầu thẻ/trạng thái rỗng), độ dày nét thống nhất `strokeWidth={1.75}`.
- **Chuyển động tiết chế:** Chỉ dùng cho mở/đóng Accordion, Drawer/BottomSheet/Dialog, thanh tiến độ và Toast (`120–260ms`, `cubic-bezier(0.2, 0, 0, 1)`). Khi `@media (prefers-reduced-motion: reduce)` hoạt động, đặt `animation-duration: 0.01ms !important; transition-duration: 0.01ms !important;`.

---

## 6. Kiến trúc thư mục & Danh mục Component (`src/renderer/`)

### 6.1 Cấu trúc thư mục mục tiêu
```text
src/renderer/
├── i18n/
│   └── vi.ts                     # Từ điển chuỗi giao diện, mẫu lỗi, nhãn nút tập trung
├── lib/
│   ├── stepStatus.ts             # Hàm thuần tính trạng thái 5 bước (có unit test)
│   ├── errorMapper.ts            # Ánh xạ lỗi Zod / JSON / Pipeline sang tiếng Việt + vị trí nhảy (có unit test)
│   ├── formatters.ts             # Định dạng thời gian, ETA, dung lượng tệp, WPM (có unit test)
│   ├── history.ts                # Stack Undo/Redo thuần TS bất biến cho Script & Characters (có unit test)
│   └── theme.ts                  # Quản lý chế độ Sáng/Tối/Theo hệ thống
├── ui/                           # 26 Component cơ sở của Design System (0 dependency ngoài)
│   ├── Button.tsx, IconButton.tsx, Input.tsx, Textarea.tsx, Select.tsx
│   ├── Switch.tsx, Slider.tsx, SegmentedControl.tsx, Tabs.tsx, Stepper.tsx
│   ├── Card.tsx, StatusPill.tsx, FormField.tsx, Accordion.tsx
│   ├── Dialog.tsx, Drawer.tsx, BottomSheet.tsx, Tooltip.tsx, Toast.tsx
│   ├── Progress.tsx, Skeleton.tsx, EmptyState.tsx, FileDropzone.tsx
│   ├── ColorSwatchPicker.tsx, ConfirmDialog.tsx, Kbd.tsx
│   ├── focusTrap.ts              # Tiện ích bẫy focus & trả focus khi đóng hộp thoại
│   └── index.ts
├── layout/
│   ├── AppShell.tsx              # Khung đáp ứng 4 cỡ màn hình + Header + Sidebar/Rail/BottomNav
│   ├── SystemStatusBar.tsx       # Thanh trạng thái FFmpeg / VieNeu-TTS / Gemini thu gọn
│   ├── OnboardingView.tsx        # Màn hình "Bắt đầu" cho người dùng lần đầu
│   ├── ShortcutsDialog.tsx       # Bảng phím tắt mở bằng phím `?`
│   └── GuideDialog.tsx           # Hộp thoại Hướng dẫn JSON v3.2 truy cập được
├── features/
│   ├── create/                   # Màn hình 1: Tạo video (5 thẻ bước + StyleStudioPanel tái cấu trúc)
│   ├── script/                   # Màn hình 2: Kịch bản (Master-Detail + Accordion + JSON nâng cao + Claims)
│   ├── characters/               # Màn hình 3: Nhân vật (Danh sách + Pixi 460×600 + 5 mẫu + 5 nhóm)
│   ├── preview/                  # Màn hình 4: Xem trước (3 cột + rAF playhead + Timeline + A/B Look)
│   ├── export/                   # Màn hình 5: Xuất video (Preflight + ETA + QA thẻ + Kiểm chứng thu gọn)
│   └── ui-kit/                   # Trang ?ui-kit chỉ dùng khi phát triển (DEV)
├── services/                     # Giữ nguyên apiClient, audioMixer, exporter, stylePreviewRenderer, ttsClient
└── __tests__/
    └── uiLogic.test.ts           # Unit test cho stepStatus, errorMapper, formatters, history
```

### 6.2 Kiểm kê đầy đủ 26 Component cơ sở & Trạng thái bắt buộc
Mọi component trong `src/renderer/ui/` đều chuẩn hóa 6 trạng thái: **mặc định, hover, focus-visible (`ring-2 ring-primary ring-offset-2`), active, disabled (`opacity-50 pointer-events-none`), loading / error**.

| Nhóm | Component | Ghi chú kỹ thuật & Truy cập (a11y) |
| :--- | :--- | :--- |
| **Hành động** | `Button`, `IconButton` | Biến thể `primary`, `secondary`, `ghost`, `danger`; cỡ `sm`, `md` (`min-h-[44px]` trên mobile), `lg`; trạng thái `loading` có spinner + `aria-busy`; `IconButton` bắt buộc `aria-label`. |
| **Nhập liệu** | `Input`, `Textarea`, `Select`, `Switch`, `Slider`, `ColorSwatchPicker`, `FileDropzone` | `FormField` tự sinh `id`, gắn `htmlFor`, `aria-invalid` và `aria-describedby` tới gợi ý & dòng lỗi. `ColorSwatchPicker` gồm bảng 12 màu đời sống Việt Nam chọn 1-chạm + ô nhập mã hex tùy chỉnh. `FileDropzone` hỗ trợ kéo-thả, chọn file và thao tác bàn phím (`Enter`/`Space`). |
| **Điều hướng & Chọn** | `SegmentedControl`, `Tabs`, `Stepper`, `Accordion` | Hỗ trợ điều hướng phím mũi tên `←/→` (`Tabs`/`SegmentedControl`), `aria-selected`, `aria-expanded`, `aria-controls`. |
| **Lớp phủ (Overlay)** | `Dialog`, `Drawer`, `BottomSheet`, `ConfirmDialog`, `Tooltip`, `Toast` | `Dialog` tự chuyển thành `BottomSheet` toàn chiều rộng trên `<640px` (hoặc gọi `BottomSheet` trực tiếp). Có `role="dialog"`, `aria-modal="true"`, **bẫy focus**, đóng bằng `Esc` và trả focus về nút mở. `Toast` bọc trong vùng `aria-live="polite"` (`assertive` cho lỗi). |
| **Phản hồi & Hiển thị** | `Card`, `StatusPill`, `Progress`, `Skeleton`, `EmptyState`, `Kbd` | `Progress` hiển thị thanh %, khung hình và `ETA` bằng `tabular-nums`, gắn `role="progressbar"` + `aria-valuenow`. `StatusPill` luôn có biểu tượng hoặc dấu chấm kèm chữ (không chỉ dựa vào màu sắc). |

### 6.3 Trang `UI Kit` cho phát triển (`?ui-kit`)
- Chỉ mở khi URL có `?ui-kit` (hoặc `import.meta.env.DEV`).
- Hiển thị tất cả 26 component ở đầy đủ trạng thái (mặc định, hover, focus, disabled, loading, error), nút chuyển nhanh **Sáng / Tối** và khung kiểm tra độ rộng mô phỏng để người dùng duyệt trực tiếp bằng mắt sau U1.

---

## 7. Nội dung & Vi mô (Microcopy, i18n tập trung & Ánh xạ lỗi)

### 7.1 Quy ước ngôn ngữ tiếng Việt
- **Xưng hô:** Thân thiện, trực tiếp, dùng **"bạn"** khi cần chỉ dẫn; tránh từ ngữ quá kỹ thuật ở lớp ngoài (ví dụ dùng *"Cảnh"* thay vì *"Shot"*, *"Giọng đọc cục bộ"* thay vì *"FastAPI TTS"*, *"Khẳng định cần kiểm chứng"* thay vì *"claims[]"* — giữ tên trường kỹ thuật trong ngoặc khi ở chế độ JSON nâng cao).
- **Động từ nút chuẩn hóa toàn ứng dụng:**

| Hành động | Nhãn nút chuẩn | Không dùng rải rác |
| :--- | :--- | :--- |
| Chạy toàn bộ pipeline | `Chạy trọn quy trình` | ~~Render tự động~~ / ~~Bắt đầu pipeline~~ |
| Nạp kịch bản | `Nạp kịch bản` | ~~Import JSON~~ / ~~Áp dụng JSON~~ |
| Nghe thử giọng / thoại | `Nghe thử` | ~~Test voice~~ / ~~Phát thử~~ |
| Tạo giọng đọc | `Tạo giọng đọc` | ~~Tổng hợp TTS~~ / ~~Sinh WAV~~ |
| Xuất video | `Xuất video` | ~~Render MP4~~ / ~~Xuất bản~~ |
| Lưu thủ công / thử lưu lại | `Lưu lại` | ~~Save~~ / ~~Ghi đè~~ |
| Hủy tác vụ đang chạy | `Hủy` | ~~Dừng ngay~~ / ~~Abort~~ |
| Nhảy đến chỗ lỗi | `Đến chỗ lỗi` | ~~Xem~~ / ~~Mở cảnh~~ |

- **Định dạng số & thời gian chuẩn (`src/renderer/lib/formatters.ts`):**
  - Thời gian ngắn: `01:04` (`mm:ss`) hoặc `00:12.4` khi đang tua từng khung.
  - Ước lượng còn lại (ETA): `Còn khoảng 28 giây`, `Còn khoảng 1 phút 15 giây`.
  - Nhịp đọc: `162 từ/phút` (chuẩn 130–185 từ/phút).
  - Phần trăm & dung lượng: `84%`, `18,4 MB`.
- **Nguồn nhãn duy nhất:** Nhãn miền dữ liệu (bối cảnh, đạo cụ, cảm xúc, tư thế, trang phục, camera, chuyển cảnh, SFX, thời tiết) tiếp tục đọc trực tiếp từ `src/shared/assets.ts` và `src/styles/registry.ts`; toàn bộ chuỗi UI (tiêu đề, nút, mô tả, thông báo rỗng, thông báo lỗi) tập trung tại `src/renderer/i18n/vi.ts`.

### 7.2 Công thức thông báo lỗi & Bảng ánh xạ lỗi thân thiện
Mọi lỗi hiển thị cho người dùng tuân theo công thức 3 phần:
> **"Không thể [hành động] vì [nguyên nhân cụ thể & vị trí]. Hãy [cách sửa trực tiếp]."**

| Nguồn lỗi kỹ thuật (Zod / Validator / API) | Thông báo thân thiện (`errorMapper.ts`) | Nút hành động đi kèm |
| :--- | :--- | :--- |
| `SyntaxError: Unexpected token...` khi parse JSON | *"Không thể nạp kịch bản vì định dạng JSON bị thiếu dấu phẩy hoặc ngoặc ở gần dòng X. Hãy kiểm tra lại khối JSON hoặc sao chép nguyên khối từ AI."* | `Mở trình sửa JSON` |
| `shots.N.backgroundId` không nằm trong danh sách | *"Không thể dùng bối cảnh ở Cảnh SH00X vì tên bối cảnh chưa có trong thư viện. Hãy chọn bối cảnh có sẵn hoặc khai báo trong bối cảnh tùy biến."* | `Đến chỗ lỗi` (mở Cảnh SH00X → mục Bối cảnh) |
| `shots.N.lines.M.speaker` không có trong `characters` | *"Không thể gán giọng đọc ở Cảnh SH00X (câu M) vì nhân vật chưa tồn tại. Hãy chọn nhân vật có sẵn hoặc thêm mới ở bước Nhân vật."* | `Đến chỗ lỗi` (mở Cảnh SH00X → Lời thoại) |
| `shots.N.lines` rỗng hoặc chữ quá dài | *"Cảnh SH00X chưa có lời thoại (hoặc câu thoại quá dài gây tràn phụ đề). Hãy rút gọn dưới 18 từ mỗi câu để phụ đề hiển thị đẹp."* | `Đến chỗ lỗi` |
| Tổng thời lượng `< 60s` | *"Video hiện ước tính X giây, ngắn hơn mức khuyến nghị 60 giây. Hãy bổ sung thêm cảnh hoặc lời thoại trước khi xuất."* | `Mở Kịch bản` |
| `claims[]` chưa xác minh | *"Còn N thông tin số liệu chưa được đánh dấu xác minh nguồn. Hãy kiểm tra và xác nhận nguồn trước khi xuất bản."* | `Mở bảng kiểm duyệt` |
| VieNeu-TTS `ECONNREFUSED` / timeout | *"Không thể kết nối máy chủ giọng đọc cục bộ vì dịch vụ chưa được bật. Hãy chạy `start-tts.bat` hoặc bật chế độ dự phòng Gemini."* | `Mở cấu hình Giọng đọc` |
| FFmpeg chưa cài | *"Không thể xuất file MP4 bằng FFmpeg vì máy chưa cấu hình `FFMPEG_PATH`. Hãy cài FFmpeg hoặc chọn xuất WebM ngay trên trình duyệt."* | `Đổi sang WebM` |

---

## 8. Kiến trúc Hiệu năng, Bảo toàn PixiJS & Kế hoạch Kiểm thử

### 8.1 Bảo toàn PixiJS Stage & Ngân sách ≥ 24 fps (Acer Nitro 5 — GTX 1650)
1. **Không tạo lại Renderer khi resize:**
   - Sân khấu Xem trước giữ độ phân giải nội bộ cố định **`540×960`** (chế độ 50% mặc định) hoặc **`1080×1920`** (khi người dùng chủ động bật nút chất lượng `100%`), đặt trong khung CSS `aspect-[9/16] max-h-full w-auto max-w-full` với `canvas { width: 100% !important; height: 100% !important; }`.
   - Sân khấu Nhân vật giữ cố định **`460×600`** và scale qua CSS.
   - PixiJS mount bằng `useRef` ổn định (`autoStart: false`), chỉ gọi `destroy()` khi unmount màn hình hoặc khi người dùng đổi rõ ràng giữa `50%` và `100%`.
2. **Tách vòng lặp `requestAnimationFrame` khỏi React state:**
   - Khi đang phát (`isPlaying === true`), lưu `playheadMsRef.current` trong `useRef`, gọi `renderer.renderAtTime(...)` trực tiếp trong rAF và cập nhật vị trí con trượt scrubber + nhãn timecode trực tiếp qua DOM ref (hoặc đồng bộ React state tối đa ~8–10 lần/giây chỉ để làm nổi bật cảnh đang phát trên danh sách).
   - Tránh hoàn toàn tình trạng re-render 60 lần/giây của `PreviewTab`, giúp giảm >80% thời gian JS main-thread trên mỗi khung hình.
3. **Tải lười từng màn hình (`React.lazy`):**
   - Tách bundle theo 5 màn hình (`CreateView`, `ScriptView`, `CharactersView`, `PreviewView`, `ExportView`) + `UiKitPage` bọc trong `<Suspense fallback={<ScreenSkeleton />}>` để giảm thời gian tải ban đầu và giữ bộ nhớ nhẹ.
4. **Ranh giới tất định:** Thời gian thật (`performance.now()`, `setTimeout`, `requestAnimationFrame`) chỉ tồn tại trong lớp UI (`src/renderer/`) cho hoạt ảnh giao diện, debounce tự lưu và đồng hồ phát preview — **không bao giờ** truyền vào `src/shared/`, `src/render/`, `src/scene/`, `src/character/` hay `src/server/`.

### 8.2 Phím tắt toàn cục & Màn hình Xem trước
| Phím tắt | Phạm vi | Tác dụng |
| :--- | :--- | :--- |
| `?` | Toàn cục (khi không gõ trong input) | Mở bảng phím tắt (`ShortcutsDialog`) |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Kịch bản & Nhân vật | Hoàn tác / Làm lại chỉnh sửa |
| `Ctrl+S` | Toàn cục | Lưu ngay lập tức (bên cạnh tự lưu debounce 1,2s) |
| `Space` | Xem trước | Phát / Tạm dừng |
| `←` / `→` | Xem trước | Lùi / Tiến 1 khung hình (giữ `Shift` để nhảy 1 giây) |
| `[` / `]` | Xem trước | Nhảy về cảnh trước / cảnh sau |
| `Esc` | Toàn cục | Đóng Dialog / Drawer / BottomSheet đang mở |

### 8.3 Chiến lược kiểm thử (0 dependency mới)
1. **Unit test tự động (Vitest — `npm test`):**
   - Giữ xanh 100% **51 test hiện có** (`studio.test.ts` & `styles.test.ts`).
   - Thêm mới `src/renderer/__tests__/uiLogic.test.ts` kiểm thử:
     - `computeAllStepStatuses()` cho cả 5 bước ở đủ trường hợp (`pending`, `attention`, `done`, thiếu WAV, có `claims[]`, thiếu nhân vật).
     - `mapValidationErrorToVietnamese()` & `mapRuntimeErrorToVietnamese()` (đảm bảo luôn khớp mẫu *"Không thể… vì…. Hãy…"* và trả về đúng `shotId` / `field` đích).
     - `formatTimecodeShort()`, `formatEtaVietnamese()`, `formatBytesVietnamese()`.
     - `createHistoryStack()` (`push`, `undo`, `redo`, giới hạn 50 bước, tính bất biến).
2. **Kiểm thử hiển thị & Responsive thủ công (ma trận 4 cỡ × 2 chế độ):**
   - Thực hiện bằng trình duyệt (DevTools Device Toolbar) trên trang `?ui-kit` và đủ 5 màn hình thật ở **8 tổ hợp**:
     - `360×800` (Sáng & Tối) — kiểm tra không cuộn ngang, Bottom Nav không che nút cuối trang, vùng bấm `≥44×44px`, BottomSheet mở mượt.
     - `768×1024` (Sáng & Tối) — kiểm tra Rail trái 64px, Drawer danh sách/inspector, lưới 2 cột cân đối.
     - `1280×720` (Sáng & Tối) — kiểm tra bố cục 3 cột Xem trước không cắt sân khấu 9:16, các thẻ tạo video gọn mắt.
     - `1920×1080` (Sáng & Tối) — kiểm tra độ rộng tối đa hợp lý, không bị kéo giãn loãng chữ.
   - Kiểm thử hiệu năng trên **Acer Nitro 5 (GTX 1650)**: đo FPS phát ở chế độ 50% đạt `≥24 fps` và kiểm tra kéo đổi kích thước cửa sổ không xuất hiện log tạo lại WebGL/Pixi context.

---

## 9. Kế hoạch Di chuyển theo Giai đoạn (U1 → U7)

Mỗi giai đoạn kết thúc với `npm test` xanh + tóm tắt ngắn kèm hướng dẫn kiểm tra, rồi dừng chờ xác nhận trước khi sang giai đoạn kế tiếp.

| Giai đoạn | Mục tiêu & Sản phẩm bàn giao | Các file chính |
| :--- | :--- | :--- |
| **U1: Nền tảng thiết kế** | Tự đóng gói font tiếng Việt (OFL, gỡ CDN khỏi `index.html`), khai báo token `@theme` + Sáng/Tối (`src/index.css`), viết đủ 26 component trong `src/renderer/ui/`, `src/renderer/i18n/vi.ts`, `src/renderer/lib/*` + unit test, và trang `?ui-kit` để duyệt bằng mắt. | `index.html`, `public/fonts/*`, `src/index.css`, `src/renderer/ui/*`, `src/renderer/i18n/vi.ts`, `src/renderer/lib/*`, `src/renderer/features/ui-kit/*`, `src/renderer/__tests__/uiLogic.test.ts` |
| **U2: App Shell** | Xây `AppShell` responsive (Sidebar / Rail / Bottom Nav), Header (đổi tên dự án tại chỗ, chỉ báo tự lưu debounce + `Ctrl+S`, CTA chạy pipeline, menu Sáng/Tối), `SystemStatusBar` thu gọn, huy hiệu 5 bước từ dữ liệu thật, `GuideDialog` & `ShortcutsDialog`, Toast toàn cục, và `OnboardingView` ("Bắt đầu"). | `src/App.tsx`, `src/renderer/layout/*` |
| **U3: Tạo video** | Tái cấu trúc `ProjectTab` + `StyleStudioPanel` thành 5 thẻ bước dọc (`CreateView`): Chủ đề → Phong cách (lưới 2×2/4 cột + Nâng cao) → Giọng đọc có nút Nghe thử → Lấy & nạp JSON kéo-thả kèm bảng Lỗi/Cảnh báo có nút "Đến chỗ lỗi" → Tóm tắt & Chạy trọn quy trình có ETA + Hủy. | `src/renderer/features/create/*` |
| **U4: Kịch bản** | Tái cấu trúc `ScriptTab` thành Master–Detail (`ScriptView`): danh sách cảnh có tìm/lọc/sắp xếp (kéo-thả + nút ↑/↓), chi tiết 7 nhóm Accordion, tab **JSON nâng cao** đồng bộ 2 chiều, quản lý `claims[]`, Undo/Redo (`Ctrl+Z`/`Ctrl+Shift+Z`), `ConfirmDialog` khi xóa, cảnh báo thay đổi chưa lưu. | `src/renderer/features/script/*` |
| **U5: Nhân vật & Xem trước** | Tái cấu trúc `CharactersTab` (`CharactersView`: danh sách bên + Pixi `460×600` + 5 mẫu 1-chạm + 5 nhóm điều khiển + `ColorSwatchPicker` + Undo/Redo) và `PreviewTab` (`PreviewView`: 3 cột desktop / Drawer tablet / ghim mobile, tách rAF playhead khỏi React state, thanh tua có mốc cảnh, dải timeline, công tắc Safe Area / Lip-sync / 50%-100% / A-B Look, đủ phím tắt `Space`, `←/→`, `[` `]`). | `src/renderer/features/characters/*`, `src/renderer/features/preview/*` |
| **U6: Xuất video** | Tái cấu trúc `ExportTab` (`ExportView`): Preflight checklist đầy đủ có nút nhảy tới chỗ sửa, tùy chọn Cơ bản + khối "Nâng cao" (FPS/CRF/Encoder/LUFS), tiến độ frame + ETA + Hủy, thẻ tải MP4/SRT/QA, Báo cáo QA dạng thẻ Đạt/Cảnh báo/Lỗi + xem JSON thô, và khối "Kiểm chứng kỹ thuật" (RGBA, Golden Frames, Benchmark 6 Look) thu gọn mặc định. | `src/renderer/features/export/*` |
| **U7: Hoàn thiện & Tài liệu** | Rà soát toàn diện a11y (bàn phím, tương phản, `aria-*`), trạng thái rỗng/đang tải/lỗi ở mọi khu vực, dọn file cũ không còn dùng, chạy kiểm tra đủ 4 cỡ × Sáng/Tối, cập nhật `PROJECT_ARCHITECTURE.md`, `THIRD_PARTY_NOTICES.md` và viết `docs/UI_GUIDE.md`. | `PROJECT_ARCHITECTURE.md`, `THIRD_PARTY_NOTICES.md`, `docs/UI_GUIDE.md` |

---

## 10. Các lựa chọn cần chốt trước khi vào U1

Để bắt đầu **U1 (Nền tảng thiết kế)** đúng ý ngay từ đầu, xin xác nhận 3 điểm sau:

1. **Giao diện mặc định khi mở lần đầu:**
   - **A (Khuyên dùng):** Theo hệ thống (`system` — tự theo Sáng/Tối của Windows/macOS, người dùng đổi tay và lưu lại được).
   - **B:** Mặc định **Tối (Dark)**, vẫn có nút chuyển sang Sáng.
   - **C:** Mặc định **Sáng (Light)**, vẫn có nút chuyển sang Tối.
2. **Màu thương hiệu chính (`--color-primary`):**
   - **A (Khuyên dùng):** Xanh Cobalt (`#2563EB` Sáng / `#3B82F6` Tối — rõ nét, chuẩn studio sáng tạo hiện đại, tương phản cao).
   - **B:** Xanh chàm Indigo (`#4F46E5` Sáng / `#6366F1` Tối — cảm giác sản phẩm công nghệ tinh gọn).
   - **C:** Xanh ngọc lục bảo Teal (`#0D9488` Sáng / `#14B8A6` Tối — dịu mắt, khác biệt).
3. **Bộ font tiếng Việt tự đóng gói (OFL, không CDN):**
   - **A (Khuyên dùng):** **Be Vietnam Pro** (tối ưu dấu tiếng Việt ở kích cỡ nhỏ) + **JetBrains Mono** (cho timecode, số liệu, JSON).
   - **B:** **Plus Jakarta Sans** + **JetBrains Mono**.
