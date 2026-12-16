import type {
  AspectRatio,
  CameraAngle,
  CameraMove,
  CaptionStyle,
  CharacterStyle,
  Emotion,
  Pose,
  ShotSize,
  TransitionType,
  WeatherFx,
} from '../shared/schemas';

export const PACK_ID_VALUES = [
  'sticker-diorama-25d',
  'classic-2d-cartoon',
  'painted-2d-parallax',
  'papercut-25d',
  'riso-editorial',
  'ink-crosshatch',
  'motion-diagram',
] as const;

export type PackId = (typeof PACK_ID_VALUES)[number];

export type PackStageMode = 'three-25d' | 'pixi-2d' | 'remotion-diagram';

export type PackLightingPreset =
  | 'day'
  | 'dusk'
  | 'night'
  | 'indoor_warm'
  | 'candlelight'
  | 'studio'
  | 'neon';

export type PackCategory =
  | 'diorama-25d'
  | 'cartoon-2d'
  | 'painted-25d'
  | 'craft-25d'
  | 'editorial-graphic'
  | 'noir-ink'
  | 'explainer-motion';

export interface PackMeta {
  name: string;
  shortName: string;
  description: string;
  category: PackCategory;
  defaultAspectRatio: AspectRatio;
  supportedAspectRatios: readonly AspectRatio[];
  resolution: { width: number; height: number };
  fps: number;
  thumbnail: string;
  tags: readonly string[];
}

export interface PackSkillConfig {
  /** Workspace-relative path to the pack's SKILL.md */
  skillDocPath: string;
  narrativeGuidance: string;
  avgShotDurationSec: [number, number];
  maxShotDurationSec: number;
}

export interface PackCameraDefaults {
  cameraPackId: string;
  defaultMove: CameraMove;
  defaultShotSize: ShotSize;
  defaultAngle: CameraAngle;
  fovDeg: number;
  autoDirectEnabled: boolean;
}

export interface PackEnginePreset {
  stageMode: PackStageMode;
  lookId: string;
  lightingPreset: PackLightingPreset;
  dynamicPropLight: boolean;
  /** Strictly gates whether Explainer Board overlays (bar-chart, flow-steps, compare, counter) may render in this pack */
  allowExplainerBoard: boolean;
  cameraDefaults: PackCameraDefaults;
}

export interface PackCharacterPreset {
  rigStyle: CharacterStyle;
  stickerOutlinePx: number;
  snappyTransitions: boolean;
  allowedPoses: readonly Pose[];
  allowedExpressions: readonly Emotion[];
  screenHeightRatio: [number, number];
  allowNoCharacter?: boolean;
}

export interface PackCaptionPreset {
  presetId: CaptionStyle;
  maxWordsPerBeat: number;
  safeZoneBottomPct: number;
  uppercase: boolean;
}

export interface PackAudioPreset {
  defaultVoiceId: string;
  trimSilenceMs: number;
  sfxPackId: string;
  bgmMood: string;
  targetLufs: number;
}

export interface PackAssetFilter {
  allowedSceneIds: readonly string[] | '*';
  allowedPropIds: readonly string[] | '*';
  allowedOverlayFx: readonly WeatherFx[];
  allowedTransitions: readonly TransitionType[];
  allowedCameraRigs: readonly string[];
}

export interface PackScriptRules {
  minShots: number;
  maxShots: number;
  minWordsPerMin: number;
  maxWordsPerMin: number;
  sweetWordsPerMin: [number, number];
  maxWordsPerLine: number;
  maxCharsPerCaptionLine: number;
  maxConsecutiveSameShotSize: number;
  requireIntroOpening: boolean;
  requireSubscribeOutro: boolean;
  requireVisualContract: boolean;
  forbidBouncyOnDramatic: boolean;
  preferStaticExplainer?: boolean;
  snappyCloseUps?: boolean;
}

export interface ProductionPack {
  id: PackId;
  version: string;
  meta: PackMeta;
  skill: PackSkillConfig;
  engine: PackEnginePreset;
  character: PackCharacterPreset;
  captions: PackCaptionPreset;
  audio: PackAudioPreset;
  assets: PackAssetFilter;
  scriptRules: PackScriptRules;
}

export interface AssetRepresentations {
  three3d?: string;
  pixi2d?: string;
  sticker2d?: string;
  vectorIcon?: string;
}
