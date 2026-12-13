import type { Character, Project, Script, Settings } from './schemas';

export interface BackgroundAssetMeta {
  id: string;
  label: string;
  tags: string[];
  palette: {
    skyTop: string;
    skyBottom: string;
    wall: string;
    floor: string;
    accent: string;
  };
}

export interface PropAssetMeta {
  id: string;
  label: string;
  defaultScale: number;
  tags: string[];
}

export interface MusicAssetMeta {
  id: string;
  label: string;
  bpm: number;
  mood: string;
  license: string;
}

// 8 bối cảnh đời sống Việt Nam đăng ký chuẩn kebab-case
export const BACKGROUND_MANIFEST: readonly BackgroundAssetMeta[] = [
  {
    id: 'living-room',
    label: 'Phòng khách chung cư',
    tags: ['nhà', 'gia đình', 'trò chuyện'],
    palette: { skyTop: '#FDE68A', skyBottom: '#FEF3C7', wall: '#F5EFE6', floor: '#C8A98E', accent: '#D97706' },
  },
  {
    id: 'office',
    label: 'Văn phòng làm việc',
    tags: ['công sở', 'lương', 'tài chính'],
    palette: { skyTop: '#BFDBFE', skyBottom: '#EFF6FF', wall: '#E2E8F0', floor: '#94A3B8', accent: '#2563EB' },
  },
  {
    id: 'street',
    label: 'Phố phường Sài Gòn',
    tags: ['ngoài trời', 'giao thông', 'đời sống'],
    palette: { skyTop: '#60A5FA', skyBottom: '#DBEAFE', wall: '#FDE68A', floor: '#475569', accent: '#EF4444' },
  },
  {
    id: 'bank',
    label: 'Quầy giao dịch ngân hàng',
    tags: ['tiền', 'vay vốn', 'lãi suất'],
    palette: { skyTop: '#DCFCE7', skyBottom: '#F0FDF4', wall: '#E5E7EB', floor: '#CBD5E1', accent: '#059669' },
  },
  {
    id: 'apartment',
    label: 'Khu chung cư cao tầng',
    tags: ['bất động sản', 'mua nhà', 'đô thị'],
    palette: { skyTop: '#38BDF8', skyBottom: '#BAE6FD', wall: '#F1F5F9', floor: '#64748B', accent: '#0284C7' },
  },
  {
    id: 'cafe',
    label: 'Quán cà phê góc phố',
    tags: ['tâm sự', 'bạn bè', 'thư giãn'],
    palette: { skyTop: '#FDBA74', skyBottom: '#FFEDD5', wall: '#E7D3BE', floor: '#785A46', accent: '#92400E' },
  },
  {
    id: 'bedroom',
    label: 'Phòng trọ buổi tối',
    tags: ['suy tư', 'tính toán', 'tiết kiệm'],
    palette: { skyTop: '#1E293B', skyBottom: '#334155', wall: '#3B4258', floor: '#5B4B42', accent: '#F59E0B' },
  },
  {
    id: 'market',
    label: 'Chợ dân sinh',
    tags: ['chi tiêu', 'giá cả', 'sinh hoạt'],
    palette: { skyTop: '#FCD34D', skyBottom: '#FEF9C3', wall: '#FED7AA', floor: '#78716C', accent: '#EA580C' },
  },
  {
    id: 'studio-board',
    label: 'Bảng giải thích nguyên lý',
    tags: ['nguyên lý', 'sơ đồ', 'khoa học', 'tài chính'],
    palette: { skyTop: '#0F172A', skyBottom: '#1E293B', wall: '#111827', floor: '#0B1120', accent: '#38BDF8' },
  },
] as const;

