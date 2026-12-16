# Thiết Kế Kiến Trúc Style Pack & Nâng Cấp Đa Phong Cách — Cartoon Studio (RenderVideoTool)

> **Trạng thái:** **Đã được duyệt** — Khóa quyết định kiến trúc & triển khai theo từng giai đoạn (bắt đầu từ Giai đoạn 2).
> **Tài liệu nguồn đối chiếu:** `PROJECT_ARCHITECTURE.md`, mã nguồn hiện tại (`src/`, `server.ts`, `SCRIPT_JSON_GUIDE.md` v3.1), và hai kho tham chiếu giấy phép MIT (`fahniazz/claude-shorts-skills`, `cth9191/animate`) được kiểm tra ở chế độ chỉ đọc ngoài thư mục dự án.

### Quyết định đã chốt từ người dùng (Áp dụng xuyên suốt Giai đoạn 2 → 10)
1. **Ngân sách hiệu năng & phần cứng mục tiêu (Acer Nitro 5 — GPU GTX 1650, 4GB VRAM):**
   - **Preview:** tối thiểu `24 fps` ở `50%` độ phân giải (`540×960`); **Export:** giữ nguyên `1080×1920 @ 30fps`.
   - **Thời gian render 1 phút video (so với đường cơ sở Giai đoạn 0):** `classic` ≤ `+10%`; look Tầng 1 tối đa `1,5x`; `painted-depth` tối đa `2,5x`; **trần tuyệt đối `15 phút`**.
   - **Kỷ luật VRAM 4GB:** giới hạn số lượt filter toàn khung hình, tái sử dụng filter/texture/render target qua `StyleResourceCache`.
2. **Chiến lược Golden Frames (Phương án A+B, không cài Playwright):**
   - **Lớp chính (Vitest CLI):** snapshot dữ liệu cảnh (`resolveStateAt` + `ResolvedStyle`) và băm dữ liệu âm thanh trên 3 kịch bản v3.1 cố định.
   - **Lớp phụ (WebGL trong `ExportTab`):** lưu băm FNV-1a kèm tên **GPU/driver WebGL**; nếu hash lệch (do khác GPU/driver), tự động so sánh pixel với ngưỡng sai số nhỏ (`maxChannelDiff` & `MAE`) trước khi báo lỗi.
3. **Thứ tự ưu tiên Look & Âm thanh:**
   - Bộ lọc PixiJS v8 tự viết nội bộ (0 dependency mới) và hợp nhất âm thanh PCM `48 kHz` dùng chung cho Browser + Server.
   - 3 look Tầng 1 ở Giai đoạn 4: `paper-cut`, `diagram-math`, và **`riso`** (`crosshatch` chuyển sang Tầng 2 sau).
   - Sau Giai đoạn 5 (và trong nhóm look Tầng 2–3), ưu tiên làm **`painted-depth`** trước các look còn lại.

---

## 0. Kết quả Giai đoạn 0 — Đường cơ sở (Baseline)

### 0.1 Kết quả kiểm thử & biên dịch gốc

| Hạng mục | Lệnh chạy | Kết quả | Thời gian / Số liệu |
|---|---|---|---|
| Unit & Spec Tests | `npm test` (`vitest run`) | **21/21 PASS** | `1.02s` tổng (`118ms` chạy test) |
| TypeScript Strict | `npm run lint` (`tsc --noEmit`) | **0 lỗi** | Nghiêm ngặt |
| Production Build | `npm run build` (`vite build`) | **Thành công** | `1.26s`, 2.522 module; bundle chính `1.102,88 kB` (`321,38 kB` gzip) |

### 0.2 Thông số môi trường đo hiện tại (Container)

- **Runtime:** Node `v22.23.5`, `2 CPUs`, RAM tổng `4.3 GB` (trống ~`3.5 GB`).
- **FFmpeg / FFprobe:** Đã cài sẵn `/usr/bin/ffmpeg` (`4.4.2-0ubuntu0.22.04.1+esm17`) và `/usr/bin/ffprobe`.
- **Trình duyệt Headless (Chromium / Playwright):** **Chưa cài đặt** trong container (Vitest chạy thuần Node, không có WebGL/Canvas trình duyệt).
- **Ghi chú số đo render 1 phút video (1080×1920 @ 30fps = 1.800 frames):**
  - Hiện quá trình render khung hình PixiJS chạy trong trình duyệt của người dùng và đẩy Raw-RGBA qua pipe vào Express → FFmpeg (`POST /api/render/*`). Do container không có GPU/Chromium, số đo gốc chính xác về **thời gian render 1 phút video, RAM trình duyệt/FFmpeg và dung lượng MP4 đầu ra** cần được ghi nhận trực tiếp trên máy chạy thật của người dùng bằng một script/nút benchmark tích hợp ở Giai đoạn 2 (đã thiết kế ở Mục 4.1).

### 0.3 Hiện trạng nền tảng tất định đã có trong app

Kiểm tra thực tế mã nguồn cho thấy dự án đã có sẵn các viên gạch quan trọng cho Golden Frames:
1. `src/render/frameRenderer.ts` đã có hàm `computeFrameChecksum(rgba)` (FNV-1a 32-bit hex) trên buffer RGBA đầu ra của PixiJS.
2. `src/renderer/services/exporter.ts` đã có hàm `verifyDeterminismOnProject(project, timeline)` (đang gắn nút **"Kiểm chứng kết xuất tất định"** trong `ExportTab.tsx`), render 4 mốc frame mẫu 2 lần ở độ phân giải `360×640` và đối chiếu hash.
3. `src/shared/__tests__/studio.test.ts` đã có test quét AST/regex cấm `Math.random`, `Date.now`, `performance.now` trong `src/render`, `src/scene`, `src/character` và test so khớp từng byte `SCRIPT_JSON_GUIDE.md === buildScriptGuideMarkdown()`.

---

## 1. Bảng ánh xạ từ 2 kho tham chiếu MIT

### 1.1 Xác minh an toàn & giấy phép
- Cả hai kho được `git clone --depth 1` vào `/tmp/_reference/` (nằm hoàn toàn ngoài cây thư mục dự án, không chạm `~/.claude/skills/`).
- **Tuyệt đối không thực thi** bất kỳ script nào (`install.mjs`, `.py`, `npm install`, `review.mjs`, v.v.) trong kho tham chiếu; chỉ đọc mã nguồn và tài liệu tĩnh.
- Giấy phép đã xác minh trực tiếp từ file `LICENSE`:
  - `cth9191/animate`: **MIT License**, `Copyright (c) 2026 cth9191`.
  - `fahniazz/claude-shorts-skills`: **MIT License**, `Copyright (c) 2026 Fahni`.
- Toàn bộ thư mục `skills/minecraft-shorts/` và `skills/minecraft-story/` đã được bỏ qua theo đúng yêu cầu.

### 1.2 Bảng ánh xạ chi tiết

