import { DEFAULT_PROJECT_STYLE, type Character, type Project, type Script, type Settings } from './schemas';
import type { AssetRepresentations, PackId } from '../packs/types';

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
  compatiblePacks?: readonly PackId[] | readonly ['*'];
  representations?: AssetRepresentations;
  anchors?: readonly string[];
  states?: readonly string[];
}

export interface PropAssetMeta {
  id: string;
  label: string;
  defaultScale: number;
  tags: string[];
  compatiblePacks?: readonly PackId[] | readonly ['*'];
  representations?: AssetRepresentations;
  anchors?: readonly string[];
  states?: readonly string[];
}

export interface MusicAssetMeta {
  id: string;
  label: string;
  bpm: number;
  mood: string;
  license: string;
}

// 16 bối cảnh đời sống Việt Nam & giải thích đăng ký chuẩn kebab-case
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
  // 7 bối cảnh đời sống Việt Nam mở rộng (v3.2)
  {
    id: 'nha-cap-4',
    label: 'Nhà cấp 4 mái ngói đỏ',
    tags: ['quê nhà', 'gia đình', 'nông thôn', 'việt nam'],
    palette: { skyTop: '#60A5FA', skyBottom: '#DBEAFE', wall: '#FEF3C7', floor: '#A8A29E', accent: '#DC2626' },
  },
  {
    id: 'cho-que',
    label: 'Chợ quê buổi sáng',
    tags: ['chợ', 'nông thôn', 'mua bán', 'việt nam'],
    palette: { skyTop: '#FDE68A', skyBottom: '#FEF9C3', wall: '#FFEDD5', floor: '#9CA3AF', accent: '#16A34A' },
  },
  {
    id: 'tra-da-via-he',
    label: 'Quán trà đá vỉa hè',
    tags: ['vỉa hè', 'trà đá', 'tâm sự', 'đô thị'],
    palette: { skyTop: '#93C5FD', skyBottom: '#E0F2FE', wall: '#E2E8F0', floor: '#64748B', accent: '#0EA5E9' },
  },
  {
    id: 'cong-truong',
    label: 'Cổng trường học Việt Nam',
    tags: ['học sinh', 'giáo dục', 'tuổi trẻ', 'trường học'],
    palette: { skyTop: '#38BDF8', skyBottom: '#E0F2FE', wall: '#FEF08A', floor: '#94A3B8', accent: '#EF4444' },
  },
  {
    id: 'canh-dong-lua',
    label: 'Cánh đồng lúa chín',
    tags: ['thiên nhiên', 'lúa', 'quê hương', 'yên bình'],
    palette: { skyTop: '#38BDF8', skyBottom: '#FEF3C7', wall: '#FACC15', floor: '#65A30D', accent: '#D97706' },
  },
  {
    id: 'pho-co',
    label: 'Phố cổ mái ngói rêu',
    tags: ['hà nội', 'hội an', 'phố cổ', 'hoài niệm'],
    palette: { skyTop: '#FDBA74', skyBottom: '#FFEDD5', wall: '#FDE047', floor: '#78716C', accent: '#B45309' },
  },
  {
    id: 'phong-tro',
    label: 'Phòng trọ sinh viên / công nhân',
    tags: ['phòng trọ', 'tiết kiệm', 'sinh viên', 'đi làm'],
    palette: { skyTop: '#CBD5E1', skyBottom: '#E2E8F0', wall: '#E0F2FE', floor: '#94A3B8', accent: '#2563EB' },
  },
  // 2 bối cảnh lịch sử / khoa học 2.5D (Shorts kể chuyện & phát minh)
  {
    id: 'palace-hall',
    label: 'Đại sảnh cung điện thảm đỏ',
    tags: ['lịch sử', 'cung điện', 'hoàng gia', 'kể chuyện', 'thảm đỏ'],
    palette: { skyTop: '#7F1D1D', skyBottom: '#991B1B', wall: '#9B111E', floor: '#A16207', accent: '#FACC15' },
  },
  {
    id: 'inventor-workshop',
    label: 'Phòng thí nghiệm nhà phát minh',
    tags: ['khoa học', 'phát minh', 'điện', 'lịch sử', 'xưởng gỗ'],
    palette: { skyTop: '#1E293B', skyBottom: '#334155', wall: '#4A553B', floor: '#5C3A21', accent: '#F59E0B' },
  },
  // 8 bối cảnh chủ đề đa dạng 2.5D & 3D (Thiên nhiên, Giáo dục, Y tế, Khoa học, Vũ trụ, Tri thức)
  {
    id: 'lake-shore',
    label: 'Bờ hồ yên bình',
    tags: ['thiên nhiên', 'hồ nước', 'lia đá', 'câu cá', 'thư giãn', 'tâm sự'],
    palette: { skyTop: '#38BDF8', skyBottom: '#E0F2FE', wall: '#0284C7', floor: '#65A30D', accent: '#0EA5E9' },
  },
  {
    id: 'beach-coast',
    label: 'Bãi biển nhiệt đới',
    tags: ['biển', 'du lịch', 'mùa hè', 'gió biển', 'thiên nhiên'],
    palette: { skyTop: '#0EA5E9', skyBottom: '#BAE6FD', wall: '#0284C7', floor: '#EED19C', accent: '#F59E0B' },
  },
  {
    id: 'forest-camp',
    label: 'Rừng thông & khu cắm trại',
    tags: ['rừng', 'cắm trại', 'lửa trại', 'dã ngoại', 'sinh tồn', 'thiên nhiên'],
    palette: { skyTop: '#1D4ED8', skyBottom: '#93C5FD', wall: '#166534', floor: '#3F6212', accent: '#F97316' },
  },
  {
    id: 'classroom',
    label: 'Lớp học hiện đại',
    tags: ['giáo dục', 'lớp học', 'bài giảng', 'kiến thức', 'học sinh'],
    palette: { skyTop: '#BAE6FD', skyBottom: '#F0F9FF', wall: '#FEF9C3', floor: '#B4845C', accent: '#15803D' },
  },
  {
    id: 'hospital-clinic',
    label: 'Phòng khám & Y tế',
    tags: ['sức khỏe', 'y tế', 'bác sĩ', 'dinh dưỡng', 'chăm sóc'],
    palette: { skyTop: '#E0F2FE', skyBottom: '#F8FAFC', wall: '#F1F5F9', floor: '#CBD5E1', accent: '#0EA5E9' },
  },
  {
    id: 'science-lab',
    label: 'Phòng thí nghiệm công nghệ cao',
    tags: ['khoa học', 'công nghệ', 'sinh học', 'nghiên cứu', 'tương lai'],
    palette: { skyTop: '#0F172A', skyBottom: '#1E293B', wall: '#1E293B', floor: '#334155', accent: '#06B6D4' },
  },
  {
    id: 'space-station',
    label: 'Trạm vũ trụ ngoài không gian',
    tags: ['vũ trụ', 'thiên văn', 'phi hành gia', 'trái đất', 'tương lai'],
    palette: { skyTop: '#020617', skyBottom: '#0F172A', wall: '#1E293B', floor: '#0F172A', accent: '#38BDF8' },
  },
  {
    id: 'ancient-library',
    label: 'Thư viện cổ điển & tri thức',
    tags: ['sách', 'tri thức', 'lịch sử', 'triết lý', 'đọc sách', 'kinh tế'],
    palette: { skyTop: '#291D14', skyBottom: '#452C1E', wall: '#5C3A21', floor: '#3E2723', accent: '#10B981' },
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
  // Vũ trụ, Hành tinh & Thiên nhiên
  { id: 'earth', label: 'Trái Đất (tự quay lục địa)', defaultScale: 1.35, tags: ['vũ trụ', 'hành tinh', 'trái đất', 'địa lý'] },
  { id: 'sun', label: 'Mặt Trời tỏa nắng', defaultScale: 1.45, tags: ['vũ trụ', 'hành tinh', 'mặt trời', 'năng lượng'] },
  { id: 'moon', label: 'Mặt Trăng', defaultScale: 0.9, tags: ['vũ trụ', 'hành tinh', 'mặt trăng', 'quỹ đạo'] },
  { id: 'saturn', label: 'Sao Thổ có vành đai', defaultScale: 1.3, tags: ['vũ trụ', 'hành tinh', 'thiên văn'] },
  { id: 'rocket', label: 'Tên lửa vũ trụ (phụt lửa)', defaultScale: 1.1, tags: ['vũ trụ', 'bay', 'tên lửa', 'công nghệ'] },
  { id: 'cloud', label: 'Đám mây trắng', defaultScale: 1.1, tags: ['thiên nhiên', 'thời tiết', 'bầu trời'] },
  { id: 'tree', label: 'Cây xanh', defaultScale: 1.2, tags: ['thiên nhiên', 'môi trường', 'rừng'] },
  { id: 'water-drop', label: 'Giọt nước', defaultScale: 0.9, tags: ['thiên nhiên', 'nước', 'chu trình'] },
  // Động vật (có chuyển động chân/cánh/đuôi sống động)
  { id: 'cat', label: 'Mèo con (chạy / vẫy đuôi)', defaultScale: 1.0, tags: ['động vật', 'thú cưng', 'mèo', 'chạy'] },
  { id: 'dog', label: 'Chó con (chạy / vẫy đuôi)', defaultScale: 1.05, tags: ['động vật', 'thú cưng', 'chó', 'chạy'] },
  { id: 'bird', label: 'Chim bay (vỗ cánh)', defaultScale: 0.95, tags: ['động vật', 'chim', 'bay', 'thiên nhiên'] },
  { id: 'fish', label: 'Cá bơi (vẫy đuôi)', defaultScale: 0.95, tags: ['động vật', 'cá', 'đại dương', 'bơi'] },
  { id: 'rabbit', label: 'Thỏ trắng (nhảy bật)', defaultScale: 0.95, tags: ['động vật', 'thỏ', 'nhảy'] },
  { id: 'butterfly', label: 'Bướm sắc màu (vỗ cánh)', defaultScale: 0.9, tags: ['động vật', 'bướm', 'bay', 'thiên nhiên'] },
  // Phương tiện, Máy móc & Khoa học
  { id: 'car', label: 'Ô tô (bánh xe tự xoay)', defaultScale: 1.25, tags: ['phương tiện', 'xe', 'chạy', 'giao thông'] },
  { id: 'airplane', label: 'Máy bay phản lực', defaultScale: 1.2, tags: ['phương tiện', 'bay', 'du lịch'] },
  { id: 'bicycle', label: 'Xe đạp (bánh xe tự xoay)', defaultScale: 1.1, tags: ['phương tiện', 'thể thao', 'chạy'] },
  { id: 'robot', label: 'Rô-bốt mini thông minh', defaultScale: 1.1, tags: ['công nghệ', 'ai', 'máy móc'] },
  { id: 'magnet', label: 'Nam châm chữ U (N-S)', defaultScale: 1.0, tags: ['vật lý', 'từ trường', 'khoa học'] },
  { id: 'dna', label: 'Chuỗi xoắn kép DNA', defaultScale: 1.1, tags: ['sinh học', 'khoa học', 'nguyên lý'] },
  // Đạo cụ lịch sử khoa học & phát minh (Shorts kể chuyện phát minh / vật lý)
  { id: 'amber-spark', label: 'Khối hổ phách tĩnh điện phát sáng', defaultScale: 1.0, tags: ['điện', 'tĩnh điện', 'hổ phách', 'lịch sử'] },
  { id: 'leyden-jar', label: 'Bình tích điện Leyden (phát tia điện)', defaultScale: 1.05, tags: ['điện', 'phát minh', 'lịch sử', 'vật lý'] },
  { id: 'volta-pile', label: 'Pin cột Volta (đồng - kẽm)', defaultScale: 1.05, tags: ['pin', 'điện', 'volta', 'khoa học'] },
  { id: 'coil-generator', label: 'Cuộn dây nam châm phát điện Faraday', defaultScale: 1.15, tags: ['máy phát điện', 'faraday', 'điện', 'nam châm'] },
  { id: 'steam-engine', label: 'Đầu máy hơi nước cổ điển', defaultScale: 1.25, tags: ['hơi nước', 'công nghiệp', 'lịch sử', 'máy móc'] },
  { id: 'transformer-box', label: 'Máy biến áp lưới điện', defaultScale: 1.15, tags: ['điện', 'lưới điện', 'kỹ thuật', 'công nghệ'] },
  { id: 'palace-pedestal', label: 'Bục trưng bày gỗ cổ điển', defaultScale: 1.05, tags: ['cung điện', 'trưng bày', 'bục gỗ', 'lịch sử'] },
  // Đạo cụ tương tác cầm tay & thiên nhiên
  { id: 'skipping-stone', label: 'Viên đá dẹt lia mặt hồ', defaultScale: 0.75, tags: ['đá', 'lia đá', 'bờ hồ', 'cầm tay', 'thiên nhiên'] },
  { id: 'open-book', label: 'Quyển sách đang mở', defaultScale: 0.9, tags: ['sách', 'đọc sách', 'học tập', 'tri thức', 'cầm tay'] },
  { id: 'fishing-rod', label: 'Cần câu cá bờ hồ', defaultScale: 1.0, tags: ['câu cá', 'bờ hồ', 'thư giãn', 'cầm tay'] },
  { id: 'magnifying-glass', label: 'Kính lúp khám phá', defaultScale: 0.85, tags: ['khoa học', 'khám phá', 'trinh thám', 'cầm tay'] },
  { id: 'lantern', label: 'Đèn lồng phát sáng', defaultScale: 0.9, tags: ['đèn lồng', 'buổi tối', 'cắm trại', 'lễ hội', 'cầm tay'] },
  { id: 'soccer-ball', label: 'Quả bóng thể thao', defaultScale: 0.85, tags: ['bóng', 'thể thao', 'ném', 'vui chơi'] },
] as const;

