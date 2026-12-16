export { StyleResourceCache } from './cache';
export {
  computeCameraTransform,
  type CameraTransformInput,
  type CameraTransformResult,
} from './cameras';
export {
  buildKaraokeCaptionContainer,
  getCaptionSafeHorizontalBounds,
  partitionKaraokePages,
  type KaraokeCaptionParams,
  type KaraokePageSlice,
} from './captions';
export {
  buildWeatherFxLayer,
  type WeatherFxRenderParams,
} from './fx/weather';
export {
  applyStyleComboPreset,
  STYLE_COMBO_PRESETS,
  syncSettingsWithStyle,
  type StudioStyleComboPreset,
} from './combos';
export { CLASSIC_LOOK_ADAPTER, CLASSIC_LOOK_MANIFEST } from './looks/classic';
export {
  CROSSHATCH_EXPLAINER_THEME,
  CROSSHATCH_LOOK_ADAPTER,
  CROSSHATCH_MANIFEST,
} from './looks/crosshatch';
export {
  DIAGRAM_MATH_EXPLAINER_THEME,
  DIAGRAM_MATH_LOOK_ADAPTER,
  DIAGRAM_MATH_MANIFEST,
} from './looks/diagramMath';
export {
  buildPaintedDepthStageLayers,
  PAINTED_DEPTH_EXPLAINER_THEME,
  PAINTED_DEPTH_LOOK_ADAPTER,
  PAINTED_DEPTH_MANIFEST,
} from './looks/paintedDepth';
export {
  PAPER_CUT_EXPLAINER_THEME,
  PAPER_CUT_LOOK_ADAPTER,
  PAPER_CUT_MANIFEST,
} from './looks/paperCut';
export { RISO_EXPLAINER_THEME, RISO_LOOK_ADAPTER, RISO_MANIFEST } from './looks/riso';
export {
  defaultStyleRegistry,
  normalizeStylePackId,
  PLANNED_LOOK_ROADMAP,
  StylePackRegistry,
  type PlannedLookRoadmapItem,
} from './registry';
export {
  buildExtendedQaChecks,
  buildProjectStyleFromPack,
  buildStyleQaChecks,
  inferSceneType,
  normalizeProjectStyleConfig,
  resolveProjectStyles,
  type StyleQaCheckItem,
} from './resolver';
export {
  applyTransitionEffect,
  computeTransitionProgress,
  getTransitionDurationMs,
  type TransitionApplyInput,
  type TransitionApplyResult,
} from './transitions';
export { SAMPLE_SCRIPTS_V32, type SampleScriptPreset } from './topics/sampleScripts';
export type {
  CaptionStyle,
  DisposableStyleResource,
  DrawStyleContext,
  ExplainerStyleTheme,
  FrameStyleContext,
  LookAdapter,
  ProjectStyleConfig,
  ResolvedProjectStyles,
  ResolvedShotStyle,
  SceneType,
  StyleComboPreset,
  StyleConsistencyWarning,
  StylePackKind,
  StylePackLicense,
  StylePackManifest,
  StylePackSlot,
  StyleResourceCacheLike,
  StyleWarningCode,
  TransitionType,
  WeatherFx,
} from './types';