| Kho nguồn | Thành phần / Tài liệu | Đích trong RenderVideoTool | Phân loại | Độ khó | Ghi chú kỹ thuật & Giấy phép |
|---|---|---|---|---|---|
| `animate` | Kiến trúc Style plug-in (`styles/README.md`, `styles/*/STYLE.md`) | `src/styles/types.ts`, `registry.ts`, `resolver.ts` | **Điều chỉnh** | Trung bình | Chuyển từ biến toàn cục Canvas 2D (`kit/core.js`) sang Zod manifest + adapter PixiJS v8 thuần TS |
| `animate` | `styles/cut-paper` (giấy cắt lớp, bóng đổ, cạnh xé, boil trên nhịp 2s, tag chữ tay) | `src/styles/looks/paperCut.ts` | **Điều chỉnh** | Trung bình | Tầng 1–2: texture hạt giấy cache + DropShadow/cạnh giấy + boil theo `Math.floor(frame/2)` dùng PRNG |
| `animate` | `styles/math` (nền đen `#0E0E10`, lưới trục xanh `#29ABCA`, màu đại lượng Manim, serif/mono) | `src/styles/looks/diagramMath.ts` | **Điều chỉnh** | Thấp | Rất hợp với `explainer.ts` sẵn có; đổi chủ đề bảng vẽ, lưới tọa độ & màu số liệu |
| `animate` | `styles/crosshatch` (nét mực rung boil 2s, gạch chéo/bút chì màu, giấy kem `#f4ecd9`) | `src/styles/looks/crosshatch.ts` | **Điều chỉnh** | Trung bình | Tầng 1: filter giấy/vignette + boil 2s; Tầng 2: móc nét vẽ đôi & gạch chéo nhẹ |
| `animate` | `styles/riso` (3 bản mực teal/hồng/vàng lệch register, halftone chấm, hạt giấy) | `src/styles/looks/riso.ts` | **Điều chỉnh** | Trung bình | Custom PixiJS v8 fragment filter (halftone + lệch kênh RGB nhỏ + hạt giấy) |
| `animate` | `styles/sketchbook`, `styles/pixel`, `styles/isometric` | `src/styles/looks/*` (Giai đoạn 9) | **Điều chỉnh** | Trung bình–Cao | Làm sau khi 3 look đầu ổn định; `pixel` phải khai báo giới hạn tương thích rig người |
| `animate` | `grammar/STORY.md` (công thức tiến trình thật, các loại beat, nhịp cắt & biến cố) | `src/styles/topics/` (`StoryFormulaPack`) | **Port ý tưởng** | Thấp | Việt hóa & kết hợp vào cấu trúc beat của file yêu cầu `.txt` |
| `animate` | `kit/score-head.js` (tổng hợp nhạc bằng code, ducking + dip 2.5kHz khi có lời thoại) | `src/shared/audio/` | **Điều chỉnh** | Trung bình | Viết bộ tổng hợp PCM thuần TS chạy đồng nhất trên cả Node (server) & Browser (không phụ thuộc `OfflineAudioContext`) |
| `animate` | `tools/review.mjs` & `textcheck.mjs` (đo nhịp cắt, vùng an toàn text, LUFS/RMS, dead beats) | `src/shared/qa.ts` + `ExportTab.tsx` | **Điều chỉnh** | Trung bình | Port các phép đo thuần dữ liệu/PCM/bounding-box vào `qa-report.json`, không dùng Playwright |
| `animate` | `kit/morph.js`, `tools/capture.mjs`, `gpu.mjs` (Playwright/Canvas2D morph) | — | **Bỏ** | — | Không thêm Playwright; chuyển cảnh dùng hệ PixiJS v8 sẵn có |
| `claude-shorts-skills` | `bible/modes/painted.md` & `pbr.md` + `templates/diorama/` (nhân vật 2D trong cảnh có chiều sâu, bóng đổ, ánh sáng ấm, DOF) | `src/styles/looks/paintedDepth.ts` (Tầng 3, Giai đoạn 9) | **Điều chỉnh** | Cao | Tái tạo cảm giác 2.5D bằng PixiJS thuần (lớp parallax, sàn phối cảnh `MeshPlane`, ánh sáng glow, bóng chân, blur chiều sâu); không dùng three.js |
| `claude-shorts-skills` | `presets/camera_recipes.json` (camera luôn sống, drift nhẹ, push-in, whip-pan, hard-cut) | `src/styles/cameras/` + `composer.ts` | **Điều chỉnh** | Thấp–Trung bình | Chuyển các công thức 3D (dist/orbit/rise) sang 2D/2.5D (`zoom`, `panX/Y`, `drift`, `whip`, `shake`) trong `composer.ts` |
| `claude-shorts-skills` | `references/STORYTELLING.md` (Bridge Beat, Formula B "Weird Choice", Formula C "Evolution Ladder", bắt buộc `sources.md`) | `src/styles/topics/` + `claims[]` trong `schemas.ts` | **Port ý tưởng** | Thấp | Tạo các `StoryFormulaPack` tiếng Việt + quy trình kiểm chứng dữ kiện `claims[]` |
| `claude-shorts-skills` | `references/AUDIO.md` (quy chuẩn mix, peak-onset alignment cho SFX, nhạc kết trọn ở frame cuối, luật CC0) | `src/shared/audio/` + `THIRD_PARTY_NOTICES.md` | **Port ý tưởng** | Trung bình | Áp dụng onset-alignment cho SFX và giải kết hợp âm cuối; SFX tổng hợp tất định hoặc CC0 có manifest rõ ràng |
| `claude-shorts-skills` | `skills/captions/SKILL.md` (vùng an toàn Shorts: đỉnh 8–12%, phải 16%, đáy 20–25%; 2–3 từ/nhịp; không ngắt cụm tên/từ nối; màu nhấn từ khóa; pop 5 frame) | `src/styles/captions/` + `timeline.ts` + `composer.ts` | **Điều chỉnh** | Trung bình | Bỏ xuất green-screen AE; tích hợp trực tiếp vào renderer PixiJS + thuật toán ước lượng word timing tiếng Việt |
| `claude-shorts-skills` | `templates/*` (Remotion + React Three Fiber + Three.js), `scripts/*.py` (ElevenLabs, faster-whisper) | — | **Bỏ** | — | Không thêm Remotion/Three.js/Python ngoài VieNeu-TTS local đang có |
| **Đã có sẵn trong App** | `DeterministicFrameRenderer`, `prng.ts`, `viNormalizer.ts`, `wav.ts` (RMS envelope), `rig.ts`, `poses.ts`, `explainer.ts`, `buildSrt`, `scriptSpec.ts` | Giữ nguyên & mở rộng qua hook tùy chọn | **Đã có** | — | Không viết lại; gói `classic` bọc nguyên đường chạy hiện tại |

---

## 2. Thiết kế chi tiết kiến trúc đích (Mục 3.1 → 3.10)

### 3.1 Hệ thống Style Pack (`src/styles/`)

Cấu trúc thư mục mới (thuần TypeScript, 100% tất định, được thêm vào danh sách quét cấm `Math.random`/`Date.now`/`performance.now`):

```text
src/styles/
├── types.ts             # Zod schemas cho Manifest, PackParams, ResolvedStyle, StyleContext, LookAdapter
├── registry.ts          # Đăng ký, tra cứu, lọc theo kind/sceneType, kiểm tra xung đột & ghép cặp
├── resolver.ts          # (ProjectStyle, Shot, TimelineContext) -> ResolvedShotStyle + ConsistencyWarnings
├── cache.ts             # StyleResourceCache (cache Pixi Filter/Texture/Geometry ngoài cây stage)
├── combos.ts            # 3 Combo mẫu dựng sẵn (có thể mở rộng)
├── looks/
│   ├── classic.ts       # Mặc định bất biến 100% (no-op filter, palette gốc)
│   ├── paperCut.ts      # Tầng 1-2: giấy cắt lớp, đổ bóng, hạt giấy, boil 2s
│   ├── diagramMath.ts   # Tầng 1-2: phong cách bảng toán/sơ đồ sắc nét
│   ├── crosshatch.ts    # Tầng 1-2: mực phác thảo + gạch chéo + giấy ấm
│   ├── riso.ts          # Tầng 1: in risograph 3 bản mực + halftone
│   └── paintedDepth.ts  # Tầng 3 (Giai đoạn 9): chiều sâu 2.5D nhiều lớp + ánh sáng
├── cameras/             # static-clean, dynamic-basic, documentary-drift, punchy-shorts
├── transitions/         # cut, fade, slide, wipe + paper-wipe, color-flash, whip-pan
├── captions/            # classic-box, bold-outline, minimal-bar, karaoke, math-plate, paper-tag
├── music/               # Manifest các gói nhạc procedural (warm-ambient, upbeat-story, math-pulse, vn-folk-lofi, dramatic-tension)
├── sfx/                 # Manifest danh mục SFX (swoosh, pop, ding, paper-flip, step, thud, sparkle...)
├── fx/                  # Gói hiệu ứng thời tiết/môi trường (none, rain, snow, leaves, sunbeams, fireworks, night-vignette)
├── environments/        # Manifest bối cảnh (9 bối cảnh hiện có + 7 bối cảnh Việt Nam ở Giai đoạn 9)
├── topics/
│   ├── formulas.ts      # StoryFormulaPack (5 công thức kể chuyện)
│   └── topics.ts        # TopicPack (9 chủ đề Việt Nam khởi đầu)
└── __tests__/
    └── styles.test.ts   # Test manifest Zod, registry, resolver, combo, xung đột, tất định
```

#### Schema Manifest chuẩn hóa (Zod — khai báo gốc tại `src/shared/schemas.ts`, re-export ở `src/styles/types.ts`)

```ts
StylePackKindSchema = z.enum([
  'look', 'environment', 'camera', 'transition',
  'caption', 'music', 'sfx', 'fx', 'topic', 'storyFormula',
]);

StylePackSlotSchema = z.enum(['exclusive', 'additive']);

SceneTypeSchema = z.enum(['story', 'explainer', 'data', 'title', 'transition']);

StylePackLicenseSchema = z.object({
  spdx: z.string().min(1),            // vd: 'MIT', 'CC0-1.0', 'INTERNAL'
  attribution: z.string().default(''),
  sourceUrl: z.string().optional(),
});

StylePackManifestSchema = z.object({
  id: KebabIdSchema,                  // vd: 'classic', 'paper-cut', 'camera-dynamic-basic'
  kind: StylePackKindSchema,
  name: z.string().min(1),            // Tên hiển thị tiếng Việt
  description: z.string().min(1),
  slot: StylePackSlotSchema,          // look/camera/caption/music/topic/storyFormula = exclusive; fx/sfx = additive
  sceneTypes: z.array(SceneTypeSchema).default(['story', 'explainer', 'data', 'title', 'transition']),
  conflictsWith: z.array(KebabIdSchema).default([]),
  pairsWellWith: z.array(KebabIdSchema).default([]),
  requires: z.array(KebabIdSchema).default([]),
  limitations: z.array(z.string()).default([]), // Cảnh báo UI (vd: không hợp rig người chi tiết)
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).default({}),
  preview: z.object({
    accentHex: HexColorSchema,
    sampleBackgroundId: KebabIdSchema.optional(),
    badge: z.string().optional(),
  }),
  license: StylePackLicenseSchema,
});
```

