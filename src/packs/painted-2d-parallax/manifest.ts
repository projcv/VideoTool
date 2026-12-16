import type { PackMeta, PackSkillConfig } from '../types';

export const PAINTED_2D_PARALLAX_META: PackMeta = {
  name: 'Painted 2D Parallax',
  shortName: 'Painted 2.5D',
  description:
    'Tranh vẽ màu ấm đa lớp parallax với sàn phối cảnh, hiệu ứng thời tiết hữu cơ và nhịp trôi máy điện ảnh êm ái.',
  category: 'painted-25d',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/assets/packs/painted-2d-parallax.svg',
  tags: ['painted', 'parallax', '2.5d', 'atmospheric', 'storytelling'],
};

export const PAINTED_2D_PARALLAX_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/painted-2d-parallax/SKILL.md',
  narrativeGuidance:
    'Nhịp kể lắng đọng, giàu không khí (3.0–6.0s/cảnh), chuyển máy drift/pan mềm mại kết hợp thời tiết (sunbeams, leaves, rain) và ánh sáng ấm.',
  avgShotDurationSec: [3.0, 6.0],
  maxShotDurationSec: 8.5,
};
