import type { PackMeta, PackSkillConfig } from '../types';

export const INK_CROSSHATCH_META: PackMeta = {
  name: 'Ink / Crosshatch Noir',
  shortName: 'Ink Noir',
  description:
    'Nét phác thảo bút mực gạch bóng (crosshatch) tương phản cao, ánh sáng kịch tính và không khí trinh thám / lịch sử cổ điển.',
  category: 'noir-ink',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/assets/packs/ink-crosshatch.svg',
  tags: ['ink', 'crosshatch', 'noir', 'high-contrast', 'mystery'],
};

export const INK_CROSSHATCH_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/ink-crosshatch/SKILL.md',
  narrativeGuidance:
    'Nhịp kể kịch tính có khoảng lặng (2.8–5.5s/cảnh), dùng ánh sáng night/candlelight tương phản mạnh, cận cảnh phản ứng và góc thấp/cao có chủ đích.',
  avgShotDurationSec: [2.8, 5.5],
  maxShotDurationSec: 8.0,
};