- **Lưu ý quan trọng về quy ước ID:** `KebabIdSchema` hiện tại chỉ cho phép `^[a-z0-9]+(?:-[a-z0-9]+)*$` (không chứa dấu chấm `.`). Do đó, ID gói chuẩn dùng kebab-case thống nhất (`camera-dynamic-basic`, `caption-karaoke`, `music-warm-ambient`, `paper-cut`, `diagram-math`), đồng thời parser v3.2 sẽ hỗ trợ ánh xạ mềm các bí danh có dấu chấm (như `camera.dynamic-basic` → `camera-dynamic-basic`) nếu người dùng gõ theo ví dụ trong tài liệu để tránh lỗi nhập liệu đáng tiếc.

---

### 3.2 Look — Ba tầng tích hợp & `StyleResourceCache`

#### Giải quyết bài toán hiệu năng render hiện tại
Trong `src/render/frameRenderer.ts`, mỗi frame hiện gọi `stage.removeChildren()` rồi `destroy({ children: true })`. Nếu mỗi look tạo mới PixiJS `Filter`, `Shader`, hoặc `Texture` hạt giấy trong `composeSceneOnStage`, tốc độ render sẽ tụt mạnh và dễ rò rỉ VRAM WebGL.

**Giải pháp kiến trúc:**
- Tạo `StyleResourceCache` gắn với vòng đời của `DeterministicFrameRenderer` (khởi tạo cùng `app`, chỉ hủy khi gọi `renderer.destroy()`).
- Cache theo khóa `(lookId, width, height, seedBucket)`:
  - `Filter` instances (GLSL custom filters cho PixiJS v8 — viết trực tiếp trong repo, không cần cài `pixi-filters`).
  - Procedural `Texture` tĩnh (giấy `paper-cut`, hạt grain, mẫu gạch chéo, lớp halftone tile) sinh từ `OffscreenCanvas`/`HTMLCanvasElement` bằng `createPrng(seed)`.
- Khi `composeSceneOnStage` chạy, nó chỉ gán tham chiếu `container.filters = [cachedFilter]` và cập nhật các `uniform` phụ thuộc frame (`uTimeMs`, `uBoilStep = Math.floor(frameIndex / 2)`, `uSeed`) — **chi phí cấp phát bộ nhớ = 0 mỗi frame**. Khi gỡ stage cuối frame, gỡ `filters = null` trước khi `destroy` để không bao giờ hủy nhầm filter đang được cache.

#### Thiết kế 3 tầng Look

| Tầng | Phạm vi chạm mã cũ | Cơ chế kỹ thuật | Các Look thuộc tầng |
|---|---|---|---|
| **Tầng 1** (Giai đoạn 4) | Hầu như không chạm `backgrounds/props/rig`; chỉ thêm điểm gắn trong `composer.ts` & theme cho `explainer.ts` / caption | `LookAdapter.applyPostProcess(worldContainer, ctx, cache)` gắn PixiJS v8 custom filter (color grading, paper grain, vignette, halftone/riso offset, subtle edge contrast) + override bảng màu cho `explainer` và caption mặc định. Boil/jitter cập nhật trên nhịp 2s (`boilStep = Math.floor(frameIndex / 2)`), lấy số ngẫu nhiên từ `createPrng(seed ^ boilStep)`. | `classic` (no-op), `diagram-math` (chủ đề bảng tối + lưới trục + font serif/mono), `riso` (3 bản mực + halftone + lệch register), `crosshatch` (nền giấy ấm + grain + nét rung hậu xử lý) |
| **Tầng 2** (Giai đoạn 4 & 9) | Truyền đối số tùy chọn `styleCtx?: DrawStyleContext` vào `buildBackground`, `buildProp`, `buildCharacterRig`, `buildExplainerGraphic` | `DrawStyleContext` chứa `{ strokeColor?, strokeScale, lineJitterPx, boilStep, paletteOverrides?, dropShadow?, fillMode }`. Khi `styleCtx === undefined` hoặc `lookId === 'classic'`, hàm chạy đúng 100% nhánh cũ. `paper-cut` dùng Tầng 2 nhẹ để vẽ viền trắng cắt giấy + bóng đổ dưới các lớp nhân vật/đạo cụ/nền. | `paper-cut` (cắt lớp + bóng đổ thật trên từng tầng BG/Mid/Char/FG), nâng cấp `crosshatch` (nét vẽ đôi + hatch trong hình khối) |
| **Tầng 3** (Giai đoạn 9) | Mở rộng `composer.ts` + `backgrounds.ts` hỗ trợ chế độ đa lớp độ sâu (`depthLayers`) | `painted-depth` bằng PixiJS v8 thuần: (1) tách bối cảnh thành 4 mặt phẳng độ sâu (`sky/far`, `mid-arch`, `floor-mesh`, `fg-frame`); (2) camera pan/zoom tạo dịch chuyển parallax tỷ lệ theo hệ số `z` từng lớp; (3) sàn phối cảnh bằng `MeshPlane` hoặc gradient-trapezoid + bóng đổ tiếp xúc dưới chân nhân vật/đạo cụ; (4) nguồn sáng ấm (glow/vignette định hướng); (5) blur nhẹ (Gaussian nhẹ có cache) cho lớp quá xa/quá gần. **Chỉ cân nhắc three.js nếu spike Giai đoạn 9 chứng minh Pixi không đạt yêu cầu, và phải hỏi người dùng trước.** | `painted-depth` (2.5D kiểu nhân vật 2D trong không gian có chiều sâu) |

---

### 3.3 Nhất quán nhân vật qua nhiều Look

- Nhân vật luôn được dựng từ cùng một `Character` schema (`rig.ts` + `poses.ts`), bảo toàn 100% nhận diện: giới tính, lứa tuổi (`kid` → `senior`), râu ria, kiểu tóc, phụ kiện (`non-la`, `red-scarf`, `glasses`...), trang phục Việt Nam (`ao-ba-ba`, `ao-dai`, `tank-top`, `shorts`, `dep-to-ong`...) và bảng màu gốc.
- Khi chuyển look giữa các cảnh (ví dụ `painted-depth` → `diagram-math` hoặc `classic` → `paper-cut`), `LookAdapter` chỉ điều chỉnh lớp trình diễn (màu viền, độ dày viền, bóng đổ cắt giấy, ánh sáng ấm phủ lên thẻ nhân vật, hoặc bộ lọc hậu kỳ).
- Các look làm mất nét nhỏ của rig người (như `pixel` ở Giai đoạn 9) bắt buộc khai báo trong `manifest.limitations` (ví dụ: `"Có thể làm mờ chi tiết khuôn mặt/râu trên nhân vật kích thước nhỏ"`) và UI hiển thị cảnh báo mềm ngay khi người dùng chọn.

---

### 3.4 Chọn & kết hợp trong cùng một video (`resolver.ts`)

#### Cấu hình hai cấp
1. **Cấp dự án (`project.style`):**
   - `primaryLook`: mặc định `'classic'`.
   - `allowedLooks`: danh sách tối đa `maxLooks` (mặc định `3`) look được phép dùng trong dự án (luôn chứa `primaryLook`).
   - `cameraPack`: mặc định `'camera-static-clean'`.
   - `captionPack`: mặc định kế thừa `settings.captionStyle` (`'classic-box'`).
   - `music`: `{ pack: string; volume: number; seed: number }` (mặc định tương thích `settings.musicEnabled` + `settings.musicVolume`).
   - `sfxEnabled`: `boolean` (mặc định `false` cho dự án v3.1 cũ để không thay đổi âm thanh cũ; `true` cho dự án mới tạo ở v3.2).
   - `topicPack`: mặc định `'personal-finance'`.
   - `storyFormula`: mặc định `'problem-agitate-solve'`.
   - `paletteHarmony`: `'inherit-primary' | 'per-look'` (mặc định `'inherit-primary'` để bảng màu xuyên suốt video hài hòa).