export const MUSIC_MANIFEST: readonly MusicAssetMeta[] = [
  { id: 'none', label: 'Không dùng nhạc nền', bpm: 0, mood: 'Tĩnh lặng', license: 'CC0' },
  { id: 'lofi-daily', label: 'Nhịp đời sống nhẹ (Lo-fi)', bpm: 88, mood: 'Gần gũi, kể chuyện', license: 'Procedural CC0 (Tích hợp sẵn)' },
  { id: 'upbeat-story', label: 'Năng lượng tươi sáng', bpm: 112, mood: 'Hài hước, nhanh', license: 'Procedural CC0 (Tích hợp sẵn)' },
  { id: 'calm-finance', label: 'Phân tích trầm ấm', bpm: 78, mood: 'Điềm tĩnh, số liệu', license: 'Procedural CC0 (Tích hợp sẵn)' },
  { id: 'minimal-pulse', label: 'Nhịp tối giản công nghệ (Pulse)', bpm: 102, mood: 'Hiện đại, rõ nhịp', license: 'Procedural CC0 (Tích hợp sẵn)' },
  { id: 'dramatic-tension', label: 'Kịch tính & Bí ẩn', bpm: 96, mood: 'Lật kèo, cao trào', license: 'Procedural CC0 (Tích hợp sẵn)' },
] as const;

