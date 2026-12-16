import type { PackMeta, PackSkillConfig } from '../types';

export const CLASSIC_2D_CARTOON_META: PackMeta = {
  name: 'Classic Flat 2D Cartoon',
  shortName: 'Classic 2D',
  description:
    'Hoạt hình 2D phẳng cổ điển sắc nét, dàn dựng đối thoại nhiều nhân vật sinh động, ngôn ngữ hình thể rõ nét và tương thích ngược mặc định với kịch bản JSON cũ.',
  category: 'cartoon-2d',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/packs/classic-2d-cartoon.svg',
  tags: ['2d', 'classic', 'cartoon', 'dialogue', 'default', 'legacy-compatible'],
};

export const CLASSIC_2D_CARTOON_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/classic-2d-cartoon/SKILL.md',
  narrativeGuidance:
    'Dàn dựng đối thoại 2D sạch mắt (2.5–5.5s/cảnh), tuân thủ quy tắc 180° (trái nhìn phải, phải nhìn trái), đổi tư thế và biểu cảm khớp nhịp thoại tiếng Việt 120–165 từ/phút.',
  avgShotDurationSec: [2.5, 5.5],
  maxShotDurationSec: 8.5,
};