2. **Cấp cảnh (`shot`):**
   - `look?: string` — ghi đè look riêng cho cảnh (phải nằm trong `allowedLooks`).
   - `sceneType?: 'story' | 'explainer' | 'data' | 'title' | 'transition'` — nếu bỏ trống, `inferSceneType(shot)` tự suy luận:
     - Có `explainer` loại `bar-chart | counter | compare` → `'data'`.
     - Có `explainer` loại `flow-steps` hoặc `characters.length === 0 && lines.length > 0` → `'explainer'`.
     - `lines.length === 0 && title` (cảnh mở đầu/chuyển hồi) → `'title'` hoặc `'transition'`.
     - Mặc định còn lại → `'story'`.

#### Ràng buộc nhất quán trong `resolver.ts`
- **Tự động chọn look phù hợp theo `sceneType`** (nếu cảnh không chỉ định `shot.look` và dự án cho phép nhiều look): ví dụ nếu `allowedLooks` có `diagram-math` và cảnh được suy luận là `'data'`/`'explainer'`, resolver ưu tiên chọn `diagram-math`; các cảnh `'story'` dùng `primaryLook`.
- **Giới hạn tần suất đổi look:** đếm tổng số lần chuyển look (`lookSwitchCount`). Nếu vượt ngưỡng khuyến nghị (ví dụ > `max(3, Math.floor(shots.length / 2))` hoặc đổi liên tiếp 3 cảnh liền nhau), sinh cảnh báo mềm `EXCESSIVE_LOOK_SWITCHES`.
- **Không đổi look giữa một câu thoại:** kiểm tra dấu kết câu (`.`, `?`, `!`, `…`) ở lời thoại cuối của cảnh trước khi đổi sang look khác; nếu câu bị cắt dở (thiếu dấu ngắt câu và cùng speaker nối tiếp), phát cảnh báo `LOOK_SWITCH_MID_SENTENCE`.
- **Chuyển cảnh liên-look tự động:** khi `prevShot.resolvedLook !== currentShot.resolvedLook`, nếu cảnh đang để `transition: 'cut'` hoặc mặc định, resolver hỗ trợ nâng cấp (hoặc cho phép chọn rõ) 3 chuyển cảnh liên-look mới:
  - `paper-wipe` (mép giấy xé lướt ngang — rất hợp `paper-cut` / `crosshatch`)
  - `color-flash` (chớp màu chuyển tông theo màu nhấn chung — rất hợp `riso` / `diagram-math`)
  - `whip-pan` (lia nhanh mờ chuyển động sang bối cảnh/look mới — rất hợp `painted-depth` / `classic`)
  - Bên cạnh 4 chuyển cảnh gốc `cut | fade | slide | wipe` giữ nguyên hành vi cũ.

#### 3 Combo mẫu dựng sẵn (`src/styles/combos.ts`)
1. **Combo A — Kể chuyện chiều sâu + Giải thích trực quan:** `primaryLook: 'painted-depth'` (giai đoạn 4–8 tạm fallback/preview bằng `paper-cut` hoặc `classic` có gắn nhãn rõ cho tới Giai đoạn 9) + `allowedLooks: ['painted-depth', 'diagram-math']`, `camera: 'camera-documentary-drift'`, `caption: 'caption-karaoke'`, `music: 'music-warm-ambient'`, `sfx: true`.
2. **Combo B — Thủ công Giấy Cắt Toàn Phần:** `primaryLook: 'paper-cut'`, `allowedLooks: ['paper-cut']`, `camera: 'camera-dynamic-basic'`, `caption: 'caption-paper-tag'`, `transition` liên-cảnh ưu tiên `paper-wipe`, `music: 'music-upbeat-story'`, `sfx: true`.
3. **Combo C — Hoạt hình Cổ Điển + Dữ liệu Infographic:** `primaryLook: 'classic'`, `allowedLooks: ['classic', 'diagram-math']`, `camera: 'camera-dynamic-basic'`, `caption: 'caption-karaoke'`, `music: 'music-upbeat-story'`, `sfx: true`.

---

### 3.5 Migration & Mở rộng Script JSON (`v3.1 → v3.2`)

Tất cả các trường mới đều **tùy chọn (optional)** với giá trị mặc định tương đương hành vi `v3.1`:

```ts
// Bổ sung vào ScriptSchema (src/shared/schemas.ts)
version: z.enum(['3.1', '3.2']).optional(), // Không có -> hiểu là v3.1 (tương thích 100%)
style: ProjectStyleConfigSchema.optional(), // Ghi đè cấu hình phong cách khi nạp JSON trọn gói
claims: z.array(z.object({
  text: z.string().min(1),
  source: z.string().default(''),
  verified: z.boolean().default(false),
})).optional(),

// Bổ sung vào ShotSchema
look: KebabIdSchema.optional(),
sceneType: SceneTypeSchema.optional(),
weather: WeatherFxSchema.optional(),        // 'none' | 'rain' | 'snow' | 'leaves' | 'sunbeams' | 'fireworks' | 'night-vignette'
sfx: z.array(z.object({
  cue: KebabIdSchema,                       // vd: 'swoosh', 'pop', 'ding', 'paper-flip'
  atMs: z.number().min(0).default(0),
  volume: z.number().min(0).max(1).default(0.8),
})).max(8).optional(),

// Mở rộng TransitionSchema
TransitionSchema = z.enum(['cut', 'fade', 'slide', 'wipe', 'paper-wipe', 'color-flash', 'whip-pan']);

// Mở rộng CameraMoveSchema (giữ nguyên 4 giá trị cũ, bổ sung mới)
CameraMoveSchema = z.enum(['static', 'zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift', 'push-in', 'whip-pan']);
```

**Chỉnh sửa đề xuất so với bản nháp PROMPT v3 (và lý do):**
1. **Chấp nhận `style` ở cả `project.style` và root JSON v3.2:** Trong `ProjectSchema`, lưu `style` cùng cấp với `settings` (có default `classic` đầy đủ) để UI chỉnh sửa ngay cả trước khi nạp JSON; khi nạp JSON v3.2 có trường `style`, `parseAndValidateScriptJson` hợp nhất vào `project.style`.
2. **Chuẩn hóa ID gạch ngang (`kebab-case`):** Để tuân thủ `KebabIdSchema` đang có trong toàn dự án, mọi ID gói đều dùng gạch ngang (`camera-dynamic-basic`, `caption-karaoke`, `music-warm-ambient`), kèm hàm chuẩn hóa tự đổi dấu `.` thành `-` khi parse JSON bên ngoài nhằm tăng độ thân thiện cho AI viết kịch bản.
3. **Phân cấp lỗi & cảnh báo trong `parseAndValidateScriptJson`:**
   - **Lỗi chặn (`ok: false`, đẩy vào `errors[]`):** `shot.look` không tồn tại trong registry, hoặc không nằm trong `style.allowedLooks`; sai kiểu Zod; trùng `shot.id`.
   - **Cảnh báo mềm (`ok: true`, đẩy vào `warnings[]`):** tổ hợp look + camera/caption nằm trong `conflictsWith`; `look` có `limitations` với cảnh chứa nhiều nhân vật; `claims[]` có mục `verified: false`; số lần đổi look quá dày.
4. **Cập nhật `buildScriptPromptSpec` và `buildScriptGuideMarkdown` (`src/shared/scriptSpec.ts`):**
   - File yêu cầu `.txt` sẽ tự động nhúng đúng **từ vựng của cấu hình người dùng đã chọn** (danh sách `allowedLooks`, `topicPack` + chỉ dẫn viết kịch bản + lưu ý miễn trừ chuyên môn nếu cần, `storyFormula` + khung beat gợi ý, danh sách `weather`, `sfx` cue, chuyển cảnh liên-look, và yêu cầu điền `claims[]` khi có số liệu).
   - Nâng phiên bản `SCRIPT_JSON_GUIDE.md` lên **v3.2** bằng `buildScriptGuideMarkdown()` và giữ nguyên bài test khớp từng byte trong `studio.test.ts`.

---

### 3.6 Âm thanh dùng chung (`src/shared/audio/`)

#### Phát hiện quan trọng từ Audit
Hiện tại mã nguồn đang có **hai bộ tổng hợp nhạc và hai cơ chế ducking tách biệt**:
- `src/renderer/services/audioMixer.ts` (trình duyệt): tổng hợp nhạc nền ở `24 kHz`, thực hiện **ducking trực tiếp trên PCM** (giảm gain về `0.28` khi `voiceMask[i] > 0.5`).
- `src/server/ffmpegService.ts` (server): viết lại một hàm `buildProceduralMusicWav` gần giống ở `48 kHz`, nhưng ducking bằng bộ lọc FFmpeg `sidechaincompress=threshold=0.03:ratio=5:attack=40:release=320` rồi qua `loudnorm`.

