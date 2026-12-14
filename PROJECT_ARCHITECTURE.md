# Kiến trúc & Danh mục Chức năng — Cartoon Studio (RenderVideoTool)

> **Cập nhật theo phiên bản hiện tại (Script JSON Spec v3.2 — Hệ sinh thái Style Pack đa Look)**
> Ứng dụng web tạo video hoạt hình & giải thích nguyên lý **dọc 9:16 (1080×1920, 30fps)** hoàn toàn **tất định (deterministic)** bằng tiếng Việt: hỗ trợ **6 phong cách hình ảnh (Look)** kết hợp theo từng cảnh, **3 chuyển cảnh liên-look**, **4 gói Camera**, **phụ đề Karaoke từng từ tiếng Việt**, **engine trộn âm 48kHz dùng chung có auto-ducking & 6 SFX**, **16 bối cảnh (gồm 7 bối cảnh Việt Nam chuyên biệt)**, **6 hiệu ứng thời tiết**, **9 chủ đề + 5 công thức kể chuyện + bảng kiểm duyệt `claims[]`**, đồng thời bảo toàn tương thích ngược 100% với kịch bản v3.1 (`classic`).

---

## 1. Tổng quan công nghệ (Tech Stack)

| Tầng | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| **Giao diện (Frontend)** | React 19, TypeScript (strict), Tailwind CSS v4, Lucide React | Không gian làm việc 5 tab responsive, Studio Phong cách 1-chạm, A/B preview switcher, kiểm duyệt `claims[]`, theo dõi tiến độ render & QA trực tiếp. |
| **Đồ họa 2D & Style Packs** | PixiJS v8 (`autoStart: false`) + GLSL Fragment Filters nội bộ | Dựng rig nhân vật vector 2D, 16 bối cảnh + custom backgrounds, 44 vật thể + customObjects, 6 Look (Tầng 0–3) tối ưu VRAM 4GB qua `StyleResourceCache`, 6 hiệu ứng thời tiết & phụ đề Karaoke. |
| **Âm thanh dùng chung 48kHz** | Pure TS DSP (`src/shared/audio/`) | Tổng hợp 5 sắc thái nhạc nền 48kHz + 6 SFX tất định + tự giảm nhạc khi thoại (`auto-ducking ≤ -6dB`) dùng chung bit-for-bit giữa Preview trình duyệt và FFmpeg server. |
| **Kiểm duyệt dữ liệu** | Zod v4 | Schema chuẩn duy nhất (`src/shared/schemas.ts`) cho Project, StylePackManifest, Script v3.2, Shot, Claims, Timeline (kèm `words[]`) và QA Report. |
| **Máy chủ cục bộ (Backend)** | Node.js, Express, `tsx`, Vite Middleware | Lưu trữ dự án nguyên tử (chống path traversal), cache WAV theo SHA-256, proxy Gemini TTS dự phòng, pipe Raw-RGBA sang FFmpeg. |
| **Giọng đọc tiếng Việt (TTS)** | **VieNeu-TTS Local** (`services/tts/app.py`, port `8123`) + **Gemini TTS** dự phòng | Tổng hợp giọng đọc tiếng Việt theo đúng giới tính Nam/Nữ, tự động chuẩn hóa số/tiền/ngày/đơn vị tiếng Việt trước khi đọc. |
| **Xuất video & QA** | FFmpeg Raw-RGBA Pipe (H.264 + AAC 48kHz + loudnorm -14 LUFS) & Browser WebM fallback | Kết xuất 1080×1920 @ 30fps, xuất `.srt` & `qa-report.json` (độ phân giải, FPS, ≥60s, auto-ducking, nhất quán đa Look, WPM nhịp đọc, `claims[]`), Golden Frames & Look Benchmark. |
| **Kiểm thử tự động** | Vitest (`npm test`) | Kiểm chứng toàn diện schema v3.1/v3.2, PRNG, quy tắc cấm hàm không tất định, Golden Frames, 6 Look, 48kHz audio/ducking/SFX, Karaoke, 3 kịch bản mẫu ≥60s, 16 bối cảnh, 6 thời tiết, QA và đồng bộ `SCRIPT_JSON_GUIDE.md`. |

---

