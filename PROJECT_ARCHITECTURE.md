# Kiến trúc & Danh mục Chức năng — Cartoon Studio (RenderVideoTool)

> **Cập nhật theo phiên bản hiện tại (Script JSON Spec v3.3 — Hệ sinh thái Style Pack đa Look + Bối cảnh Đa lớp, Tỷ lệ Thế giới & Góc máy Phối cảnh)**
> Ứng dụng web tạo video hoạt hình & giải thích nguyên lý **dọc 9:16 (1080×1920, 30fps)** hoàn toàn **tất định (deterministic)** bằng tiếng Việt: hỗ trợ **6 phong cách hình ảnh (Look)**, **16 bối cảnh đa lớp 6 tầng có chiều sâu + 3 thời điểm ngày/đêm (`sceneQuality: 'enhanced'`)**, **hệ tỷ lệ thế giới (`worldScale`) & 4 góc máy / 4 cỡ cảnh phối cảnh + `autoDirect`**, **tải ảnh nền ngoài an toàn (PNG/JPG/WEBP)**, **3 chuyển cảnh liên-look**, **phụ đề Karaoke từng từ tiếng Việt**, **engine trộn âm 48kHz dùng chung có auto-ducking & 7 SFX**, **Thư viện bối cảnh 16 mẫu**, đồng thời bảo toàn tương thích ngược 100% với kịch bản v3.1/v3.2 (`standard`/`classic`).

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
├── .agents/skills/cartoon-studio-production/SKILL.md # Bộ skill chuẩn sản xuất video hoạt hình (4 Luật Đạo diễn, Profile, Contact Sheet) gắn trực tiếp vào dự án
├── docs/
│   ├── CARTOON_STUDIO_PRODUCTION.md  # Tài liệu áp dụng bộ skill cartoon-studio-production vào RenderVideoTool
│   ├── STYLE_PACK_DESIGN.md          # Bản thiết kế kiến trúc Style Pack đã phê duyệt
│   ├── WRITING_STYLE_PACKS.md        # Hướng dẫn lập trình viên thêm Look / Camera / Weather / SFX mới
│   ├── UI_REDESIGN_SPEC.md           # Đặc tả thiết kế lại UI/UX & Wireframe 3 cỡ màn hình
│   ├── UI_GUIDE.md                   # Hướng dẫn mở rộng Design System, Component & màn hình mới
│   ├── SCENE_REALISM_AUDIT.md        # Kiểm toán hiện trạng bối cảnh, tỷ lệ & phương án PA1 (R0)
│   ├── PROGRESS.md                   # Bảng tiến độ R0 → R8
│   ├── DECISIONS.md                  # Các quyết định kiến trúc v3.3
│   └── scene-refs/REFERENCE.md       # Bảng tham chiếu kích thước & ánh sáng 16 bối cảnh chuẩn
├── public/fonts/                     # Font tiếng Việt tự đóng gói (Be Vietnam Pro + JetBrains Mono, OFL 1.1, không CDN)
├── services/tts/app.py               # Dịch vụ VieNeu-TTS cục bộ (FastAPI/Python)
└── src/
    ├── App.tsx                       # Điều phối chính, tải lười 5 màn hình, tự lưu + phím tắt, pipeline 1-chạm
    ├── shared/                       # Lõi dùng chung Frontend & Backend (thuần TS, tất định)
    │   ├── schemas.ts                # Zod schemas v3.2 (ProjectStyleConfig, Claims, TimelineWord, QA...)
    │   ├── assets.ts                 # 16 bối cảnh dựng sẵn + 44 đạo cụ + dự án khởi tạo
    │   ├── scriptSpec.ts             # Validate JSON v3.1/v3.2, xuất prompt .txt, sinh SCRIPT_JSON_GUIDE.md
    │   ├── timeline.ts               # Timeline, khẩu hình lip-sync RMS, word-level Karaoke timings, xuất SRT
    │   ├── goldenFixtures.ts         # 3 kịch bản mẫu classic Golden Frames + so sánh sai số pixel WebGL
    │   ├── audio/                    # Engine âm thanh dùng chung 48kHz (Server = Browser bit-for-bit)
    │   │   ├── synthMusic.ts         # 6 sắc thái nhạc nền procedural 48kHz tất định
    │   │   ├── sfxSynth.ts           # 7 hiệu ứng SFX 48kHz + gom cue tự động/tường minh
    │   │   └── mixer.ts              # Giải mã/resample WAV, auto-ducking curve, trộn PCM 48kHz
    │   └── __tests__/studio.test.ts  # Bộ test lõi & quét tĩnh quy tắc tất định
    ├── styles/                       # Hệ sinh thái Style Pack v3.2
    │   ├── registry.ts               # StylePackRegistry (6 Looks, 9 Topics, 5 Formulas, 4 Cameras, 6 Captions, 6 Music, 6 FX)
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
    ├── scene/                        # Hệ bối cảnh, tỷ lệ thế giới & phối cảnh (v3.3)
    │   ├── worldScale.ts             # Chuẩn mét → pixel (300 px/m), 44 đạo cụ (world/handheld/tabletop/overlay)
    │   ├── cameraModel.ts            # Phối cảnh horizonY, 4 góc máy, 4 cỡ cảnh, thị sai 5 lớp
    │   ├── autoDirect.ts             # Đạo diễn góc máy tự động tất định (chống lặp ≤ 3 cảnh)
    │   ├── sceneValidator.ts         # Kiểm lỗi logic cảnh quay (tỷ lệ, 180°, hướng nhìn, thời tiết, tiếp đất)
    │   ├── refs/                     # Hồ sơ SceneReference cho 16 bối cảnh chuẩn + 7 custom styles
    │   ├── enhancedBackgrounds.ts    # 16 bối cảnh đa lớp 6 tầng + 3 thời điểm ngày/đêm + LRU RenderTexture
    │   ├── backgrounds.ts            # 16 bối cảnh tiêu chuẩn (bảo toàn 100% tương thích ngược)
    │   ├── props.ts, explainer.ts    # 44 đạo cụ + customObjects + sơ đồ minh họa
    │   ├── composer.ts               # Dựng sân khấu 9:16 (chế độ standard & enhanced), bóng đổ & thẻ overlay
    │   └── __tests__/sceneRealism.test.ts # Bộ kiểm thử tỷ lệ, phối cảnh, 16 bối cảnh, autoDirect & validator
    ├── render/frameRenderer.ts       # Bộ render khung hình tất định PixiJS v8 (1080×1920 & 540×960)
    ├── renderer/                     # Hệ thống giao diện chuẩn hóa (Design System Tailwind v4, Light/Dark, Responsive 4 cỡ)
    │   ├── ui/                       # 26 Component cơ sở truy cập được (Button, Dialog, Drawer, BottomSheet, Accordion...)
    │   ├── layout/                   # AppShell (Sidebar/Rail/BottomNav), SystemStatusBar, OnboardingView, Guide/Shortcuts
    │   ├── features/                 # 5 màn hình tải lười + Thư viện bối cảnh (SceneGalleryDialog) + ui-kit (?ui-kit)
    │   ├── lib/                      # Logic UI thuần TS: stepStatus, errorMapper, formatters, history (Undo/Redo), theme
    │   ├── i18n/vi.ts                # Từ điển chuỗi giao diện tiếng Việt tập trung
    │   ├── services/                 # apiClient, audioMixer, exporter, externalBgLoader, stylePreviewRenderer, ttsClient
    │   └── __tests__/uiLogic.test.ts # Unit test cho logic UI thuần
    └── server/                       # projectStore (lưu dự án + upload ảnh nền R7), ffmpegService, geminiService, localTtsService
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
- **Âm thanh 48kHz dùng chung + Auto-Ducking + 7 SFX**: 6 gói nhạc procedural (`none`, `lofi-daily`, `upbeat-story`, `warm-ambient`, `minimal-pulse`, `dramatic-tension`) + 7 SFX (`pop`, `chime`, `ding`, `click`, `paper-flip`, `swoosh`, `whoosh-fast`), tự động giảm nhạc nền `≤ -6 dB` khi nhân vật nói và cho kết quả khớp từng mẫu giữa Preview và MP4 xuất ra.
- **Phụ đề Karaoke tiếng Việt từng từ**: căn mốc theo thời lượng âm tiết/dấu câu & RMS, chia cụm tránh từ nối mồ côi, giữ vùng an toàn 16% phải / 20% đáy, tô sáng từ đang nói (pop-in 5 khung) và làm nổi từ khóa số liệu (`%`, `triệu`, `tỷ`, `**từ khóa**`...).
- **16 Bối cảnh Đa lớp (`sceneQuality: 'enhanced'`), Tỷ lệ Thế giới & Góc máy Phối cảnh (v3.3)**:
  - Giữ nguyên 100% chế độ `standard` cho các dự án cũ & Golden Frames; chế độ `enhanced` dựng 6 lớp chiều sâu (`sky`, `far`, `mid`, `nearGround`, `dynamic`, `fgOverlay`) cho toàn bộ 16 bối cảnh chuẩn và 7 custom styles theo 3 thời điểm `day` / `sunset` / `night` với bộ đệm LRU tối đa 16 `RenderTexture` cho GPU 4GB.
  - Hệ tỷ lệ `worldScale` (300 px/m) tự căn chiều cao nhân vật, đạo cụ (`world`, `handheld`, `tabletop`, thẻ khung mờ `overlay`), tiếp đất, bóng đổ hướng nắng, 4 góc máy (`eye-level`, `low-angle`, `high-angle`, `top-down`), 4 cỡ cảnh (`establishing`, `wide`, `medium`, `close-up`), thị sai đa lớp thật và `autoDirect` chống lặp quá 3 cảnh.
  - Hỗ trợ tải ảnh nền ngoài (`PNG/JPG/WEBP ≤ 10MB`, kiểm tra magic bytes & path confinement) và **Thư viện bối cảnh 16 mẫu** ngay trong tab Xem trước (kèm xuất ảnh PNG so sánh).
  - Tách riêng Preview HUD (`showShotCodeHud`) và Export HUD (`exportShowShotCodeHud: false`) để video xuất ra luôn sạch mã debug `SH001`.