→ Hai đường mix này **không giống nhau hoàn toàn** về sample rate, thời gian nhả (release), lẫn độ nén khi có khoảng lặng ngắn.

#### Thiết kế hợp nhất (`src/shared/audio/`)
Xây dựng thư mục thuần TypeScript, 100% tất định, chạy được trên cả **Node.js (server)** và **Browser (Web/Preview)**:

```text
src/shared/audio/
├── musicSynth.ts     # Tổng hợp PCM stereo/mono 48kHz từ (packId, seed, durationMs, bpm) + kết hợp âm trọn ở frame cuối
├── sfxSynth.ts       # Bộ sinh SFX tất định (swoosh, pop, ding, paper-flip, thud, sparkle, step) + hỗ trợ nạp tệp CC0 kèm manifest & peak-onset alignment
├── ducking.ts        # Tính đường bao gain nền từ timeline lời thoại (gộp các câu cách nhau < 290ms, attack 40ms, release 320ms, giảm về mức duckedGain)
└── mixPipeline.ts    # Hợp nhất (Voice PCMs + Ducked Music PCM + Event/Shot SFX PCMs) -> WAV 48kHz + báo cáo RMS (dB) trước/trong lời thoại cho QA
```

- **Lợi ích cốt lõi:**
  - `audioMixer.ts` (Preview + WebM fallback) và `ffmpegService.ts` (MP4 server) **gọi cùng một hàm `buildMasterMixWav()`** ở `48 kHz`.
  - Kết quả âm thanh giữa xem trước trên trình duyệt và MP4 xuất qua FFmpeg **khớp nhau tuyệt đối** (độ lệch RMS ≈ 0 dB); không còn phụ thuộc `sidechaincompress` khó đối chiếu của FFmpeg.
  - Tự động chèn SFX sự kiện theo chính sách gói (ví dụ chuyển cảnh `paper-wipe` → `paper-flip`, hiện `explainer` → `pop`/`ding`) và SFX khai báo tay trong `shot.sfx[]` theo đúng `atMs`, có căn chỉnh peak-onset để đỉnh âm rơi đúng frame chạm.
  - Dò nhịp cho nhạc tải lên riêng của người dùng (beat map detection) được đặt làm tính năng mở rộng tùy chọn sau Giai đoạn 6.

---

### 3.7 Caption karaoke tiếng Việt (`src/styles/captions/` + `timeline.ts`)

#### Timing từng từ (Word-level Timing)
Do VieNeu-TTS cục bộ (và Gemini TTS) hiện trả về file WAV theo từng câu thoại mà chưa trả mốc thời gian từng từ, `src/shared/timeline.ts` bổ sung cấu trúc `WordTiming`:

```ts
export interface WordTiming {
  word: string;
  startMs: number;      // Tương đối từ đầu video
  endMs: number;
  isEmphasis: boolean;  // Tự phát hiện từ khóa IN HOA, số liệu (10tr, 7,5%), hoặc bọc **từ**
  chunkIndex: number;   // Nhóm hiển thị 2-4 từ/cụm theo quy tắc đọc nhanh
}
```

**Thuật toán ước lượng tất định (không gọi mạng, khớp 100% ranh giới câu):**
1. Tách câu tiếng Việt thành token từ (giữ dấu thanh & dấu câu đi kèm theo quy tắc `captions/SKILL.md`).
2. Nếu có `rmsEnvelope` từ WAV thật (`audioMeta.rmsEnvelope`), tìm vùng hoạt động thoại thực (cắt khoảng im lặng đầu/đuôi câu với ngưỡng RMS `0.04`) và phát hiện các điểm ngắt nghỉ giữa câu (`gap >= 180ms` nơi RMS < `0.03`) để căn theo dấu phẩy/chấm phẩy.
3. Trong mỗi đoạn thoại liên tục, phân bổ thời lượng theo trọng số âm tiết tiếng Việt (`weight = 1 + 0.18 * (charLen - 3)` + cộng thêm trọng số nghỉ nhỏ cho dấu `,`, `;`, `.`).
4. **Độ chính xác dự kiến (sẽ ghi rõ trong tài liệu):** Ranh giới câu chính xác 100% theo độ dài WAV thật; mốc từng từ ước lượng có sai số trung bình khoảng `±80–150 ms` tùy tốc độ nhấn nhá tự nhiên của giọng đọc. Kiến trúc mở sẵn trường `wordTimings?: WordTiming[]` trong `AudioLineMeta` để tương lai cắm thẳng timestamp thật từ STT/TTS nếu có mà không sửa renderer.

#### Quy tắc gom cụm & hiển thị an toàn Shorts/TikTok
- Mỗi cụm karaoke hiển thị **2–4 từ** (hoặc 1 dòng tối đa `68%` chiều rộng khung hình `1080px` ≈ `734px`), **không ngắt giữa cụm danh từ/tên riêng**, không để từ nối đơn lẻ (`và`, `của`, `là`, `với`, `nhưng`, `để`, `tại`, `trong`) nằm chơ vơ cuối cụm.
- **Vùng an toàn 9:16:** đặt tâm cụm caption tại `y ≈ 71.5%–75%` chiều cao (`1370–1440px` trên `1920px`), tránh vùng nút tương tác bên phải (`16%` rộng ≈ `172px`), vùng tiêu đề dưới đáy (`20–25%` cao) và thanh trên đỉnh (`12%` cao).
- **Font tiếng Việt:** tiếp tục dùng chuỗi font có đầy đủ dấu tiếng Việt đã tải sẵn (`Be Vietnam Pro`, `Plus Jakarta Sans`, `JetBrains Mono` và serif hỗ trợ tiếng Việt `Noto Serif` / `Georgia` cho `diagram-math`).
- **Tùy chọn theo cảnh & gói:** hỗ trợ `showSpeechBubble` bật/tắt bong bóng thoại theo cảnh để tránh đè chữ khi dùng `caption-karaoke`; giữ nguyên xuất `captions.srt` như hiện tại.

---

### 3.8 Chủ đề (`TopicPack`), Công thức kể chuyện (`StoryFormulaPack`) & Kiểm chứng dữ kiện (`claims[]`)

#### 5 Công thức kể chuyện (`src/styles/topics/formulas.ts`)
1. `problem-agitate-solve` — Vấn đề đời thường → Xoáy sâu hệ quả → Giải pháp thực tế → Kêu gọi hành động.
2. `weird-choice-right` (từ Formula B của `claude-shorts-skills`) — Hành động tưởng ngược đời (Hook 0–3s) → Bối cảnh & bị chê cười → Diễn biến bất ngờ → Lý giải trực quan → Cú chốt vòng lặp.
3. `evolution-ladder` (từ Formula C của `claude-shorts-skills`) — Nếu bạn làm cách sơ khai → Nhưng gặp trở ngại → Nâng cấp từng nấc (4–5 nấc) → Bước ngoặt ẩn → Kết quả hoàn chỉnh.
4. `true-process-beats` (từ `animate/grammar/STORY.md`) — Khởi đầu tĩnh → Dựng bối cảnh → Chuyển hóa → Hành trình tăng nhịp → Biến cố (giảm âm + cú đánh) → Kết nối ấm áp.
5. `myth-vs-fact` — Quan niệm phổ biến sai → Bằng chứng/so sánh bằng đồ họa `compare` → Cách hiểu đúng áp dụng ngay.

#### 9 Chủ đề khởi đầu (`src/styles/topics/topics.ts`)
Mỗi gói gồm: `id`, `name`, `description`, `recommendedFormulas`, `recommendedLooks`, `recommendedCamera`, `recommendedMusic`, `toneVi`, `promptDirectives` (nhúng vào `.txt`), `disclaimerNote?`, và `minDurationMs: 60000`:

