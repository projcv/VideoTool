import type { PackMeta, PackSkillConfig } from '../types';

export const RISO_EDITORIAL_META: PackMeta = {
  name: 'Risograph / Editorial Motion',
  shortName: 'Riso Editorial',
  description:
    'Phong cách in Risograph 3 bản mực với chấm halftone, hạt giấy biên tập và lớp đồ họa báo chí hiện đại.',
  category: 'editorial-graphic',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/assets/packs/riso-editorial.svg',
  tags: ['riso', 'editorial', 'halftone', 'graphic', 'commentary'],
};

export const RISO_EDITORIAL_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/riso-editorial/SKILL.md',
  narrativeGuidance:
    'Nhịp báo chí gọn sắc (2.4–4.8s/cảnh), nhấn mạnh từ khóa trên phụ đề karaoke và đối chiếu trực quan bằng đạo cụ biểu tượng/đồ họa.',
  avgShotDurationSec: [2.4, 4.8],
  maxShotDurationSec: 7.0,
};