## 2. Sơ đồ kiến trúc tổng thể

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        TRÌNH DUYỆT (React 19 SPA)                          │
│  ┌───────────┬───────────┬────────────┬────────────┬────────────┐          │
│  │ Tạo video │ Kịch bản  │  Nhân vật  │ Xem trước  │ Xuất video │          │
│  │+StylePack │+Claims/v32│  (Rig 2D)  │+A/B Look   │+QA/Bench   │          │
│  └─────┬─────┴─────┬─────┴──────┬─────┴──────┬─────┴──────┬─────┘          │
│        └───────────┴────────────┴────────────┴────────────┘                │
│                                 │                                          │
│   ┌─────────────────────────────┴────────────────────────────────────┐     │
│   │             SHARED CORE (Tất định 100% — src/shared)             │     │
│   │  Zod Schemas v3.2 · PRNG · Timeline + Word Karaoke · ScriptSpec  │     │
│   │  16 Backgrounds · 44 Props · 48kHz Audio/Ducking/SFX Synthesizer │     │
│   └─────────────────────────────┬────────────────────────────────────┘     │
│                                 │                                          │
│   ┌─────────────────────────────┴────────────────────────────────────┐     │
│   │        STYLE PACK & PIXIJS v8 SCENE ENGINE (src/styles + scene)  │     │
│   │  6 Looks (classic/paper-cut/diagram-math/riso/painted-depth/     │     │
│   │  crosshatch) · StyleResourceCache (4GB VRAM) · 4 Cameras         │     │
│   │  3 Inter-Look Transitions · 6 Weather FX · Karaoke Captions      │     │
│   └───────────────┬─────────────────────────────────┬────────────────┘     │
└───────────────────┼─────────────────────────────────┼──────────────────────┘
                    │ HTTP (Client -> Local TTS)      │ REST API + Raw RGBA
                    ▼                                 ▼
┌──────────────────────────────────┐  ┌──────────────────────────────────────┐
│   VieNeu-TTS Local Service       │  │      Express Server (server.ts)      │
│   services/tts/app.py (:8123)    │  │  • ProjectStore (projects/<id>/)     │
│   • Auto-start bởi server.ts     │  │  • Audio SHA-256 Cache & WAV Store   │
│   • Giọng Nam/Nữ Việt Nam cục bộ │  │  • Shared 48kHz Audio Mixer + SFX    │
└──────────────────────────────────┘  │  • FFmpeg Pipe (MP4 + AAC + SRT + QA)│
                                      └──────────────────────────────────────┘
```

---

## 3. Cấu trúc thư mục chính

```text
RenderVideoTool/
├── server.ts                         # Express backend + Vite middleware + auto-start VieNeu-TTS
├── SCRIPT_JSON_GUIDE.md              # Tài liệu hướng dẫn tạo JSON v3.2 (khớp từng byte với buildScriptGuideMarkdown)
├── PROJECT_ARCHITECTURE.md           # Tài liệu kiến trúc & chức năng dự án (file này)
├── THIRD_PARTY_NOTICES.md            # Bản quyền MIT / OFL / Apache-2.0 và nguồn cảm hứng
├── docs/
│   ├── STYLE_PACK_DESIGN.md          # Bản thiết kế kiến trúc Style Pack đã phê duyệt
│   └── WRITING_STYLE_PACKS.md        # Hướng dẫn lập trình viên thêm Look / Camera / Weather / SFX mới
├── services/tts/app.py               # Dịch vụ VieNeu-TTS cục bộ (FastAPI/Python)
└── src/
    ├── App.tsx                       # Shell chính 5 tab, modal hướng dẫn JSON v3.2, pipeline 1-chạm
    ├── shared/                       # Lõi dùng chung Frontend & Backend (thuần TS, tất định)
    │   ├── schemas.ts                # Zod schemas v3.2 (ProjectStyleConfig, Claims, TimelineWord, QA...)
    │   ├── assets.ts                 # 16 bối cảnh dựng sẵn + 44 đạo cụ + dự án khởi tạo
    │   ├── scriptSpec.ts             # Validate JSON v3.1/v3.2, xuất prompt .txt, sinh SCRIPT_JSON_GUIDE.md
    │   ├── timeline.ts               # Timeline, khẩu hình lip-sync RMS, word-level Karaoke timings, xuất SRT
    │   ├── goldenFixtures.ts         # 3 kịch bản mẫu classic Golden Frames + so sánh sai số pixel WebGL
    │   ├── audio/                    # Engine âm thanh dùng chung 48kHz (Server = Browser bit-for-bit)
    │   │   ├── synthMusic.ts         # 5 sắc thái nhạc nền procedural 48kHz tất định
    │   │   ├── sfxSynth.ts           # 6 hiệu ứng SFX 48kHz + gom cue tự động/tường minh
    │   │   └── mixer.ts              # Giải mã/resample WAV, auto-ducking curve, trộn PCM 48kHz
    │   └── __tests__/studio.test.ts  # Bộ test lõi & quét tĩnh quy tắc tất định
    ├── styles/                       # Hệ sinh thái Style Pack v3.2
    │   ├── registry.ts               # StylePackRegistry (6 Looks, 9 Topics, 5 Formulas, 4 Cameras, 6 Captions, 5 Music, 6 FX)
    │   ├── resolver.ts               # Giải mã đa Look, cảnh báo xung đột, buildStyleQaChecks & buildExtendedQaChecks
    │   ├── cache.ts                  # StyleResourceCache (tái sử dụng PixiJS Filter, giới hạn VRAM 4GB)
    │   ├── combos.ts                 # 4 Combo cài sẵn 1-chạm (classic/paper-cut/diagram-math/painted-depth)
    │   ├── cameras.ts                # 4 gói Camera tất định (static-clean, dynamic-basic, documentary-drift, punchy-shorts)
    │   ├── transitions.ts            # 3 chuyển cảnh liên-look (paper-wipe, color-flash, whip-pan) + cut/fade/slide/wipe
    │   ├── captions.ts               # Phụ đề Karaoke từng từ tiếng Việt trong vùng an toàn 9:16
    │   ├── fx/weather.ts             # 6 hiệu ứng thời tiết (rain, snow, leaves, sunbeams, fireworks, night-vignette)
    │   ├── topics/sampleScripts.ts   # 3 kịch bản mẫu v3.2 hoàn chỉnh ≥ 60 giây
    │   ├── looks/                    # 6 Look: classic, paperCut, diagramMath, riso, paintedDepth, crosshatch
    │   └── __tests__/styles.test.ts  # Bộ test Style Packs (Giai đoạn 2 → 10)
    ├── character/                    # Rig nhân vật 2D chuẩn đời sống Việt Nam (5 lứa tuổi, 6 râu, 10 tóc, 7 áo...)
    ├── scene/                        # Bối cảnh (16 sẵn + custom), 44 props + customObjects, explainer, composer
    ├── render/frameRenderer.ts       # Bộ render khung hình tất định PixiJS v8 (1080×1920 & 540×960)
    ├── renderer/                     # 5 Tab React UI + StyleStudioPanel + audioMixer + exporter + benchmark
    └── server/                       # projectStore, ffmpegService (48kHz + loudnorm + ffprobe QA), geminiService, localTtsService
