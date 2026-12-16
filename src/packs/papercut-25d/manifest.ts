import type { PackMeta, PackSkillConfig } from '../types';

export const PAPERCUT_25D_META: PackMeta = {
  name: 'Paper-Cut 2.5D Craft',
  shortName: 'Paper-Cut 2.5D',
  description:
    'Thủ công cắt giấy nhiều lớp với bóng đổ tầng mềm, nhãn giấy viết tay và chuyển cảnh xé mép giấy tinh tế.',
  category: 'craft-25d',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/assets/packs/papercut-25d.svg',
  tags: ['papercut', 'craft', '2.5d', 'layered', 'shadows'],
};

export const PAPERCUT_25D_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/papercut-25d/SKILL.md',
  narrativeGuidance:
    'Nhịp kể ấm áp như sách bật nổi (pop-up book, 2.8–5.5s/cảnh), dùng chuyển cảnh paper-wipe và âm thanh lật giấy (paper-flip) tạo cảm giác thủ công.',
  avgShotDurationSec: [2.8, 5.5],
  maxShotDurationSec: 7.5,
};
