import type { PackMeta, PackSkillConfig } from '../types';

export const STICKER_DIORAMA_25D_META: PackMeta = {
  name: '2.5D Sticker Diorama',
  shortName: 'Sticker 2.5D',
  description:
    'Bối cảnh diorama 3D có chiều sâu kết hợp nhân vật sticker 2D viền trắng dày 10px, ánh sáng động phản hồi theo trạng thái đạo cụ và nhịp cắt Shorts sắc bén.',
  category: 'diorama-25d',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/packs/sticker-diorama-25d.svg',
  tags: ['2.5d', 'sticker', 'diorama', 'shorts', 'dynamic-light', 'snappy'],
};

export const STICKER_DIORAMA_25D_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/sticker-diorama-25d/SKILL.md',
  narrativeGuidance:
    'Nhịp visual beat dứt khoát (1.8–3.5s/cảnh), nhân vật chiếm 40%–55% chiều cao khung dọc 9:16, tiền cảnh không che mặt, kể chuyện bằng tương phản sáng/tối từ đạo cụ phát sáng và hiệu ứng 2D bật nhịp.',
  avgShotDurationSec: [1.8, 3.5],
  maxShotDurationSec: 5.5,
};
