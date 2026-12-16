import type { PackMeta, PackSkillConfig } from '../types';

export const MOTION_DIAGRAM_META: PackMeta = {
  name: 'Motion Diagram',
  shortName: 'Motion Diagram',
  description:
    'Bảng sơ đồ & giải thích nguyên lý nền lưới tọa độ sạch sẽ, đồ họa Remotion sắc nét, tùy chọn chế độ không nhân vật và phân cấp thông tin mạch lạc.',
  category: 'explainer-motion',
  defaultAspectRatio: '9:16',
  supportedAspectRatios: ['9:16', '16:9'],
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  thumbnail: '/packs/motion-diagram.svg',
  tags: ['diagram', 'explainer', 'manim', 'data', 'infographic', 'remotion', 'no-character'],
};

export const MOTION_DIAGRAM_SKILL: PackSkillConfig = {
  skillDocPath: 'src/packs/motion-diagram/SKILL.md',
  narrativeGuidance:
    'Giải thích hệ thống rành mạch từng bước (3.0–6.0s/cảnh), ưu tiên khung máy tĩnh ổn định, mật độ tối giản rõ trọng tâm và hỗ trợ chuyển đổi linh hoạt giữa chế độ không nhân vật và người dẫn tối giản.',
  avgShotDurationSec: [3.0, 6.0],
  maxShotDurationSec: 8.5,
};
