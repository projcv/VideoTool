import { z } from 'zod';
import { generateCharacter } from '../character/poses';
import {
  ACCESSORY_LABELS,
  AGE_GROUP_LABELS,
  BACKGROUND_MANIFEST,
  BOTTOM_STYLE_LABELS,
  CAMERA_LABELS,
  CHARACTER_MOTION_LABELS,
  CUSTOM_BG_STYLE_LABELS,
  CUSTOM_OBJECT_KIND_LABELS,
  CUSTOM_PART_MOTION_LABELS,
  EMOTION_LABELS,
  EXPLAINER_TYPE_LABELS,
  FACIAL_HAIR_LABELS,
  FOOTWEAR_STYLE_LABELS,
  GENDER_LABELS,
  HAIR_STYLE_LABELS,
  POSE_LABELS,
  PROP_MANIFEST,
  PROP_MOTION_LABELS,
  TOP_STYLE_LABELS,
  TRANSITION_LABELS,
} from './assets';
import { hashStringToSeed } from './prng';
import {
  AccessorySchema,
  AgeGroupSchema,
  BottomStyleSchema,
  CharacterSchema,
  CustomBackgroundSchema,
  CustomObjectSchema,
  CustomObjectShapeSchema,
  FacialHairSchema,
  FootwearStyleSchema,
  GenderSchema,
  HairStyleSchema,
  HEX_COLOR_REGEX,
  KebabIdSchema,
  ScriptSchema,
  TopStyleSchema,
  type AgeGroup,
  type Character,
  type Gender,
  type Project,
  type Script,
} from './schemas';

export const SCRIPT_GUIDE_VERSION = '3.1';

/**
 * Schema rút gọn/tùy biến linh hoạt cho mỗi nhân vật khai báo trực tiếp trong file JSON kịch bản.
 * Hỗ trợ cả định dạng đầy đủ (parts/palette/proportions) lẫn định dạng gọn (ageGroup, facialHair, topStyle, bottomStyle, footwearStyle, hairStyle, shirt, gender...).
 */
const FlexibleCharacterInputSchema = z.object({
  id: KebabIdSchema,
  name: z.string().min(1).max(60),
  gender: GenderSchema.optional(),
  ageGroup: AgeGroupSchema.optional(),
  seed: z.number().int().min(1).optional(),
  voiceId: z.string().min(1).max(80).optional(),
  hairStyle: HairStyleSchema.optional(),
  facialHair: FacialHairSchema.optional(),
  accessory: AccessorySchema.optional(),
  topStyle: TopStyleSchema.optional(),
  bottomStyle: BottomStyleSchema.optional(),
  footwearStyle: FootwearStyleSchema.optional(),
  skin: z.string().regex(HEX_COLOR_REGEX).optional(),
  hair: z.string().regex(HEX_COLOR_REGEX).optional(),
  shirt: z.string().regex(HEX_COLOR_REGEX).optional(),
  pants: z.string().regex(HEX_COLOR_REGEX).optional(),
  shoes: z.string().regex(HEX_COLOR_REGEX).optional(),
  accent: z.string().regex(HEX_COLOR_REGEX).optional(),
  parts: z
    .object({
      hairStyle: HairStyleSchema.optional(),
      facialHair: FacialHairSchema.optional(),
      accessory: AccessorySchema.optional(),
      topStyle: TopStyleSchema.optional(),
      bottomStyle: BottomStyleSchema.optional(),
      footwearStyle: FootwearStyleSchema.optional(),
    })
    .optional(),
  palette: z
    .object({
      skin: z.string().regex(HEX_COLOR_REGEX).optional(),
      hair: z.string().regex(HEX_COLOR_REGEX).optional(),
      shirt: z.string().regex(HEX_COLOR_REGEX).optional(),
      pants: z.string().regex(HEX_COLOR_REGEX).optional(),
      shoes: z.string().regex(HEX_COLOR_REGEX).optional(),
      accent: z.string().regex(HEX_COLOR_REGEX).optional(),
    })
    .optional(),
  proportions: z
    .object({
      heightScale: z.number().min(0.8).max(1.2).optional(),
      headScale: z.number().min(0.85).max(1.25).optional(),
      shoulderScale: z.number().min(0.85).max(1.2).optional(),
    })
    .optional(),
});

function inferGenderFromIdentifier(idOrName: string): Gender {
  const norm = idOrName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/(^|[^a-z])(nu|chi|co|ba|me|vo|em-gai|lan|mai|linh|ngoc|huong|ly|thao|trinh|trang|anh-thu|female|woman)([^a-z]|$)/.test(norm)) {
    return 'female';
  }
  return 'male';
}

function inferAgeGroupFromIdentifier(idOrName: string): AgeGroup | undefined {
  const norm = idOrName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/(^|[^a-z])(ong|ba-noi|ba-ngoai|cu|lao|senior|grandpa|grandma)([^a-z]|$)/.test(norm)) {
    return 'senior';
  }
  if (/(^|[^a-z])(chu|bac|di|cau|mo|trung-nien)([^a-z]|$)/.test(norm)) {
    return 'middle-aged';
  }
  if (/(^|[^a-z])(be|chau|nhoc|ti|teo|hoc-sinh|kid|child)([^a-z]|$)/.test(norm)) {
    return 'kid';
  }
  return undefined;
}