export const SFX_CUE_LABELS: Record<string, string> = {
  swoosh: 'Gió quét chuyển cảnh (Swoosh)',
  'whoosh-fast': 'Lia nhanh sắc gọn (Whoosh fast)',
  'paper-flip': 'Lật / xé trang giấy (Paper flip)',
  pop: 'Bật thẻ / điểm nhấn (Pop)',
  chime: 'Chuông hợp âm nhẹ (Chime)',
  ding: 'Chuông chốt ý (Ding)',
  click: 'Nhấp gọn số liệu (Click)',
};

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
  hold: 'Cầm vật trên tay',
  'throw-windup': 'Lấy đà ném / lia',
  throw: 'Vung tay ném / lia',
  'crouch-pickup': 'Cúi người nhặt vật',
  wave: 'Vẫy tay chào hỏi',
  cheer: 'Giơ tay ăn mừng',
};

export const CHARACTER_INTERACTION_LABELS: Record<string, string> = {
  none: 'Không tương tác đặc biệt',
  'skip-stone': 'Cầm đá & lia nảy trên mặt hồ (kèm sóng nước)',
  'throw-prop': 'Lấy đà & ném vật thể theo vòng cung',
  'pick-up-prop': 'Cúi xuống nhặt vật thể lên tay',
  'drink-sip': 'Cầm ly đưa lên uống nhẹ',
  'read-book': 'Cầm sách mở & chăm chú đọc',
  'wave-greet': 'Vẫy tay chào thân thiện',
  'fish-cast': 'Vung cần câu thả phao xuống mặt nước',
};