- **9 Chủ đề, 5 Công thức kể chuyện, Kiểm duyệt `claims[]` & 3 Kịch bản mẫu ≥ 60s**: nạp 1-chạm từ tab Kịch bản, kiểm duyệt nguồn số liệu ngay trên UI và xuất báo cáo QA mở rộng (nhịp đọc WPM, dữ kiện chưa xác minh, nhất quán đa Look, auto-ducking, logic bối cảnh & sạch HUD xuất).
- **Kiểm chứng kỹ thuật tích hợp trong tab Xuất video**: Kiểm chứng tất định RGBA, Golden Frames WebGL (lưu GPU/driver + so sai số pixel), và Đo hiệu năng 6 Look tại `540×960` theo ngân sách GPU 4GB VRAM.

---

## 5. Kiến trúc Nâng cấp 3D, Nhân vật Modular, Tương tác & Thế giới Liên kết (v4.0)

- **Safe Zones thống nhất 9:16 & 16:9 (`src/layout/safeZones.ts`)**: nguồn chuẩn duy nhất chia sẻ giữa PixiJS export (`composer.ts`, `captions.ts`) và Remotion preview (`RemotionCaptionOverlay.tsx`), bảo đảm nhân vật đứng gọn trên sàn, không bị cắt hay chồng phụ đề ở cả khung dọc `1080×1920` lẫn ngang `1920×1080`.
- **Kiến trúc Bối cảnh 3D Modular (`src/scene3d/`)**:
  - `SceneRegistry` quản lý **40 bối cảnh 3D chuẩn mét** phủ đủ **10 thể loại** (`≥ 3` cảnh mỗi thể loại) kèm `Anchors`, `WalkableMap` A*, `CameraRigs`, `LightingPresets` (8 preset ánh sáng 3 điểm), `ScaleValidator`, `Quality` budget checker và `migrator` 2D → 3D.
  - Bộ kit tái sử dụng: `MaterialLibrary` (seeded micro-texture), `RoomShellGenerator` (vỏ phòng tham số hóa có cửa sổ/cửa ra vào/chân tường/AO), `PropKit` (13+ vật thể tái sử dụng + `scatterPropsInArea`), `SceneBuilder` & CLI `npm run scene:validate | scene:catalog | scene:new` (tự sinh `docs/SCENE_CATALOG.md`).