// 24 đạo cụ vector (đời sống + giải thích nguyên lý / cơ chế)
export const PROP_MANIFEST: readonly PropAssetMeta[] = [
  { id: 'piggy-bank', label: 'Heo đất tiết kiệm', defaultScale: 1.0, tags: ['tiết kiệm', 'tiền'] },
  { id: 'house-model', label: 'Mô hình ngôi nhà', defaultScale: 1.1, tags: ['mua nhà', 'bất động sản'] },
  { id: 'coffee-cup', label: 'Ly cà phê sữa đá', defaultScale: 0.9, tags: ['đồ uống', 'quán'] },
  { id: 'laptop', label: 'Máy tính xách tay', defaultScale: 1.0, tags: ['văn phòng', 'tính toán'] },
  { id: 'wallet', label: 'Ví tiền mỏng', defaultScale: 0.95, tags: ['tiền', 'chi tiêu'] },
  { id: 'bank-card', label: 'Thẻ ngân hàng', defaultScale: 0.9, tags: ['ngân hàng', 'lương'] },
  { id: 'gold-bar', label: 'Thỏi vàng 9999', defaultScale: 0.95, tags: ['đầu tư', 'tích lũy'] },
  { id: 'motorbike', label: 'Xe máy', defaultScale: 1.2, tags: ['di chuyển', 'phố'] },
  { id: 'calendar', label: 'Tờ lịch tháng', defaultScale: 0.95, tags: ['thời gian', 'kỳ lương'] },
  { id: 'chart-up', label: 'Biểu đồ tăng giá', defaultScale: 1.1, tags: ['lạm phát', 'tăng trưởng'] },
  { id: 'chart-down', label: 'Biểu đồ giảm sút', defaultScale: 1.1, tags: ['rủi ro', 'cắt giảm'] },
  { id: 'smartphone', label: 'Điện thoại thông minh', defaultScale: 0.85, tags: ['ứng dụng', 'ngân hàng'] },
  { id: 'document', label: 'Hợp đồng vay vốn', defaultScale: 0.95, tags: ['giấy tờ', 'pháp lý'] },
  { id: 'keys', label: 'Chùm chìa khóa nhà', defaultScale: 0.9, tags: ['nhà mới', 'ước mơ'] },
  { id: 'clock', label: 'Đồng hồ treo tường', defaultScale: 0.95, tags: ['thời gian', 'chờ đợi'] },
  { id: 'shopping-bag', label: 'Túi đi chợ', defaultScale: 1.0, tags: ['chi tiêu', 'siêu thị'] },
  { id: 'bowl-pho', label: 'Tô phở nóng', defaultScale: 0.95, tags: ['ăn uống', 'đời sống'] },
  { id: 'calculator', label: 'Máy tính cầm tay', defaultScale: 0.9, tags: ['tính toán', 'ngân sách'] },
  { id: 'gear', label: 'Bánh răng cơ chế', defaultScale: 1.0, tags: ['nguyên lý', 'kỹ thuật', 'chuyển động'] },
  { id: 'lightbulb', label: 'Bóng đèn ý tưởng', defaultScale: 1.0, tags: ['giải thích', 'ý tưởng', 'điện'] },
  { id: 'arrow-right', label: 'Mũi tên chuyển luồng', defaultScale: 1.0, tags: ['quy trình', 'hướng', 'nguyên lý'] },
  { id: 'coin-stack', label: 'Chồng đồng xu', defaultScale: 1.0, tags: ['tiền', 'dòng tiền', 'lãi kép'] },
  { id: 'atom', label: 'Mô hình nguyên tử', defaultScale: 1.0, tags: ['khoa học', 'vật lý', 'nguyên lý'] },
  { id: 'battery', label: 'Pin năng lượng', defaultScale: 1.0, tags: ['năng lượng', 'kỹ thuật', 'điện'] },
] as const;

export const MUSIC_MANIFEST: readonly MusicAssetMeta[] = [
  { id: 'none', label: 'Không dùng nhạc nền', bpm: 0, mood: 'Tĩnh lặng', license: 'CC0' },
  { id: 'lofi-daily', label: 'Nhịp đời sống nhẹ (Lo-fi)', bpm: 88, mood: 'Gần gũi, kể chuyện', license: 'Procedural CC0 (Tích hợp sẵn)' },
  { id: 'upbeat-story', label: 'Năng lượng tươi sáng', bpm: 112, mood: 'Hài hước, nhanh', license: 'Procedural CC0 (Tích hợp sẵn)' },
  { id: 'calm-finance', label: 'Phân tích trầm ấm', bpm: 78, mood: 'Điềm tĩnh, số liệu', license: 'Procedural CC0 (Tích hợp sẵn)' },
] as const;

export const BACKGROUND_IDS = BACKGROUND_MANIFEST.map((b) => b.id);
export const PROP_IDS = PROP_MANIFEST.map((p) => p.id);

export const EMOTION_LABELS: Record<string, string> = {
  neutral: 'Bình thường',
  happy: 'Vui vẻ',
  sad: 'Buồn bã',
  worried: 'Lo lắng',
  surprised: 'Ngạc nhiên',
  angry: 'Bức xúc',
  thinking: 'Suy ngẫm',
};