export const CAMERA_LABELS: Record<string, string> = {
  static: 'Cố định',
  'zoom-in': 'Phóng to chậm',
  'zoom-out': 'Thu nhỏ dần',
  'pan-left': 'Lia sang trái',
  'pan-right': 'Lia sang phải',
  shake: 'Rung nhấn mạnh',
  drift: 'Trôi nhẹ liên tục (Drift)',
  'push-in': 'Đẩy cận nhấn nhịp (Push-in)',
  'whip-pan': 'Lia nhanh chuyển góc (Whip-pan)',
  'pull-out': 'Lùi máy mở rộng cảnh (Pull-out)',
  follow: 'Bám theo nhân vật (Follow)',
};

export const SCENE_QUALITY_LABELS: Record<string, string> = {
  standard: '2D Tiêu chuẩn (tương thích dự án cũ)',
  enhanced: 'Không gian 3D chiều sâu (Ánh sáng & Phối cảnh thực)',
};

export const CAMERA_ANGLE_LABELS: Record<string, string> = {
  'eye-level': 'Ngang tầm mắt (Eye-level)',
  'low-angle': 'Góc thấp hất lên (Low-angle)',
  'high-angle': 'Góc cao nhìn xuống (High-angle)',
  'top-down': 'Nhìn thẳng từ trên xuống (Top-down)',
};