function slugToDisplayName(id: string): string {
  return id
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function materializeCharacter(input: z.infer<typeof FlexibleCharacterInputSchema>): Character {
  const seed = input.seed ?? Math.max(1, hashStringToSeed(input.id) % 90000 + 100);
  const gender = input.gender ?? inferGenderFromIdentifier(`${input.id} ${input.name}`);
  const ageGroup = input.ageGroup ?? inferAgeGroupFromIdentifier(`${input.id} ${input.name}`);
  return generateCharacter(
    {
      id: input.id,
      name: input.name,
      gender,
      ageGroup,
      voiceId: input.voiceId ?? 'auto',
      hairStyle: input.parts?.hairStyle ?? input.hairStyle,
      facialHair: input.parts?.facialHair ?? input.facialHair,
      accessory: input.parts?.accessory ?? input.accessory,
      topStyle: input.parts?.topStyle ?? input.topStyle,
      bottomStyle: input.parts?.bottomStyle ?? input.bottomStyle,
      footwearStyle: input.parts?.footwearStyle ?? input.footwearStyle,
      palette: {
        skin: input.palette?.skin ?? input.skin,
        hair: input.palette?.hair ?? input.hair,
        shirt: input.palette?.shirt ?? input.shirt,
        pants: input.palette?.pants ?? input.pants,
        shoes: input.palette?.shoes ?? input.shoes,
        accent: input.palette?.accent ?? input.accent,
      },
      proportions: input.proportions,
    },
    seed,
  );
}

export interface ScriptSpecOptions {
  shotCount: number;
  extraNotes?: string;
}

function formatEnumTable(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => `| \`${k}\` | ${v} |`)
    .join('\n');
}

function formatEnumInline(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => `"${k}" (${v})`)
    .join(', ');
}

function buildFullExampleBundle(topic: string, shotCount: number, seed: number) {
  const targetSeconds = Math.max(62, Math.min(240, shotCount * 6));
  return {
    meta: {
      topic,
      language: 'vi',
      targetDurationMs: targetSeconds * 1000,
      seed,
    },
    characters: [
      {
        id: 'chu-bay',
        name: 'Chú Bảy',
        gender: 'male',
        ageGroup: 'middle-aged',
        voiceId: 'auto',
        hairStyle: 'short-neat',
        facialHair: 'mustache',
        accessory: 'none',
        topStyle: 'tank-top',
        bottomStyle: 'shorts',
        footwearStyle: 'dep-to-ong',
        shirt: '#F8FAFC',
        pants: '#334155',
        shoes: '#FEF08A',
      },
      {
        id: 'chi-linh',
        name: 'Chị Linh',
        gender: 'female',
        ageGroup: 'young',
        voiceId: 'auto',
        hairStyle: 'ponytail',
        facialHair: 'none',
        accessory: 'non-la',
        topStyle: 'ao-dai',
        bottomStyle: 'long-pants',
        footwearStyle: 'sandals',
        shirt: '#E11D48',
        pants: '#F8FAFC',
        shoes: '#78350F',
      },
    ],
    backgrounds: [
      {
        id: 'vu-tru-he-mat-troi',
        label: 'Không gian Hệ Mặt Trời',
        style: 'space',
        skyTop: '#020617',
        skyBottom: '#0F172A',
        wall: '#1E1B4B',
        floor: '#020617',
        accent: '#38BDF8',
        timeOfDay: 'night',
        subtitle: 'TRÁI ĐẤT & QUỸ ĐẠO VŨ TRỤ',
      },
    ],
    objects: [
      {
        id: 've-tinh-ai',
        label: 'Vệ tinh',
        kind: 'composite',
        primaryColor: '#38BDF8',
        parts: [
          { shape: 'roundRect', x: 0, y: 0, width: 34, height: 24, cornerRadius: 6, fill: '#E2E8F0', stroke: '#1E293B', strokeWidth: 3 },
          { shape: 'rect', x: -34, y: 0, width: 28, height: 14, fill: '#2563EB', stroke: '#1E293B', strokeWidth: 2.5 },
          { shape: 'rect', x: 34, y: 0, width: 28, height: 14, fill: '#2563EB', stroke: '#1E293B', strokeWidth: 2.5 },
          { shape: 'circle', x: 0, y: -18, radius: 6, fill: '#FACC15', partMotion: 'blink', motionSpeed: 1.5 },
        ],
      },
    ],
    shots: [
      {
        id: 'SH001',
        title: 'Trái Đất tự quay & Mặt Trăng quay quỹ đạo quanh Trái Đất',
        backgroundId: 'vu-tru-he-mat-troi',
        camera: 'zoom-in',
        transition: 'fade',
        characters: [
          {
            characterId: 'chu-bay',
            slot: 'left',
            facing: 'right',
            initialPose: 'point',
            initialEmotion: 'happy',
            motion: 'run-in-left',
            durationMs: 900,
          },
        ],
        props: [
          {
            propId: 'earth',
            label: 'Trái Đất',
            layer: 'mid',
            x: 540,
            y: 860,
            scale: 1.6,
            motion: 'float',
            speed: 1.2,
            startAtMs: 0,
          },
          {
            propId: 'moon',
            label: 'Mặt Trăng',
            layer: 'foreground',
            x: 540,
            y: 860,
            scale: 0.72,
            motion: 'orbit',
            orbitCenterX: 540,
            orbitCenterY: 860,
            orbitRadiusX: 250,
            orbitRadiusY: 135,
            orbitStartDeg: 20,
            speed: 1.1,
            selfSpin: true,
            startAtMs: 0,
          },
          {
            propId: 've-tinh-ai',
            layer: 'foreground',
            x: 540,
            y: 860,
            scale: 0.85,
            motion: 'orbit',
            orbitCenterX: 540,
            orbitCenterY: 860,
            orbitRadiusX: 165,
            orbitRadiusY: 95,
            orbitStartDeg: 180,
            speed: 1.9,
            startAtMs: 0,
          },
        ],
        lines: [
          {
            speaker: 'chu-bay',
            text: 'Chú Bảy mặc áo ba lỗ dép tổ ong mà vẫn dẫn mọi người đi ngắm Trái Đất và Mặt Trăng quay quỹ đạo nhé!',
            emotion: 'happy',
            pose: 'point',
          },
          {
            speaker: 'chi-linh',
            text: 'Tuyệt vời quá! Mình còn tùy biến được lứa tuổi, râu ria, áo dài, nón lá và cho động vật chạy nhảy luôn đúng không chú?',
            emotion: 'surprised',
            pose: 'talk',
          },
        ],
      },
      {
        id: 'SH002',
        title: 'Động vật chạy, chim bay & giải thích nguyên lý',
        backgroundId: 'studio-board',
        camera: 'static',
        transition: 'slide',
        characters: [],
        props: [
          {
            propId: 'cat',
            label: 'Mèo chạy',
            layer: 'foreground',
            x: 120,
            y: 1280,
            toX: 960,
            toY: 1280,
            scale: 1.0,
            motion: 'run',
            speed: 1.2,
            loop: true,
            durationMs: 2600,
            startAtMs: 0,
          },
          {
            propId: 'bird',
            layer: 'mid',
            x: 960,
            y: 1120,
            toX: 120,
            toY: 1120,
            scale: 0.9,
            motion: 'fly',
            speed: 1.1,
            loop: true,
            durationMs: 3000,
            startAtMs: 0,
          },
        ],
        explainer: {
          type: 'compare',
          title: 'Tốc độ di chuyển trung bình',
          unit: 'km/h',
          items: [
            { label: 'Mèo chạy nhanh', value: 48, color: '#F59E0B' },
            { label: 'Chim bay lượn', value: 65, color: '#38BDF8' },
          ],
        },
        lines: [
          {
            speaker: 'chi-linh',
            text: 'Nhờ hệ thống mới, mọi nhân vật người Việt, đồ vật, động vật và hành tinh đều tùy biến trọn gói từ một file JSON.',
            emotion: 'happy',
            pose: 'talk',
          },
        ],
      },
    ],
  };
}