| ID gói | Tên chủ đề | Lưu ý chuyên môn bắt buộc trong `.txt` |
|---|---|---|
| `personal-finance` | Tài chính cá nhân & Quản lý chi tiêu | Chỉ chia sẻ thói quen/kỹ năng quản lý chi tiêu đời sống; **không** đưa lời khuyên đầu tư hay cam kết lợi nhuận; thêm ghi chú mang tính tham khảo. |
| `housing-living` | Nhà ở, thuê trọ & không gian sống | Không tư vấn tranh chấp pháp lý hợp đồng chuyên sâu; tập trung kinh nghiệm thực tế. |
| `career-skills` | Việc làm, nghề nghiệp & kỹ năng | Tránh cam kết thu nhập tuyệt đối; nêu rõ bối cảnh ví dụ minh họa. |
| `relationships` | Quan hệ gia đình, bạn bè & giao tiếp | Ngôn ngữ tích cực, tôn trọng, tránh kích động tranh cãi cực đoan. |
| `life-hacks` | Mẹo vặt cuộc sống hàng ngày | Không hướng dẫn thao tác nguy hiểm điện/hóa chất; ưu tiên mẹo an toàn, dễ kiểm chứng. |
| `bite-knowledge` | Kiến thức ngắn (Lịch sử / Khoa học vui) | Mọi mốc năm, số liệu, tên nhân vật phải ghi vào `claims[]` để người dùng duyệt nguồn; không tự bịa nguồn. |
| `everyday-tech` | Công nghệ đời thường & an toàn số | Tránh hướng dẫn bẻ khóa/xâm phạm quyền riêng tư; tập trung sử dụng hiệu quả, an toàn. |
| `budget-travel` | Du lịch tiết kiệm & trải nghiệm Việt Nam | Giá vé/chi phí phải ghi rõ "tham khảo tại thời điểm..." và đưa vào `claims[]`. |
| `mental-wellness` | Sức khỏe tinh thần mức đời sống | **Không** chẩn đoán y khoa, không thay thế bác sĩ/chuyên gia tâm lý; chỉ chia sẻ thói quen thư giãn, cân bằng hàng ngày. |

#### Quy trình kiểm chứng dữ kiện `claims[]`
- Mọi khẳng định có số liệu/năm/sự kiện do AI viết ra phải liệt kê trong `claims: [{ text, source, verified: false }]`.
- AI không được tự bịa URL/nguồn; nếu không có nguồn kiểm chứng thì để `source: ""` và `verified: false`.
- Tại `ScriptTab` / `ExportTab`, người dùng thấy danh sách `claims`, có thể đánh dấu `verified: true` sau khi tự kiểm tra. `qa-report.json` luôn ghi số lượng `unverifiedClaims` để nhắc trước khi xuất.

---

### 3.9 Bối cảnh Việt Nam (`environments`), Thời tiết (`fx`) & Đạo cụ mở rộng (Giai đoạn 9)

- **7 bối cảnh Việt Nam mới** (tách thành module riêng dưới `src/styles/environments/vnEnvironments.ts`, đăng ký cùng `BACKGROUND_MANIFEST` để UI/JSON dùng chung liền mạch):
  1. `vn-nha-cap-4` — Nhà cấp 4 mái ngói, hiên gạch bông, quạt đứng.
  2. `vn-cho-que` — Chợ quê sáng sớm, sạp rau quả, mái bạt sọc, quang gánh.
  3. `vn-tra-da-via-he` — Quán trà đá vỉa hè, ghế nhựa xanh/đỏ, phích nước, cây bàng.
  4. `vn-cong-truong` — Cổng trường học Việt Nam, bảng tên, hàng phượng đỏ, xe đạp.
  5. `vn-canh-dong-lua` — Cánh đồng lúa chín/xanh, bờ đê, lũy tre làng, cánh cò.
  6. `vn-pho-co` — Phố cổ mái ngói nâu, tường vàng, đèn lồng, dây điện/ban công sắt.
  7. `vn-phong-tro` — Phòng trọ sinh viên/người đi làm, gác lửng, bàn học, quạt hộp.
- **6 gói hiệu ứng thời tiết/môi trường (`src/styles/fx/`):** `rain` (hạt mưa xiên + gợn nước), `snow` (bông tuyết rơi lượn sin), `leaves` (lá vàng/lá phượng bay xoay), `sunbeams` (tia nắng chéo ấm), `fireworks` (chùm pháo hoa nổ theo chu kỳ), `night-vignette` (bóng đêm + ánh đèn ấm). Mọi vị trí hạt tính trực tiếp từ hàm thuần `(seed, particleIndex, timeMs)` — **không tích lũy trạng thái giữa các frame** để tua scrub tới bất kỳ frame nào đều giống hệt nhau.
- **Mở rộng nhân vật giai đoạn sau:** `heldItem` (vật cầm trên tay gắn vào khớp cổ tay trong `rig.ts`: ly trà đá, quyển sổ, điện thoại, cầm tiền, túi chợ...) và tư thế/biểu cảm bổ sung sẽ thiết kế chi tiết sau khi hoàn thành Giai đoạn 8.

---

### 3.10 QA mở rộng (`src/shared/qa.ts` & `qa-report.json`)

Tách logic đánh giá chất lượng thành module thuần `src/shared/qa.ts` (dùng chung cho cả `ExportTab` hiển thị trực tiếp lẫn `ffmpegService.ts` ghi `qa-report.json`):

| Hạng mục kiểm tra | Ngưỡng / Quy tắc | Mức độ |
|---|---|---|
| Tổng thời lượng video | `>= 60.000 ms` (60 giây) | Cảnh báo (`warn`) |
| Tốc độ đọc (WPM) từng cảnh | Khuyến nghị `110 – 195 từ/phút` (tiếng Việt); cảnh báo nếu `< 90` (quá rời rạc) hoặc `> 210` (đọc dồn) | Cảnh báo (`warn`) |
| Số lần đổi look & đổi giữa câu | Đếm `lookSwitchCount`; cảnh báo nếu vượt ngưỡng hoặc phát hiện `LOOK_SWITCH_MID_SENTENCE` | Cảnh báo (`warn`) |
| Vùng an toàn Caption 9:16 | Kiểm tra bounding box ước tính của mọi cụm caption nằm trong vùng an toàn (trên ≥ 12%, dưới ≤ 80%, trái ≥ 4%, phải ≤ 84%) và không tràn khung | Lỗi/Cảnh báo |
| Đường cong Auto-Ducking | Đo RMS nhạc nền trong vùng có lời thoại vs vùng không có lời thoại từ `mixPipeline`; xác nhận mức suy giảm đạt `>= 6 dB` khi bật nhạc + có giọng đọc | Thông tin / Cảnh báo |
| Khớp nhịp (nếu có beat map) | Độ lệch trung bình của điểm cắt cảnh so với lưới nhịp | Thông tin (tùy chọn) |
| Kiểm chứng dữ kiện `claims[]` | Liệt kê chi tiết các mục `verified === false` | Cảnh báo (`warn`) |
| Tương thích gói phong cách | Các xung đột `conflictsWith`, thiếu `requires`, hoặc `limitations` từ `resolver.ts` | Cảnh báo (`warn`) |
| Tỷ lệ dòng thoại đã có WAV thật | Giữ nguyên kiểm tra hiện có (`synthesizedLines / totalLines`) | Thông tin / Cảnh báo |

---

## 3. Bản đồ điểm chạm cụ thể trên mã nguồn hiện có