export const SHOT_SIZE_LABELS: Record<string, string> = {
  establishing: 'Toàn cảnh rộng thiết lập (Establishing)',
  wide: 'Toàn cảnh (Wide)',
  medium: 'Trung cảnh đối thoại (Medium)',
  'close-up': 'Cận cảnh biểu cảm (Close-up)',
};

export const TIME_OF_DAY_LABELS: Record<string, string> = {
  day: 'Ban ngày (ánh sáng trong)',
  sunset: 'Hoàng hôn (nắng vàng ấm)',
  night: 'Buổi tối (đèn phố & ánh đèn ấm)',
};

export const PROP_SCALE_MODE_LABELS: Record<string, string> = {
  world: 'Tỷ lệ thế giới thực (mét + gắn đất)',
  handheld: 'Vật cầm tay (theo tỷ lệ người)',
  tabletop: 'Đồ đặt trên bàn',
  overlay: 'Thẻ minh họa nổi (không bị lỗi tỷ lệ)',
  legacy: 'Cũ (giữ nguyên pixel thủ công)',
};

export const TRANSITION_LABELS: Record<string, string> = {
  cut: 'Cắt trực tiếp',
  fade: 'Mờ dần (Fade)',
  slide: 'Trượt ngang (Slide)',
  wipe: 'Quét màn (Wipe)',
  'paper-wipe': 'Quét mép giấy (Paper Wipe)',
  'color-flash': 'Chớp chuyển tông (Color Flash)',
  'whip-pan': 'Lia nhanh chuyển cảnh (Whip Pan)',
};

export const SCENE_TYPE_LABELS: Record<string, string> = {
  story: 'Kể chuyện / Hội thoại',
  explainer: 'Giải thích nguyên lý',
  data: 'Biểu đồ / Số liệu',
  title: 'Mở đầu / Chuyển chương',
  transition: 'Chuyển nhịp ngắn',
};

export const WEATHER_FX_LABELS: Record<string, string> = {
  none: 'Không hiệu ứng thời tiết',
  rain: 'Mưa rơi',
  snow: 'Tuyết rơi nhẹ',
  leaves: 'Lá bay theo gió',
  sunbeams: 'Tia nắng ấm',
  fireworks: 'Pháo hoa lễ hội',
  'night-vignette': 'Bóng đêm & ánh đèn ấm',
};

export const CAPTION_STYLE_LABELS: Record<string, string> = {
  'bold-outline': 'Chữ vàng viền đậm (chuẩn TikTok/Shorts)',
  'classic-box': 'Hộp nền tối bo tròn',
  'minimal-bar': 'Dải chữ tối giản',
  karaoke: 'Karaoke từng từ nổi bật',
  'paper-tag': 'Thẻ giấy viết tay',
  'math-plate': 'Khung bảng số liệu tối',
};

export const PROP_MOTION_LABELS: Record<string, string> = {
  none: 'Đứng yên',
  float: 'Lơ lửng nhẹ',
  spin: 'Quay tròn thuận chiều',
  'spin-ccw': 'Quay tròn ngược chiều',
  orbit: 'Quay quỹ đạo (hành tinh / vệ tinh)',
  run: 'Chạy băng qua / Chạy tới đích',
  fly: 'Bay lượn sóng hình sin',
  'arc-jump': 'Nhảy vòng cung parabol',
  'skip-water': 'Lia nảy trên mặt nước (kèm gợn sóng)',
  'throw-arc': 'Ném vòng cung có lực & xoay',
  swing: 'Đung đưa con lắc',
  shake: 'Rung lắc mạnh',
  bounce: 'Nảy tại chỗ',
  pulse: 'Phóng thu nhịp nhấn',
  'move-to': 'Di chuyển mượt A → B',
};

export const EXPLAINER_TYPE_LABELS: Record<string, string> = {
  counter: 'Số liệu tự chạy',
  'bar-chart': 'Biểu đồ cột động',
  'flow-steps': 'Sơ đồ quy trình từng bước',
  compare: 'Bảng so sánh 2 vế',
};

export const GENDER_LABELS: Record<string, string> = {
  male: 'Nam',
  female: 'Nữ',
};