- **Hệ thống Nhân vật 3D Modular (`src/characters/`)**:
  - `CharacterSpec` (Zod schema) + `PartRegistry` + `ProceduralRig` (13 hoạt ảnh procedural + lip-sync viseme tất định) + **10 vai trò Việt Nam** (`ROLE_PRESETS`) + `CharacterFactory` (`fromSeed`, `fromPreset`, `buildThreeCharacter`, `toLegacyStudioCharacter`) tích hợp trực tiếp trong tab Nhân vật (`ModularCharacterCreator.tsx`).
- **Hệ thống Tương tác Tất định (`src/interaction/`)**:
  - `evaluateInteractionsAtTime` (100% tất định theo thời gian), điều hướng A* tránh vật cản, quản lý ghế/anchor có fallback tự động, `solveTwoBoneIK`, `GazeController`, `PropStateMachine` (`open`/`close`/`turn_on`/`turn_off`), nhóm đồng bộ `sync` (trao-nhận vật phẩm `give`/`receive`), suy diễn tương tác từ thoại và validator kịch bản (`docs/INTERACTION_GUIDE.md`).
- **Thế giới Liên kết & Liên tục (`src/world/`)**:
  - `WorldDefinition`, `Biomes`, `WorldHeightmap`, `InstancedMesh` scatter, cổng 2 chiều nội/ngoại thất (`Portal`), lập lộ trình đa vùng (`Route` Dijkstra), `Transitions`, kiểm tra liên tục `WorldState` (trang phục, vật cầm tay, đồng hồ) và thế giới mẫu `coastal_valley_01` (5 vùng: Làng – Biển – Rừng – Núi – Thành phố) cùng CLI `npm run world:validate | world:catalog | world:new | region:new` (tự sinh `docs/WORLD_CATALOG.md`).