/**
 * Sinh tài liệu Markdown chuẩn duy nhất (SCRIPT_JSON_GUIDE.md) đồng bộ 100% với Zod Schema & Asset Manifest.
 * Mọi thay đổi về schema / tài nguyên / chuyển động sẽ tự động phản ánh vào hàm này và được kiểm thử đồng bộ.
 */
export function buildScriptGuideMarkdown(): string {
  const example = buildFullExampleBundle(
    'Khám phá Trái Đất, Động vật và Đời sống Việt Nam trong 60 giây',
    10,
    2026,
  );

  const bgRows = BACKGROUND_MANIFEST.map((b) => `| \`${b.id}\` | ${b.label} |`).join('\n');
  const propRows = PROP_MANIFEST.map((p) => `| \`${p.id}\` | ${p.label} |`).join('\n');

  return `# Hướng dẫn tạo file Kịch bản JSON trọn gói — Cartoon Studio (v${SCRIPT_GUIDE_VERSION})

> **Nguồn chuẩn đồng bộ tự động:** Tệp này được sinh trực tiếp từ schema và thư viện tài nguyên hiện hành của ứng dụng. Chỉ cần nạp **1 file \`.json\` duy nhất** theo đúng cấu trúc dưới đây, hệ thống sẽ tự động tạo nhân vật (đủ **5 lứa tuổi, 6 kiểu râu ria, trang phục & dép tổ ong quen thuộc Việt Nam**), gắn giọng đọc TTS chuẩn giới tính (Nam/Nữ), dựng bối cảnh (kể cả vũ trụ đầy sao), dựng **động vật chạy / hành tinh tự quay / vật thể ghép đa hình khối**, chạy chuyển động quỹ đạo/bay/nhảy và xuất video dọc **9:16 (1080×1920, 30fps)**.

---

## 1. Cấu trúc tổng thể của file JSON

Một file kịch bản JSON trọn gói gồm **5 khối cấp cao nhất**:

| Trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| \`meta\` | Có | Thông tin chủ đề (\`topic\`), ngôn ngữ (\`"vi"\`), thời lượng mục tiêu (\`targetDurationMs\`), \`seed\`. |
| \`characters\` | Khuyến nghị | Khai báo dàn nhân vật cần dùng (tự tạo mới theo lứa tuổi, râu ria, quần áo, giày dép Việt Nam + tự gắn giọng TTS theo \`gender\`). Nếu bỏ qua, hệ thống vẫn tự sinh nhân vật mới khi gặp ID lạ trong \`shots\`. |
| \`backgrounds\` | Tùy chọn | Danh sách bối cảnh tùy biến theo màu sắc, phong cách (\`room\`, \`outdoor\`, \`studio\`, \`minimal\`, \`tech\`, \`nature\`, \`space\`) và tiêu đề bảng nền (\`subtitle\`). |
| \`objects\` | Tùy chọn | **Bộ tạo đồ vật, động vật, hành tinh, phương tiện tùy biến không giới hạn** bằng mẫu có sẵn (\`animal\`, \`planet\`, \`vehicle\`) hoặc lắp ghép tự do nhiều hình khối vector (\`parts[]\`) có chuyển động riêng cho từng bộ phận (\`partMotion\`)! |
| \`shots\` | Có | Mảng từ **1 đến 40 cảnh** (khuyến nghị **5–30 cảnh**), mã cảnh dạng \`SH001\`, \`SH002\`... |

---

## 2. Khai báo Nhân vật (\`characters[]\`) — Lứa tuổi, Râu ria, Trang phục Việt Nam & Giọng TTS

Mỗi nhân vật chỉ cần viết gọn các trường quan trọng ngay ở cấp gốc (hoặc bọc trong \`parts: { ... }\`); phần còn lại hệ thống tự sinh nhất quán theo \`seed\`:

| Trường | Bắt buộc | Giá trị hợp lệ / Ghi chú |
| :--- | :---: | :--- |
| \`id\` | Có | Chữ thường \`kebab-case\` (vd: \`chu-bay\`, \`ong-noi\`, \`be-bo\`, \`chi-linh\`). |
| \`name\` | Có | Tên hiển thị tiếng Việt (1–60 ký tự). |
| \`gender\` | Khuyến nghị | \`"male"\` (Nam) hoặc \`"female"\` (Nữ) — **dùng để tự gắn giọng VieNeu-TTS / Gemini TTS đúng giới tính**. |
| \`ageGroup\` | Tùy chọn | 1 trong **5 lứa tuổi** bên dưới (tự đổi vóc dáng, tỷ lệ đầu trẻ em, nếp nhăn trung niên/cao tuổi & màu tóc bạc). |
| \`voiceId\` | Tùy chọn | Để \`"auto"\` (mặc định) để tự động khớp giọng Nam/Nữ, hoặc điền đúng tên giọng cụ thể của VieNeu-TTS local. |
| \`hairStyle\` | Tùy chọn | 1 trong **10 kiểu tóc** bên dưới (cũng nhận trong \`parts.hairStyle\`). |
| \`facialHair\` | Tùy chọn | 1 trong **6 kiểu râu ria** bên dưới (cũng nhận trong \`parts.facialHair\`). |
| \`accessory\` | Tùy chọn | 1 trong **10 phụ kiện** bên dưới — gồm **nón lá, khăn quàng đỏ, mũ tai bèo...** (cũng nhận trong \`parts.accessory\`). |
| \`topStyle\` | Tùy chọn | 1 trong **7 kiểu áo** bên dưới — gồm **áo ba lỗ, áo cộc, áo bà ba, áo dài...** (cũng nhận trong \`parts.topStyle\`). |
| \`bottomStyle\` | Tùy chọn | 1 trong **5 kiểu quần/váy** bên dưới — gồm **quần đùi, quần sọt túi hộp, quần dài...** (cũng nhận trong \`parts.bottomStyle\`). |
| \`footwearStyle\` | Tùy chọn | 1 trong **6 kiểu giày/dép** bên dưới — gồm **dép tổ ong, dép tông, dép quai hậu...** (cũng nhận trong \`parts.footwearStyle\`). |
| \`skin\`, \`hair\`, \`shirt\`, \`pants\`, \`shoes\`, \`accent\` | Tùy chọn | Mã màu HEX 6 ký tự (vd: \`"#FEF08A"\` cho dép tổ ong vàng kem, \`"#CBD5E1"\` cho tóc & râu bạc). Cũng hỗ trợ \`palette: { ... }\` và \`proportions: { heightScale, headScale, shoulderScale }\`. |

### 2.1. 5 Lứa tuổi (\`ageGroup\`)
| Mã \`ageGroup\` | Mô tả & đặc điểm hiển thị |
| :--- | :--- |
${formatEnumTable(AGE_GROUP_LABELS)}

### 2.2. 6 Kiểu râu ria (\`facialHair\`)
| Mã \`facialHair\` | Mô tả |
| :--- | :--- |
${formatEnumTable(FACIAL_HAIR_LABELS)}

### 2.3. 10 Kiểu tóc (\`hairStyle\`)
| Mã \`hairStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(HAIR_STYLE_LABELS)}

### 2.4. 7 Kiểu áo (\`topStyle\`)
| Mã \`topStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(TOP_STYLE_LABELS)}

### 2.5. 5 Kiểu quần / váy (\`bottomStyle\`)
| Mã \`bottomStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(BOTTOM_STYLE_LABELS)}

### 2.6. 6 Kiểu giày / dép (\`footwearStyle\`)
| Mã \`footwearStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(FOOTWEAR_STYLE_LABELS)}

### 2.7. 10 Phụ kiện (\`accessory\`)
| Mã \`accessory\` | Mô tả |
| :--- | :--- |
${formatEnumTable(ACCESSORY_LABELS)}

---

## 3. Bối cảnh dựng sẵn & Bối cảnh tùy biến (\`backgrounds[]\` / \`shot.customBackground\`)

### 3.1. 9 bối cảnh có sẵn (\`backgroundId\`)
| Mã \`backgroundId\` | Mô tả |
| :--- | :--- |
${bgRows}

### 3.2. Tự tạo bối cảnh tùy biến bất kỳ (hỗ trợ nền Vũ trụ \`space\`)
Bạn có thể khai báo trong mảng \`backgrounds[]\` ở đầu file (dùng lại cho nhiều cảnh) hoặc gắn trực tiếp \`customBackground\` trong từng cảnh:

- \`id\`: Mã \`kebab-case\` tự đặt (vd: \`vu-tru-he-mat-troi\`, \`phong-kham-hien-dai\`, \`dai-duong-xanh\`).
- \`style\`: Chọn 1 trong 7 phong cách dựng hình:
| Mã \`style\` | Mô tả |
| :--- | :--- |
${formatEnumTable(CUSTOM_BG_STYLE_LABELS)}
- Màu sắc HEX tùy biến: \`skyTop\`, \`skyBottom\`, \`wall\`, \`floor\`, \`accent\`.
- \`timeOfDay\`: \`"day"\`, \`"sunset"\`, hoặc \`"night"\`.
- \`subtitle\` *(tùy chọn)*: Dòng chữ tiêu đề treo trên nền cảnh (tối đa 80 ký tự).

---

## 4. Tự tạo Đồ vật, Động vật, Hành tinh, Phương tiện tùy biến (\`objects[]\`)

Ngoài **${PROP_MANIFEST.length} vật thể dựng sẵn**, bạn có thể tự thiết kế **mọi đồ vật, con vật, hành tinh, cỗ máy mới** trong mảng \`objects[]\` ở đầu file JSON (rồi gọi lại bằng \`propId\` trong \`shots[].props[]\`), hoặc viết trực tiếp trong \`shot.props[].customObject\`:

### 4.1. Loại vật thể (\`kind\`)
| Mã \`kind\` | Mô tả |
| :--- | :--- |
${formatEnumTable(CUSTOM_OBJECT_KIND_LABELS)}

- Các trường màu nhanh cho mẫu \`animal\`, \`planet\`, \`vehicle\`: \`primaryColor\`, \`secondaryColor\`, \`accentColor\` (HEX \`#RRGGBB\`), và \`hasRings: true\` (vành đai hành tinh như Sao Thổ).
- **Lắp ghép đa hình khối tự do (\`parts[]\`, tối đa 24 bộ phận/vật thể)**:
  - \`shape\`: ${CustomObjectShapeSchema.options.map((v) => `\`"${v}"\``).join(', ')}.
  - Tọa độ tương đối tâm vật thể: \`x\`, \`y\` (\`-400..400\`), \`rotationDeg\` (\`-360..360\`).
  - Kích thước: \`width\`, \`height\`, \`radius\`, \`radiusX\`, \`radiusY\`, \`cornerRadius\`, \`points\` (mảng \`[x1,y1,x2,y2,...]\` cho \`polygon\`/\`line\`), \`starPoints\`, \`innerRadius\`, \`text\`, \`fontSize\`.
  - Màu & viền: \`fill\`, \`alpha\` (\`0..1\`), \`stroke\`, \`strokeWidth\`.
  - **Chuyển động riêng cho từng bộ phận (\`partMotion\` + \`motionSpeed\`)**:
| Mã \`partMotion\` | Hiệu ứng tự động trên bộ phận đó |
| :--- | :--- |
${formatEnumTable(CUSTOM_PART_MOTION_LABELS)}

---

## 5. Tùy biến Cảnh (\`shots[]\`) & Hệ chuyển động nâng cao

### 5.1. Nhân vật trong cảnh (\`shots[].characters[]\`, 0–3 nhân vật)
Để \`"characters": []\` nếu muốn làm cảnh vũ trụ, động vật, hoặc sơ đồ nguyên lý thuần thuyết minh.

- \`characterId\`, \`slot\` (\`"left"\` | \`"center"\` | \`"right"\`), \`facing\` (\`"left"\` | \`"right"\`), \`initialPose\`, \`initialEmotion\`.
- Tùy biến vị trí, kích thước & tốc độ: \`x\` (\`60..1020\`), \`y\` (\`700..1760\`), \`scale\` (\`0.55..1.6\`), \`speed\` (\`0.2..4\`).
- **Chuyển động nhân vật (\`motion\`)**:
| Mã \`motion\` | Hiệu ứng |
| :--- | :--- |
${formatEnumTable(CHARACTER_MOTION_LABELS)}
- Khi dùng \`"move-to"\` hoặc \`"run-to"\`: truyền thêm \`toSlot\` hoặc \`toX\`, \`toY\`, kèm \`startAtMs\`, \`durationMs\`. Nhân vật tự chạy/bước chân và quay mặt theo hướng di chuyển.

### 5.2. Tư thế (\`pose\`), Cảm xúc (\`emotion\`), Máy quay (\`camera\`), Chuyển cảnh (\`transition\`)
- **\`pose\`**: ${formatEnumInline(POSE_LABELS)}
- **\`emotion\`**: ${formatEnumInline(EMOTION_LABELS)}
- **\`camera\`**: ${formatEnumInline(CAMERA_LABELS)}
- **\`transition\`**: ${formatEnumInline(TRANSITION_LABELS)}

### 5.3. Đạo cụ, Động vật, Hành tinh & Chuyển động nâng cao (\`shots[].props[]\`, tối đa 16 vật thể/cảnh)
Mỗi phần tử trong \`props[]\` hỗ trợ đầy đủ:
- \`propId\`: 1 trong **${PROP_MANIFEST.length} mã có sẵn** bên dưới, HOẶC mã tự tạo trong \`objects[]\`, HOẶC bất kỳ mã kebab-case nào.
- \`layer\`: \`"mid"\` (sau nhân vật) hoặc \`"foreground"\` (trước nhân vật).
- \`x\` (\`-200..1280\`), \`y\` (\`-200..2120\`), \`scale\` (\`0.25..3.5\`), \`facing\` (\`"left"\` | \`"right"\`), \`rotationDeg\` (\`-360..360\`).
- \`label\` *(tùy chọn)*: Nhãn chú thích tiếng Việt gắn gọn dưới vật thể.
- \`color\` *(tùy chọn)*: Ghi đè màu chính (\`#RRGGBB\`, vd đổi màu mèo, ô tô, hành tinh!).
- **Tùy chỉnh chuyển động nâng cao**:
  - \`motion\`: chọn 1 trong **13 chế độ chuyển động**:
| Mã \`motion\` | Hiệu ứng chuyển động |
| :--- | :--- |
${formatEnumTable(PROP_MOTION_LABELS)}
  - \`speed\` (\`0.1..6\`, mặc định \`1\`): chỉnh tốc độ quay, chạy, bay, nhún.
  - \`selfSpin\` (\`true/false\`): vừa bay/quay quỹ đạo vừa **tự xoay quanh trục**!
  - \`loop\` (\`true/false\`): lặp lại liên tục hành trình \`run\`, \`fly\`, \`move-to\`, \`arc-jump\` suốt cảnh.
  - Khi dùng \`"orbit"\` (quay quỹ đạo): truyền \`orbitCenterX\`, \`orbitCenterY\`, \`orbitRadiusX\`, \`orbitRadiusY\`, \`orbitStartDeg\`.
  - Khi dùng \`"run"\`, \`"fly"\`, \`"move-to"\`, \`"arc-jump"\`: truyền \`toX\`, \`toY\`, \`startAtMs\`, \`durationMs\`, và \`arcHeight\` (độ cao vòng cung nhảy).

### 5.4. Danh sách ${PROP_MANIFEST.length} Vật thể, Động vật, Hành tinh & Phương tiện dựng sẵn (\`propId\`)
| Mã \`propId\` | Mô tả |
| :--- | :--- |
${propRows}

### 5.5. Khối đồ họa giải thích nguyên lý (\`shots[].explainer\`, tùy chọn)
- \`type\`: ${formatEnumInline(EXPLAINER_TYPE_LABELS)}
- \`title\`: Tiêu đề khối biểu đồ (tối đa 100 ký tự), \`unit\`: Đơn vị (vd \`"%"\`, \`"km/h"\`, \`"tr"\`).
- \`items\`: Mảng **1–5 mục**, mỗi mục \`{ "label": "...", "value": <số>, "color": "#38BDF8" }\`.

### 5.6. Lời thoại (\`shots[].lines[]\`, bắt buộc 1–10 câu/cảnh)
- \`speaker\`: Mã \`id\` nhân vật nói (hệ thống tự dùng giọng Nam/Nữ tương ứng của nhân vật đó).
- \`text\`: Nội dung tiếng Việt tự nhiên (1–400 ký tự).
- \`emotion\`, \`pose\` *(tùy chọn)*.

---

## 6. Quy tắc vàng để nạp file JSON không bao giờ lỗi

1. Xuất **duy nhất 1 đối tượng JSON hợp lệ** (UTF-8). Hệ thống tự gỡ cặp dấu \`\`\`json ... \`\`\` nếu bạn dán trực tiếp từ AI.
2. Mọi \`id\` nhân vật, bối cảnh, vật thể (\`objects[].id\`, \`propId\`) phải viết **chữ thường không dấu dạng \`kebab-case\`**.
3. Mã cảnh \`shots[].id\` đúng dạng \`SH001\`, \`SH002\`... không trùng lặp.
4. Luôn ghi rõ \`gender: "male"\` hoặc \`"female"\` cho từng nhân vật để TTS tự gán giọng chuẩn giới tính.

---

## 7. Mẫu file JSON trọn gói hợp lệ 100% (Nhân vật người Việt + Trái Đất + Quỹ đạo + Vệ tinh + Động vật chạy/bay)

\`\`\`json
${JSON.stringify(example, null, 2)}
\`\`\`
`;
}