export const AGE_GROUP_LABELS: Record<string, string> = {
  kid: 'Trẻ em / Học sinh nhỏ',
  young: 'Thanh niên / Sinh viên',
  adult: 'Trưởng thành',
  'middle-aged': 'Trung niên (chú, cô, bác)',
  senior: 'Người lớn tuổi (ông, bà)',
};

export const HAIR_STYLE_LABELS: Record<string, string> = {
  'short-neat': 'Tóc ngắn gọn',
  spiky: 'Tóc dựng trẻ trung',
  bob: 'Tóc ngang vai (Bob)',
  'long-straight': 'Tóc dài thẳng',
  ponytail: 'Buộc đuôi ngựa',
  curly: 'Tóc xoăn bồng',
  'bald-cap': 'Trùm mũ / Đầu trọc gọn',
  bun: 'Tóc búi củ tỏi / Búi sau',
  receding: 'Tóc thưa / Hói trán trung niên',
  pigtails: 'Tóc buộc hai chùm (trẻ em)',
};

export const FACIAL_HAIR_LABELS: Record<string, string> = {
  none: 'Không râu',
  stubble: 'Râu lún phún',
  mustache: 'Ria mép (chú / bác)',
  goatee: 'Râu dê / Râu cằm gọn',
  'full-beard': 'Râu quai nón rậm',
  'long-beard': 'Râu dài (ông lão)',
};

export const CHARACTER_STYLE_LABELS: Record<string, string> = {
  classic: 'Hoạt hình Việt 2D (Mặc định)',
  'stick-sticker': 'Stick-Bean Sticker (Shorts Khoa học / Lịch sử)',
  chibi: 'Chibi dễ thương (Giải trí / Thiếu nhi)',
  'flat-minimal': 'Minh họa phẳng tối giản (Infographic / Tài chính)',
};

export const ACCESSORY_LABELS: Record<string, string> = {
  none: 'Không phụ kiện',
  glasses: 'Kính cận',
  sunglasses: 'Kính râm thời trang',
  cap: 'Mũ lưỡi trai',
  'non-la': 'Nón lá Việt Nam',
  'bucket-hat': 'Mũ tai bèo đi nắng',
  headset: 'Tai nghe chụp tai',
  tie: 'Cà vạt công sở',
  scarf: 'Khăn choàng cổ',
  'red-scarf': 'Khăn quàng đỏ học sinh',
  'bearskin-hat': 'Mũ lông cao Lính gác Hoàng gia',
  crown: 'Vương miện vàng hoàng gia',
  'top-hat': 'Mũ chóp cao cổ điển (thế kỷ 19)',
  goggles: 'Kính bảo hộ nhà phát minh',
  'spark-hair': 'Tóc dựng giật điện (Hài hước / Khoa học)',
};

export const TOP_STYLE_LABELS: Record<string, string> = {
  't-shirt': 'Áo phông / Áo cộc tay',
  'tank-top': 'Áo ba lỗ (áo may-ô)',
  polo: 'Áo polo có cổ bẻ',
  'dress-shirt': 'Áo sơ mi dài tay',
  jacket: 'Áo khoác ngoài / Áo gió',
  'ao-ba-ba': 'Áo bà ba Nam Bộ',
  'ao-dai': 'Áo dài truyền thống Việt Nam',
  'royal-guard': 'Quân phục Lính gác (đai chéo chữ X)',
  'inventor-vest': 'Áo ghi-lê nhà phát minh + khăn cổ',
  'lab-coat': 'Áo blouse trắng khoa học / bác sĩ',
  'royal-cape': 'Áo choàng quý tộc / hoàng gia',
};

export const BOTTOM_STYLE_LABELS: Record<string, string> = {
  'long-pants': 'Quần dài (quần âu / jean)',
  shorts: 'Quần đùi / Quần short',
  'cargo-shorts': 'Quần lửng / Quần ngố túi hộp',
  skirt: 'Chân váy ngắn chữ A',
  'long-skirt': 'Váy dài / Quần ống rộng',
};

export const FOOTWEAR_STYLE_LABELS: Record<string, string> = {
  sneakers: 'Giày thể thao',
  'dep-to-ong': 'Dép tổ ong Việt Nam',
  'flip-flops': 'Dép tông / Dép kẹp',
  sandals: 'Dép quai hậu / Sandal',
  'leather-shoes': 'Giày tây / Giày da',
  barefoot: 'Chân trần',
};