| File hiện có | Hàm / Symbol chạm tới | Thay đổi dự kiến | Giai đoạn |
|---|---|---|---|
| `src/shared/schemas.ts` | `ScriptSchema`, `ShotSchema`, `ProjectSchema`, `SettingsSchema`, `TransitionSchema`, `CameraMoveSchema` | Thêm `StylePackManifestSchema`, `ProjectStyleConfigSchema`, `ClaimSchema`, `ShotSfxCueSchema`, `WeatherFxSchema`, trường `version?`, `style?`, `claims?`, `shot.look?`, `shot.sceneType?`, `shot.weather?`, `shot.sfx?`, mở rộng enum `Transition`/`Camera`/`CaptionStyle` | GĐ 2, 5, 6, 7, 8, 9 |
| `src/shared/assets.ts` | `createStarterProject`, `DEFAULT_SETTINGS`, `TRANSITION_LABELS`, `CAMERA_LABELS`, `BACKGROUND_MANIFEST` | Gắn `style: DEFAULT_PROJECT_STYLE` (mặc định `classic`), bổ sung nhãn tiếng Việt cho transition/camera mới và nối 7 bối cảnh VN | GĐ 2, 5, 9 |
| `src/shared/scriptSpec.ts` | `buildScriptPromptSpec`, `parseAndValidateScriptJson`, `buildScriptGuideMarkdown` | Nhúng cấu hình phong cách/chủ đề/công thức vào `.txt`; kiểm duyệt v3.1 & v3.2 (chặn `look` ngoài `allowedLooks`, cảnh báo tổ hợp kém tương thích); sinh `SCRIPT_JSON_GUIDE.md` v3.2 | GĐ 2, 5, 8 |
| `src/shared/timeline.ts` | `buildTimeline`, `resolveStateAt`, `buildSrt` | Thêm `wordTimings` cho từng dòng thoại, giải mã `resolvedLook`/`sceneType` và trạng thái chuyển cảnh liên-look tại `timeMs`; giữ nguyên `buildSrt` | GĐ 2, 5, 7 |
| `src/scene/composer.ts` | `composeSceneOnStage`, `applyCamera`, `renderSubtitle` | Nhận `ResolvedShotStyle` + `StyleResourceCache`; mở rộng 3 chuyển cảnh liên-look, camera mới, caption karaoke + kiểm soát bong bóng thoại, gắn filter Tầng 1 và lớp thời tiết `fx` | GĐ 4, 5, 7, 9 |
| `src/render/frameRenderer.ts` | `DeterministicFrameRenderer` (`init`, `renderAtTime`, `destroy`) | Khởi tạo & quản lý vòng đời `StyleResourceCache`, truyền xuống `composeSceneOnStage`, gỡ filter an toàn trước `destroy` cây frame | GĐ 2, 4 |
| `src/scene/explainer.ts` | `buildExplainerGraphic` | Nhận `theme?: ExplainerStyleTheme` tùy chọn (nền bảng, màu viền, lưới tọa độ `diagram-math`, font, góc bo `paper-cut`); `undefined` giữ y hệt `classic` | GĐ 4 |
| `src/scene/backgrounds.ts` | `buildBackground` | Nhận `styleCtx?` tùy chọn; bổ sung 7 bối cảnh Việt Nam và chế độ tách lớp độ sâu 2.5D cho `painted-depth` | GĐ 4, 9 |
| `src/scene/props.ts` & `src/character/rig.ts` | `buildProp`, `buildCharacterRig` | Nhận `styleCtx?` tùy chọn (Tầng 2: viền/bóng cắt giấy, nét phác thảo); giữ nguyên 100% nhánh `classic` khi không truyền | GĐ 4, 9 |
| `src/renderer/services/audioMixer.ts` | `buildMixedPreviewWav` | Gỡ code tổng hợp nhạc trùng lặp, chuyển sang gọi `src/shared/audio/mixPipeline.ts` (48kHz PCM + ducking + SFX) | GĐ 6 |
| `src/server/ffmpegService.ts` | `buildProceduralMusicWav`, `finalizeRenderSession` | Gỡ `buildProceduralMusicWav` và `sidechaincompress` trùng lặp; gọi chung `src/shared/audio/mixPipeline.ts` rồi mux với H.264; xuất `qa-report.json` từ `src/shared/qa.ts` | GĐ 6, 10 |
| `src/renderer/services/exporter.ts` | `verifyDeterminismOnProject`, `exportViaFfmpeg`, `exportViaBrowserWebm` | Tái sử dụng hạ tầng để bổ sung Golden Frame suite; truyền đầy đủ `project.style` khi render | GĐ 2, 4, 10 |
| `src/renderer/components/ProjectTab.tsx` | Form tạo/cấu hình dự án | Thêm khu vực **"Phong cách & Chủ đề"** (chọn chủ đề, công thức, Combo mẫu, look chính + look phụ với ảnh preview render thật từ `frameRenderer`, camera, caption, nhạc, SFX, cảnh báo xung đột) ngay trong không gian 1 dự án | GĐ 3 |
| `src/renderer/components/ScriptTab.tsx` | Thanh cấu hình từng cảnh | Thêm dropdown `Look`, `Loại cảnh (sceneType)`, `Thời tiết (weather)`, chỉnh `SFX`, và mục quản lý `claims[]` | GĐ 3, 6, 8, 9 |
| `src/renderer/components/PreviewTab.tsx` | Thanh điều khiển xem trước | Thêm bộ chuyển nhanh Look tạm thời để so sánh A/B tức thì trên khung hình hiện tại | GĐ 3 |
| `src/renderer/components/ExportTab.tsx` | Bảng QA & Kiểm chứng | Hiển thị bảng QA mở rộng (WPM, safe-area, ducking dB, đổi look, `claims[]` chưa duyệt) + nút chạy Golden Frames | GĐ 2, 10 |
| `server.ts` | REST routes `/api/*` | Giữ nguyên toàn bộ endpoint hiện có; tùy chọn thêm 1 route local dev an toàn (nếu chọn Phương án A cho Golden Frames) tuân thủ chuẩn `projectStore` | GĐ 2 (nếu duyệt) |
| `src/shared/__tests__/studio.test.ts` | Suite kiểm thử tất định & spec | Mở rộng quét cấm `Math.random`/`Date.now`/`performance.now` sang `src/styles` và `src/shared/audio`; giữ xanh toàn bộ 21 test cũ và thêm test mới từng giai đoạn | GĐ 2 → 10 |

---

## 4. Các quyết định kiến trúc lớn (Phương án & So sánh)

### Quyết định 1: Chiến lược "Khung hình vàng" (Golden Frames) cho `classic`
Do container không cài Chromium/Playwright và PixiJS cần WebGL/Canvas trình duyệt để trích pixel RGBA thật:

| Phương án | Cách hoạt động | Ưu điểm | Nhược điểm |
|---|---|---|---|
| **Phương án A+B (Khuyến nghị)** — In-App Golden Runner + Vitest Scene/Audio Snapshot | **(B) Trong Vitest (CLI tự động):** snapshot JSON toàn bộ trạng thái `resolveStateAt` + `ResolvedStyle` + băm SHA/FNV của WAV âm thanh trên 3 kịch bản v3.1 mẫu (chạy < 1s). **(A) Trong `ExportTab` (trình duyệt thật):** nút **"Chạy kiểm chứng Golden Frames (`classic`)"** render 3 kịch bản v3.1 mẫu × 4 mốc frame bằng `DeterministicFrameRenderer` ở `360×640`, tính mã băm FNV-1a (`computeFrameChecksum`) và đối chiếu với `tests/golden/classic-hashes.json` (lưu lần đầu làm chuẩn). | **0 dependency mới**, chạy tức thì, kiểm tra được cả logic thuần (CLI) lẫn pixel thật WebGL trên chính máy người dùng; tận dụng `computeFrameChecksum` có sẵn. | Bước đối chiếu pixel cần 1 lần bấm nút trên trình duyệt sau mỗi giai đoạn chạm vào renderer. |
| **Phương án C** — Cài Playwright + Chromium (devDependency) | Chạy headless browser mở Vite dev server và chụp PNG + băm RGBA tự động ngay trong `npm run test:golden`. | Tự động 100% từ CLI/CI. | Tải thêm ~300 MB Chromium, tốn RAM trên máy yếu, phải xin phép cài thêm dependency (trái hướng tinh gọn ở Mục 2 & 5 của PROMPT v3). |

### Quyết định 2: Bộ lọc hậu xử lý Look Tầng 1–2 trong PixiJS v8

| Phương án | Cách hoạt động | Ưu điểm | Nhược điểm |
|---|---|---|---|
| **Phương án 1 (Khuyến nghị)** — Custom `Filter` (GLSL) & Procedural Canvas Texture viết nội bộ trong `src/styles/` | Tự viết các fragment shader gọn nhẹ cho PixiJS v8 (paper-grain, color-matrix/grade, halftone-riso, vignette, shadow) và cache trong `StyleResourceCache`. | **0 dependency mới**, kiểm soát 100% tính tất định (`uTimeMs`, `uBoilStep`), không lo xung đột phiên bản PixiJS v8, dễ tối ưu FPS. | Tốn công viết và test shader kỹ hơn một chút ở Giai đoạn 4. |
| **Phương án 2** — Cài gói `pixi-filters` | Dùng filter đóng gói sẵn của cộng đồng. | Có sẵn một số hiệu ứng (CRT, DropShadow, Pixelate...). | Thêm dependency ngoài, kích thước bundle lớn hơn, một số filter dùng thời gian nội bộ không dễ đảm bảo tất định tuyệt đối. |

### Quyết định 3: Pipeline âm thanh & Auto-Ducking

| Phương án | Cách hoạt động | Ưu điểm | Nhược điểm |
|---|---|---|---|
| **Phương án 1 (Khuyến nghị)** — Shared PCM 48kHz thuần TS (`src/shared/audio/`) dùng chung cho Browser & Server | Tổng hợp nhạc, trộn SFX và tính đường bao ducking từ `Timeline` trực tiếp bằng mảng `Float32Array` → xuất WAV 48kHz; FFmpeg chỉ mux/encode AAC. | **Bản Preview, WebM và MP4 server khớp nhau 100%**; bỏ hẳn code trùng lặp; test được trực tiếp dB ducking trong Vitest không cần FFmpeg. | Tốn vài trăm ms CPU Node/Browser để tổng hợp WAV 60s (dự kiến < 300ms ở 48kHz — rất nhẹ). |
| **Phương án 2** — Giữ FFmpeg `sidechaincompress` trên server và PCM ducking riêng trên browser | Tiếp tục duy trì 2 đường xử lý âm thanh. | Không phải sửa nhiều `ffmpegService.ts`. | Hai bản xuất dễ lệch âm lượng/nhịp nhả ducking, khó viết unit test kiểm chứng thống nhất. |

---

