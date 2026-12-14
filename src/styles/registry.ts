import { StylePackManifestSchema, type StylePackKind, type StylePackManifest } from '../shared/schemas';
import { CLASSIC_LOOK_ADAPTER } from './looks/classic';
import { CROSSHATCH_LOOK_ADAPTER } from './looks/crosshatch';
import { DIAGRAM_MATH_LOOK_ADAPTER } from './looks/diagramMath';
import { PAINTED_DEPTH_LOOK_ADAPTER } from './looks/paintedDepth';
import { PAPER_CUT_LOOK_ADAPTER } from './looks/paperCut';
import { RISO_LOOK_ADAPTER } from './looks/riso';
import type { LookAdapter, SceneType, StyleConsistencyWarning } from './types';

/**
 * Chuẩn hóa ID gói phong cách: hỗ trợ bí danh dùng dấu chấm (vd: "camera.dynamic-basic")
 * chuyển về kebab-case chuẩn ("camera-dynamic-basic") để tương thích hoàn toàn với KebabIdSchema.
 */
export function normalizeStylePackId(rawId: string): string {
  return rawId
    .trim()
    .toLowerCase()
    .replace(/[._\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export interface PlannedLookRoadmapItem {
  id: string;
  name: string;
  description: string;
  accentHex: string;
  stageLabel: string;
  tier: 1 | 2 | 3;
}

/**
 * Danh mục Look theo lộ trình đã duyệt trong docs/STYLE_PACK_DESIGN.md.
 * Khi một Look được đăng ký thật vào StylePackRegistry ở GĐ 4 / GĐ 9, UI tự động chuyển nó sang mục hoạt động.
 */
export const PLANNED_LOOK_ROADMAP: readonly PlannedLookRoadmapItem[] = [
  {
    id: 'paper-cut',
    name: 'Giấy cắt lớp (Paper-cut)',
    description: 'Cắt lớp thủ công với viền giấy, bóng đổ tầng và rung nét nhịp 2s.',
    accentHex: '#F59E0B',
    stageLabel: 'Giai đoạn 4',
    tier: 1,
  },
  {
    id: 'diagram-math',
    name: 'Bảng sơ đồ & Toán học',
    description: 'Nền bảng tối, lưới tọa độ sắc nét và hệ màu dữ liệu dễ đọc.',
    accentHex: '#29ABCA',
    stageLabel: 'Giai đoạn 4',
    tier: 1,
  },
  {
    id: 'riso',
    name: 'In Risograph 3 bản mực',
    description: 'Hiệu ứng halftone chấm, lệch bản mực nhẹ và hạt giấy cổ điển.',
    accentHex: '#EC4899',
    stageLabel: 'Giai đoạn 4',
    tier: 1,
  },
  {
    id: 'painted-depth',
    name: 'Chiều sâu 2.5D (Painted Depth)',
    description: 'Nhân vật 2D trong không gian đa lớp parallax, sàn phối cảnh và ánh sáng ấm.',
    accentHex: '#FB923C',
    stageLabel: 'Giai đoạn 9',
    tier: 3,
  },
];

const BASELINE_PACK_MANIFESTS: StylePackManifest[] = [
  // ======================== CAMERA PACKS (4) ========================
  StylePackManifestSchema.parse({
    id: 'camera-static-clean',
    kind: 'camera',
    name: 'Máy quay tiêu chuẩn',
    description: 'Giữ nguyên hành vi máy quay theo từng cảnh trong kịch bản (static, zoom, pan, shake).',
    slot: 'exclusive',
    pairsWellWith: ['classic'],
    params: { sampleMove: 'static' },
    preview: { accentHex: '#60A5FA', badge: 'Mặc định' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio built-in camera pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'camera-dynamic-basic',
    kind: 'camera',
    name: 'Máy quay linh hoạt',
    description: 'Ưu tiên chuyển động drift nhẹ và push-in nhấn nhịp cho video ngắn dọc 9:16.',
    slot: 'exclusive',
    pairsWellWith: ['classic', 'caption-karaoke'],
    params: { sampleMove: 'zoom-in' },
    preview: { accentHex: '#38BDF8', badge: 'Shorts' },
    license: {
      spdx: 'MIT',
      attribution: 'Adapted from fahniazz/claude-shorts-skills camera recipes',
      sourceUrl: 'https://github.com/fahniazz/claude-shorts-skills',
    },
  }),
  StylePackManifestSchema.parse({
    id: 'camera-documentary-drift',
    kind: 'camera',
    name: 'Trôi máy phim tài liệu',
    description: 'Nhịp trôi êm ái và thu phóng chậm, phù hợp giải thích kiến thức và kể chuyện sâu.',
    slot: 'exclusive',
    pairsWellWith: ['classic', 'music-warm-ambient', 'caption-math-plate'],
    params: { sampleMove: 'pan-right' },
    preview: { accentHex: '#34D399' },
    license: {
      spdx: 'MIT',
      attribution: 'Adapted from fahniazz/claude-shorts-skills documentary drift preset',
      sourceUrl: 'https://github.com/fahniazz/claude-shorts-skills',
    },
  }),
  StylePackManifestSchema.parse({
    id: 'camera-punchy-shorts',
    kind: 'camera',
    name: 'Cắt nhịp mạnh (Punchy Shorts)',
    description: 'Lia nhanh whip-pan và đẩy khung dứt khoát cho video mẹo vặt, hài hước nhịp nhanh.',
    slot: 'exclusive',
    conflictsWith: ['caption-math-plate', 'mental-wellness'],
    pairsWellWith: ['caption-karaoke', 'music-upbeat-story'],
    limitations: ['Nhịp lia nhanh có thể làm khó đọc các bảng số liệu dày chữ.'],
    params: { sampleMove: 'zoom-out' },
    preview: { accentHex: '#F97316', badge: 'Nhịp nhanh' },
    license: {
      spdx: 'MIT',
      attribution: 'Adapted from fahniazz/claude-shorts-skills punchy shorts pacing',
      sourceUrl: 'https://github.com/fahniazz/claude-shorts-skills',
    },
  }),

  // ======================== CAPTION PACKS (6) ========================
  StylePackManifestSchema.parse({
    id: 'caption-bold-outline',
    kind: 'caption',
    name: 'Chữ vàng viền đậm',
    description: 'Kiểu phụ đề mặc định sắc nét, nổi bật và dễ đọc trên màn hình điện thoại.',
    slot: 'exclusive',
    pairsWellWith: ['classic'],
    params: { captionStyle: 'bold-outline' },
    preview: { accentHex: '#FACC15', badge: 'Mặc định' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio built-in caption style' },
  }),
  StylePackManifestSchema.parse({
    id: 'caption-classic-box',
    kind: 'caption',
    name: 'Hộp nền tối bo tròn',
    description: 'Phụ đề chữ trắng nằm gọn trong khung nền tối bo góc, độ tương phản ổn định.',
    slot: 'exclusive',
    params: { captionStyle: 'classic-box' },
    preview: { accentHex: '#94A3B8' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio built-in caption style' },
  }),
  StylePackManifestSchema.parse({
    id: 'caption-minimal-bar',
    kind: 'caption',
    name: 'Dải chữ tối giản',
    description: 'Thanh phụ đề mảnh nhẹ, giữ tối đa diện tích cho bối cảnh và biểu đồ.',
    slot: 'exclusive',
    params: { captionStyle: 'minimal-bar' },
    preview: { accentHex: '#CBD5E1' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio built-in caption style' },
  }),
  StylePackManifestSchema.parse({
    id: 'caption-karaoke',
    kind: 'caption',
    name: 'Karaoke từng từ (Tiếng Việt)',
    description: 'Nhấn màu từng từ theo nhịp đọc tiếng Việt trong vùng an toàn Shorts/TikTok.',
    slot: 'exclusive',
    pairsWellWith: ['camera-dynamic-basic', 'camera-punchy-shorts'],
    params: { captionStyle: 'karaoke' },
    preview: { accentHex: '#FDE047', badge: 'v3.2' },
    license: {
      spdx: 'MIT',
      attribution: 'Inspired by fahniazz/claude-shorts-skills captions rules',
      sourceUrl: 'https://github.com/fahniazz/claude-shorts-skills',
    },
  }),
  StylePackManifestSchema.parse({
    id: 'caption-paper-tag',
    kind: 'caption',
    name: 'Nhãn giấy thủ công',
    description: 'Khung phụ đề dạng thẻ giấy sáng có viền mực nhẹ, hợp phong cách cắt giấy.',
    slot: 'exclusive',
    pairsWellWith: ['paper-cut'],
    params: { captionStyle: 'paper-tag' },
    preview: { accentHex: '#F59E0B', badge: 'v3.2' },
    license: {
      spdx: 'MIT',
      attribution: 'Inspired by cth9191/animate cut-paper hand-lettered tags',
      sourceUrl: 'https://github.com/cth9191/animate',
    },
  }),
  StylePackManifestSchema.parse({
    id: 'caption-math-plate',
    kind: 'caption',
    name: 'Bảng chữ giải thích',
    description: 'Khung chữ gọn gàng mang phong cách bài giảng số liệu và kiến thức ngắn.',
    slot: 'exclusive',
    conflictsWith: ['camera-punchy-shorts'],
    pairsWellWith: ['diagram-math', 'camera-documentary-drift'],
    params: { captionStyle: 'math-plate' },
    preview: { accentHex: '#29ABCA', badge: 'v3.2' },
    license: {
      spdx: 'MIT',
      attribution: 'Inspired by cth9191/animate math style typography',
      sourceUrl: 'https://github.com/cth9191/animate',
    },
  }),

  // ======================== MUSIC PACKS (5) ========================
  StylePackManifestSchema.parse({
    id: 'music-none',
    kind: 'music',
    name: 'Không dùng nhạc nền',
    description: 'Chỉ giữ lời thoại và hiệu ứng âm thanh (nếu bật).',
    slot: 'exclusive',
    params: { bpm: 0, legacyMusicId: 'none' },
    preview: { accentHex: '#64748B' },
    license: { spdx: 'CC0-1.0', attribution: 'Procedural silence' },
  }),
  StylePackManifestSchema.parse({
    id: 'music-lofi-daily',
    kind: 'music',
    name: 'Nhịp đời sống nhẹ (Lo-fi)',
    description: 'Nhạc nền tạo bằng mã tất định, gần gũi cho chủ đề đời sống (88 BPM).',
    slot: 'exclusive',
    params: { bpm: 88, legacyMusicId: 'lofi-daily' },
    preview: { accentHex: '#38BDF8', badge: 'Mặc định' },
    license: { spdx: 'CC0-1.0', attribution: 'Cartoon Studio procedural synth' },
  }),
  StylePackManifestSchema.parse({
    id: 'music-upbeat-story',
    kind: 'music',
    name: 'Năng lượng tươi sáng',
    description: 'Nhạc nền vui tươi, tiết tấu nhanh cho câu chuyện hài hước & mẹo vặt (112 BPM).',
    slot: 'exclusive',
    conflictsWith: ['mental-wellness'],
    params: { bpm: 112, legacyMusicId: 'upbeat-story' },
    preview: { accentHex: '#22C55E' },
    license: { spdx: 'CC0-1.0', attribution: 'Cartoon Studio procedural synth' },
  }),
  StylePackManifestSchema.parse({
    id: 'music-warm-ambient',
    kind: 'music',
    name: 'Trầm ấm phân tích',
    description: 'Nhạc nền ấm áp, ít xung đột giọng đọc cho giải thích và số liệu (78 BPM).',
    slot: 'exclusive',
    params: { bpm: 78, legacyMusicId: 'calm-finance' },
    preview: { accentHex: '#F59E0B' },
    license: { spdx: 'CC0-1.0', attribution: 'Cartoon Studio procedural synth' },
  }),
  StylePackManifestSchema.parse({
    id: 'music-dramatic-tension',
    kind: 'music',
    name: 'Kịch tính & Bí ẩn',
    description: 'Nhịp trầm dồn nhẹ cho câu chuyện bước ngoặt, lịch sử hoặc lật kèo sự thật (96 BPM).',
    slot: 'exclusive',
    conflictsWith: ['mental-wellness'],
    params: { bpm: 96, legacyMusicId: 'calm-finance' },
    preview: { accentHex: '#A855F7', badge: 'v3.2' },
    license: { spdx: 'CC0-1.0', attribution: 'Cartoon Studio procedural synth' },
  }),

  // ======================== TOPIC PACKS (9) ========================
  StylePackManifestSchema.parse({
    id: 'personal-finance',
    kind: 'topic',
    name: 'Tài chính cá nhân & Chi tiêu',
    description: 'Thói quen tiết kiệm, quản lý ngân sách gia đình và bài toán thu nhập hàng ngày.',
    slot: 'exclusive',
    pairsWellWith: ['problem-agitate-solve', 'music-warm-ambient', 'classic'],
    params: {
      disclaimerNote:
        'Chỉ chia sẻ thói quen/kỹ năng quản lý chi tiêu đời sống; KHÔNG đưa lời khuyên đầu tư hay cam kết lợi nhuận; ghi chú thông tin mang tính tham khảo.',
    },
    preview: { accentHex: '#22C55E', sampleBackgroundId: 'apartment', badge: 'Mặc định' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'housing-living',
    kind: 'topic',
    name: 'Nhà ở, thuê trọ & Không gian sống',
    description: 'Kinh nghiệm chọn phòng trọ, sắp xếp góc sống gọn gàng và tối ưu chi phí sinh hoạt.',
    slot: 'exclusive',
    pairsWellWith: ['problem-agitate-solve', 'music-lofi-daily'],
    params: {
      disclaimerNote: 'Không tư vấn tranh chấp pháp lý hợp đồng chuyên sâu; tập trung kinh nghiệm thực tế đời sống.',
    },
    preview: { accentHex: '#38BDF8', sampleBackgroundId: 'living-room' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'career-skills',
    kind: 'topic',
    name: 'Việc làm, nghề nghiệp & Kỹ năng',
    description: 'Kỹ năng giao tiếp công sở, học nghề, phỏng vấn và quản lý thời gian hiệu quả.',
    slot: 'exclusive',
    pairsWellWith: ['evolution-ladder', 'music-upbeat-story'],
    params: {
      disclaimerNote: 'Tránh cam kết thu nhập tuyệt đối; nêu rõ bối cảnh ví dụ minh họa.',
    },
    preview: { accentHex: '#60A5FA', sampleBackgroundId: 'office' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'relationships',
    kind: 'topic',
    name: 'Quan hệ gia đình, bạn bè & Giao tiếp',
    description: 'Những tình huống ứng xử tinh tế, lắng nghe và giữ kết nối trong gia đình, bạn bè.',
    slot: 'exclusive',
    pairsWellWith: ['true-process-beats', 'music-lofi-daily'],
    params: {
      disclaimerNote: 'Ngôn ngữ tích cực, tôn trọng, tránh kích động tranh cãi cực đoan.',
    },
    preview: { accentHex: '#F472B6', sampleBackgroundId: 'cafe' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'life-hacks',
    kind: 'topic',
    name: 'Mẹo vặt cuộc sống hàng ngày',
    description: 'Mẹo nhỏ tiết kiệm thời gian, giữ đồ bền đẹp và xử lý tình huống quen thuộc ở nhà.',
    slot: 'exclusive',
    pairsWellWith: ['weird-choice-right', 'camera-punchy-shorts', 'music-upbeat-story'],
    params: {
      disclaimerNote: 'Không hướng dẫn thao tác nguy hiểm điện/hóa chất; ưu tiên mẹo an toàn, dễ kiểm chứng.',
    },
    preview: { accentHex: '#FBBF24', sampleBackgroundId: 'living-room' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'bite-knowledge',
    kind: 'topic',
    name: 'Kiến thức ngắn (Lịch sử & Khoa học vui)',
    description: 'Giải mã hiện tượng tự nhiên, phát minh hoặc câu chuyện lịch sử ngắn gọn, dễ hiểu.',
    slot: 'exclusive',
    pairsWellWith: ['myth-vs-fact', 'caption-math-plate', 'music-warm-ambient'],
    params: {
      disclaimerNote:
        'Mọi mốc năm, số liệu, tên nhân vật phải ghi vào claims[] với verified: false để người dùng kiểm chứng nguồn; tuyệt đối không tự bịa URL/nguồn.',
    },
    preview: { accentHex: '#29ABCA', sampleBackgroundId: 'studio-board' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'everyday-tech',
    kind: 'topic',
    name: 'Công nghệ đời thường & An toàn số',
    description: 'Dùng điện thoại thông minh an toàn, tránh lừa đảo mạng và tận dụng công cụ hữu ích.',
    slot: 'exclusive',
    pairsWellWith: ['myth-vs-fact', 'camera-dynamic-basic'],
    params: {
      disclaimerNote: 'Tránh hướng dẫn bẻ khóa hay xâm phạm quyền riêng tư; tập trung sử dụng an toàn, hiệu quả.',
    },
    preview: { accentHex: '#818CF8', sampleBackgroundId: 'office' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'budget-travel',
    kind: 'topic',
    name: 'Du lịch tiết kiệm & Trải nghiệm Việt Nam',
    description: 'Lịch trình đi chơi gọn nhẹ, ẩm thực địa phương và cách tối ưu chi phí chuyến đi.',
    slot: 'exclusive',
    pairsWellWith: ['evolution-ladder', 'music-upbeat-story'],
    params: {
      disclaimerNote: 'Mọi giá vé/chi phí phải ghi rõ mang tính tham khảo theo thời điểm và đưa vào claims[].',
    },
    preview: { accentHex: '#34D399', sampleBackgroundId: 'street' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),
  StylePackManifestSchema.parse({
    id: 'mental-wellness',
    kind: 'topic',
    name: 'Sức khỏe tinh thần đời sống',
    description: 'Thói quen nghỉ ngơi, giảm căng thẳng công việc và cân bằng nhịp sống hằng ngày.',
    slot: 'exclusive',
    conflictsWith: ['music-upbeat-story', 'music-dramatic-tension', 'camera-punchy-shorts'],
    pairsWellWith: ['true-process-beats', 'music-warm-ambient', 'camera-documentary-drift'],
    params: {
      disclaimerNote:
        'KHÔNG chẩn đoán y khoa, không thay thế bác sĩ hay chuyên gia tâm lý; chỉ chia sẻ thói quen thư giãn và cân bằng đời sống.',
    },
    preview: { accentHex: '#2DD4BF', sampleBackgroundId: 'park' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio topic pack' },
  }),

  // ======================== STORY FORMULA PACKS (5) ========================
  StylePackManifestSchema.parse({
    id: 'problem-agitate-solve',
    kind: 'storyFormula',
    name: 'Vấn đề → Xoáy sâu → Giải pháp',
    description: 'Mở đầu bằng tình huống quen thuộc, chỉ ra hệ quả bằng số liệu và chốt giải pháp áp dụng ngay.',
    slot: 'exclusive',
    pairsWellWith: ['personal-finance', 'housing-living'],
    preview: { accentHex: '#3B82F6', badge: 'Mặc định' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio story formula' },
  }),
  StylePackManifestSchema.parse({
    id: 'weird-choice-right',
    kind: 'storyFormula',
    name: 'Lựa chọn ngược đời → Hóa ra đúng',
    description: 'Hook 3 giây bằng hành động tưởng vô lý → Bị chê cười → Diễn biến bất ngờ → Lý giải trực quan.',
    slot: 'exclusive',
    pairsWellWith: ['life-hacks', 'bite-knowledge'],
    preview: { accentHex: '#F59E0B' },
    license: {
      spdx: 'MIT',
      attribution: 'Adapted from fahniazz/claude-shorts-skills Formula B',
      sourceUrl: 'https://github.com/fahniazz/claude-shorts-skills',
    },
  }),
  StylePackManifestSchema.parse({
    id: 'evolution-ladder',
    kind: 'storyFormula',
    name: 'Thang tiến hóa từng nấc',
    description: 'Cách làm sơ khai → Gặp trở ngại → Nâng cấp dần 3–4 nấc → Bước ngoặt ẩn → Kết quả hoàn chỉnh.',
    slot: 'exclusive',
    pairsWellWith: ['career-skills', 'budget-travel'],
    preview: { accentHex: '#22C55E' },
    license: {
      spdx: 'MIT',
      attribution: 'Adapted from fahniazz/claude-shorts-skills Formula C',
      sourceUrl: 'https://github.com/fahniazz/claude-shorts-skills',
    },
  }),
  StylePackManifestSchema.parse({
    id: 'true-process-beats',
    kind: 'storyFormula',
    name: 'Tiến trình thật → Biến cố → Kết nối',
    description: 'Khởi đầu tĩnh → Dựng bối cảnh → Chuyển hóa → Nhịp cao trào → Khoảng lặng biến cố → Kết ấm áp.',
    slot: 'exclusive',
    pairsWellWith: ['relationships', 'mental-wellness'],
    preview: { accentHex: '#EC4899' },
    license: {
      spdx: 'MIT',
      attribution: 'Adapted from cth9191/animate grammar/STORY.md',
      sourceUrl: 'https://github.com/cth9191/animate',
    },
  }),
  StylePackManifestSchema.parse({
    id: 'myth-vs-fact',
    kind: 'storyFormula',
    name: 'Lầm tưởng phổ biến vs Sự thật',
    description: 'Đặt câu hỏi phá vỡ hiểu nhầm quen thuộc → So sánh trực quan (compare) → Cách hiểu đúng áp dụng ngay.',
    slot: 'exclusive',
    pairsWellWith: ['bite-knowledge', 'everyday-tech'],
    preview: { accentHex: '#29ABCA' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio story formula' },
  }),

  // ======================== WEATHER FX PACKS (6, additive) ========================
  StylePackManifestSchema.parse({
    id: 'fx-rain',
    kind: 'fx',
    name: 'Mưa rơi',
    description: 'Hạt mưa xiên tất định theo seed.',
    slot: 'additive',
    preview: { accentHex: '#38BDF8' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio procedural weather FX' },
  }),
  StylePackManifestSchema.parse({
    id: 'fx-snow',
    kind: 'fx',
    name: 'Tuyết rơi',
    description: 'Bông tuyết rơi lượn sin nhẹ nhàng theo seed.',
    slot: 'additive',
    preview: { accentHex: '#E2E8F0' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio procedural weather FX' },
  }),
  StylePackManifestSchema.parse({
    id: 'fx-leaves',
    kind: 'fx',
    name: 'Lá bay',
    description: 'Lá vàng hoặc lá phượng xoay nhẹ trong gió.',
    slot: 'additive',
    preview: { accentHex: '#F97316' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio procedural weather FX' },
  }),
  StylePackManifestSchema.parse({
    id: 'fx-sunbeams',
    kind: 'fx',
    name: 'Tia nắng ấm',
    description: 'Các dải nắng xiên dịu tạo chiều sâu không gian.',
    slot: 'additive',
    preview: { accentHex: '#FBBF24' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio procedural weather FX' },
  }),
  StylePackManifestSchema.parse({
    id: 'fx-fireworks',
    kind: 'fx',
    name: 'Pháo hoa lễ hội',
    description: 'Chùm pháo hoa nổ theo chu kỳ tất định cho cảnh chúc mừng.',
    slot: 'additive',
    preview: { accentHex: '#EC4899' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio procedural weather FX' },
  }),
  StylePackManifestSchema.parse({
    id: 'fx-night-vignette',
    kind: 'fx',
    name: 'Bóng đêm & Đèn ấm',
    description: 'Phủ tối viền khung cùng điểm sáng ấm áp buổi tối.',
    slot: 'additive',
    preview: { accentHex: '#6366F1' },
    license: { spdx: 'INTERNAL', attribution: 'Cartoon Studio procedural weather FX' },
  }),
];

/**
 * Sổ đăng ký trung tâm cho toàn bộ Style Pack (Look, Camera, Caption, Music, FX, Topic, StoryFormula...).
 * Mọi gói đăng ký đều đi qua Zod StylePackManifestSchema.
 */
export class StylePackRegistry {
  private readonly manifests = new Map<string, StylePackManifest>();
  private readonly looks = new Map<string, LookAdapter>();

  constructor() {
    this.registerLook(CLASSIC_LOOK_ADAPTER);
    this.registerLook(PAPER_CUT_LOOK_ADAPTER);
    this.registerLook(DIAGRAM_MATH_LOOK_ADAPTER);
    this.registerLook(RISO_LOOK_ADAPTER);
    this.registerLook(PAINTED_DEPTH_LOOK_ADAPTER);
    this.registerLook(CROSSHATCH_LOOK_ADAPTER);
    for (const manifest of BASELINE_PACK_MANIFESTS) {
      this.registerManifest(manifest);
    }
  }

  registerManifest(manifest: StylePackManifest): void {
    const parsed = StylePackManifestSchema.parse(manifest);
    this.manifests.set(parsed.id, parsed);
  }

  registerLook(adapter: LookAdapter): void {
    const parsed = StylePackManifestSchema.parse(adapter.manifest);
    if (parsed.kind !== 'look') {
      throw new Error(`LookAdapter "${parsed.id}" phải có kind = "look" (nhận được "${parsed.kind}").`);
    }
    this.manifests.set(parsed.id, parsed);
    this.looks.set(parsed.id, { ...adapter, manifest: parsed });
  }

  getManifest(id: string): StylePackManifest | undefined {
    const norm = normalizeStylePackId(id);
    return this.manifests.get(norm);
  }

  getLook(id: string): LookAdapter | undefined {
    const norm = normalizeStylePackId(id);
    return this.looks.get(norm);
  }

  getDefaultLook(): LookAdapter {
    return this.looks.get('classic') ?? CLASSIC_LOOK_ADAPTER;
  }

  hasLook(id: string): boolean {
    return this.looks.has(normalizeStylePackId(id));
  }

  listByKind(kind: StylePackKind, sceneType?: SceneType): StylePackManifest[] {
    const items = Array.from(this.manifests.values()).filter((m) => m.kind === kind);
    if (!sceneType) return items;
    return items.filter((m) => m.sceneTypes.includes(sceneType));
  }

  listLooks(): LookAdapter[] {
    return Array.from(this.looks.values());
  }

  listAll(): StylePackManifest[] {
    return Array.from(this.manifests.values());
  }

  /**
   * Kiểm tra xung đột (conflictsWith), thiếu phụ thuộc (requires) và giới hạn (limitations)
   * trên một tập hợp ID gói người dùng đang chọn.
   */
  validatePackCombination(packIds: readonly string[]): StyleConsistencyWarning[] {
    const normalized = Array.from(new Set(packIds.map(normalizeStylePackId).filter(Boolean)));
    const selectedSet = new Set(normalized);
    const warnings: StyleConsistencyWarning[] = [];
    const seenPairs = new Set<string>();

    for (const id of normalized) {
      const manifest = this.manifests.get(id);
      if (!manifest) continue;

      for (const conflictId of manifest.conflictsWith) {
        if (selectedSet.has(conflictId)) {
          const pairKey = [id, conflictId].sort().join('::');
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            const other = this.manifests.get(conflictId);
            warnings.push({
              code: 'PACK_CONFLICT',
              severity: 'warn',
              packId: id,
              message: `Gói "${manifest.name}" (${id}) kém tương thích với "${other?.name ?? conflictId}" (${conflictId}).`,
            });
          }
        }
      }

      for (const reqId of manifest.requires) {
        if (!selectedSet.has(reqId)) {
          warnings.push({
            code: 'PACK_MISSING_REQUIREMENT',
            severity: 'warn',
            packId: id,
            message: `Gói "${manifest.name}" (${id}) khuyến nghị đi kèm gói "${reqId}".`,
          });
        }
      }

      for (const lim of manifest.limitations) {
        warnings.push({
          code: 'PACK_LIMITATION',
          severity: 'warn',
          packId: id,
          message: `Lưu ý về "${manifest.name}": ${lim}`,
        });
      }
    }

    return warnings;
  }
}

export const defaultStyleRegistry = new StylePackRegistry();
