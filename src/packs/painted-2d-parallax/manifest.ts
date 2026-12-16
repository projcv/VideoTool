import type { PackMeta, PackSkillConfig } from '../types';

export const PAINTED_2D_PARALLAX_META: PackMeta = {
  name: 'Painted 2D Parallax',
  shortName: 'Painted Parallax',
  description:
    'Nền vẽ minh họa nhiều lớp chiều sâu parallax, ánh sáng hoàng hôn/sương sớm giàu cảm xúc, hiệu ứng thời tiết hữu cơ và nhịp máy điện ảnh êm ái.',
  category: 'painted-25d',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/packs/painted-2d-parallax.svg',
  tags: ['painted', 'parallax', '2.5d', 'atmospheric', 'cinematic', 'storytelling'],
};

export const PAINTED_2D_PARALLAX_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/painted-2d-parallax/SKILL.md',
  narrativeGuidance:
    'Nhịp kể lắng đọng, giàu không khí (3.0–6.0s/cảnh), dùng máy drift/pan chậm để phô diễn chiều sâu đa lớp kết hợp thời tiết (sunbeams, leaves, rain) và chuyển cảnh fade mượt.',
  avgShotDurationSec: [3.0, 6.0],
  maxShotDurationSec: 8.5,
};
