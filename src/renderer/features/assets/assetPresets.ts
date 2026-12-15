import { PROP_MANIFEST } from '../../../shared/assets';
import { getAllBuiltin3DScenes, getBuiltin3DSceneById } from '../../lib/sceneCatalog';
import type {
  CustomBackgroundStyle,
  CustomObjectKind,
  CustomObjectPart,
  NamedCustomBackground,
  NamedCustomObject,
} from '../../../shared/schemas';

/** Tạo mã định danh kebab-case an toàn từ chuỗi tiếng Việt có dấu */
export function slugifyAssetId(raw: string, fallback = 'tai-nguyen'): string {
  const cleaned = raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

/** Sinh mã ID duy nhất không trùng với bất kỳ mã nào đang tồn tại */
export function makeUniqueAssetId(base: string, existingIds: ReadonlySet<string>): string {
  const stem = slugifyAssetId(base);
  if (!existingIds.has(stem)) return stem;
  let i = 2;
  while (existingIds.has(`${stem}-${i}`)) {
    i += 1;
  }
  return `${stem}-${i}`;
}

export interface BackgroundCreativePreset {
  id: string;
  title: string;
  tagline: string;
  template: Omit<NamedCustomBackground, 'id'>;
}

export const CUSTOM_BACKGROUND_PRESETS: readonly BackgroundCreativePreset[] = [
  {
    id: 'bo-bien-nang-vang',
    title: 'Bờ biển nhiệt đới',
    tagline: 'Sóng biển động, bãi cát vàng, hàng dừa đung đưa theo gió biển',
    template: {
      label: 'Bờ biển nắng vàng gió mát',
      description: 'Tự động kích hoạt lớp sóng biển, thuyền buồm, dừa gió biển sinh động.',
      style: 'nature',
      skyTop: '#0284C7',
      skyBottom: '#BAE6FD',
      wall: '#38BDF8',
      floor: '#EED19C',
      accent: '#0EA5E9',
      timeOfDay: 'day',
      subtitle: 'Bờ biển xanh gió biển mát lành',
    },
  },
  {
    id: 'rung-thong-gio-mat',
    title: 'Rừng thông lộng gió',
    tagline: 'Tầng cây xanh rì rào, đồi núi sâu và ánh nắng xuyên tán lá',
    template: {
      label: 'Rừng thông trên đồi cao',
      description: 'Tự động kích hoạt tầng rừng cây mềm mại đung đưa theo gió.',
      style: 'nature',
      skyTop: '#38BDF8',
      skyBottom: '#E0F2FE',
      wall: '#15803D',
      floor: '#4D7C0F',
      accent: '#22C55E',
      timeOfDay: 'day',
      subtitle: 'Khu rừng xanh gió núi',
    },
  },
  {
    id: 'hoang-hon-bien-chieu',
    title: 'Hoàng hôn bờ biển',
    tagline: 'Ánh cam vàng phản chiếu mặt nước, hợp kể chuyện sâu lắng',
    template: {
      label: 'Hoàng hôn trên bãi biển',
      description: 'Ánh chiều tà ấm áp kết hợp sóng biển nhẹ.',
      style: 'nature',
      skyTop: '#EA580C',
      skyBottom: '#FDBA74',
      wall: '#C2410C',
      floor: '#D99B58',
      accent: '#F59E0B',
      timeOfDay: 'sunset',
      subtitle: 'Chiều hoàng hôn bên biển',
    },
  },
  {
    id: 'phong-podcast-hien-dai',
    title: 'Phòng thu Podcast',
    tagline: 'Ánh đèn studio ấm, bảng nhấn gọn gàng cho nội dung chia sẻ',
    template: {
      label: 'Phòng thu Podcast hiện đại',
      description: 'Không gian trong nhà ấm áp, hợp đối thoại hoặc kể chuyện.',
      style: 'room',
      skyTop: '#1E293B',
      skyBottom: '#334155',
      wall: '#1E293B',
      floor: '#475569',
      accent: '#F59E0B',
      timeOfDay: 'night',
      subtitle: 'Phòng thu trò chuyện',
    },
  },
  {
    id: 'cyber-tech-lab',
    title: 'Phòng công nghệ AI',
    tagline: 'Lưới mạch phát sáng hiện đại cho chủ đề khoa học, kỹ thuật',
    template: {
      label: 'Phòng thí nghiệm công nghệ',
      description: 'Bối cảnh tối giản đậm chất công nghệ & dữ liệu.',
      style: 'tech',
      skyTop: '#020617',
      skyBottom: '#0F172A',
      wall: '#0F172A',
      floor: '#1E293B',
      accent: '#22D3EE',
      timeOfDay: 'night',
      subtitle: 'Trạm phân tích dữ liệu',
    },
  },
  {
    id: 'vu-tru-tinh-van',
    title: 'Không gian vũ trụ',
    tagline: 'Sao lấp lánh và dải tinh vân cho chủ đề thiên văn, khoa học',
    template: {
      label: 'Không gian vũ trụ sâu thẳm',
      description: 'Bầu trời sao chuyển động nhẹ với ánh tinh vân tím xanh.',
      style: 'space',
      skyTop: '#090D1F',
      skyBottom: '#1E1B4B',
      wall: '#1E1B4B',
      floor: '#0F172A',
      accent: '#A855F7',
      timeOfDay: 'night',
      subtitle: 'Khám phá vũ trụ',
    },
  },
  {
    id: 'pho-chieu-nang-am',
    title: 'Phố chiều nắng ấm',
    tagline: 'Góc phố ngoài trời mang sắc cam dịu cuối ngày',
    template: {
      label: 'Góc phố chiều nắng vàng',
      description: 'Bối cảnh đô thị ngoài trời ánh hoàng hôn.',
      style: 'outdoor',
      skyTop: '#FB923C',
      skyBottom: '#FFEDD5',
      wall: '#FEF3C7',
      floor: '#64748B',
      accent: '#EA580C',
      timeOfDay: 'sunset',
      subtitle: 'Phố chiều tan tầm',
    },
  },
  {
    id: 'san-khau-toi-gian',
    title: 'Sân khấu tối giản',
    tagline: 'Nền chuyển sắc sạch giúp làm nổi bật biểu đồ và nhân vật',
    template: {
      label: 'Sân khấu giải thích tối giản',
      description: 'Nền sạch thoáng mắt, ưu tiên hiển thị số liệu & vật thể.',
      style: 'minimal',
      skyTop: '#EFF6FF',
      skyBottom: '#DBEAFE',
      wall: '#F8FAFC',
      floor: '#CBD5E1',
      accent: '#2563EB',
      timeOfDay: 'day',
      subtitle: 'Tóm tắt nhanh',
    },
  },
];

export interface ObjectCreativePreset {
  id: string;
  title: string;
  tagline: string;
  template: Omit<NamedCustomObject, 'id'>;
}

export const CUSTOM_OBJECT_PRESETS: readonly ObjectCreativePreset[] = [
  {
    id: 'cup-vo-dich',
    title: 'Cúp vàng vô địch',
    tagline: 'Biểu tượng chiến thắng ghép đa hình khối, có sao lấp lánh',
    template: {
      label: 'Cúp vô địch',
      description: 'Cúp vàng ghép từ nhiều hình khối vector có ngôi sao nhịp sáng.',
      kind: 'composite',
      primaryColor: '#F59E0B',
      secondaryColor: '#FDE047',
      accentColor: '#FEF9C3',
      defaultScale: 1.0,
      defaultMotion: 'float',
      glow: true,
      stickerOutline: true,
      parts: [
        { shape: 'roundRect', x: 0, y: 52, width: 84, height: 20, cornerRadius: 6, fill: '#78350F', stroke: '#1E293B', strokeWidth: 4 },
        { shape: 'rect', x: 0, y: 34, width: 22, height: 24, fill: '#D97706', stroke: '#1E293B', strokeWidth: 4 },
        { shape: 'ring', x: -46, y: -12, radiusX: 20, radiusY: 24, fill: '#F59E0B', stroke: '#F59E0B', strokeWidth: 8 },
        { shape: 'ring', x: 46, y: -12, radiusX: 20, radiusY: 24, fill: '#F59E0B', stroke: '#F59E0B', strokeWidth: 8 },
        { shape: 'roundRect', x: 0, y: -14, width: 82, height: 76, cornerRadius: 24, fill: '#FACC15', stroke: '#1E293B', strokeWidth: 5 },
        { shape: 'star', x: 0, y: -14, radius: 22, innerRadius: 10, starPoints: 5, fill: '#FFFBEB', stroke: '#D97706', strokeWidth: 2, partMotion: 'pulse', motionSpeed: 1.2 },
      ],
    },
  },
  {
    id: 'hop-qua-bi-mat',
    title: 'Hộp quà bí mật',
    tagline: 'Hộp quà ruy-băng nổi bật kèm dấu hỏi tạo sự tò mò',
    template: {
      label: 'Quà bí mật',
      description: 'Hộp quà vector nhiều lớp, hợp đoạn mở nút bất ngờ.',
      kind: 'composite',
      primaryColor: '#E11D48',
      secondaryColor: '#FACC15',
      accentColor: '#FFF1F2',
      defaultScale: 1.0,
      defaultMotion: 'bounce',
      glow: false,
      stickerOutline: true,
      parts: [
        { shape: 'roundRect', x: 0, y: 12, width: 108, height: 88, cornerRadius: 14, fill: '#E11D48', stroke: '#1E293B', strokeWidth: 5 },
        { shape: 'roundRect', x: 0, y: -32, width: 122, height: 26, cornerRadius: 8, fill: '#F43F5E', stroke: '#1E293B', strokeWidth: 5 },
        { shape: 'rect', x: 0, y: 4, width: 22, height: 102, fill: '#FACC15', stroke: '#1E293B', strokeWidth: 3 },
        { shape: 'ellipse', x: -20, y: -52, radiusX: 20, radiusY: 12, rotationDeg: -20, fill: '#FACC15', stroke: '#1E293B', strokeWidth: 4 },
        { shape: 'ellipse', x: 20, y: -52, radiusX: 20, radiusY: 12, rotationDeg: 20, fill: '#FACC15', stroke: '#1E293B', strokeWidth: 4 },
        { shape: 'text', x: 0, y: 16, text: '?', fontSize: 38, fill: '#FFFFFF', partMotion: 'pulse', motionSpeed: 1.5 },
      ],
    },
  },
  {
    id: 'bien-canh-bao',
    title: 'Biển cảnh báo',
    tagline: 'Tam giác vàng viền đậm kèm dấu chấm than nhấn mạnh rủi ro',
    template: {
      label: 'Cảnh báo!',
      description: 'Nhấn mạnh lưu ý quan trọng hoặc sai lầm cần tránh.',
      kind: 'composite',
      primaryColor: '#FACC15',
      secondaryColor: '#EF4444',
      accentColor: '#1E293B',
      defaultScale: 1.0,
      defaultMotion: 'pulse',
      glow: true,
      stickerOutline: true,
      parts: [
        { shape: 'polygon', x: 0, y: 4, points: [0, -64, 68, 52, -68, 52], fill: '#FACC15', stroke: '#1E293B', strokeWidth: 7 },
        { shape: 'text', x: 0, y: 16, text: '!', fontSize: 56, fill: '#1E293B', partMotion: 'blink', motionSpeed: 0.8 },
      ],
    },
  },
  {
    id: 'hanh-tinh-vong-sang',
    title: 'Hành tinh vành đai',
    tagline: 'Hành tinh tự quay bề mặt kèm vành đai phát sáng',
    template: {
      label: 'Hành tinh mới',
      description: 'Hành tinh hoạt hình tự quay lục địa & mây liên tục.',
      kind: 'planet',
      primaryColor: '#6366F1',
      secondaryColor: '#34D399',
      accentColor: '#FDE047',
      hasRings: true,
      defaultScale: 1.15,
      defaultMotion: 'float',
      glow: true,
      stickerOutline: false,
      parts: [],
    },
  },
  {
    id: 'thu-cung-dang-yeu',
    title: 'Thú cưng chạy nhảy',
    tagline: 'Nhân vật thú 4 chân tự chạy bước và vẫy đuôi sinh động',
    template: {
      label: 'Cáo cam nhỏ',
      description: 'Động vật 4 chân tự động chạy & vẫy đuôi theo tốc độ di chuyển.',
      kind: 'animal',
      primaryColor: '#F97316',
      secondaryColor: '#FEF3C7',
      accentColor: '#C2410C',
      defaultScale: 1.0,
      defaultMotion: 'run',
      glow: false,
      stickerOutline: true,
      parts: [],
    },
  },
  {
    id: 'sieu-xe-the-thao',
    title: 'Xe hơi tùy màu',
    tagline: 'Phương tiện 2 bánh tự xoay nan hoa khi di chuyển',
    template: {
      label: 'Xe điện mới',
      description: 'Phương tiện có 2 bánh xe tự quay theo thời gian.',
      kind: 'vehicle',
      primaryColor: '#0EA5E9',
      secondaryColor: '#E0F2FE',
      accentColor: '#FACC15',
      defaultScale: 1.15,
      defaultMotion: 'move-to',
      glow: false,
      stickerOutline: true,
      parts: [],
    },
  },
  {
    id: 'chau-cay-xanh',
    title: 'Chậu cây để bàn',
    tagline: 'Chậu đất nung kèm 3 tán lá xanh đung đưa nhẹ',
    template: {
      label: 'Chậu cây xanh',
      description: 'Đạo cụ thiên nhiên nhỏ gọn trang trí phòng học hoặc bàn làm việc.',
      kind: 'composite',
      primaryColor: '#22C55E',
      secondaryColor: '#D97706',
      accentColor: '#86EFAC',
      defaultScale: 1.0,
      defaultMotion: 'none',
      glow: false,
      stickerOutline: true,
      parts: [
        { shape: 'polygon', x: 0, y: 36, points: [-34, -20, 34, -20, 24, 34, -24, 34], fill: '#C2410C', stroke: '#1E293B', strokeWidth: 5 },
        { shape: 'roundRect', x: 0, y: 12, width: 76, height: 14, cornerRadius: 5, fill: '#EA580C', stroke: '#1E293B', strokeWidth: 4 },
        { shape: 'ellipse', x: -24, y: -22, radiusX: 20, radiusY: 32, rotationDeg: -26, fill: '#16A34A', stroke: '#1E293B', strokeWidth: 4, partMotion: 'wag', motionSpeed: 0.45 },
        { shape: 'ellipse', x: 24, y: -22, radiusX: 20, radiusY: 32, rotationDeg: 26, fill: '#15803D', stroke: '#1E293B', strokeWidth: 4, partMotion: 'wag', motionSpeed: 0.4 },
        { shape: 'ellipse', x: 0, y: -36, radiusX: 22, radiusY: 36, fill: '#22C55E', stroke: '#1E293B', strokeWidth: 4, partMotion: 'wag', motionSpeed: 0.35 },
      ],
    },
  },
  {
    id: 'the-so-lieu-noi-bat',
    title: 'Thẻ điểm nhấn',
    tagline: 'Thẻ nổi hiện đại hiển thị con số hoặc ký hiệu nổi bật',
    template: {
      label: 'Điểm nhấn +100%',
      description: 'Thẻ nhãn hiện đại hợp cho video tài chính, phân tích.',
      kind: 'badge',
      primaryColor: '#10B981',
      secondaryColor: '#0F172A',
      accentColor: '#34D399',
      defaultScale: 1.05,
      defaultMotion: 'pulse',
      glow: false,
      stickerOutline: false,
      parts: [
        { shape: 'text', x: 0, y: 24, text: '+100%', fontSize: 28, fill: '#34D399' },
      ],
    },
  },
];

export const BUILTIN_BG_STYLE_MAP: Record<string, CustomBackgroundStyle> = {
  'living-room': 'room',
  office: 'room',
  street: 'outdoor',
  bank: 'room',
  apartment: 'outdoor',
  cafe: 'room',
  bedroom: 'room',
  market: 'outdoor',
  'studio-board': 'studio',
  'nha-cap-4': 'outdoor',
  'cho-que': 'outdoor',
  'tra-da-via-he': 'outdoor',
  'cong-truong': 'outdoor',
  'canh-dong-lua': 'nature',
  'pho-co': 'outdoor',
  'phong-tro': 'room',
  'palace-hall': 'room',
  'inventor-workshop': 'room',
};

export function createCloneFromBuiltinBackground(
  builtinId: string,
  existingIds: ReadonlySet<string>,
): NamedCustomBackground {
  const meta = getBuiltin3DSceneById(builtinId) ?? getAllBuiltin3DScenes()[0]!;
  return {
    id: makeUniqueAssetId(`${meta.id}-rieng`, existingIds),
    label: `${meta.label} (Tùy biến)`,
    description: `Biến thể tạo từ bối cảnh 3D gốc "${meta.label}".`,
    style: BUILTIN_BG_STYLE_MAP[meta.id] ?? (meta.isIndoor ? 'room' : 'outdoor'),
    skyTop: meta.palette.skyTop,
    skyBottom: meta.palette.skyBottom,
    wall: meta.palette.wall,
    floor: meta.palette.floor,
    accent: meta.palette.accent,
    timeOfDay: meta.defaultTimeOfDay,
    subtitle: meta.label,
  };
}

export function createCloneFromBuiltinProp(
  builtinPropId: string,
  existingIds: ReadonlySet<string>,
): NamedCustomObject {
  const meta = PROP_MANIFEST.find((p) => p.id === builtinPropId) ?? PROP_MANIFEST[0]!;
  return {
    id: makeUniqueAssetId(`${meta.id}-rieng`, existingIds),
    label: `${meta.label} (Tùy biến)`,
    description: `Biến thể tạo từ vật thể gốc "${meta.label}".`,
    kind: 'composite',
    basePropId: meta.id,
    primaryColor: '#38BDF8',
    secondaryColor: '#22C55E',
    accentColor: '#F59E0B',
    defaultScale: meta.defaultScale,
    defaultMotion: 'float',
    glow: false,
    stickerOutline: true,
    parts: [],
  };
}

export const PROP_CATEGORIES: ReadonlyArray<{ id: string; label: string; keywords: string[] }> = [
  { id: 'all', label: 'Tất cả', keywords: [] },
  { id: 'finance', label: 'Đời sống & Tài chính', keywords: ['tiền', 'tiết kiệm', 'ngân hàng', 'văn phòng', 'đời sống', 'chi tiêu', 'ăn uống', 'đồ uống', 'mua nhà'] },
  { id: 'nature', label: 'Thiên nhiên & Vũ trụ', keywords: ['vũ trụ', 'hành tinh', 'thiên nhiên', 'thời tiết', 'nước', 'rừng'] },
  { id: 'animals', label: 'Động vật', keywords: ['động vật', 'thú cưng', 'chim', 'cá'] },
  { id: 'science', label: 'Khoa học & Lịch sử', keywords: ['khoa học', 'điện', 'phát minh', 'lịch sử', 'vật lý', 'nguyên lý', 'công nghệ'] },
  { id: 'vehicles', label: 'Phương tiện', keywords: ['phương tiện', 'di chuyển', 'xe', 'bay'] },
];

export const CUSTOM_OBJECT_SHAPE_LABELS: Record<CustomObjectPart['shape'], string> = {
  circle: 'Hình tròn',
  ellipse: 'Hình bầu dục',
  rect: 'Hình chữ nhật',
  roundRect: 'Bo góc (RoundRect)',
  star: 'Ngôi sao',
  ring: 'Vòng tròn rỗng',
  polygon: 'Đa giác / Tam giác',
  line: 'Đường thẳng',
  text: 'Chữ / Ký hiệu',
};

export function createDefaultPart(shape: CustomObjectPart['shape']): CustomObjectPart {
  switch (shape) {
    case 'circle':
      return { shape: 'circle', x: 0, y: 0, radius: 34, fill: '#38BDF8', stroke: '#1E293B', strokeWidth: 4, partMotion: 'none' };
    case 'ellipse':
      return { shape: 'ellipse', x: 0, y: 0, radiusX: 44, radiusY: 26, fill: '#22C55E', stroke: '#1E293B', strokeWidth: 4, partMotion: 'none' };
    case 'rect':
      return { shape: 'rect', x: 0, y: 0, width: 72, height: 48, fill: '#F59E0B', stroke: '#1E293B', strokeWidth: 4, partMotion: 'none' };
    case 'roundRect':
      return { shape: 'roundRect', x: 0, y: 0, width: 84, height: 56, cornerRadius: 14, fill: '#6366F1', stroke: '#1E293B', strokeWidth: 4, partMotion: 'none' };
    case 'star':
      return { shape: 'star', x: 0, y: -12, radius: 34, innerRadius: 15, starPoints: 5, fill: '#FACC15', stroke: '#1E293B', strokeWidth: 4, partMotion: 'pulse' };
    case 'ring':
      return { shape: 'ring', x: 0, y: 0, radiusX: 48, radiusY: 48, fill: '#38BDF8', stroke: '#38BDF8', strokeWidth: 8, partMotion: 'spin' };
    case 'polygon':
      return { shape: 'polygon', x: 0, y: 0, points: [0, -48, 48, 36, -48, 36], fill: '#EC4899', stroke: '#1E293B', strokeWidth: 4, partMotion: 'none' };
    case 'line':
      return { shape: 'line', x: 0, y: 0, points: [-46, 0, 46, 0], fill: '#F8FAFC', stroke: '#F8FAFC', strokeWidth: 6, partMotion: 'none' };
    case 'text':
      return { shape: 'text', x: 0, y: 0, text: 'VIP', fontSize: 30, fill: '#FFFFFF', partMotion: 'none' };
  }
}

export const CUSTOM_KIND_OPTIONS: ReadonlyArray<{ value: CustomObjectKind; label: string }> = [
  { value: 'composite', label: 'Ghép nhiều hình khối (Composite)' },
  { value: 'badge', label: 'Thẻ biểu tượng có nhãn (Badge)' },
  { value: 'planet', label: 'Hành tinh tự quay (Planet)' },
  { value: 'animal', label: 'Động vật 4 chân (Animal)' },
  { value: 'vehicle', label: 'Phương tiện có bánh quay (Vehicle)' },
];