/**
 * Tạo nội dung tệp yêu cầu dự án (.txt) theo cấu hình hiện tại (chủ đề, số cảnh 5–30, ghi chú thêm)
 * để người dùng gửi sang công cụ AI bên ngoài hoặc tự soạn file JSON trọn gói.
 */
export function buildScriptPromptSpec(project: Project, options: ScriptSpecOptions): string {
  const shotCount = Math.max(4, Math.min(30, Math.round(options.shotCount) || 10));
  const targetSeconds = Math.max(62, Math.min(240, shotCount * 6));
  const targetDurationMs = targetSeconds * 1000;

  const existingCharacters = project.characters
    .map(
      (c) =>
        `  - id: "${c.id}" | Tên: ${c.name} | Giới tính: ${GENDER_LABELS[c.gender] ?? c.gender} ("${c.gender}") | Lứa tuổi: ${AGE_GROUP_LABELS[c.ageGroup]} ("${c.ageGroup}") | Tóc: ${c.parts.hairStyle} | Râu: ${c.parts.facialHair} | Áo: ${c.parts.topStyle} | Quần: ${c.parts.bottomStyle} | Giày/dép: ${c.parts.footwearStyle} | Phụ kiện: ${c.parts.accessory}`,
    )
    .join('\n');

  const sampleBundle = buildFullExampleBundle(
    project.script.meta.topic || 'Chủ đề video hoạt hình tiếng Việt',
    shotCount,
    project.script.meta.seed || 2026,
  );

  const extraSection = options.extraNotes?.trim()
    ? `\n[YÊU CẦU BỔ SUNG TỪ NGƯỜI DÙNG]\n${options.extraNotes.trim()}\n`
    : '';

  return `====================================================================
YÊU CẦU TẠO FILE KỊCH BẢN JSON TRỌN GÓI (script.json) — CARTOON STUDIO v${SCRIPT_GUIDE_VERSION}
====================================================================

[1. THÔNG TIN DỰ ÁN CẦN TẠO]
- Chủ đề video: ${project.script.meta.topic}
- Ngôn ngữ: Tiếng Việt ("vi")
- Khổ khung hình: ${project.settings.width}x${project.settings.height} (dọc 9:16), ${project.settings.fps} fps
- Số cảnh mục tiêu: ${shotCount} cảnh (SH001 đến SH${String(shotCount).padStart(3, '0')})
- Thời lượng mục tiêu: khoảng ${targetSeconds} giây (${targetDurationMs} ms, nên đạt >= 60 giây)
- Seed tất định: ${project.script.meta.seed}
${extraSection}
[2. NHÂN VẬT — TỰ DO TẠO MỚI (5 LỨA TUỔI, RÂU RIA, TRANG PHỤC & DÉP TỔ ONG VIỆT NAM, GIỌNG CHUẨN GIỚI TÍNH)]
- Bạn có thể tạo dàn nhân vật hoàn toàn mới trong mảng "characters" (hoặc dùng lại nhân vật gợi ý bên dưới).
- BẮT BUỘC ghi "gender": "male" hoặc "female" và "voiceId": "auto" để hệ thống tự gán giọng TTS chuẩn giới tính.
- Nhân vật gợi ý hiện có:
${existingCharacters}
- ageGroup hợp lệ: ${formatEnumInline(AGE_GROUP_LABELS)}
- hairStyle hợp lệ: ${formatEnumInline(HAIR_STYLE_LABELS)}
- facialHair hợp lệ: ${formatEnumInline(FACIAL_HAIR_LABELS)}
- topStyle hợp lệ: ${formatEnumInline(TOP_STYLE_LABELS)}
- bottomStyle hợp lệ: ${formatEnumInline(BOTTOM_STYLE_LABELS)}
- footwearStyle hợp lệ: ${formatEnumInline(FOOTWEAR_STYLE_LABELS)}
- accessory hợp lệ: ${formatEnumInline(ACCESSORY_LABELS)}

[3. BỐI CẢNH — DÙNG SẴN HOẶC TỰ TẠO TRONG MẢNG "backgrounds" (HỖ TRỢ NỀN VŨ TRỤ "space")]
- 9 mã bối cảnh sẵn: ${BACKGROUND_MANIFEST.map((b) => `"${b.id}"`).join(', ')}
- Hoặc khai báo bối cảnh mới trong "backgrounds": [{ id, label, style, skyTop, skyBottom, wall, floor, accent, timeOfDay, subtitle }]
- style hợp lệ: ${formatEnumInline(CUSTOM_BG_STYLE_LABELS)}
- timeOfDay hợp lệ: "day", "sunset", "night"

[4. VẬT THỂ, ĐỘNG VẬT, HÀNH TINH & TỰ GHÉP ĐA HÌNH KHỐI ("objects" + ${PROP_MANIFEST.length} MÃ SẴN)]
- ${PROP_MANIFEST.length} mã propId dựng sẵn (gồm hành tinh earth/sun/moon/saturn/rocket, động vật cat/dog/bird/fish/rabbit/butterfly, xe car/airplane/bicycle, khoa học robot/magnet/dna/atom/gear...):
  ${PROP_MANIFEST.map((p) => `"${p.id}"`).join(', ')}
- Hoặc TỰ TẠO vật thể bất kỳ trong mảng "objects": [{ id, label, kind, primaryColor, secondaryColor, accentColor, hasRings, parts: [{ shape, x, y, width, height, radius, points, fill, stroke, strokeWidth, rotationDeg, partMotion, motionSpeed }] }]
- kind hợp lệ: ${formatEnumInline(CUSTOM_OBJECT_KIND_LABELS)}
- shape hợp lệ: ${CustomObjectShapeSchema.options.map((v) => `"${v}"`).join(', ')}
- partMotion hợp lệ: ${formatEnumInline(CUSTOM_PART_MOTION_LABELS)}

[5. CHUYỂN ĐỘNG NÂNG CAO & ĐỒ HỌA]
- Chuyển động vật thể/động vật/hành tinh (props[].motion): ${formatEnumInline(PROP_MOTION_LABELS)}
  (Tham số nâng cao: speed, selfSpin, loop, facing, rotationDeg, toX, toY, orbitCenterX, orbitCenterY, orbitRadiusX, orbitRadiusY, orbitStartDeg, arcHeight, startAtMs, durationMs)
- Chuyển động nhân vật (characters[].motion): ${formatEnumInline(CHARACTER_MOTION_LABELS)}
  (Tham số: x, y, scale, speed, toSlot, toX, toY, startAtMs, durationMs)
- Tư thế (pose): ${formatEnumInline(POSE_LABELS)}
- Cảm xúc (emotion): ${formatEnumInline(EMOTION_LABELS)}
- Máy quay (camera): ${formatEnumInline(CAMERA_LABELS)}
- Chuyển cảnh (transition): ${formatEnumInline(TRANSITION_LABELS)}
- Khối đồ họa giải thích (explainer.type): ${formatEnumInline(EXPLAINER_TYPE_LABELS)}

[6. QUY TẮC BẮT BUỘC]
1. Chỉ trả về DUY NHẤT 1 đối tượng JSON hợp lệ (UTF-8), không viết chữ giải thích thừa.
2. Mảng "shots" có đúng ${shotCount} cảnh, mã cảnh tăng dần "SH001" .. "SH${String(shotCount).padStart(3, '0')}".
3. Mọi mã id (nhân vật, bối cảnh, vật thể) là chữ thường không dấu kebab-case.
4. Mỗi cảnh có 1–10 câu thoại tiếng Việt tự nhiên (<= 400 ký tự/câu). Cảnh vũ trụ / động vật / nguyên lý có thể để "characters": [].

[7. MẪU JSON TRỌN GÓI HỢP LỆ]
${JSON.stringify(sampleBundle, null, 2)}
`;
}

