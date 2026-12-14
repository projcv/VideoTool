# Hướng dẫn Viết & Đăng ký Style Pack (Cartoon Studio v3.2)

Tài liệu này hướng dẫn lập trình viên mở rộng hệ thống **Style Pack** trong `src/styles/` mà vẫn giữ trọn 4 cam kết kiến trúc:
1. **Bất biến gói `classic`** (Golden Frames không đổi).
2. **Tất định 100%** (cấm `Math.random`, `Date.now`, `performance.now` trong `src/render/`, `src/scene/`, `src/character/`, `src/styles/`, `src/shared/audio/`).
3. **Ngân sách VRAM 4GB** (tối đa 1 pass filter toàn khung, tái sử dụng `Filter` qua `StyleResourceCache`, không cấp phát `RenderTexture` phụ mỗi frame).
4. **Hợp đồng dữ liệu bằng Zod** (`StylePackManifestSchema`).

---

## 1. Cấu trúc thư mục `src/styles/`

```text
src/styles/
├── types.ts                # Interface LookAdapter, FrameStyleContext, ExplainerStyleTheme, ResolvedShotStyle
├── cache.ts                # StyleResourceCache (tái sử dụng PixiJS Filter, tự dispose khi đóng renderer)
├── registry.ts             # StylePackRegistry (đăng ký Look, Camera, Caption, Music, Topic, Formula, Weather)
├── resolver.ts             # resolveProjectStyles(), buildStyleQaChecks(), buildExtendedQaChecks()
├── combos.ts               # Các tổ hợp cài sẵn 1-chạm (STYLE_COMBO_PRESETS)
├── cameras.ts              # 4 gói Camera tất định (static-clean, dynamic-basic, documentary-drift, punchy-shorts)
├── transitions.ts          # 3 chuyển cảnh liên-look (paper-wipe, color-flash, whip-pan) + wipe/fade/slide/cut
├── captions.ts             # Bộ vẽ phụ đề Karaoke từng từ tiếng Việt
├── fx/weather.ts           # 6 hiệu ứng thời tiết (rain, snow, leaves, sunbeams, fireworks, night-vignette)
├── topics/sampleScripts.ts # 3 kịch bản mẫu v3.2 >= 60 giây
└── looks/
    ├── classic.ts          # Tầng 0 (Bất biến, không filter)
    ├── paperCut.ts         # Tầng 1 (Giấy cắt thủ công + giấy sần + viền ấm)
    ├── diagramMath.ts      # Tầng 1 (Bảng sơ đồ đen + lưới tọa độ cyan/vàng)
    ├── riso.ts             # Tầng 1 (In Risograph 2 màu + hạt tram + lệch bản in)
    ├── crosshatch.ts       # Tầng 2 (Nét gạch mực bút máy + giấy vẽ)
    └── paintedDepth.ts     # Tầng 3 (Hội họa 2.5D parallax đa lớp + ánh sáng ấm/lạnh)
```

---

## 2. Cách thêm một Look mới (4 bước)

### Bước 1: Tạo tệp `src/styles/looks/<tenLook>.ts`

Khai báo `StylePackManifest` (được kiểm duyệt qua `StylePackManifestSchema.parse`) và xuất một `LookAdapter`:

