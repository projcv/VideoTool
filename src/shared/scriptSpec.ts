import { z } from 'zod';
import { generateCharacter } from '../character/poses';
import {
  ACCESSORY_LABELS,
  AGE_GROUP_LABELS,
  BACKGROUND_MANIFEST,
  BOTTOM_STYLE_LABELS,
  CAMERA_ANGLE_LABELS,
  CAMERA_LABELS,
  CHARACTER_INTERACTION_LABELS,
  CHARACTER_MOTION_LABELS,
  CHARACTER_STYLE_LABELS,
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
  PROP_SCALE_MODE_LABELS,
  SCENE_QUALITY_LABELS,
  SCENE_TYPE_LABELS,
  SFX_CUE_LABELS,
  SHOT_SIZE_LABELS,
  TIME_OF_DAY_LABELS,
  TOP_STYLE_LABELS,
  TRANSITION_LABELS,
  WEATHER_FX_LABELS,
} from './assets';
import { validateSceneLogic } from '../scene/sceneValidator';
import { resolveProductionProfile } from './productionStandard';
import { hashStringToSeed } from './prng';
import {
  AccessorySchema,
  AgeGroupSchema,
  BottomStyleSchema,
  CharacterSchema,
  CharacterStyleSchema,
  CustomBackgroundSchema,
  CustomObjectSchema,
  CustomObjectShapeSchema,
  DEFAULT_PROJECT_STYLE,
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
  type ProjectStyleConfig,
  type Script,
} from './schemas';
import {
  defaultStyleRegistry,
  normalizeProjectStyleConfig,
  normalizeStylePackId,
  resolveProjectStyles,
} from '../styles';
import { EXPANDED_3D_SCENES } from '../scene3d/scenes/expandedScenes';
import { buildScenePromptContextSummary } from '../scene3d/core/PlacementContract';

export const SCRIPT_GUIDE_VERSION = '3.2';
export const SCRIPT_WPM_MIN = 85;
export const SCRIPT_WPM_MAX = 220;
export const SCRIPT_WPM_SWEET_MIN = 120;
export const SCRIPT_WPM_SWEET_MAX = 165;

export interface ScriptPacingStructureSummary {
  totalWords: number;
  estimatedWpm: number;
  withinWpmRange: boolean;
  hasIntroOpening: boolean;
  hasSubscribeOutro: boolean;
}

export function analyzeScriptPacingAndStructure(script: Script): ScriptPacingStructureSummary {
  const totalWords = script.shots.reduce(
    (sum, s) =>
      sum +
      s.lines.reduce(
        (lineSum, l) => lineSum + l.text.trim().split(/\s+/).filter(Boolean).length,
        0,
      ),
    0,
  );
  const targetMinutes = Math.max(10000, script.meta.targetDurationMs || 60000) / 60000;
  const estimatedWpm = Math.round(totalWords / targetMinutes);
  const firstShotText = (script.shots[0]?.lines ?? []).map((l) => l.text).join(' ').toLowerCase();
  const lastShotText = (script.shots[script.shots.length - 1]?.lines ?? [])
    .map((l) => l.text)
    .join(' ')
    .toLowerCase();

  const hasIntroOpening =
    firstShotText.trim().length >= 15 &&
    /(chào|hôm\s*nay|cùng\s*tìm\s*hiểu|cùng\s*khám\s*phá|giới\s*thiệu|bạn\s*có\s*biết|liệu|tại\s*sao|vì\s*sao|bí\s*mật|chào\s*mừng)/i.test(
      firstShotText,
    );
  const hasSubscribeOutro =
    /(đăng\s*ký\s*kênh|đăng\s*kí\s*kênh|subscribe|theo\s*dõi\s*kênh|đón\s*xem\s*tập\s*mới)/i.test(
      lastShotText,
    );

  return {
    totalWords,
    estimatedWpm,
    withinWpmRange: estimatedWpm >= SCRIPT_WPM_MIN && estimatedWpm <= SCRIPT_WPM_MAX,
    hasIntroOpening,
    hasSubscribeOutro,
  };
}

/**
 * Schema rút gọn/tùy biến linh hoạt cho mỗi nhân vật khai báo trực tiếp trong file JSON kịch bản.
 * Hỗ trợ cả định dạng đầy đủ (parts/palette/proportions) lẫn định dạng gọn (ageGroup, facialHair, topStyle, bottomStyle, footwearStyle, hairStyle, shirt, gender...).
 */