---

## 6. Kiến trúc Production Packs, Phiên Fresh-Start & Dual-File `product/` (v5.0)

### 6.1 Mô hình Phiên Làm Việc Không Trạng Thái (Stateless Fresh-Start) + Kho Tài Nguyên Dùng Lại (Reusable Asset Vault)
- **Mỗi lần mở ứng dụng là một phiên mới tinh:** Người dùng khởi đầu trực tiếp tại **Pack Launcher** (`PackLauncherView.tsx`), chọn 1 trong **7 Production Pack** cô lập hoàn toàn và mở thẳng **4-Step Pack Workspace** (`1. Script` → `2. Cast & Assets` → `3. Preview & Direct` → `4. Export`). Ứng dụng không tự nạp lại lịch sử dự án mẫu hay danh sách dự án dở dang.
- **Kho tài nguyên dùng lại bền vững (Reusable Asset Vault):** Các tài sản người dùng tạo hoặc lưu lại được giữ bền vững xuyên suốt mọi phiên mới:
  - Nhân vật (`local-characters/` & `StudioLibrary.characters`)
  - Bối cảnh tùy biến (`StudioLibrary.customBackgrounds`)
  - Vật thể / Đạo cụ tùy biến (`StudioLibrary.customObjects`)
  - Giọng đọc cục bộ (`local-voices/` / VieNeu-TTS) & Nhạc nền cục bộ (`local-music/`)
- Khi xuất Prompt Context cho AI viết kịch bản (`GET /api/packs/:packId/context`), hệ thống tự động ghép `SKILL.md` của gói đang chọn với toàn bộ tài nguyên dựng sẵn + Kho tài nguyên dùng lại thành một danh mục nhất quán.

### 6.2 Quy ước Xuất Video 2 Tệp vào `product/` (`productOutputService.ts`)
- Mọi lượt xuất video hoàn chỉnh (cả **FFmpeg Direct Pipe** lẫn **Remotion Server Render**) đều tự động lưu đồng bộ vào thư mục có dấu thời gian dưới gốc dự án:
  ```text
  product/<YYYYMMDD-HHmmss>_<slug>/
  ├── <slug>.mp4          # Video MP4 H.264 + AAC 48kHz + chuẩn hóa -14 LUFS
  └── <slug>.vscript.md   # Kịch bản Markdown .vscript.md tương ứng (nguồn gốc hoặc serialize sạch)
  ```
