import type { CaptionStyle, ProjectStyleConfig, Settings } from '../shared/schemas';
import { defaultStyleRegistry, normalizeStylePackId, type StylePackRegistry } from './registry';
import { normalizeProjectStyleConfig } from './resolver';
import type { StyleComboPreset } from './types';

export interface StudioStyleComboPreset extends StyleComboPreset {
  tagline: string;
  accentHex: string;
}

/**
 * 3 Combo phong cách dựng sẵn, luôn tương thích với các look hiện có trong registry.
 * Ở các giai đoạn 4 & 9, khi look mới được đăng ký, combo có thể mở rộng tự động mà không phá cấu trúc.
 */
export const STYLE_COMBO_PRESETS: readonly StudioStyleComboPreset[] = [
  {
    id: 'combo-paper-craft',
    name: 'Thủ công Giấy Cắt + Sơ Đồ',
    tagline: 'Paper-cut · Nhãn giấy · Chuyển cảnh xé giấy',
    description: 'Giấy cắt lớp ấm áp cho cảnh kể chuyện kết hợp bảng sơ đồ rõ nét cho cảnh biểu đồ số liệu.',
    accentHex: '#F59E0B',
    config: {
      primaryLook: 'paper-cut',
      allowedLooks: ['paper-cut', 'diagram-math'],
      topicPack: 'personal-finance',
      storyFormula: 'problem-agitate-solve',
      camera: 'camera-dynamic-basic',
      caption: 'caption-paper-tag',
      music: { pack: 'music-upbeat-story', volume: 0.18, seed: 7 },
      sfx: true,
      paletteHarmony: 'inherit-primary',
    },
  },
  {
    id: 'combo-knowledge-explainer',
    name: 'Bảng Sơ Đồ & Kiến Thức (Manim)',
    tagline: 'Diagram-math · Trôi máy tài liệu · Lầm tưởng vs Sự thật',
    description: 'Nền bảng tối lưới xanh sắc nét, phụ đề kiểu bài giảng và nhạc nền trầm ấm không át giọng đọc.',
    accentHex: '#29ABCA',
    config: {
      primaryLook: 'diagram-math',
      allowedLooks: ['diagram-math', 'classic'],
      topicPack: 'bite-knowledge',
      storyFormula: 'myth-vs-fact',
      camera: 'camera-documentary-drift',
      caption: 'caption-math-plate',
      music: { pack: 'music-warm-ambient', volume: 0.16, seed: 12 },
      sfx: true,
      paletteHarmony: 'inherit-primary',
    },
  },
  {
    id: 'combo-classic-riso',
    name: 'Hoạt hình Cổ Điển + In Risograph',
    tagline: 'Classic + Riso · Phụ đề Karaoke · Đời sống',
    description: 'Giữ nét hoạt hình cổ điển quen thuộc, cho phép đổi điểm nhấn sang in Risograph 3 bản mực hoặc sơ đồ.',
    accentHex: '#EC4899',
    config: {
      primaryLook: 'classic',
      allowedLooks: ['classic', 'riso', 'diagram-math'],
      topicPack: 'relationships',
      storyFormula: 'true-process-beats',
      camera: 'camera-dynamic-basic',
      caption: 'caption-karaoke',
      music: { pack: 'music-lofi-daily', volume: 0.16, seed: 3 },
      sfx: true,
      paletteHarmony: 'inherit-primary',
    },
  },
  {
    id: 'combo-painted-cinematic',
    name: 'Không gian 3D Chiều Sâu + Nhân vật 2D',
    tagline: 'Bối cảnh 3D thật · Ánh sáng điện ảnh · Sơ đồ minh họa',
    description:
      'Kể chuyện điện ảnh với nhân vật 2D viền sắc nét đặt trong không gian phòng/phố 3D thật có chiều sâu và ánh sáng thực.',
    accentHex: '#A855F7',
    config: {
      primaryLook: 'painted-depth',
      allowedLooks: ['painted-depth', 'diagram-math'],
      topicPack: 'career-skills',
      storyFormula: 'true-process-beats',
      camera: 'camera-documentary-drift',
      caption: 'caption-karaoke',
      music: { pack: 'music-warm-ambient', volume: 0.17, seed: 21 },
      sfx: true,
      paletteHarmony: 'inherit-primary',
      sceneQuality: 'enhanced',
    },
  },
];

/** Áp dụng 1 Combo mẫu lên cấu hình hiện hành, đảm bảo mọi look trong combo đều đã đăng ký trong registry */
export function applyStyleComboPreset(
  current: ProjectStyleConfig,
  comboId: string,
  registry: StylePackRegistry = defaultStyleRegistry,
): ProjectStyleConfig {
  const preset = STYLE_COMBO_PRESETS.find((c) => c.id === comboId);
  if (!preset) return normalizeProjectStyleConfig(current);

  const requestedPrimary = preset.config.primaryLook ?? current.primaryLook;
  const primaryLook = registry.hasLook(requestedPrimary) ? requestedPrimary : 'classic';
  const requestedAllowed = (preset.config.allowedLooks ?? [primaryLook]).filter((id) => registry.hasLook(id));
  const allowedLooks = requestedAllowed.length > 0 ? requestedAllowed : [primaryLook];

  return normalizeProjectStyleConfig({
    ...current,
    ...preset.config,
    primaryLook,
    allowedLooks,
    music: {
      ...current.music,
      ...preset.config.music,
    },
  });
}

/**
 * Đồng bộ các thiết lập tương thích ngược trong project.settings (captionStyle, musicId, musicVolume)
 * khi người dùng thay đổi cấu hình trong Style Studio.
 */
export function syncSettingsWithStyle(
  settings: Settings,
  style: ProjectStyleConfig,
  registry: StylePackRegistry = defaultStyleRegistry,
): Settings {
  const captionNorm = normalizeStylePackId(style.caption).replace(/^caption-/, '');
  const validCaptions: CaptionStyle[] = [
    'classic-box',
    'bold-outline',
    'minimal-bar',
    'karaoke',
    'paper-tag',
    'math-plate',
  ];
  const nextCaptionStyle: CaptionStyle = (validCaptions as string[]).includes(captionNorm)
    ? (captionNorm as CaptionStyle)
    : settings.captionStyle;

  const musicManifest = registry.getManifest(style.music.pack);
  const legacyMusicId =
    typeof musicManifest?.params.legacyMusicId === 'string'
      ? musicManifest.params.legacyMusicId
      : style.music.pack === 'music-none'
        ? 'none'
        : settings.musicId;

  return {
    ...settings,
    captionStyle: nextCaptionStyle,
    musicId: legacyMusicId,
    musicVolume: style.music.volume,
  };
}
