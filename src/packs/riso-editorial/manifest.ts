import type { PackMeta, PackSkillConfig } from '../types';

export const RISO_EDITORIAL_META: PackMeta = {
  name: 'Risograph / Editorial Motion',
  shortName: 'Riso Editorial',
  description:
    'Phong cách in Risograph giới hạn 2–3 bản mực tương phản cao, chấm halftone, hạt giấy biên tập và đồ họa chữ báo chí sắc nét.',
  category: 'editorial-graphic',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/packs/riso-editorial.svg',
  tags: ['riso', 'editorial', 'halftone', 'graphic', 'typography', 'commentary'],
};

export const RISO_EDITORIAL_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/riso-editorial/SKILL.md',
  narrativeGuidance:
    'Nhịp biên tập báo chí gọn sắc (2.4–4.8s/cảnh), bảng màu mực in tương phản mạnh, nhấn từ khóa trên phụ đề karaoke in hoa và minh họa trực diện bằng đạo cụ biểu tượng.',
  avgShotDurationSec: [2.4, 4.8],
  maxShotDurationSec: 7.0,
};
