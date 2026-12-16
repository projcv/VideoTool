import type { PackMeta, PackSkillConfig } from '../types';

export const INK_CROSSHATCH_META: PackMeta = {
  name: 'Ink / Crosshatch Noir',
  shortName: 'Ink Noir',
  description:
    'Nét phác thảo bút mực gạch bóng (crosshatch) tương phản cao, ánh sáng chiaroscuro kịch tính và nhịp kể hồi hộp đậm chất trinh thám / hồ sơ.',
  category: 'noir-ink',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/packs/ink-crosshatch.svg',
  tags: ['ink', 'crosshatch', 'noir', 'high-contrast', 'suspense', 'mystery'],
};

export const INK_CROSSHATCH_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/ink-crosshatch/SKILL.md',
  narrativeGuidance:
    'Nhịp kể kịch tính có khoảng lặng (2.8–5.5s/cảnh), dùng ánh sáng night/candlelight tương phản mạnh, góc thấp/cao có chủ đích và tiết lộ manh mối từng lớp rõ ràng.',
  avgShotDurationSec: [2.8, 5.5],
  maxShotDurationSec: 8.0,
};
