import type { PackMeta, PackSkillConfig } from '../types';

export const CLASSIC_2D_CARTOON_META: PackMeta = {
  name: 'Classic Flat 2D Cartoon',
  shortName: 'Classic 2D',
  description:
    'Hoạt hình 2D phẳng cổ điển sắc nét, thân thiện với mọi kịch bản kể chuyện đời sống và tương thích ngược mặc định với kịch bản JSON cũ.',
  category: 'cartoon-2d',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/assets/packs/classic-2d-cartoon.svg',
  tags: ['2d', 'classic', 'cartoon', 'default', 'legacy-compatible'],
};

export const CLASSIC_2D_CARTOON_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/classic-2d-cartoon/SKILL.md',
  narrativeGuidance:
    'Tuân thủ trọn vẹn 4 Luật Đạo diễn (Hợp đồng Hình ảnh, Thế giới Sống, Chiều sâu 3 lớp, Nhịp cắt Đa góc), đối thoại tự nhiên tiếng Việt 85–220 từ/phút.',
  avgShotDurationSec: [2.5, 5.5],
  maxShotDurationSec: 8.5,
};