export const CHARACTER_MOTION_LABELS: Record<string, string> = {
  none: 'Đứng tại chỗ',
  'walk-in-left': 'Đi bộ vào từ trái',
  'walk-in-right': 'Đi bộ vào từ phải',
  'run-in-left': 'Chạy nhanh vào từ trái',
  'run-in-right': 'Chạy nhanh vào từ phải',
  'move-to': 'Đi bộ tới vị trí đích',
  'run-to': 'Chạy nhanh tới vị trí đích',
  bounce: 'Nảy nhẹ nhấn mạnh',
  float: 'Lơ lửng nhẹ',
  hop: 'Nhảy bật vui vẻ',
  spin: 'Xoay tròn 360°',
};

export const CUSTOM_BG_STYLE_LABELS: Record<string, string> = {
  room: 'Phòng trong nhà (cửa sổ + nội thất)',
  outdoor: 'Ngoài trời (bầu trời + đường phố)',
  studio: 'Phòng thu / Bảng lưới kỹ thuật',
  minimal: 'Tối giản hiện đại (gradient mềm)',
  tech: 'Công nghệ / Khoa học (lưới + mạch)',
  nature: 'Thiên nhiên (đồi núi + cây xanh)',
  space: 'Vũ trụ sâu thẳm (sao lấp lánh + tinh vân)',
};

export const CUSTOM_OBJECT_KIND_LABELS: Record<string, string> = {
  composite: 'Tự lắp ghép đa hình khối (parts)',
  animal: 'Động vật tùy biến (tai, mắt, đuôi vẫy, 4 chân chạy)',
  planet: 'Hành tinh tùy biến (tự quay bề mặt + tùy chọn vành đai)',
  vehicle: 'Phương tiện tùy biến (thân xe + 2 bánh tự quay)',
  badge: 'Thẻ biểu tượng vector có nhãn',
};

export const CUSTOM_PART_MOTION_LABELS: Record<string, string> = {
  none: 'Cố định theo vật thể',
  spin: 'Bộ phận tự quay thuận chiều (bánh xe, cánh quạt)',
  'spin-ccw': 'Bộ phận tự quay ngược chiều',
  wag: 'Vẫy qua lại (đuôi động vật, ăng-ten)',
  'flap-left': 'Vỗ cánh trái',
  'flap-right': 'Vỗ cánh phải',
  'leg-left': 'Bước/chạy chân trái',
  'leg-right': 'Bước/chạy chân phải',
  pulse: 'Phập phồng nhịp sáng',
  blink: 'Nhấp nháy đèn / mắt',
};

export const DEFAULT_SETTINGS: Settings = {
  aspectRatio: '9:16',
  width: 1080,
  height: 1920,
  fps: 30,
  geminiModel: 'gemini-4-hydrogen',
  ttsBaseUrl: 'http://127.0.0.1:8000',
  ttsPreferLocal: true,
  ttsFallbackGemini: false,
  ttsVoice: 'default',
  ttsMaleVoice: 'auto',
  ttsFemaleVoice: 'auto',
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
  exportShowShotCodeHud: false,
  exportPreset: 'final-1080p',
  exportEngine: 'ffmpeg-direct',
  crf: 18,
  encoder: 'libx264',
  productionProfileId: 'general-shorts',
  ttsPronunciationMap: { Boong: 'Bong' },
};