```

---

## 4. Danh mục chức năng nổi bật (v3.2)

- **6 Phong cách hình ảnh (Look) & Kết hợp đa Look theo cảnh**:
  - Tầng 0: `classic` (bất biến 100%, không filter, Golden Frames bảo vệ).
  - Tầng 1: `paper-cut` (giấy cắt thủ công ấm), `diagram-math` (bảng đen lưới kỹ thuật cyan/vàng), `riso` (in Risograph 2 màu + hạt tram).
  - Tầng 2: `crosshatch` (nét gạch mực bút máy + giấy vẽ sketchbook).
  - Tầng 3: `painted-depth` (hội họa 2.5D parallax đa lớp nền/trung/tiền cảnh + ánh sáng ấm/lạnh, 0 render target phụ).
- **4 Tổ hợp cài sẵn 1-chạm (`STYLE_COMBO_PRESETS`) & A/B Preview Switcher**: đổi qua lại giữa `classic` và phong cách mới ngay trên tab Xem trước để so sánh trực tiếp.
- **3 Chuyển cảnh liên-look (`paper-wipe`, `color-flash`, `whip-pan`) & 4 gói Camera**: tự động nâng cấp `cut` thành chuyển cảnh phù hợp khi đổi Look giữa 2 cảnh.
- **Âm thanh 48kHz dùng chung + Auto-Ducking + 6 SFX**: 5 sắc thái nhạc procedural + 6 SFX (`pop`, `chime`, `click`, `paper-flip`, `swoosh`, `whoosh-fast`), tự động giảm nhạc nền `≤ -6 dB` khi nhân vật nói và cho kết quả khớp từng mẫu giữa Preview và MP4 xuất ra.
- **Phụ đề Karaoke tiếng Việt từng từ**: căn mốc theo thời lượng âm tiết/dấu câu & RMS, tô sáng từ đang nói và làm nổi từ khóa số liệu (`%`, `triệu`, `tỷ`...).
- **16 Bối cảnh dựng sẵn & 6 Hiệu ứng thời tiết**: giữ nguyên 9 bối cảnh cũ và bổ sung 7 bối cảnh Việt Nam (`nha-cap-4`, `cho-que`, `tra-da-via-he`, `cong-truong`, `canh-dong-lua`, `pho-co`, `phong-tro`) cùng 6 hiệu ứng thời tiết (`rain`, `snow`, `leaves`, `sunbeams`, `fireworks`, `night-glow`).
- **9 Chủ đề, 5 Công thức kể chuyện, Kiểm duyệt `claims[]` & 3 Kịch bản mẫu ≥ 60s**: nạp 1-chạm từ tab Kịch bản, kiểm duyệt nguồn số liệu ngay trên UI và xuất báo cáo QA mở rộng (nhịp đọc WPM, dữ kiện chưa xác minh, nhất quán đa Look, auto-ducking).
- **Kiểm chứng kỹ thuật tích hợp trong tab Xuất video**: Kiểm chứng tất định RGBA, Golden Frames WebGL (lưu GPU/driver + so sai số pixel), và Đo hiệu năng 6 Look tại `540×960` theo ngân sách GPU 4GB VRAM.
