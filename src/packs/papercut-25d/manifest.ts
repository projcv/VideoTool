import type { PackMeta, PackSkillConfig } from '../types';

export const PAPERCUT_25D_META: PackMeta = {
  name: 'Paper-Cut 2.5D Craft',
  shortName: 'Paper-Cut 2.5D',
  description:
    'Thủ công cắt giấy nhiều lớp ấm áp với bóng đổ tầng mềm mại, nhãn giấy viết tay và chuyển cảnh xé mép giấy giàu xúc giác.',
  category: 'craft-25d',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/packs/papercut-25d.svg',
  tags: ['papercut', 'craft', '2.5d', 'layered', 'shadows', 'cozy'],
};

export const PAPERCUT_25D_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/papercut-25d/SKILL.md',
  narrativeGuidance:
    'Nhịp kể ấm áp như sách bật nổi pop-up (2.8–5.5s/cảnh), từng lớp bối cảnh và đạo cụ xuất hiện nối tiếp rõ tầng bóng đổ, kết hợp chuyển cảnh paper-wipe và tiếng lật giấy tự nhiên.',
  avgShotDurationSec: [2.8, 5.5],
  maxShotDurationSec: 7.5,
};