- Quy ước này giúp người dùng luôn có bản video thành phẩm đi kèm đúng kịch bản nguồn để tái sản xuất, chỉnh sửa hoặc lưu trữ lâu dài mà không phụ thuộc lịch sử dự án tạm.

### 6.3 Hệ thống 7 Production Packs Độc Lập (`src/packs/`)
- Engine dựng hình (`frameRenderer.ts`, `composer.ts`, `CartoonVideoComposition.tsx`, `threeStageRenderer.ts`), phụ đề (`RemotionCaptionOverlay.tsx`, `captions.ts`, `safeZones.ts`), kiểm duyệt (`LogicLinter.ts`, `sceneValidator.ts`), giọng đọc & âm thanh (`ttsClient.ts`, `shared/audio/mixer.ts`, `sfxSynth.ts`, `ffmpegService.ts`) đều **đọc dữ liệu trực tiếp từ `ProductionPack`** (data-driven), không rải nhánh `if (packId === ...)`.
- **7 gói sản xuất độc lập, phi chủ đề (topic-agnostic):**
  1. `sticker-diorama-25d` (`three-25d`, viền sticker trắng 10px, khung nhân vật 40%–55%, chống che mặt tiền cảnh, đèn động `PointLight` + bloom theo trạng thái đạo cụ `active`/`on`/`powered`, camera `desk_medium` / `reaction_closeup` / `cutaway_overview`, 2D beat overlays `spark-burst` / `shock-lines` / `pulse-rings` / `wave-line` / `sweat-drop` / `exclamation`).
  2. `classic-2d-cartoon` (`pixi-2d`, dàn dựng đối thoại 2D đa nhân vật, quy tắc 180°, tương thích ngược kịch bản JSON v3.1/v3.2).
  3. `painted-2d-parallax` (`three-25d`, chiều sâu hội họa đa lớp, hiệu ứng thời tiết hữu cơ, nhịp máy drift/pan điện ảnh).
  4. `papercut-25d` (`three-25d`, thủ công cắt giấy nhiều tầng bóng đổ mềm, chuyển cảnh `paper-wipe` + tiếng lật giấy).
  5. `riso-editorial` (`pixi-2d`, in Risograph 2–3 bản mực halftone, phụ đề karaoke in hoa 4 từ/nhịp, bố cục báo chí sắc nét).
  6. `ink-crosshatch` (`pixi-2d`, nét mực gạch bóng chiaroscuro, góc máy kịch tính, nhịp kể trinh thám/hồ sơ).
  7. `motion-diagram` (`remotion-diagram`, lưới tọa độ sạch, tiến độ bước Remotion, hỗ trợ chế độ không nhân vật `allowNoCharacter: true`).
- Ảnh xem trước SVG tất định cho cả 7 gói được đặt tại `public/packs/<packId>.svg` và hiển thị trực tiếp trong `PackLauncherView`.

### 6.4 Thêm một Production Pack mới chỉ trong 1 thư mục
1. Tạo thư mục `src/packs/<new-pack-id>/` gồm đúng **9 tệp chuẩn hóa**: `index.ts`, `manifest.ts`, `SKILL.md`, `scriptRules.ts`, `visualPreset.ts`, `captionPreset.ts`, `audioPreset.ts`, `assets.ts`, `sampleScript.vscript.md`.
2. Tạo ảnh xem trước tất định tại `public/packs/<new-pack-id>.svg` và trỏ `meta.thumbnail = '/packs/<new-pack-id>.svg'`.
3. Thêm `<new-pack-id>` vào `PACK_ID_VALUES` (`src/packs/types.ts`) và đăng ký trong `PRODUCTION_PACKS` (`src/packs/registry.ts`).
4. Chạy `npm test` — toàn bộ kiểm thử đăng ký gói, biên dịch `sampleScript.vscript.md`, kiểm duyệt `LogicLinter` và tồn tại ảnh thumbnail tự động bao phủ gói mới.