export const POSE_LABELS: Record<string, string> = {
  idle: 'Đứng tự nhiên',
  talk: 'Đang nói chuyện',
  point: 'Chỉ tay nhấn mạnh',
  shrug: 'Nhún vai bất lực',
  'walk-1': 'Bước đi trái',
  'walk-2': 'Bước đi phải',
  sit: 'Ngồi thư giãn',
  think: 'Chống cằm suy nghĩ',
};

export const CAMERA_LABELS: Record<string, string> = {
  static: 'Cố định',
  'zoom-in': 'Phóng to chậm',
  'zoom-out': 'Thu nhỏ dần',
  'pan-left': 'Lia sang trái',
  'pan-right': 'Lia sang phải',
  shake: 'Rung nhấn mạnh',
};

export const TRANSITION_LABELS: Record<string, string> = {
  cut: 'Cắt trực tiếp',
  fade: 'Mờ dần (Fade)',
  slide: 'Trượt ngang (Slide)',
};

export const PROP_MOTION_LABELS: Record<string, string> = {
  none: 'Đứng yên',
  float: 'Lơ lửng nhẹ',
  spin: 'Xoay tròn liên tục',
  bounce: 'Nảy xuất hiện',
  pulse: 'Phóng thu nhịp nhấn',
  'move-to': 'Di chuyển A → B',
};

export const EXPLAINER_TYPE_LABELS: Record<string, string> = {
  counter: 'Số liệu tự chạy',
  'bar-chart': 'Biểu đồ cột động',
  'flow-steps': 'Sơ đồ quy trình từng bước',
  compare: 'Bảng so sánh 2 vế',
};

export const DEFAULT_SETTINGS: Settings = {
  width: 1080,
  height: 1920,
  fps: 30,
  geminiModel: 'gemini-4-hydrogen',
  ttsBaseUrl: 'http://127.0.0.1:8000',
  ttsPreferLocal: true,
  ttsFallbackGemini: true,
  ttsVoice: 'default',
  ttsSpeed: 1.0,
  lineGapMs: 300,
  shotTailMs: 400,
  minShotMs: 2000,
  musicId: 'lofi-daily',
  musicVolume: 0.18,
  loudnessTargetLufs: -14,
  captionsEnabled: true,
  captionStyle: 'bold-outline',
  showShotCodeHud: true,
  exportPreset: 'final-1080p',
  crf: 18,
  encoder: 'libx264',
};

export const STARTER_CHARACTERS: Character[] = [
  {
    id: 'minh-nv',
    name: 'Anh Minh',
    seed: 1042,
    ageGroup: 'adult',
    voiceId: 'default',
    parts: {
      hairStyle: 'short-neat',
      accessory: 'glasses',
    },
    palette: {
      skin: '#F3C6A5',
      hair: '#1F2937',
      shirt: '#2563EB',
      pants: '#334155',
      shoes: '#111827',
      accent: '#F59E0B',
    },
    proportions: {
      heightScale: 1.02,
      headScale: 1.0,
      shoulderScale: 1.02,
    },
  },
  {
    id: 'lan-nv',
    name: 'Chị Lan',
    seed: 2088,
    ageGroup: 'adult',
    voiceId: 'default',
    parts: {
      hairStyle: 'bob',
      accessory: 'none',
    },
    palette: {
      skin: '#F7D2B6',
      hair: '#3B2314',
      shirt: '#E11D48',
      pants: '#1E293B',
      shoes: '#475569',
      accent: '#38BDF8',
    },
    proportions: {
      heightScale: 0.96,
      headScale: 1.02,
      shoulderScale: 0.94,
    },
  },
];