export const STARTER_CHARACTERS: Character[] = [
  {
    id: 'minh-nv',
    name: 'Anh Minh',
    seed: 1042,
    rigStyle: 'classic',
    gender: 'male',
    ageGroup: 'adult',
    voiceId: 'auto',
    parts: {
      hairStyle: 'short-neat',
      facialHair: 'none',
      accessory: 'glasses',
      topStyle: 'dress-shirt',
      bottomStyle: 'long-pants',
      footwearStyle: 'leather-shoes',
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
    rigStyle: 'classic',
    gender: 'female',
    ageGroup: 'adult',
    voiceId: 'auto',
    parts: {
      hairStyle: 'bob',
      facialHair: 'none',
      accessory: 'none',
      topStyle: 't-shirt',
      bottomStyle: 'long-pants',
      footwearStyle: 'sneakers',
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
  packId: 'classic-2d-cartoon',
  packVersion: '1.0.0',
  meta: {
    topic: 'Lương 10 triệu một tháng có mua được nhà ở thành phố không?',
    language: 'vi',
    targetDurationMs: 64000,
    seed: 2026,
  },
  customBackgrounds: [],
  customObjects: [],
  shots: [
    {
      id: 'SH001',
      title: 'Mở đầu giới thiệu & câu hỏi gây chú ý',
      backgroundId: 'apartment',
      characters: [
        { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'shrug', initialEmotion: 'worried', scale: 1, motion: 'none', startAtMs: 0 },
        { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'idle', initialEmotion: 'thinking', scale: 1, motion: 'none', startAtMs: 0 },
      ],
      props: [
        { propId: 'house-model', layer: 'mid', x: 540, y: 820, scale: 1.15, motion: 'float', startAtMs: 0 },
      ],
      lines: [
        {
          speaker: 'minh-nv',
          text: 'Chào các bạn! Hôm nay Minh và Lan cùng giải đáp câu hỏi: lương mười triệu mỗi tháng liệu có mua được nhà ở thành phố không?',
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
        { characterId: 'lan-nv', slot: 'left', facing: 'right', initialPose: 'point', initialEmotion: 'neutral', scale: 1, motion: 'none', startAtMs: 0 },
        { characterId: 'minh-nv', slot: 'right', facing: 'left', initialPose: 'idle', initialEmotion: 'surprised', scale: 1, motion: 'none', startAtMs: 0 },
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
        { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'think', initialEmotion: 'thinking', scale: 1, motion: 'none', startAtMs: 0 },
        { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'happy', scale: 1, motion: 'none', startAtMs: 0 },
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
      title: 'Kết luận và kêu gọi đăng ký kênh',
      backgroundId: 'living-room',
      characters: [
        { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'point', initialEmotion: 'happy', scale: 1, motion: 'none', startAtMs: 0 },
        { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'happy', scale: 1, motion: 'none', startAtMs: 0 },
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
          text: 'Còn bạn đang tiết kiệm theo cách nào? Hãy bình luận bên dưới và bấm đăng ký kênh để đón xem tập mới nhất nhé!',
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
    packId: 'classic-2d-cartoon',
    packVersion: '1.0.0',
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_SETTINGS },
    style: {
      ...DEFAULT_PROJECT_STYLE,
      allowedLooks: [...DEFAULT_PROJECT_STYLE.allowedLooks],
      music: { ...DEFAULT_PROJECT_STYLE.music },
    },
    characters: STARTER_CHARACTERS.map((c) => ({ ...c, parts: { ...c.parts }, palette: { ...c.palette }, proportions: { ...c.proportions } })),
    script: JSON.parse(JSON.stringify(STARTER_SCRIPT)) as Script,
    audioMap: {},
  };
}

/** Tạo không gian dự án mới sạch hoàn toàn (không kèm kịch bản mẫu) với chế độ 3D mặc định */
export function createFreshWorkspaceProject(id = 'phien-lam-viec', name = 'Dự án mới'): Project {
  const now = new Date().toISOString();
  const baseChar = STARTER_CHARACTERS[0]!;
  const cleanChar = {
    ...baseChar,
    id: 'nhan-vat-1',
    name: 'Nhân vật 1',
    parts: { ...baseChar.parts },
    palette: { ...baseChar.palette },
    proportions: { ...baseChar.proportions },
  };
  const freshStyle = {
    ...DEFAULT_PROJECT_STYLE,
    sceneQuality: 'enhanced' as const,
    allowedLooks: [...DEFAULT_PROJECT_STYLE.allowedLooks],
    music: { ...DEFAULT_PROJECT_STYLE.music },
  };
  const freshScript: Script = {
    version: '3.2',
    packId: 'classic-2d-cartoon',
    packVersion: '1.0.0',
    meta: {
      topic: 'Dự án video mới',
      language: 'vi',
      targetDurationMs: 60000,
      seed: 2026,
    },
    style: freshStyle,
    customBackgrounds: [],
    customObjects: [],
    shots: [
      {
        id: 'SH001',
        title: 'Cảnh mở đầu',
        backgroundId: 'living-room',
        characters: [
          {
            characterId: cleanChar.id,
            slot: 'center',
            facing: 'right',
            initialPose: 'idle',
            initialEmotion: 'happy',
            scale: 1,
            motion: 'none',
            startAtMs: 0,
          },
        ],
        props: [],
        lines: [
          {
            speaker: cleanChar.id,
            text: 'Nhập lời thoại hoặc tải kịch bản JSON mới để bắt đầu dựng video.',
            emotion: 'happy',
            pose: 'talk',
          },
        ],
        camera: 'static',
        transition: 'cut',
      },
    ],
  };

  return {
    id,
    name,
    packId: 'classic-2d-cartoon',
    packVersion: '1.0.0',
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_SETTINGS },
    style: freshStyle,
    characters: [cleanChar],
    script: freshScript,
    audioMap: {},
  };
}
