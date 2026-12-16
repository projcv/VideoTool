import type { Container, Filter, Texture } from 'pixi.js';
import type {
  CaptionStyle,
  ProjectStyleConfig,
  SceneType,
  StylePackKind,
  StylePackLicense,
  StylePackManifest,
  StylePackSlot,
  TransitionType,
  WeatherFx,
} from '../shared/schemas';

export type {
  CaptionStyle,
  ProjectStyleConfig,
  SceneType,
  StylePackKind,
  StylePackLicense,
  StylePackManifest,
  StylePackSlot,
  TransitionType,
  WeatherFx,
};

/**
 * Ngữ cảnh vẽ Tầng 2 truyền tùy chọn vào backgrounds / props / rig / explainer.
 * Khi look === 'classic' hoặc không truyền DrawStyleContext, mọi hàm vẽ giữ nguyên 100% nhánh cũ.
 */
export interface DrawStyleContext {
  lookId: string;
  strokeColor?: number;
  strokeScale: number;
  lineJitterPx: number;
  boilStep: number;
  seed: number;
  dropShadow?: {
    offsetX: number;
    offsetY: number;
    color: number;
    alpha: number;
  };
  paperRimWidth?: number;
  paperRimColor?: number;
}

/** Chủ đề màu & font tùy chọn cho khối đồ họa giải thích (src/scene/explainer.ts) */
export interface ExplainerStyleTheme {
  cardFill: number;
  cardAlpha: number;
  cardBorder: number;
  cardBorderAlpha: number;
  cardRadius: number;
  shadowColor: number;
  shadowAlpha: number;
  titleColor: number;
  labelColor: number;
  trackFill: number;
  seriesColors: readonly number[];
  fontUi: string;
  fontMono: string;
  showGrid?: boolean;
  gridColor?: number;
}

/** Tài nguyên có thể cache giữa các khung hình nhằm bảo vệ VRAM (<= 4GB) */
export interface DisposableStyleResource {
  destroy: () => void;
}

/** Giao diện cache tài nguyên cho LookAdapter (nằm ngoài cây stage bị xóa mỗi frame) */
export interface StyleResourceCacheLike {
  getOrCreateFilter<T extends Filter>(key: string, factory: () => T): T;
  getOrCreateTexture(key: string, factory: () => Texture): Texture;
  getOrCreateCustom<T extends DisposableStyleResource>(key: string, factory: () => T): T;
  has(key: string): boolean;
  readonly size: number;
}

/** Ngữ cảnh mỗi khung hình truyền vào LookAdapter */
export interface FrameStyleContext {
  lookId: string;
  sceneType: SceneType;
  frameIndex: number;
  boilStep: number;
  timeMs: number;
  shotLocalTimeMs: number;
  shotDurationMs: number;
  seed: number;
  stageWidth: number;
  stageHeight: number;
  cache?: StyleResourceCacheLike;
}

/** Adapter thực thi của một gói Look */
export interface LookAdapter {
  manifest: StylePackManifest;
  tier: 0 | 1 | 2 | 3;
  defaultCaptionStyle: CaptionStyle;
  defaultInterLookTransition?: TransitionType;
  explainerTheme?: ExplainerStyleTheme;
  /**
   * Trả về DrawStyleContext cho các hàm vẽ Tầng 2 (backgrounds/props/rig).
   * Gói classic trả về undefined để đi nguyên vẹn đường cũ.
   */
  getDrawContext?: (ctx: FrameStyleContext) => DrawStyleContext | undefined;
  /**
   * Áp hậu xử lý Tầng 1 lên container thế giới (dùng filter/texture tái sử dụng từ cache).
   * Giới hạn <= 2 filter pass toàn khung để đạt >= 24fps trên GTX 1650 (4GB VRAM).
   */
  applyWorldPostProcess?: (world: Container, ctx: FrameStyleContext) => void;
}

export type StyleWarningCode =
  | 'LOOK_NOT_FOUND'
  | 'LOOK_NOT_ALLOWED'
  | 'EXCESSIVE_LOOK_SWITCHES'
  | 'LOOK_SWITCH_MID_SENTENCE'
  | 'PACK_CONFLICT'
  | 'PACK_MISSING_REQUIREMENT'
  | 'PACK_LIMITATION'
  | 'UNVERIFIED_CLAIMS';

export interface StyleConsistencyWarning {
  code: StyleWarningCode;
  severity: 'error' | 'warn';
  message: string;
  shotId?: string;
  packId?: string;
}

export interface ResolvedShotStyle {
  shotId: string;
  shotIndex: number;
  sceneType: SceneType;
  lookId: string;
  prevLookId?: string;
  lookAdapter: LookAdapter;
  captionStyle: CaptionStyle;
  cameraPackId: string;
  weather: WeatherFx;
  showSpeechBubble: boolean;
  allowExplainerBoard: boolean;
  isLookSwitch: boolean;
  effectiveTransition: TransitionType;
  transitionAccentHex: string;
}

export interface ResolvedProjectStyles {
  config: ProjectStyleConfig;
  allowExplainerBoard: boolean;
  shots: ResolvedShotStyle[];
  usedLookIds: string[];
  lookSwitchCount: number;
  maxRecommendedSwitches: number;
  warnings: StyleConsistencyWarning[];
  errors: StyleConsistencyWarning[];
}

export interface StyleComboPreset {
  id: string;
  name: string;
  description: string;
  config: Partial<ProjectStyleConfig>;
}
