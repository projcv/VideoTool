import type { PackMeta, PackSkillConfig } from '../types';

export const STICKER_DIORAMA_25D_META: PackMeta = {
  name: '2.5D Sticker Diorama',
  shortName: 'Sticker 2.5D',
  description:
    'Bối cảnh diorama 3D có chiều sâu kết hợp nhân vật sticker 2D viền trắng dày, ánh sáng động theo đạo cụ phát sáng và nhịp cắt gọn sắc.',
  category: 'diorama-25d',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/assets/packs/sticker-diorama-25d.svg',
  tags: ['2.5d', 'sticker', 'diorama', 'shorts', 'dynamic-light', 'snappy'],
};

export const STICKER_DIORAMA_25D_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/sticker-diorama-25d/SKILL.md',
  narrativeGuidance:
    'Nhịp Shorts dứt khoát (2.0–4.5s/cảnh), mở đầu hook gây tò mò trong 3 giây đầu, mỗi câu thoại gắn 1 đạo cụ phát sáng hoặc tư thế sticker bật nhịp rõ ràng.',
  avgShotDurationSec: [2.2, 4.5],
  maxShotDurationSec: 6.5,
};