## 5. Rủi ro kỹ thuật & Biện pháp giảm thiểu

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
|---|---|---|
| **Tụt FPS Preview / Chậm render MP4** do dựng lại cây Pixi mỗi frame kết hợp nhiều filter | Cao | Bắt buộc dùng `StyleResourceCache` (không tạo mới Filter/Texture mỗi frame); gỡ `filters = null` trước `destroy`; cung cấp chế độ "Xem trước nhanh" (tắt hiệu ứng nặng khi scrub nếu vượt ngân sách FPS) và đo thời gian render sau từng look ở GĐ 4 & 9. |
| **Phá vỡ tương thích ngược JSON v3.1 hoặc làm đổi pixel gói `classic`** | Cao | Mọi trường v3.2 đều optional; `classic` đi qua đúng nhánh cũ (`styleCtx === undefined`, `filters = []`); khóa bằng Golden Frames + bộ test nạp toàn bộ kịch bản v3.1 mẫu. |
| **Lệch `SCRIPT_JSON_GUIDE.md` so với schema thực tế** | Trung bình | Sinh 100% tự động từ `buildScriptGuideMarkdown()` đọc trực tiếp danh mục `src/styles/registry.ts`; test byte-for-byte trong `studio.test.ts` chặn mọi sai lệch. |
| **Lỗi font tiếng Việt / mất dấu hoặc tràn khung caption karaoke** | Trung bình | Chỉ dùng họ font hỗ trợ đầy đủ dấu tiếng Việt (`Be Vietnam Pro`, `Plus Jakarta Sans`, `JetBrains Mono`, `Noto Serif`); kiểm tra bề rộng thực tế bằng `TextMetrics` (hoặc ước lượng bảo thủ trên Node) và tự tách dòng/giảm cỡ chữ nếu vượt 68% khung; `qa.ts` báo lỗi nếu chạm vùng cấm Shorts. |
| **Vi phạm tính tất định ở mã vẽ/nhạc mới** | Cao | Mở rộng test quét tĩnh sang `src/styles/**` và `src/shared/audio/**` ngay từ Giai đoạn 2; cấm tuyệt đối `Math.random`, `Date.now`, `performance.now`, và mọi biến đếm stateful giữa các frame. |
| **Xung đột với tệp cục bộ TTS (`localTtsService.ts`, `services/tts/app.py`, `start-*.bat`)** | Trung bình | Giữ nguyên vẹn toàn bộ lớp VieNeu-TTS local và `ensureLocalTtsStarted()` trong `server.ts`, không chỉnh sửa hay thay đổi cổng `:8123`. |

---

## 6. Kế hoạch Migration Schema (`v3.1 → v3.2`)

1. **Nguyên tắc bất biến:**
   - JSON không có trường `version` hoặc có `"version": "3.1"` vẫn hợp lệ 100%, được nạp vào `Project` với `style.primaryLook = 'classic'`, `style.sfxEnabled = false`, và các cảnh không có `look`/`weather`/`sfx`.
   - Dự án cũ đã lưu trên đĩa (`project.json` không có khóa `style`) khi mở qua `ProjectStore.openProject()` sẽ tự động được `ProjectSchema.parse()` điền `style: DEFAULT_PROJECT_STYLE` (giữ `classic`, không làm thay đổi hình ảnh hay âm thanh của dự án cũ).
2. **Bảng trường mới tùy chọn trong v3.2:**
   - Cấp gốc Script/Project: `version?: '3.1' | '3.2'`, `style?: ProjectStyleConfig`, `claims?: Claim[]`.
   - Cấp cảnh (`Shot`): `look?: KebabId`, `sceneType?: SceneType`, `weather?: WeatherFx`, `sfx?: ShotSfxCue[]`.
   - Mở rộng enum sẵn có: `TransitionSchema` (+`paper-wipe`, `color-flash`, `whip-pan`), `CameraMoveSchema` (+`drift`, `push-in`, `whip-pan`), `SettingsSchema.captionStyle` (+`karaoke`, `paper-tag`, `math-plate`).
3. **Lộ trình triển khai từng giai đoạn (mỗi giai đoạn dừng chờ duyệt & `npm test` xanh):**
   - **GĐ 2:** Nền tảng `src/styles/` + Schema v3.2 + gói `classic` + `SCRIPT_JSON_GUIDE.md` v3.2 + Golden Frames + test quét tất định.
   - **GĐ 3:** UI chọn Phong cách & Chủ đề (`ProjectTab` có preview render thật, `ScriptTab` chỉnh theo cảnh, `PreviewTab` so sánh nhanh look).
   - **GĐ 4:** 3 look Tầng 1–2 đầu tiên (`paper-cut`, `diagram-math`, `crosshatch` hoặc `riso`), đo hiệu năng & xem mẫu sau từng look.
   - **GĐ 5:** Kết hợp đa look theo cảnh, ràng buộc nhất quán, 3 chuyển cảnh liên-look, 3 Combo mẫu.
   - **GĐ 6:** Bộ âm thanh PCM dùng chung `src/shared/audio/`, auto-ducking, SFX & hợp nhất `audioMixer.ts` / `ffmpegService.ts`.
   - **GĐ 7:** Caption karaoke từng từ tiếng Việt + vùng an toàn + giữ nguyên SRT.
   - **GĐ 8:** 9 Topic Pack + 5 Story Formula + `claims[]` + kịch bản mẫu tiếng Việt ≥ 60s.
   - **GĐ 9:** `painted-depth` 2.5D (có spike hiệu năng trước) + 7 bối cảnh Việt Nam + 6 hiệu ứng thời tiết `fx`.
   - **GĐ 10:** QA mở rộng hiển thị tại `ExportTab` + hoàn thiện `THIRD_PARTY_NOTICES.md`, `docs/WRITING_STYLE_PACKS.md`, `PROJECT_ARCHITECTURE.md`, `README.md`.

---

## 7. Tiến hóa lên Kiến trúc Production Packs Độc lập (v5.0)

Từ bản nâng cấp **v5.0**, tầng Style Pack cũ (`src/styles/combos.ts` — đã gắn `@deprecated` mềm để giữ tương thích ngược) được đóng gói lên mức **Production Pack cô lập hoàn toàn** tại `src/packs/`:

1. **Một `ProductionPack` điều khiển xuyên suốt toàn bộ đường ống dữ liệu (data-driven):**
   - `resolver.ts` lấy `script.packId` làm baseline ưu tiên cao nhất trước mọi override theo từng cảnh.
   - `frameRenderer.ts`, `composer.ts`, `CartoonVideoComposition.tsx`, `exporter.ts` và `remotionRenderService.ts` tự định tuyến theo `pack.engine.stageMode` (`three-25d` | `pixi-2d` | `remotion-diagram`), áp đồng nhất `lookId`, `lightingPreset`, `dynamicPropLight`, `stickerOutlinePx`, `snappyTransitions` và `screenHeightRatio` giữa Preview và Export.
   - `RemotionCaptionOverlay.tsx`, `captions.ts` và `safeZones.ts` đọc trực tiếp `maxWordsPerBeat`, `uppercase`, `safeZoneBottomPct` (`22%–26%`) và `presetId` từ `pack.captions`.
   - `LogicLinter.ts` và `sceneValidator.ts` áp `pack.scriptRules`, kiểm tra tư thế/biểu cảm/bối cảnh/đạo cụ cho phép, tỷ lệ chiều cao nhân vật và chống đạo cụ tiền cảnh che khuất khuôn mặt.
   - `ttsClient.ts`, `shared/audio/mixer.ts`, `sfxSynth.ts` và `ffmpegService.ts` áp `defaultVoiceId`, cắt khoảng lặng thừa `trimSilenceMs`, bộ hiệu ứng `sfxPackId`, `bgmMood` và chuẩn hóa `-14 LUFS`.
2. **Mô hình Phiên Fresh-Start + Kho Tài Nguyên Dùng Lại (Reusable Asset Vault):**
   - Mỗi lần mở ứng dụng khởi đầu sạch sẽ từ **Pack Launcher** (`public/packs/<packId>.svg`), không tự tải lại dự án dở dang hay dự án mẫu.
   - Các nhân vật, bối cảnh tùy biến, đạo cụ tùy biến, giọng đọc cục bộ và nhạc nền được lưu bền vững trong Kho dùng chung để tái sử dụng qua mọi video sau này.
3. **Quy ước xuất 2 tệp vào `product/`:**
   - Mọi lượt xuất hoàn chỉnh qua FFmpeg hoặc Remotion đều tự động ghi đồng thời `<slug>.mp4` và `<slug>.vscript.md` vào `product/<YYYYMMDD-HHmmss>_<slug>/` thông qua `src/server/productOutputService.ts`.
4. **Mở rộng chỉ trong 1 thư mục:** Xem hướng dẫn chi tiết từng bước tại `docs/WRITING_STYLE_PACKS.md` (Mục 4).

