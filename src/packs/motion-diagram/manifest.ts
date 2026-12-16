import type { PackMeta, PackSkillConfig } from '../types';

export const MOTION_DIAGRAM_META: PackMeta = {
  name: 'Motion Diagram',
  shortName: 'Motion Diagram',
  description:
    'Bảng sơ đồ toán học & giải thích nguyên lý nền tối, lưới tọa độ sắc nét, biểu đồ chuyển động Remotion rõ chữ và không nhiễu mắt.',
  category: 'explainer-motion',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/assets/packs/motion-diagram.svg',
  tags: ['diagram', 'explainer', 'manim', 'data', 'infographic', 'remotion'],
};

export const MOTION_DIAGRAM_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/motion-diagram/SKILL.md',
  narrativeGuidance:
    'Giải thích nguyên lý rành mạch (3.0–6.0s/cảnh), ưu tiên khung máy tĩnh ổn định cho bảng biểu đồ/sơ đồ và đạo cụ kỹ thuật/khoa học trực quan.',
  avgShotDurationSec: [3.0, 6.0],
  maxShotDurationSec: 8.5,
};