```ts
import { Container, Filter, GlProgram } from 'pixi.js';
import { StylePackManifestSchema } from '../../shared/schemas';
import type { FrameStyleContext, LookAdapter } from '../types';

export const MY_LOOK_MANIFEST = StylePackManifestSchema.parse({
  id: 'my-custom-look',
  kind: 'look',
  name: 'Phong cách Tùy biến',
  description: 'Mô tả ngắn bằng tiếng Việt.',
  slot: 'exclusive',
  sceneTypes: ['story', 'explainer'],
  conflictsWith: [],
  requires: [],
  limitations: ['Ghi rõ giới hạn nếu có (hiển thị ngay trong Studio).'],
  preview: { accentHex: '#38BDF8', badge: 'Tầng 2' },
  license: { spdx: 'MIT', attribution: 'Cartoon Studio internal' },
});

export const MY_LOOK_ADAPTER: LookAdapter = {
  manifest: MY_LOOK_MANIFEST,
  tier: 2,
  defaultCaptionStyle: 'bold-outline',
  defaultInterLookTransition: 'color-flash',
  explainerTheme: {
    // Tùy biến bảng biểu Explainer khi dùng Look này
    cardFill: 0x0f172a,
    cardAlpha: 0.94,
    cardBorder: 0x38bdf8,
    cardBorderAlpha: 0.9,
    cardRadius: 18,
    shadowColor: 0x020617,
    shadowAlpha: 0.4,
    titleColor: 0xf8fafc,
    labelColor: 0xe2e8f0,
    trackFill: 0x1e293b,
    seriesColors: [0x38bdf8, 0x22c55e, 0xf59e0b, 0xf472b6, 0xa855f7],
    fontUi: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
    fontMono: 'JetBrains Mono, monospace',
  },
  applyWorldPostProcess(world: Container, ctx: FrameStyleContext): void {
    // LUÔN tái sử dụng Filter qua ctx.cache để không rò rỉ VRAM!
    const filter = ctx.cache.getOrCreate('look:my-custom-look:main', () =>
      new Filter({
        glProgram: new GlProgram({ vertex: VERTEX_SRC, fragment: FRAGMENT_SRC }),
        resources: {
          myUniforms: {
            uSeed: { value: 0, type: 'f32' },
          },
        },
      }),
    );
    const u = filter.resources.myUniforms as { uniforms: { uSeed: number } };
    u.uniforms.uSeed = ctx.seed % 997;
    world.filters = [filter];
  },
};
```

> **Quy tắc bắt buộc khi viết GLSL cho PixiJS v8**:
> - Luôn tính tất cả nhiễu/hạt từ `vTextureCoord`, `uSeed` hoặc `uTimeMs` (lấy từ `ctx.timeMs` / `ctx.shotLocalTimeMs` — tuyệt đối không dùng thời gian hệ thống).
> - Không tạo `new Filter(...)` trực tiếp trong hàm render mà không bọc `ctx.cache.getOrCreate(...)`.
> - Đảm bảo tốc độ preview tại `540×960` đạt **≥ 24 fps** và tỉ lệ so với `classic` nằm trong ngân sách (`Tầng 1–2 ≤ 1.5x`, `Tầng 3 ≤ 2.5x`).

### Bước 2: Đăng ký trong `src/styles/registry.ts`

1. Import `MY_LOOK_ADAPTER` vào `src/styles/registry.ts`.
2. Gọi `this.registerLook(MY_LOOK_ADAPTER)` trong `constructor()` của `StylePackRegistry`.
3. Export từ `src/styles/index.ts`.

### Bước 3: Đồng bộ tài liệu `SCRIPT_JSON_GUIDE.md`

Vì `buildScriptGuideMarkdown()` tự đọc danh sách Look từ `defaultStyleRegistry.listLooks()`, hãy chạy lệnh đồng bộ:

```bash
npx tsx -e "import fs from 'node:fs'; import { buildScriptGuideMarkdown } from './src/shared/scriptSpec'; fs.writeFileSync('SCRIPT_JSON_GUIDE.md', buildScriptGuideMarkdown(), 'utf8');"
```

### Bước 4: Thêm kiểm thử tự động

Thêm test trong `src/styles/__tests__/styles.test.ts` và chạy:

```bash
npm test && npm run lint && npm run build
```

---

## 3. Cách thêm Topic Pack, Story Formula, Camera, Caption hoặc Weather

- **Topic / Story Formula / Camera / Caption / Music / FX**: đăng ký `StylePackManifest` mới trong `src/styles/registry.ts` (khai báo rõ `conflictsWith`, `requires`, `limitations` để UI Studio cảnh báo tức thì).
- **Weather FX mới**: thêm mã mới vào `WeatherFxSchema` (`src/shared/schemas.ts`), bổ sung nhánh vẽ dùng `createPrng` trong `src/styles/fx/weather.ts`, rồi đồng bộ `SCRIPT_JSON_GUIDE.md`.
- **SFX mới**: thêm mã vào `BUILT_IN_SFX_CUES` (`src/shared/audio/sfxSynth.ts`), `SFX_CUE_LABELS` (`src/shared/assets.ts`) và bộ tổng hợp 48kHz trong `synthesizeSfxCue()` (hợp đồng cảnh dùng `ShotSfxCueSchema` trong `src/shared/schemas.ts`, tự động hoạt động giống hệt nhau trên cả trình duyệt Preview và FFmpeg Server).