export interface ScriptImportValidationResult {
  ok: boolean;
  script?: Script;
  characters?: Character[];
  createdCharacterIds: string[];
  customBackgroundCount: number;
  customObjectCount: number;
  errors: string[];
  warnings: string[];
}

/**
 * Tách và kiểm duyệt tệp JSON kịch bản trọn gói (hỗ trợ tự tạo nhân vật có giới tính,
 * bối cảnh tùy biến, đạo cụ tùy biến, chuyển động nhân vật và tự gỡ markdown fence ```json).
 */
export function parseAndValidateScriptJson(rawText: string, project: Project): ScriptImportValidationResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      createdCharacterIds: [],
      customBackgroundCount: 0,
      customObjectCount: 0,
      errors: ['Nội dung tệp kịch bản đang trống.'],
      warnings: [],
    };
  }

  let cleaned = trimmed;
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch?.[1]) {
    cleaned = fenceMatch[1].trim();
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(cleaned);
  } catch (err) {
    return {
      ok: false,
      createdCharacterIds: [],
      customBackgroundCount: 0,
      customObjectCount: 0,
      errors: [`Cú pháp JSON không hợp lệ: ${(err as Error).message}`],
      warnings: [],
    };
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    return {
      ok: false,
      createdCharacterIds: [],
      customBackgroundCount: 0,
      customObjectCount: 0,
      errors: ['Tệp JSON phải là một đối tượng (object) chứa "meta" và "shots".'],
      warnings: [],
    };
  }

  const rootObj = parsedRaw as Record<string, unknown>;
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Hỗ trợ đọc cả script thuần, gói trọn bộ (meta + characters + backgrounds + objects + shots), hoặc project.json
  const scriptSourceObj: Record<string, unknown> =
    'script' in rootObj && rootObj.script && typeof rootObj.script === 'object' && !('shots' in rootObj)
      ? { ...(rootObj.script as Record<string, unknown>) }
      : { ...rootObj };

  // Chấp nhận cả tên trường "backgrounds" hoặc "customBackgrounds"
  if (Array.isArray(rootObj.backgrounds) && !Array.isArray(scriptSourceObj.customBackgrounds)) {
    scriptSourceObj.customBackgrounds = rootObj.backgrounds;
  }

  // Chấp nhận cả tên trường "objects" hoặc "customObjects"
  if (Array.isArray(rootObj.objects) && !Array.isArray(scriptSourceObj.customObjects)) {
    scriptSourceObj.customObjects = rootObj.objects;
  }

  // Kiểm duyệt customBackgrounds nếu có
  if (Array.isArray(scriptSourceObj.customBackgrounds)) {
    const bgArraySchema = z.array(CustomBackgroundSchema.extend({ id: KebabIdSchema })).max(30);
    const bgRes = bgArraySchema.safeParse(scriptSourceObj.customBackgrounds);
    if (!bgRes.success) {
      bgRes.error.issues.slice(0, 5).forEach((issue) => {
        errors.push(`backgrounds.${issue.path.join('.')}: ${issue.message}`);
      });
    }
  }

  // Kiểm duyệt customObjects nếu có
  if (Array.isArray(scriptSourceObj.customObjects)) {
    const objArraySchema = z.array(CustomObjectSchema.extend({ id: KebabIdSchema })).max(40);
    const objRes = objArraySchema.safeParse(scriptSourceObj.customObjects);
    if (!objRes.success) {
      objRes.error.issues.slice(0, 5).forEach((issue) => {
        errors.push(`objects.${issue.path.join('.')}: ${issue.message}`);
      });
    }
  }

  // 2. Kiểm duyệt ScriptSchema
  const zodResult = ScriptSchema.safeParse(scriptSourceObj);
  if (!zodResult.success) {
    zodResult.error.issues.slice(0, 8).forEach((issue) => {
      const pathStr = issue.path.length > 0 ? issue.path.join('.') : 'root';
      errors.push(`${pathStr}: ${issue.message}`);
    });
  }

  // 3. Xử lý mảng "characters" khai báo trực tiếp trong file JSON (nếu có)
  const importedCharsMap = new Map<string, Character>();
  const existingCharMap = new Map(project.characters.map((c) => [c.id, c]));
  const createdCharacterIds: string[] = [];

  if (Array.isArray(rootObj.characters) && rootObj.characters.length > 0) {
    rootObj.characters.forEach((rawChar, idx) => {
      const fullRes = CharacterSchema.safeParse(rawChar);
      if (fullRes.success) {
        importedCharsMap.set(fullRes.data.id, fullRes.data);
        if (!existingCharMap.has(fullRes.data.id)) {
          createdCharacterIds.push(fullRes.data.id);
        }
        return;
      }
      const flexRes = FlexibleCharacterInputSchema.safeParse(rawChar);
      if (flexRes.success) {
        const built = materializeCharacter(flexRes.data);
        importedCharsMap.set(built.id, built);
        if (!existingCharMap.has(built.id)) {
          createdCharacterIds.push(built.id);
        }
        return;
      }
      const firstIssue = flexRes.error.issues[0];
      errors.push(
        `characters[${idx}]${firstIssue?.path.length ? `.${firstIssue.path.join('.')}` : ''}: ${firstIssue?.message ?? 'Dữ liệu nhân vật không hợp lệ'}`,
      );
    });
  }

  if (errors.length > 0 || !zodResult.success) {
    return {
      ok: false,
      createdCharacterIds: [],
      customBackgroundCount: 0,
      customObjectCount: 0,
      errors: errors.slice(0, 10),
      warnings,
    };
  }

  const script = zodResult.data;

  // Kiểm tra trùng mã cảnh
  const seenShotIds = new Set<string>();
  script.shots.forEach((shot, sIdx) => {
    if (seenShotIds.has(shot.id)) {
      errors.push(`Cảnh #${sIdx + 1}: Mã cảnh "${shot.id}" bị trùng lặp.`);
    }
    seenShotIds.add(shot.id);
  });

  if (errors.length > 0) {
    return {
      ok: false,
      createdCharacterIds: [],
      customBackgroundCount: 0,
      customObjectCount: 0,
      errors: errors.slice(0, 10),
      warnings,
    };
  }

  // 4. Hợp nhất dàn nhân vật: ưu tiên nhân vật khai báo trong JSON + tự sinh nếu cảnh gọi ID mới
  const finalCharMap = new Map<string, Character>();
  if (importedCharsMap.size > 0) {
    importedCharsMap.forEach((char, id) => finalCharMap.set(id, char));
  } else {
    project.characters.forEach((char) => finalCharMap.set(char.id, char));
  }

  const referencedCharIds = new Set<string>();
  for (const shot of script.shots) {
    for (const placement of shot.characters) {
      referencedCharIds.add(placement.characterId);
    }
    for (const line of shot.lines) {
      referencedCharIds.add(line.speaker);
    }
  }

  const autoGeneratedFallbackIds: string[] = [];
  for (const charId of referencedCharIds) {
    if (!finalCharMap.has(charId)) {
      const existing = existingCharMap.get(charId);
      if (existing) {
        finalCharMap.set(charId, existing);
      } else {
        const autoChar = materializeCharacter({
          id: charId,
          name: slugToDisplayName(charId),
          gender: inferGenderFromIdentifier(charId),
          voiceId: 'auto',
        });
        finalCharMap.set(charId, autoChar);
        createdCharacterIds.push(charId);
        autoGeneratedFallbackIds.push(charId);
      }
    }
  }

  if (autoGeneratedFallbackIds.length > 0) {
    warnings.push(
      `Đã tự động khởi tạo ${autoGeneratedFallbackIds.length} nhân vật mới chưa khai báo trong mảng characters: ${autoGeneratedFallbackIds.join(', ')}.`,
    );
  }

  if (script.shots.length > 30) {
    warnings.push(
      `Kịch bản có ${script.shots.length} cảnh (vượt mức khuyến nghị 30 cảnh, thời gian render sẽ lâu hơn).`,
    );
  }

  const customBackgroundCount =
    (script.customBackgrounds?.length ?? 0) +
    script.shots.filter((s) => Boolean(s.customBackground)).length;

  const customObjectCount =
    (script.customObjects?.length ?? 0) +
    script.shots.reduce((sum, s) => sum + s.props.filter((p) => Boolean(p.customObject)).length, 0);

  return {
    ok: true,
    script,
    characters: Array.from(finalCharMap.values()),
    createdCharacterIds,
    customBackgroundCount,
    customObjectCount,
    errors: [],
    warnings,
  };
}