const FlexibleCharacterInputSchema = z.object({
  id: KebabIdSchema,
  name: z.string().min(1).max(60),
  gender: GenderSchema.optional(),
  ageGroup: AgeGroupSchema.optional(),
  rigStyle: CharacterStyleSchema.optional(),
  stickerOutline: z.boolean().optional(),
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
      rigStyle: input.rigStyle,
      stickerOutline: input.stickerOutline,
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
            text: 'Xin chào các bạn! Hôm nay chú Bảy sẽ cùng mọi người khám phá Trái Đất và Mặt Trăng quay quanh quỹ đạo nhé!',
            emotion: 'happy',
            pose: 'point',
          },
          {
            speaker: 'chi-linh',
            text: 'Tuyệt vời quá! Mình còn tùy biến được lứa tuổi, trang phục Việt Nam và cho động vật chuyển động sinh động nữa đúng không chú?',
            emotion: 'surprised',
            pose: 'talk',
          },
        ],
      },
      {
        id: 'SH002',
        title: 'Động vật chạy, chim bay & lời kết đăng ký kênh',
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
            text: 'Mọi nhân vật, đồ vật và hành tinh đều có thể tùy biến trọn gói từ một tệp JSON rất gọn gàng.',
            emotion: 'happy',
            pose: 'talk',
          },
          {
            speaker: 'chu-bay',
            text: 'Nếu thấy thú vị, các bạn hãy bấm đăng ký kênh để đón xem tập mới nhất nhé!',
            emotion: 'happy',
            pose: 'point',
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

  const allBuiltInBackgrounds: Array<{ id: string; label: string; group: string }> = [
    ...BACKGROUND_MANIFEST.map((b) => ({ id: b.id, label: b.label, group: 'Cơ bản & Việt Nam' })),
    ...EXPANDED_3D_SCENES.map((s) => ({ id: s.id, label: s.name.vi, group: 'Mở rộng 3D (10 thể loại)' })),
  ];
  const bgRows = allBuiltInBackgrounds.map((b) => `| \`${b.id}\` | ${b.label} | ${b.group} |`).join('\n');
  const heroPlacementSummaries = ['living-room', 'lake-shore', 'bus-stop', 'ancient-library', 'beach-coast']
    .map((id) => `- ${buildScenePromptContextSummary(id)}`)
    .join('\n');
  const propRows = PROP_MANIFEST.map((p) => `| \`${p.id}\` | ${p.label} |`).join('\n');
  const lookRows = defaultStyleRegistry
    .listLooks()
    .map((l) => `| \`${l.manifest.id}\` | ${l.manifest.name} — ${l.manifest.description} |`)
    .join('\n');
  const formatPackInline = (kind: 'topic' | 'storyFormula' | 'camera' | 'caption' | 'music') =>
    defaultStyleRegistry
      .listByKind(kind)
      .map((m) => `\`"${m.id}"\` (${m.name})`)
      .join(', ');

  return `# Hướng dẫn tạo file Kịch bản JSON trọn gói — Cartoon Studio (v${SCRIPT_GUIDE_VERSION})

> **Nguồn chuẩn đồng bộ tự động (cập nhật 40 bối cảnh 3D + Hợp đồng Vị trí & Tương tác tất định):** Tệp này được sinh trực tiếp từ schema, hệ Style Pack, \`SceneRegistry\` (40 bối cảnh 3D), \`PlacementContract\` và thư viện tài nguyên hiện hành của ứng dụng. Tương thích ngược **100%** với mọi kịch bản **v3.1 / v3.2** cũ; toàn bộ các trường mở rộng (\`style\`, \`look\`, \`sceneType\`, \`weather\`, \`sfx\`, \`actions[]\`, \`world\`, \`location\`, \`worldTransition\`, \`claims[]\`) đều là **tùy chọn** và có mặc định an toàn.

> **Chuẩn sản xuất bắt buộc (\`cartoon-studio-production\`):** Xem đầy đủ tại \`.agents/skills/cartoon-studio-production/SKILL.md\`. Mọi kịch bản mới cần tuân thủ **4 Luật Đạo diễn**:
> 1. **Luật 1 (Hợp đồng hình ảnh theo nhịp):** Mỗi câu thoại đi kèm hình ảnh/đạo cụ/sơ đồ minh họa cụ thể trên màn hình (nhịp 2.5–6 giây/cảnh); không nhắc vật thể hoặc hành động mà không dựng.
> 2. **Luật 2 (Thế giới sống):** Ưu tiên \`sceneQuality: "enhanced"\` (3D Stylized Realism sắc nét với ánh sáng vật lý, bóng tiếp xúc, mặt nước shader động) hoặc bổ sung đạo cụ/thời tiết cho cảnh ngoại cảnh; cấm sân khấu trống tĩnh.
> 3. **Luật 3 (Chiều sâu ba lớp thật):** Tách tiền cảnh (\`layer: "foreground"\` / khung biên 3D), trung cảnh (nhân vật) và hậu cảnh (kiến trúc, vòm trời).
> 4. **Luật 4 (Nhịp cắt đa góc):** Luân phiên \`shotSize\` (\`establishing/wide/medium/close-up\`), \`cameraAngle\` (\`eye-level/low-angle/high-angle/top-down\`) và \`camera\`; không lặp ≥ 3 cảnh tĩnh cùng bố cục.
> 5. **Diễn xuất, Tiếp đất & Hợp đồng Vị trí (\`PlacementContract\`):** Nhân vật theo chuẩn chiều cao thực \`1.70m\`, chân luôn bám trên sàn khô đi lại được (cấm đứng trên mặt nước ở \`lake-shore\`, \`beach-coast\`, \`river-bank\`), không dùng \`wave\` vô nghĩa khi đứng yên/lắng nghe, không dùng \`bounce/hop/spin\` ở nhịp buồn/bi kịch, giữ quy tắc 180°; giữ nguyên chính tả gốc trong \`lines[].text\` (bản đồ phát âm TTS như \`Boong → Bong\` chỉ áp dụng tự động khi đọc giọng, không sửa phụ đề).
> 6. **Tốc độ lời thoại chuẩn (${SCRIPT_WPM_MIN}–${SCRIPT_WPM_MAX} từ/phút):** Thiết kế tổng số từ theo thời lượng mục tiêu nằm trọn trong **${SCRIPT_WPM_MIN}–${SCRIPT_WPM_MAX} từ/phút** (vùng vàng **${SCRIPT_WPM_SWEET_MIN}–${SCRIPT_WPM_SWEET_MAX} từ/phút**), viết câu ngắn ~8–18 từ có dấu phẩy/chấm ngắt nghỉ để giọng đọc chậm rãi, rõ chữ.
> 7. **Cấu trúc Mở đầu & Kết thúc bắt buộc:** Cảnh đầu tiên (\`SH001\`) luôn có **phần mở đầu giới thiệu** ngắn gọn, chào người xem và dẫn nhập vào chủ đề; cảnh cuối cùng kết thúc bằng câu chốt và lời kêu gọi **"đăng ký kênh để đón xem tập mới nhất"**.

---

## 1. Cấu trúc tổng thể của file JSON

Một file kịch bản JSON trọn gói gồm các khối cấp cao nhất sau:

| Trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| \`version\` | Tùy chọn | \`"3.2"\` (hoặc \`"3.1"\` / bỏ trống cho kịch bản cũ — giữ nguyên 100% tương thích ngược). |
| \`meta\` | Có | Thông tin chủ đề (\`topic\`), ngôn ngữ (\`"vi"\`), thời lượng mục tiêu (\`targetDurationMs\`), \`seed\`. |
| \`style\` | Tùy chọn | Cấu hình phong cách cấp dự án: \`primaryLook\`, \`allowedLooks\`, \`topicPack\`, \`storyFormula\`, \`camera\`, \`caption\`, \`music: { pack, volume, seed }\`, \`sfx\`, \`sceneQuality\` (\`"enhanced"\` khuyên dùng cho 3D), \`autoDirect\`. |
| \`world\` | Tùy chọn | Liên kết các cảnh trong một thế giới thống nhất (vd \`"coastal_valley_01"\`) để giữ mạch không gian & chuyển cảnh giữa các vùng. |
| \`claims\` | Tùy chọn | Danh sách dữ kiện/số liệu cần kiểm chứng: \`[{ text, source, verified }]\`. Không tự bịa nguồn; nếu chưa xác minh thì để \`verified: false\`. |
| \`characters\` | Khuyến nghị | Khai báo dàn nhân vật cần dùng (tự tạo mới theo lứa tuổi, râu ria, quần áo, giày dép Việt Nam + tự gắn giọng TTS theo \`gender\`). Nếu bỏ qua, hệ thống vẫn tự sinh nhân vật mới khi gặp ID lạ trong \`shots\`. |
| \`backgrounds\` | Tùy chọn | Danh sách bối cảnh tùy biến theo màu sắc, phong cách (\`room\`, \`outdoor\`, \`studio\`, \`minimal\`, \`tech\`, \`nature\`, \`space\`) và tiêu đề bảng nền (\`subtitle\`). |
| \`objects\` | Tùy chọn | **Bộ tạo đồ vật, động vật, hành tinh, phương tiện tùy biến không giới hạn** bằng mẫu có sẵn (\`animal\`, \`planet\`, \`vehicle\`) hoặc lắp ghép tự do nhiều hình khối vector (\`parts[]\`) có chuyển động riêng cho từng bộ phận (\`partMotion\`)! |
| \`shots\` | Có | Mảng từ **1 đến 40 cảnh** (khuyến nghị **5–30 cảnh**), mã cảnh dạng \`SH001\`, \`SH002\`... |

### 1.1. Danh sách gói Look & Style Pack đã đăng ký (\`style.*\`, \`shots[].look\`)
| Mã \`look\` | Mô tả |
| :--- | :--- |
${lookRows}

- **\`topicPack\`**: ${formatPackInline('topic')}
- **\`storyFormula\`**: ${formatPackInline('storyFormula')}
- **\`camera\`**: ${formatPackInline('camera')}
- **\`caption\`**: ${formatPackInline('caption')}
- **\`music.pack\`**: ${formatPackInline('music')}

### 1.2. Loại cảnh (\`shots[].sceneType\`), Thời tiết (\`shots[].weather\`) & Hệ bối cảnh 3D nâng cao
- **\`style.sceneQuality\`**: ${formatEnumInline(SCENE_QUALITY_LABELS)} (mặc định \`"standard"\` giữ nguyên 100% khung hình cũ; chọn \`"enhanced"\` để bật động cơ 3D Stylized Realism 40 bối cảnh, ánh sáng ngày/hoàng hôn/đêm, bóng tiếp xúc, mặt nước shader động và tự động tiếp đất theo \`PlacementContract\`).
- **\`style.autoDirect\`**: \`true\` / \`false\` — tự động chọn góc máy & cỡ cảnh theo nội dung hội thoại/cảm xúc (luôn tôn trọng ghi đè thủ công từng cảnh).
- **\`sceneType\`**: ${formatEnumInline(SCENE_TYPE_LABELS)} (nếu bỏ trống, hệ thống tự suy luận từ \`explainer\` và số nhân vật).
- **\`weather\`**: ${formatEnumInline(WEATHER_FX_LABELS)}
- **\`timeOfDay\`** *(tùy chọn theo từng cảnh)*: ${formatEnumInline(TIME_OF_DAY_LABELS)}
- **\`cameraAngle\`** *(tùy chọn)*: ${formatEnumInline(CAMERA_ANGLE_LABELS)}
- **\`shotSize\`** *(tùy chọn)*: ${formatEnumInline(SHOT_SIZE_LABELS)}
- **\`cameraPreset\`** *(tùy chọn)*: \`"wide"\`, \`"medium"\`, \`"closeup"\`, \`"two_shot"\`, \`"over_shoulder"\`, \`"low_angle"\`, \`"high_angle"\`, \`"dutch"\`.
- **\`cameraHeightM\`** *(tùy chọn, \`0.3..12\` mét)*: Chiều cao máy quay thực tế (mặc định ~1.55m ở góc ngang tầm mắt).
- **\`fx\`** *(tùy chọn)*: \`{ "dust": false, "fog": true, "sunbeams": false }\` — kiểm soát bụi khí quyển (tắt mặc định trong nội cảnh), sương mù chiều sâu và tia nắng.
- **\`sfx[]\`** *(tùy chọn, tối đa 8 cue/cảnh)*: \`[{ "cue": "swoosh", "atMs": 0, "volume": 0.8 }]\`.
- **\`showSpeechBubble\`** *(tùy chọn)*: \`true\` / \`false\` để bật/tắt bong bóng thoại riêng từng cảnh.

### 1.3. Chuỗi hành động tương tác tất định (\`shots[].actions[]\`), Thế giới liên kết & Điểm neo (\`PlacementContract\`)
- **\`shots[].actions[]\`** *(tùy chọn, tối đa 40 hành động/cảnh)*: Mô tả nhịp tương tác tự nhiên giữa nhân vật, vật thể và điểm neo (anchor) trong bối cảnh 3D:
  \`{ "t": 0.5, "durationSec": 1.8, "actor": "minh", "do": "walk_to" | "sit_on" | "stand_up" | "pick_up" | "put_down" | "give_to" | "open" | "close" | "use" | "look_at" | "gesture" | "react", "target": "sit_sofa_L", "item": "tea_cup_ceramic", "sync": "handoff_1", "mode": "walk" | "run" | "bus" | "boat", "reaction": "nod" | "laugh" | "surprise" | "shrug" }\`.
- **\`shots[].location\`** *(tùy chọn)*: \`{ "region": "downtown_bus_hub", "landmark": "bus-stop" }\` khi kịch bản gắn với thế giới liên kết \`world: "coastal_valley_01"\`.
- **\`shots[].worldTransition\`** *(tùy chọn)*: \`{ "from": "living-room", "to": "bus-stop", "mode": "walk" | "bus" | "boat" }\`.
- **Điểm neo & vùng an toàn cho các bối cảnh 3D trọng điểm** (hệ thống tự kẹp nhân vật vào vùng khô hợp lệ và kiểm tra bằng lệnh \`npm run logic:lint\`):
${heroPlacementSummaries}

---

## 2. Khai báo Nhân vật (\`characters[]\`) — Lứa tuổi, Râu ria, Trang phục Việt Nam & Giọng TTS

Mỗi nhân vật chỉ cần viết gọn các trường quan trọng ngay ở cấp gốc (hoặc bọc trong \`parts: { ... }\`); phần còn lại hệ thống tự sinh nhất quán theo \`seed\`:

| Trường | Bắt buộc | Giá trị hợp lệ / Ghi chú |
| :--- | :---: | :--- |
| \`id\` | Có | Chữ thường \`kebab-case\` (vd: \`chu-bay\`, \`ong-noi\`, \`be-bo\`, \`chi-linh\`). |
| \`name\` | Có | Tên hiển thị tiếng Việt (1–60 ký tự). |
| \`gender\` | Khuyến nghị | \`"male"\` (Nam) hoặc \`"female"\` (Nữ) — **dùng để tự gắn giọng đọc đúng giới tính**. |
| \`ageGroup\` | Tùy chọn | 1 trong **5 lứa tuổi** bên dưới (tự đổi vóc dáng, tỷ lệ đầu trẻ em, nếp nhăn trung niên/cao tuổi & màu tóc bạc). |
| \`rigStyle\` | Tùy chọn | 1 trong **${Object.keys(CHARACTER_STYLE_LABELS).length} phong cách hoạt hình** bên dưới (\`"classic"\`, \`"stick-sticker"\`, \`"chibi"\`, \`"flat-minimal"\`) để đổi diện mạo nhân vật theo từng chủ đề video. |
| \`stickerOutline\` | Tùy chọn | \`true\` / \`false\` — bật viền trắng cắt Sticker dày quanh nhân vật (tự bật mặc định với \`"stick-sticker"\`). |
| \`voiceId\` | Tùy chọn | Để \`"auto"\` (mặc định) để tự động khớp giọng Nam/Nữ, hoặc điền đúng mã giọng đọc cục bộ mong muốn. |
| \`hairStyle\` | Tùy chọn | 1 trong **${Object.keys(HAIR_STYLE_LABELS).length} kiểu tóc** bên dưới (cũng nhận trong \`parts.hairStyle\`). |
| \`facialHair\` | Tùy chọn | 1 trong **${Object.keys(FACIAL_HAIR_LABELS).length} kiểu râu ria** bên dưới (cũng nhận trong \`parts.facialHair\`). |
| \`accessory\` | Tùy chọn | 1 trong **${Object.keys(ACCESSORY_LABELS).length} phụ kiện** bên dưới — gồm **nón lá, khăn quàng đỏ, mũ lông lính gác, vương miện, kính bảo hộ...** (cũng nhận trong \`parts.accessory\`). |
| \`topStyle\` | Tùy chọn | 1 trong **${Object.keys(TOP_STYLE_LABELS).length} kiểu áo** bên dưới — gồm **áo ba lỗ, áo bà ba, áo dài, quân phục hoàng gia, áo gi-lê nhà phát minh, áo blouse...** (cũng nhận trong \`parts.topStyle\`). |
| \`bottomStyle\` | Tùy chọn | 1 trong **${Object.keys(BOTTOM_STYLE_LABELS).length} kiểu quần/váy** bên dưới — gồm **quần đùi, quần sọt túi hộp, quần dài...** (cũng nhận trong \`parts.bottomStyle\`). |
| \`footwearStyle\` | Tùy chọn | 1 trong **${Object.keys(FOOTWEAR_STYLE_LABELS).length} kiểu giày/dép** bên dưới — gồm **dép tổ ong, dép tông, dép quai hậu...** (cũng nhận trong \`parts.footwearStyle\`). |
| \`skin\`, \`hair\`, \`shirt\`, \`pants\`, \`shoes\`, \`accent\` | Tùy chọn | Mã màu HEX 6 ký tự (vd: \`"#FEF08A"\` cho dép tổ ong vàng kem, \`"#CBD5E1"\` cho tóc & râu bạc). Cũng hỗ trợ \`palette: { ... }\` và \`proportions: { heightScale, headScale, shoulderScale }\`. |

### 2.0. ${Object.keys(CHARACTER_STYLE_LABELS).length} Phong cách hoạt hình (\`rigStyle\`)
| Mã \`rigStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(CHARACTER_STYLE_LABELS)}

### 2.1. 5 Lứa tuổi (\`ageGroup\`)
| Mã \`ageGroup\` | Mô tả & đặc điểm hiển thị |
| :--- | :--- |
${formatEnumTable(AGE_GROUP_LABELS)}

### 2.2. 6 Kiểu râu ria (\`facialHair\`)
| Mã \`facialHair\` | Mô tả |
| :--- | :--- |
${formatEnumTable(FACIAL_HAIR_LABELS)}

### 2.3. ${Object.keys(HAIR_STYLE_LABELS).length} Kiểu tóc (\`hairStyle\`)
| Mã \`hairStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(HAIR_STYLE_LABELS)}

### 2.4. ${Object.keys(TOP_STYLE_LABELS).length} Kiểu áo (\`topStyle\`)
| Mã \`topStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(TOP_STYLE_LABELS)}

### 2.5. ${Object.keys(BOTTOM_STYLE_LABELS).length} Kiểu quần / váy (\`bottomStyle\`)
| Mã \`bottomStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(BOTTOM_STYLE_LABELS)}

### 2.6. ${Object.keys(FOOTWEAR_STYLE_LABELS).length} Kiểu giày / dép (\`footwearStyle\`)
| Mã \`footwearStyle\` | Mô tả |
| :--- | :--- |
${formatEnumTable(FOOTWEAR_STYLE_LABELS)}

### 2.7. ${Object.keys(ACCESSORY_LABELS).length} Phụ kiện (\`accessory\`)
| Mã \`accessory\` | Mô tả |
| :--- | :--- |
${formatEnumTable(ACCESSORY_LABELS)}

---

## 3. Bối cảnh dựng sẵn & Bối cảnh tùy biến (\`backgrounds[]\` / \`shot.customBackground\`)

### 3.1. ${allBuiltInBackgrounds.length} bối cảnh 3D dựng sẵn (\`backgroundId\`)
> **Quy tắc chọn bối cảnh:** Luôn chọn \`backgroundId\` khớp đúng không gian câu chuyện (\`living-room\`, \`cafe\`, \`office\`, \`street\`, \`park\`, \`classroom\`, \`forest-camp\`...). **Không bao giờ** chọn mặc định \`science-lab\`, \`inventor-workshop\` hoặc \`studio-board\` trừ khi kịch bản thực sự diễn ra trong phòng thí nghiệm hoặc là bài giảng sơ đồ.

| Mã \`backgroundId\` | Mô tả | Nhóm |
| :--- | :--- | :--- |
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
- Tùy biến vị trí, kích thước & tốc độ: \`x\` (\`60..1020\`), \`y\` (\`700..1760\`), \`scale\` (\`0.55..1.6\`), \`speed\` (\`0.2..4\`), hoặc đặt chuẩn trên mặt đất phối cảnh bằng \`standAt: { "x": 0.35, "depth": 0.72 }\` (\`0..1\`).
- **Chuyển động nhân vật (\`motion\`)**:
| Mã \`motion\` | Hiệu ứng |
| :--- | :--- |
${formatEnumTable(CHARACTER_MOTION_LABELS)}
- Khi dùng \`"move-to"\` hoặc \`"run-to"\`: truyền thêm \`toSlot\` hoặc \`toX\`, \`toY\`, kèm \`startAtMs\`, \`durationMs\`. Nhân vật tự chạy/bước chân và quay mặt theo hướng di chuyển.
- **Tương tác trực tiếp với bối cảnh & vật thể (\`interaction\`, \`heldPropId\`, \`heldHand\`)**:
  - \`interaction\`: chọn 1 trong **${Object.keys(CHARACTER_INTERACTION_LABELS).length} kịch bản tương tác** (vd \`"skip-stone"\` tự động cầm đá, lấy đà, ném lia xuống mặt hồ tạo nhiều lần nảy + sóng gợn nước; \`"fish-cast"\` vung cần câu + phao nổi; \`"pick-up-prop"\` cúi nhặt vật thể; \`"drink-sip"\` nhấp trà/cà phê; \`"read-book"\` mở sách đọc):
| Mã \`interaction\` | Hiệu ứng tương tác |
| :--- | :--- |
${formatEnumTable(CHARACTER_INTERACTION_LABELS)}
  - \`heldPropId\` *(tùy chọn)*: mã vật thể cầm trên tay (mặc định tự chọn phù hợp theo \`interaction\`, vd \`"skipping-stone"\`, \`"fishing-rod"\`, \`"open-book"\`, \`"coffee-cup"\`).
  - \`heldHand\` (\`"right"\` | \`"left"\`), \`interactionAtMs\` (ms bắt đầu), \`interactionTargetX\`, \`interactionTargetY\` (tọa độ đích tùy chọn).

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
- \`scaleMode\` *(tùy chọn)*: ${formatEnumInline(PROP_SCALE_MODE_LABELS)} — kèm \`realSizeM\` (\`0.05..50\` mét) và \`standAt: { x, depth }\` khi muốn gắn đất theo tỷ lệ thực trong chế độ \`enhanced\`.
- \`label\` *(tùy chọn)*: Nhãn chú thích tiếng Việt gắn gọn dưới vật thể.
- \`color\` *(tùy chọn)*: Ghi đè màu chính (\`#RRGGBB\`, vd đổi màu mèo, ô tô, hành tinh!).
- \`glow\` *(tùy chọn)*: \`true\` để tạo hào quang năng lượng phát sáng nhịp nhàng quanh đạo cụ (rất hợp bình Leyden, tia sét, máy phát điện, bóng đèn); kết hợp \`glowColor\` (\`#RRGGBB\`).
- \`stickerOutline\` *(tùy chọn)*: \`true\` để bọc viền trắng cắt Sticker sắc nét quanh đạo cụ (đồng bộ phong cách nhân vật Stick-Sticker).
- **Tùy chỉnh chuyển động nâng cao**:
  - \`motion\`: chọn 1 trong **${Object.keys(PROP_MOTION_LABELS).length} chế độ chuyển động**:
| Mã \`motion\` | Hiệu ứng chuyển động |
| :--- | :--- |
${formatEnumTable(PROP_MOTION_LABELS)}
  - \`speed\` (\`0.1..6\`, mặc định \`1\`): chỉnh tốc độ quay, chạy, bay, nhún.
  - \`selfSpin\` (\`true/false\`): vừa bay/quay quỹ đạo vừa **tự xoay quanh trục**!
  - \`loop\` (\`true/false\`): lặp lại liên tục hành trình \`run\`, \`fly\`, \`move-to\`, \`arc-jump\` suốt cảnh.
  - Khi dùng \`"orbit"\` (quay quỹ đạo): truyền \`orbitCenterX\`, \`orbitCenterY\`, \`orbitRadiusX\`, \`orbitRadiusY\`, \`orbitStartDeg\`.
  - Khi dùng \`"run"\`, \`"fly"\`, \`"move-to"\`, \`"arc-jump"\`, \`"skip-water"\`, \`"throw-arc"\`: truyền \`toX\`, \`toY\`, \`startAtMs\`, \`durationMs\`, \`arcHeight\` (độ cao vòng cung) và \`bounceCount\` (\`1..8\`, số lần nảy mặt nước với \`"skip-water"\`).
  - **Gắn đạo cụ trực tiếp vào tay nhân vật**: truyền \`attachedCharacterId\` (mã nhân vật trong cảnh), \`attachedHand\` (\`"right"\` | \`"left"\`) và tùy chọn \`releaseAtMs\` (thời điểm thả vật thể bay tiếp theo \`motion\`).

### 5.4. Danh sách ${PROP_MANIFEST.length} Vật thể, Động vật, Hành tinh & Phương tiện dựng sẵn (\`propId\`)
| Mã \`propId\` | Mô tả |
| :--- | :--- |
${propRows}

### 5.5. Khối đồ họa giải thích nguyên lý (\`shots[].explainer\`, chỉ bật chủ động cho gói sơ đồ)
> **Lưu ý quan trọng:** Chỉ các gói cho phép bảng sơ đồ (\`motion-diagram\`, \`riso-editorial\`) mới hiển thị \`explainer\`. Năm gói kể chuyện (\`sticker-diorama-25d\`, \`classic-2d-cartoon\`, \`painted-2d-parallax\`, \`papercut-25d\`, \`ink-crosshatch\`) đặt \`allowExplainerBoard: false\` và tự động ẩn/gỡ bảng giải thích — không tự thêm \`explainer\` cho kịch bản kể chuyện.
- \`type\`: ${formatEnumInline(EXPLAINER_TYPE_LABELS)}
- \`title\`: Tiêu đề khối biểu đồ (tối đa 100 ký tự), \`unit\`: Đơn vị (vd \`"%"\`, \`"km/h"\`, \`"tr"\`).
- \`items\`: Mảng **1–5 mục**, mỗi mục \`{ "label": "...", "value": <số>, "color": "#38BDF8" }\`.

### 5.6. Lời thoại (\`shots[].lines[]\`, bắt buộc 1–10 câu/cảnh)
- \`speaker\`: Mã \`id\` nhân vật nói (hệ thống tự dùng giọng Nam/Nữ tương ứng của nhân vật đó).
- \`text\`: Nội dung tiếng Việt tự nhiên (1–400 ký tự), câu ngắn gọn ~8–18 từ có dấu câu ngắt nghỉ rõ ràng để đảm bảo **tốc độ đọc ${SCRIPT_WPM_MIN}–${SCRIPT_WPM_MAX} từ/phút** (tối ưu **${SCRIPT_WPM_SWEET_MIN}–${SCRIPT_WPM_SWEET_MAX} từ/phút**).
- \`emotion\`, \`pose\` *(tùy chọn)*.
- **Cảnh \`SH001\` (Mở đầu giới thiệu):** Luôn mở bằng lời chào ngắn gọn và giới thiệu ngay chủ đề video trong 2–3 giây đầu.
- **Cảnh cuối cùng (Kết thúc):** Luôn kết lại bằng câu chốt súc tích kèm lời kêu gọi **"đăng ký kênh để đón xem tập mới nhất"**.

---

## 6. Quy tắc vàng để nạp file JSON không bao giờ lỗi

1. Xuất **duy nhất 1 đối tượng JSON hợp lệ** (UTF-8). Hệ thống tự gỡ cặp dấu \`\`\`json ... \`\`\` nếu bạn dán trực tiếp từ AI.
2. Mọi \`id\` nhân vật, bối cảnh, vật thể (\`objects[].id\`, \`propId\`) phải viết **chữ thường không dấu dạng \`kebab-case\`**.
3. Mã cảnh \`shots[].id\` đúng dạng \`SH001\`, \`SH002\`... không trùng lặp.
4. Luôn ghi rõ \`gender: "male"\` hoặc \`"female"\` cho từng nhân vật để TTS tự gán giọng chuẩn giới tính.
5. Giữ tổng mật độ lời thoại trong chuẩn **${SCRIPT_WPM_MIN}–${SCRIPT_WPM_MAX} từ/phút** (khuyên dùng **${SCRIPT_WPM_SWEET_MIN}–${SCRIPT_WPM_SWEET_MAX} từ/phút**) để video có nhịp chậm rãi, nói rõ chữ.
6. Bắt buộc có **phần mở đầu giới thiệu** ở \`SH001\` và **lời kêu gọi đăng ký kênh để đón xem tập mới nhất** ở cảnh kết thúc.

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
  const minWordBudget = Math.round((targetSeconds / 60) * SCRIPT_WPM_MIN);
  const maxWordBudget = Math.round((targetSeconds / 60) * SCRIPT_WPM_MAX);
  const sweetMinWords = Math.round((targetSeconds / 60) * SCRIPT_WPM_SWEET_MIN);
  const sweetMaxWords = Math.round((targetSeconds / 60) * SCRIPT_WPM_SWEET_MAX);
  const lastShotId = `SH${String(shotCount).padStart(3, '0')}`;

  const existingCharacters = project.characters
    .map(
      (c) =>
        `  - id: "${c.id}" | Tên: ${c.name} | Phong cách: ${CHARACTER_STYLE_LABELS[c.rigStyle ?? 'classic']} ("${c.rigStyle ?? 'classic'}")${c.stickerOutline ? ' + Viền Sticker' : ''} | Giới tính: ${GENDER_LABELS[c.gender] ?? c.gender} ("${c.gender}") | Lứa tuổi: ${AGE_GROUP_LABELS[c.ageGroup]} ("${c.ageGroup}") | Tóc: ${c.parts.hairStyle} | Râu: ${c.parts.facialHair} | Áo: ${c.parts.topStyle} | Quần: ${c.parts.bottomStyle} | Giày/dép: ${c.parts.footwearStyle} | Phụ kiện: ${c.parts.accessory}`,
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

  const styleCfg = normalizeProjectStyleConfig(project.style ?? DEFAULT_PROJECT_STYLE);
  const allowedLooksList = styleCfg.allowedLooks.map((id) => `"${id}"`).join(', ');
  const topicManifest = defaultStyleRegistry.getManifest(styleCfg.topicPack);
  const formulaManifest = defaultStyleRegistry.getManifest(styleCfg.storyFormula);
  const topicTone =
    typeof topicManifest?.params.toneVi === 'string' && topicManifest.params.toneVi.trim()
      ? `\n  * Giọng điệu chủ đề: ${topicManifest.params.toneVi}`
      : '';
  const topicDirectives =
    typeof topicManifest?.params.promptDirectives === 'string' && topicManifest.params.promptDirectives.trim()
      ? `\n  * Định hướng triển khai chủ đề: ${topicManifest.params.promptDirectives}`
      : '';
  const topicDisclaimer =
    typeof topicManifest?.params.disclaimerNote === 'string' && topicManifest.params.disclaimerNote.trim()
      ? `\n  * Lưu ý chuyên môn bắt buộc cho chủ đề "${topicManifest.name}": ${topicManifest.params.disclaimerNote}`
      : '';
  const formulaBeats =
    typeof formulaManifest?.params.beatStructure === 'string' && formulaManifest.params.beatStructure.trim()
      ? `\n  * Dàn nhịp công thức kể chuyện (${formulaManifest.name}):\n${formulaManifest.params.beatStructure
          .split('\n')
          .filter(Boolean)
          .map((b) => `    - ${b}`)
          .join('\n')}`
      : '';
  const formulaPacing =
    typeof formulaManifest?.params.pacingNote === 'string' && formulaManifest.params.pacingNote.trim()
      ? `\n  * Nhịp kể khuyến nghị: ${formulaManifest.params.pacingNote}`
      : '';
  const sfxCueList = Object.keys(SFX_CUE_LABELS)
    .map((k) => `"${k}"`)
    .join(' | ');
  const productionProfile = resolveProductionProfile(project.settings.productionProfileId);
  const pronunciationNote = Object.entries(project.settings.ttsPronunciationMap ?? {})
    .map(([src, dst]) => `"${src}" → đọc "${dst}"`)
    .join(', ');

  return `====================================================================
YÊU CẦU TẠO FILE KỊCH BẢN JSON TRỌN GÓI (script.json) — CARTOON STUDIO v${SCRIPT_GUIDE_VERSION}
====================================================================

[1. THÔNG TIN DỰ ÁN & CẤU HÌNH PHONG CÁCH (v${SCRIPT_GUIDE_VERSION})]
- Chủ đề video: ${project.script.meta.topic}
- Ngôn ngữ: Tiếng Việt ("vi")
- Khổ khung hình: ${project.settings.width}x${project.settings.height} (dọc 9:16), ${project.settings.fps} fps
- Số cảnh mục tiêu: ${shotCount} cảnh (SH001 đến ${lastShotId})
- Thời lượng mục tiêu: khoảng ${targetSeconds} giây (${targetDurationMs} ms, nên đạt >= 60 giây)
- Tốc độ lời thoại BẮT BUỘC: ${SCRIPT_WPM_MIN}–${SCRIPT_WPM_MAX} từ/phút (tối ưu ${SCRIPT_WPM_SWEET_MIN}–${SCRIPT_WPM_SWEET_MAX} từ/phút ≈ ${sweetMinWords}–${sweetMaxWords} từ; giới hạn cho phép ${minWordBudget}–${maxWordBudget} từ cho toàn video ${targetSeconds}s) để giọng đọc chậm rãi, tròn vành rõ chữ.
- Cấu trúc Mở đầu & Kết thúc BẮT BUỘC:
  * Cảnh mở đầu (SH001): Có lời chào ngắn gọn và giới thiệu ngay chủ đề video trong 2–3 giây đầu.
  * Cảnh kết thúc (${lastShotId}): Câu chốt súc tích + lời kêu gọi "đăng ký kênh để đón xem tập mới nhất".
- Seed tất định: ${project.script.meta.seed}
- Hồ sơ chuẩn sản xuất (cartoon-studio-production): ${productionProfile.name} ("${productionProfile.id}")
  * Định dạng & nhịp cảnh: ${productionProfile.targetFormat} · ${productionProfile.shotPacingLabel}
  * Giọng điệu: ${productionProfile.tone}
  * Nguyên tắc diễn xuất: ${productionProfile.actingRule}
  * Bản đồ phát âm TTS đang bật (giữ nguyên chính tả gốc trong thoại/phụ đề): ${pronunciationNote || 'Không'}
- Phong cách dự án (style):
  * primaryLook: "${styleCfg.primaryLook}" | allowedLooks: [${allowedLooksList}]
  * topicPack: "${styleCfg.topicPack}"${topicManifest ? ` (${topicManifest.name} — ${topicManifest.description})` : ''}${topicTone}${topicDirectives}
  * storyFormula: "${styleCfg.storyFormula}"${formulaManifest ? ` (${formulaManifest.name} — ${formulaManifest.description})` : ''}${formulaBeats}${formulaPacing}
  * camera: "${styleCfg.camera}" | caption: "${styleCfg.caption}"
  * music: { pack: "${styleCfg.music.pack}", volume: ${styleCfg.music.volume}, seed: ${styleCfg.music.seed} } | sfx: ${styleCfg.sfx}
  * sceneQuality: "${styleCfg.sceneQuality}" | autoDirect: ${styleCfg.autoDirect}${topicDisclaimer}
- Trường mở rộng tùy chọn theo cảnh (v3.2):
  * look: chỉ được chọn trong [${allowedLooksList}] (nếu bỏ trống sẽ dùng primaryLook)
  * sceneType: ${formatEnumInline(SCENE_TYPE_LABELS)}
  * weather: ${formatEnumInline(WEATHER_FX_LABELS)}
  * timeOfDay: ${formatEnumInline(TIME_OF_DAY_LABELS)}
  * cameraAngle: ${formatEnumInline(CAMERA_ANGLE_LABELS)} | shotSize: ${formatEnumInline(SHOT_SIZE_LABELS)} | cameraHeightM: 0.3..12
  * standAt cho nhân vật/đạo cụ: { "x": 0..1, "depth": 0..1 } | scaleMode cho đạo cụ: ${formatEnumInline(PROP_SCALE_MODE_LABELS)} | realSizeM: mét thực
  * sfx: [{ "cue": ${sfxCueList}, "atMs": 0, "volume": 0.8 }]
  * claims[] ở cấp gốc: nếu kịch bản có số liệu/năm/dẫn chứng, liệt kê [{ "text": "...", "source": "...", "verified": false }] (KHÔNG tự bịa nguồn).

[1B. BỐN LUẬT ĐẠO DIỄN & CHUẨN SẢN XUẤT BẮT BUỘC (cartoon-studio-production)]
${productionProfile.promptDirectives.join('\n')}
- Điều cấm của hồ sơ này:
${productionProfile.forbiddenRules.map((r) => `  ✕ ${r}`).join('\n')}
${extraSection}
[2. NHÂN VẬT — TỰ DO TẠO MỚI (5 LỨA TUỔI, RÂU RIA, TRANG PHỤC & DÉP TỔ ONG VIỆT NAM, GIỌNG CHUẨN GIỚI TÍNH)]
- Bạn có thể tạo dàn nhân vật hoàn toàn mới trong mảng "characters" (hoặc dùng lại nhân vật gợi ý bên dưới).
- BẮT BUỘC ghi "gender": "male" hoặc "female" và "voiceId": "auto" để hệ thống tự gán giọng TTS chuẩn giới tính.
- Nhân vật gợi ý hiện có:
${existingCharacters}
- rigStyle hợp lệ (phong cách hoạt hình nhân vật): ${formatEnumInline(CHARACTER_STYLE_LABELS)} | stickerOutline: true/false (viền trắng cắt Sticker)
- ageGroup hợp lệ: ${formatEnumInline(AGE_GROUP_LABELS)}
- hairStyle hợp lệ: ${formatEnumInline(HAIR_STYLE_LABELS)}
- facialHair hợp lệ: ${formatEnumInline(FACIAL_HAIR_LABELS)}
- topStyle hợp lệ: ${formatEnumInline(TOP_STYLE_LABELS)}
- bottomStyle hợp lệ: ${formatEnumInline(BOTTOM_STYLE_LABELS)}
- footwearStyle hợp lệ: ${formatEnumInline(FOOTWEAR_STYLE_LABELS)}
- accessory hợp lệ: ${formatEnumInline(ACCESSORY_LABELS)}

[3. BỐI CẢNH — 40 BỐI CẢNH 3D DỰNG SẴN HOẶC TỰ TẠO TRONG MẢNG "backgrounds" (HỖ TRỢ NỀN VŨ TRỤ "space")]
- ${BACKGROUND_MANIFEST.length + EXPANDED_3D_SCENES.length} mã bối cảnh 3D dựng sẵn: ${[...BACKGROUND_MANIFEST.map((b) => `"${b.id}"`), ...EXPANDED_3D_SCENES.map((s) => `"${s.id}"`)].join(', ')}
- Điểm neo & vùng an toàn (PlacementContract — nhân vật cao chuẩn 1.70m, chân luôn đứng trên sàn khô, KHÔNG đứng trên mặt nước ở lake-shore/beach-coast/river-bank, KHÔNG dùng pose "wave" khi đứng yên/lắng nghe):
  * ${buildScenePromptContextSummary('living-room')}
  * ${buildScenePromptContextSummary('lake-shore')}
  * ${buildScenePromptContextSummary('bus-stop')}
  * ${buildScenePromptContextSummary('ancient-library')}
- Hỗ trợ tùy chọn "actions": [{ t, durationSec, actor, do: "walk_to"|"sit_on"|"pick_up"|"give_to"|"use"|"look_at", target, item, sync }] và "world": "coastal_valley_01".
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
  (Tham số nâng cao: speed, selfSpin, loop, facing, rotationDeg, glow, glowColor, stickerOutline, toX, toY, orbitCenterX, orbitCenterY, orbitRadiusX, orbitRadiusY, orbitStartDeg, arcHeight, bounceCount, attachedCharacterId, attachedHand, releaseAtMs, startAtMs, durationMs)
- Chuyển động nhân vật (characters[].motion): ${formatEnumInline(CHARACTER_MOTION_LABELS)}
  (Tham số: x, y, scale, speed, toSlot, toX, toY, startAtMs, durationMs)
- Tương tác nhân vật với bối cảnh & vật thể (characters[].interaction): ${formatEnumInline(CHARACTER_INTERACTION_LABELS)}
  (Tham số: heldPropId, heldHand, interactionAtMs, interactionTargetX, interactionTargetY)
- Tư thế (pose): ${formatEnumInline(POSE_LABELS)}
- Cảm xúc (emotion): ${formatEnumInline(EMOTION_LABELS)}
- Máy quay (camera): ${formatEnumInline(CAMERA_LABELS)}
- Chuyển cảnh (transition): ${formatEnumInline(TRANSITION_LABELS)}
- Khối đồ họa giải thích (explainer.type — CHỈ dùng chủ động trong gói sơ đồ/biên tập, KHÔNG tự chèn vào video kể chuyện): ${formatEnumInline(EXPLAINER_TYPE_LABELS)}

[6. QUY TẮC BẮT BUỘC]
1. Chỉ trả về DUY NHẤT 1 đối tượng JSON hợp lệ (UTF-8), không viết chữ giải thích thừa.
2. Mảng "shots" có đúng ${shotCount} cảnh, mã cảnh tăng dần "SH001" .. "${lastShotId}".
3. Mọi mã id (nhân vật, bối cảnh, vật thể, gói phong cách) là chữ thường không dấu kebab-case. Chọn "backgroundId" đúng bối cảnh thực của chủ đề — KHÔNG tự chọn mặc định "science-lab", "inventor-workshop" hoặc "studio-board" trừ khi kịch bản thực sự diễn ra ở đó.
4. Mỗi cảnh có 1–10 câu thoại tiếng Việt tự nhiên (<= 400 ký tự/câu). Chỉ dùng "explainer" khi chủ đề thực sự cần biểu đồ/sơ đồ và gói hiện tại cho phép; không tự chèn bảng giải thích vào cảnh kể chuyện.
5. YÊU CẦU TỐC ĐỘ LỜI THOẠI (${SCRIPT_WPM_MIN}–${SCRIPT_WPM_MAX} từ/phút): Tổng số từ toàn kịch bản phải nằm trong khoảng ${minWordBudget}–${maxWordBudget} từ (khuyên dùng ${sweetMinWords}–${sweetMaxWords} từ, tương đương ${SCRIPT_WPM_SWEET_MIN}–${SCRIPT_WPM_SWEET_MAX} từ/phút). Viết câu ngắn gọn ~8–18 từ, có dấu phẩy/chấm ngắt nghỉ rõ để giọng đọc chậm rãi, chuẩn xác, không bị đọc gấp.
6. YÊU CẦU MỞ ĐẦU & KẾT THÚC:
   - Cảnh đầu tiên (SH001) BẮT BUỘC có phần mở đầu giới thiệu (chào khán giả + giới thiệu chủ đề hấp dẫn trong 2–3 giây đầu).
   - Cảnh cuối cùng (${lastShotId}) BẮT BUỘC kết thúc bằng câu chốt ngắn gọn kèm lời kêu gọi "đăng ký kênh để đón xem tập mới nhất" (ví dụ: "Hãy bấm đăng ký kênh để đón xem tập mới nhất nhé!").

[7. MẪU JSON TRỌN GÓI HỢP LỆ]
${JSON.stringify(sampleBundle, null, 2)}
`;
}

export interface ScriptImportValidationResult {
  ok: boolean;
  script?: Script;
  style?: ProjectStyleConfig;
  characters?: Character[];
  createdCharacterIds: string[];
  customBackgroundCount: number;
  customObjectCount: number;
  errors: string[];
  warnings: string[];
}

/**
 * Chuẩn hóa mềm các ID gói phong cách dạng có dấu chấm (vd: "camera.dynamic-basic" -> "camera-dynamic-basic")
 * trước khi kiểm duyệt Zod để thân thiện với AI bên ngoài soạn JSON v3.2.
 */
function preprocessIncomingStyleAliases(scriptSourceObj: Record<string, unknown>): void {
  if (scriptSourceObj.style && typeof scriptSourceObj.style === 'object' && !Array.isArray(scriptSourceObj.style)) {
    const rawStyle = { ...(scriptSourceObj.style as Record<string, unknown>) };
    const stringFields = ['primaryLook', 'topicPack', 'storyFormula', 'camera', 'caption'] as const;
    for (const key of stringFields) {
      if (typeof rawStyle[key] === 'string') {
        rawStyle[key] = normalizeStylePackId(rawStyle[key]);
      }
    }
    if (Array.isArray(rawStyle.allowedLooks)) {
      rawStyle.allowedLooks = rawStyle.allowedLooks.map((v) =>
        typeof v === 'string' ? normalizeStylePackId(v) : v,
      );
    }
    if (rawStyle.music && typeof rawStyle.music === 'object' && !Array.isArray(rawStyle.music)) {
      const rawMusic = { ...(rawStyle.music as Record<string, unknown>) };
      if (typeof rawMusic.pack === 'string') {
        rawMusic.pack = normalizeStylePackId(rawMusic.pack);
      }
      rawStyle.music = rawMusic;
    }
    scriptSourceObj.style = rawStyle;
  }

  if (Array.isArray(scriptSourceObj.shots)) {
    scriptSourceObj.shots = scriptSourceObj.shots.map((rawShot) => {
      if (!rawShot || typeof rawShot !== 'object' || Array.isArray(rawShot)) return rawShot;
      const copy = { ...(rawShot as Record<string, unknown>) };
      if (typeof copy.look === 'string') {
        copy.look = normalizeStylePackId(copy.look);
      }
      if (Array.isArray(copy.sfx)) {
        copy.sfx = copy.sfx.map((cueItem) => {
          if (!cueItem || typeof cueItem !== 'object' || Array.isArray(cueItem)) return cueItem;
          const cueCopy = { ...(cueItem as Record<string, unknown>) };
          if (typeof cueCopy.cue === 'string') {
            cueCopy.cue = normalizeStylePackId(cueCopy.cue);
          }
          return cueCopy;
        });
      }
      return copy;
    });
  }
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

  // Hỗ trợ đọc trường "style" & "claims" ở cấp gốc khi nạp project.json hoặc bundle v3.2
  if (rootObj.style && !scriptSourceObj.style) {
    scriptSourceObj.style = rootObj.style;
  }
  if (Array.isArray(rootObj.claims) && !scriptSourceObj.claims) {
    scriptSourceObj.claims = rootObj.claims;
  }

  // Chuẩn hóa alias có dấu chấm (vd: "camera.dynamic-basic" -> "camera-dynamic-basic")
  preprocessIncomingStyleAliases(scriptSourceObj);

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

  // Kiểm duyệt tính hợp lệ & nhất quán của Style Pack:
  // Nếu kịch bản mới không khai báo style riêng, đặt lại về classic sạch (chỉ giữ sceneQuality/autoDirect)
  // để tránh hiệu ứng ánh sáng/bộ lọc của video cũ bị ám sang video mới.
  const effectiveStyle = normalizeProjectStyleConfig(
    script.style ?? {
      ...DEFAULT_PROJECT_STYLE,
      sceneQuality: project.style?.sceneQuality ?? DEFAULT_PROJECT_STYLE.sceneQuality,
      autoDirect: project.style?.autoDirect ?? DEFAULT_PROJECT_STYLE.autoDirect,
    },
  );
  const styleResolution = resolveProjectStyles(script, effectiveStyle);
  for (const styleErr of styleResolution.errors) {
    errors.push(styleErr.message);
  }
  for (const styleWarn of styleResolution.warnings) {
    warnings.push(styleWarn.message);
  }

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

  const finalCharacters = Array.from(finalCharMap.values());
  const sceneWarnings = validateSceneLogic(script, finalCharacters, {
    enhanced: styleResolution.config.sceneQuality === 'enhanced',
  });
  for (const sw of sceneWarnings.slice(0, 8)) {
    warnings.push(`${sw.message} (${sw.suggestion})`);
  }

  // Kiểm tra chuẩn mật độ lời thoại 85–220 từ/phút & cấu trúc Mở đầu / Kết thúc đăng ký kênh
  const pacingCheck = analyzeScriptPacingAndStructure(script);
  if (script.shots.length >= 3 && !pacingCheck.withinWpmRange) {
    warnings.push(
      `Tốc độ lời thoại ước tính ~${pacingCheck.estimatedWpm} từ/phút (${pacingCheck.totalWords} từ) nằm ngoài ngưỡng chuẩn ${SCRIPT_WPM_MIN}–${SCRIPT_WPM_MAX} từ/phút (khuyên dùng ${SCRIPT_WPM_SWEET_MIN}–${SCRIPT_WPM_SWEET_MAX} từ/phút để giọng đọc chậm rãi và rõ chữ).`,
    );
  }
  if (script.shots.length >= 2 && !pacingCheck.hasIntroOpening) {
    warnings.push(
      `Cảnh mở đầu (${script.shots[0]?.id ?? 'SH001'}) nên có lời chào/giới thiệu chủ đề rõ ràng ngay những giây đầu.`,
    );
  }
  if (script.shots.length >= 2 && !pacingCheck.hasSubscribeOutro) {
    warnings.push(
      `Cảnh kết thúc (${script.shots[script.shots.length - 1]?.id ?? 'cuối'}) chưa có lời kêu gọi "đăng ký kênh để đón xem tập mới nhất".`,
    );
  }

  return {
    ok: true,
    script,
    style: styleResolution.config,
    characters: finalCharacters,
    createdCharacterIds,
    customBackgroundCount,
    customObjectCount,
    errors: [],
    warnings,
  };
}