// Kịch bản mẫu ~64 giây theo đúng phong cách "Lương 10 triệu có mua được nhà không?"
export const STARTER_SCRIPT: Script = {
  meta: {
    topic: 'Lương 10 triệu một tháng có mua được nhà ở thành phố không?',
    language: 'vi',
    targetDurationMs: 64000,
    seed: 2026,
  },
  shots: [
    {
      id: 'SH001',
      title: 'Câu hỏi mở đầu gây chú ý',
      backgroundId: 'apartment',
      characters: [
        { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'shrug', initialEmotion: 'worried' },
        { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'idle', initialEmotion: 'thinking' },
      ],
      props: [
        { propId: 'house-model', layer: 'mid', x: 540, y: 820, scale: 1.15, motion: 'float', startAtMs: 0 },
      ],
      lines: [
        {
          speaker: 'minh-nv',
          text: 'Lương mười triệu mỗi tháng, liệu bao giờ mới mua được một căn nhà ở thành phố hả Lan?',
          emotion: 'worried',
          pose: 'shrug',
        },
        {
          speaker: 'lan-nv',
          text: 'Nghe thì tưởng bất khả thi, nhưng cứ bấm máy tính ra con số thật trước đã nhé!',
          emotion: 'thinking',
          pose: 'point',
        },
      ],
      camera: 'zoom-in',
      transition: 'fade',
    },
    {
      id: 'SH002',
      title: 'Bóc tách chi phí hàng tháng (Biểu đồ động)',
      backgroundId: 'studio-board',
      characters: [],
      props: [
        { propId: 'calculator', layer: 'mid', x: 220, y: 1260, scale: 0.95, motion: 'bounce', startAtMs: 250 },
        { propId: 'coin-stack', layer: 'mid', x: 860, y: 1260, scale: 1.0, motion: 'float', startAtMs: 500 },
      ],
      explainer: {
        type: 'bar-chart',
        title: 'Chi tiêu hàng tháng trên mức lương 10 triệu',
        unit: 'tr',
        items: [
          { label: 'Phòng trọ & điện nước', value: 3.5, color: '#F97316' },
          { label: 'Ăn uống sinh hoạt', value: 3.0, color: '#EAB308' },
          { label: 'Xăng xe & phát sinh', value: 1.5, color: '#EC4899' },
          { label: 'Tiền dư tiết kiệm', value: 2.0, color: '#22C55E' },
        ],
      },
      lines: [
        {
          speaker: 'minh-nv',
          text: 'Tiền phòng trọ điện nước đã hết ba triệu rưỡi, ăn uống tiết kiệm lắm cũng mất ba triệu nữa.',
          emotion: 'sad',
          pose: 'talk',
        },
        {
          speaker: 'minh-nv',
          text: 'Cộng thêm xăng xe, điện thoại và đám cưới bạn bè là bay thêm một triệu rưỡi ngay lập tức.',
          emotion: 'worried',
          pose: 'shrug',
        },
      ],
      camera: 'static',
      transition: 'slide',
    },
    {
      id: 'SH003',
      title: 'Số tiền dư thực tế mỗi tháng',
      backgroundId: 'office',
      characters: [
        { characterId: 'lan-nv', slot: 'left', facing: 'right', initialPose: 'point', initialEmotion: 'neutral' },
        { characterId: 'minh-nv', slot: 'right', facing: 'left', initialPose: 'idle', initialEmotion: 'surprised' },
      ],
      props: [
        { propId: 'piggy-bank', layer: 'mid', x: 540, y: 850, scale: 1.1, motion: 'pulse', startAtMs: 0 },
        { propId: 'coin-stack', layer: 'foreground', x: 260, y: 860, scale: 0.85, motion: 'move-to', toX: 520, toY: 820, startAtMs: 400, durationMs: 2200 },
      ],
      lines: [
        {
          speaker: 'lan-nv',
          text: 'Vậy là mỗi tháng bạn giữ lại được tối đa khoảng hai triệu đồng, một năm được hai mươi bốn triệu.',
          emotion: 'neutral',
          pose: 'point',
        },
        {
          speaker: 'minh-nv',
          text: 'Trời ơi, hai mươi bốn triệu một năm thì tích đến năm nào mới đủ hai tỷ mua chung cư!',
          emotion: 'surprised',
          pose: 'shrug',
        },
      ],
      camera: 'shake',
      transition: 'cut',
    },
    {
      id: 'SH004',
      title: 'Tốc độ tăng giá nhà và lạm phát',
      backgroundId: 'studio-board',
      characters: [],
      props: [
        { propId: 'gear', layer: 'mid', x: 210, y: 1270, scale: 0.9, motion: 'spin', startAtMs: 0 },
        { propId: 'chart-up', layer: 'mid', x: 850, y: 1260, scale: 1.0, motion: 'pulse', startAtMs: 300 },
      ],
      explainer: {
        type: 'compare',
        title: 'Tích lũy 24 triệu/năm so với giá nhà 2 tỷ',
        unit: 'năm',
        items: [
          { label: 'Chỉ gửi tiết kiệm cố định', value: 83, color: '#EF4444' },
          { label: 'Tăng thu nhập + đầu tư', value: 7, color: '#22C55E' },
        ],
      },
      lines: [
        {
          speaker: 'lan-nv',
          text: 'Nếu chỉ cất tiền một chỗ, bạn phải mất hơn tám mươi năm, mà lúc đó giá nhà đã tăng gấp mấy lần rồi.',
          emotion: 'worried',
          pose: 'point',
        },
        {
          speaker: 'lan-nv',
          text: 'Chưa kể nếu vay ngân hàng một tỷ rưỡi, tiền gốc và lãi mỗi tháng đã vượt xa mức lương mười triệu.',
          emotion: 'thinking',
          pose: 'talk',
        },
      ],
      camera: 'zoom-in',
      transition: 'fade',
    },
    {
      id: 'SH005',
      title: 'Ba lối đi thực tế để thay đổi cục diện',
      backgroundId: 'cafe',
      characters: [
        { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'think', initialEmotion: 'thinking' },
        { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'happy' },
      ],
      props: [
        { propId: 'coffee-cup', layer: 'foreground', x: 540, y: 1240, scale: 0.95, motion: 'none', startAtMs: 0 },
        { propId: 'lightbulb', layer: 'mid', x: 820, y: 760, scale: 0.95, motion: 'pulse', startAtMs: 600 },
      ],
      lines: [
        {
          speaker: 'minh-nv',
          text: 'Nghe xong muốn bỏ cuộc luôn quá! Vậy người trẻ thu nhập trung bình phải làm sao bây giờ?',
          emotion: 'sad',
          pose: 'shrug',
        },
        {
          speaker: 'lan-nv',
          text: 'Đừng vội nản! Mức mười triệu chỉ là vạch xuất phát, không phải mức lương cố định cả đời đâu.',
          emotion: 'happy',
          pose: 'point',
        },
      ],
      camera: 'pan-left',
      transition: 'slide',
    },
    {
      id: 'SH006',
      title: 'Lộ trình 3 bước tiến tới mua nhà',
      backgroundId: 'studio-board',
      characters: [],
      props: [
        { propId: 'keys', layer: 'mid', x: 850, y: 1280, scale: 0.95, motion: 'float', startAtMs: 400 },
      ],
      explainer: {
        type: 'flow-steps',
        title: 'Lộ trình 3 bước cho người thu nhập trung bình',
        unit: '',
        items: [
          { label: 'Nâng kỹ năng để tăng thu nhập', value: 1, color: '#38BDF8' },
          { label: 'Tích lũy kỷ luật & góp vốn chung', value: 2, color: '#A855F7' },
          { label: 'Chọn phân khúc nhà vùng ven phù hợp', value: 3, color: '#22C55E' },
        ],
      },
      lines: [
        {
          speaker: 'lan-nv',
          text: 'Đầu tiên là nâng kỹ năng để tăng thu nhập, kết hợp tích lũy kỷ luật và tìm phân khúc nhà vùng ven vừa túi tiền.',
          emotion: 'happy',
          pose: 'point',
        },
        {
          speaker: 'minh-nv',
          text: 'Và nếu hai vợ chồng cùng góp sức, cộng thêm lộ trình ba đến năm năm thì mục tiêu hoàn toàn rõ ràng!',
          emotion: 'happy',
          pose: 'talk',
        },
      ],
      camera: 'zoom-out',
      transition: 'fade',
    },
    {
      id: 'SH007',
      title: 'Kết luận và kêu gọi bình luận',
      backgroundId: 'living-room',
      characters: [
        { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'point', initialEmotion: 'happy' },
        { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'happy' },
      ],
      props: [
        { propId: 'house-model', layer: 'mid', x: 540, y: 810, scale: 1.1, motion: 'float', startAtMs: 0 },
        { propId: 'smartphone', layer: 'foreground', x: 860, y: 1220, scale: 0.9, motion: 'bounce', startAtMs: 500 },
      ],
      lines: [
        {
          speaker: 'minh-nv',
          text: 'Tóm lại, lương mười triệu chưa mua được nhà ngay hôm nay, nhưng kế hoạch đúng sẽ đưa bạn tới đích.',
          emotion: 'happy',
          pose: 'talk',
        },
        {
          speaker: 'lan-nv',
          text: 'Còn bạn đang tiết kiệm theo cách nào? Hãy bình luận bên dưới để mọi người cùng chia sẻ nhé!',
          emotion: 'happy',
          pose: 'point',
        },
      ],
      camera: 'zoom-in',
      transition: 'slide',
    },
  ],
};

export function createStarterProject(id = 'luong-10-trieu-mua-nha', name = 'Lương 10 triệu mua nhà'): Project {
  const now = new Date().toISOString();
  return {
    id,
    name,
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_SETTINGS },
    characters: STARTER_CHARACTERS.map((c) => ({ ...c, parts: { ...c.parts }, palette: { ...c.palette }, proportions: { ...c.proportions } })),
    script: JSON.parse(JSON.stringify(STARTER_SCRIPT)) as Script,
    audioMap: {},
  };
}
