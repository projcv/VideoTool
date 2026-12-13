import { z } from 'zod';

// Quy ước bắt buộc: mọi ID tài nguyên/nhân vật dùng chữ thường kebab-case
export const KEBAB_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SHOT_CODE_REGEX = /^SH\d{3}$/;
export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const KebabIdSchema = z
  .string()
  .min(1, 'Mã định danh không được rỗng')
  .max(64, 'Mã định danh tối đa 64 ký tự')
  .regex(KEBAB_ID_REGEX, 'Mã định danh phải là chữ thường dạng kebab-case (ví dụ: phong-khach)');

export const EmotionSchema = z.enum([
  'neutral',
  'happy',
  'sad',
  'worried',
  'surprised',
  'angry',
  'thinking',
]);

export const PoseSchema = z.enum([
  'idle',
  'talk',
  'point',
  'shrug',
  'walk-1',
  'walk-2',
  'sit',
  'think',
]);

export const MouthShapeSchema = z.enum(['closed', 'small', 'medium', 'wide', 'round']);

export const HairStyleSchema = z.enum([
  'short-neat',
  'spiky',
  'bob',
  'long-straight',
  'ponytail',
  'curly',
  'bald-cap',
]);

export const AccessorySchema = z.enum(['none', 'glasses', 'cap', 'headset', 'tie', 'scarf']);

export const AgeGroupSchema = z.enum(['young', 'adult', 'senior']);

export const CameraMoveSchema = z.enum(['static', 'zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'shake']);

export const TransitionSchema = z.enum(['cut', 'fade', 'slide']);

export const CharacterSlotSchema = z.enum(['left', 'center', 'right']);

export const CharacterSchema = z.object({
  id: KebabIdSchema,
  name: z.string().min(1).max(60),
  seed: z.number().int().min(1),
  ageGroup: AgeGroupSchema.default('adult'),
  voiceId: z.string().min(1).max(80).default('default'),
  parts: z.object({
    hairStyle: HairStyleSchema,
    accessory: AccessorySchema,
  }),
  palette: z.object({
    skin: z.string().regex(HEX_COLOR_REGEX),
    hair: z.string().regex(HEX_COLOR_REGEX),
    shirt: z.string().regex(HEX_COLOR_REGEX),
    pants: z.string().regex(HEX_COLOR_REGEX),
    shoes: z.string().regex(HEX_COLOR_REGEX),
    accent: z.string().regex(HEX_COLOR_REGEX),
  }),
  proportions: z.object({
    heightScale: z.number().min(0.8).max(1.2),
    headScale: z.number().min(0.85).max(1.25),
    shoulderScale: z.number().min(0.85).max(1.2),
  }),
});

export const LineSchema = z.object({
  id: KebabIdSchema.optional(),
  speaker: KebabIdSchema,
  text: z.string().min(1, 'Nội dung thoại không được để trống').max(400),
  emotion: EmotionSchema.default('neutral'),
  pose: PoseSchema.optional(),
});

export const ShotCharacterPlacementSchema = z.object({
  characterId: KebabIdSchema,
  slot: CharacterSlotSchema,
  facing: z.enum(['left', 'right']).default('right'),
  initialPose: PoseSchema.default('idle'),
  initialEmotion: EmotionSchema.default('neutral'),
});

export const PropMotionSchema = z.enum(['none', 'float', 'spin', 'bounce', 'pulse', 'move-to']);

export const ShotPropPlacementSchema = z.object({
  propId: KebabIdSchema,
  layer: z.enum(['mid', 'foreground']).default('mid'),
  x: z.number().min(0).max(1080),
  y: z.number().min(0).max(1920),
  scale: z.number().min(0.3).max(2.5).default(1),
  motion: PropMotionSchema.default('none'),
  toX: z.number().min(0).max(1080).optional(),
  toY: z.number().min(0).max(1920).optional(),
  startAtMs: z.number().int().min(0).max(60000).default(0),
  durationMs: z.number().int().min(200).max(30000).optional(),
});

export const ExplainerTypeSchema = z.enum(['counter', 'bar-chart', 'flow-steps', 'compare']);

export const ExplainerItemSchema = z.object({
  label: z.string().min(1).max(60),
  value: z.number(),
  color: z.string().regex(HEX_COLOR_REGEX).optional(),
});

export const ExplainerBlockSchema = z.object({
  type: ExplainerTypeSchema,
  title: z.string().min(1).max(100),
  unit: z.string().max(24).default(''),
  items: z.array(ExplainerItemSchema).min(1).max(5),
});

export const ShotSchema = z.object({
  id: z.string().regex(SHOT_CODE_REGEX, 'Mã cảnh phải có dạng SH001, SH002...'),
  title: z.string().min(1).max(120).optional(),
  backgroundId: KebabIdSchema,
  characters: z.array(ShotCharacterPlacementSchema).min(0).max(3),
  props: z.array(ShotPropPlacementSchema).max(8).default([]),
  explainer: ExplainerBlockSchema.optional(),
  lines: z.array(LineSchema).min(1).max(10),
  camera: CameraMoveSchema.default('static'),
  transition: TransitionSchema.default('cut'),
  durationHintMs: z.number().int().min(1500).max(60000).optional(),
});

export const ScriptSchema = z.object({
  meta: z.object({
    topic: z.string().min(1).max(240),
    language: z.literal('vi').default('vi'),
    targetDurationMs: z.number().int().min(15000).max(300000).default(62000),
    seed: z.number().int().min(1).default(1024),
  }),
  shots: z.array(ShotSchema).min(1).max(40),
});

export const CaptionStyleSchema = z.enum(['classic-box', 'bold-outline', 'minimal-bar']);

export const SettingsSchema = z.object({
  width: z.number().int().min(360).max(2160).default(1080),
  height: z.number().int().min(640).max(3840).default(1920),
  fps: z.number().int().min(12).max(60).default(30),
  geminiModel: z.string().min(1).default('gemini-4-hydrogen'),
  ttsBaseUrl: z.string().default('http://127.0.0.1:8000'),
  ttsPreferLocal: z.boolean().default(true),
  ttsFallbackGemini: z.boolean().default(true),
  ttsVoice: z.string().min(1).default('default'),
  ttsSpeed: z.number().min(0.6).max(1.6).default(1.0),
  lineGapMs: z.number().int().min(0).max(2000).default(300),
  shotTailMs: z.number().int().min(0).max(3000).default(400),
  minShotMs: z.number().int().min(1000).max(10000).default(2000),
  musicId: z.string().default('lofi-daily'),
  musicVolume: z.number().min(0).max(1).default(0.18),
  loudnessTargetLufs: z.number().min(-24).max(-8).default(-14),
  captionsEnabled: z.boolean().default(true),
  captionStyle: CaptionStyleSchema.default('bold-outline'),
  showShotCodeHud: z.boolean().default(true),
  exportPreset: z.enum(['final-1080p', 'draft-540p']).default('final-1080p'),
  crf: z.number().int().min(14).max(32).default(18),
  encoder: z.enum(['libx264', 'h264_nvenc', 'h264_videotoolbox', 'h264_qsv']).default('libx264'),
});

export const AudioLineMetaSchema = z.object({
  key: z.string().min(1),
  shotId: z.string().regex(SHOT_CODE_REGEX),
  lineIndex: z.number().int().min(0),
  normalizedText: z.string(),
  voice: z.string(),
  speed: z.number(),
  provider: z.enum(['vieneu-local', 'gemini-tts', 'synthetic']),
  cacheHash: z.string().min(8),
  fileName: z.string().min(1),
  durationMs: z.number().int().min(100),
  sampleRate: z.number().int().min(8000),
  envelope: z.array(z.number().min(0).max(1)),
  envelopeWindowMs: z.number().int().min(10).default(33),
});

export const ProjectSchema = z.object({
  id: KebabIdSchema,
  name: z.string().min(1).max(80),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  settings: SettingsSchema,
  characters: z.array(CharacterSchema).min(1),
  script: ScriptSchema,
  audioMap: z.record(z.string(), AudioLineMetaSchema).default({}),
});

export const TimelineLineSchema = z.object({
  key: z.string(),
  shotId: z.string().regex(SHOT_CODE_REGEX),
  lineIndex: z.number().int().min(0),
  speaker: KebabIdSchema,
  text: z.string(),
  emotion: EmotionSchema,
  pose: PoseSchema,
  startMs: z.number().int().min(0),
  endMs: z.number().int().min(0),
  startFrame: z.number().int().min(0),
  endFrame: z.number().int().min(0),
  durationMs: z.number().int().min(0),
  isEstimated: z.boolean(),
  envelope: z.array(z.number()),
  envelopeWindowMs: z.number().int().min(10),
});

export const TimelineShotSchema = z.object({
  shotId: z.string().regex(SHOT_CODE_REGEX),
  index: z.number().int().min(0),
  startMs: z.number().int().min(0),
  endMs: z.number().int().min(0),
  startFrame: z.number().int().min(0),
  endFrame: z.number().int().min(0),
  durationMs: z.number().int().min(0),
  lines: z.array(TimelineLineSchema),
});

export const TimelineWarningSchema = z.object({
  code: z.enum(['TOO_SHORT_UNDER_60S', 'MISSING_AUDIO_ESTIMATED', 'SHOT_BELOW_MIN']),
  message: z.string(),
  deficitMs: z.number().int().min(0).optional(),
});

export const TimelineSchema = z.object({
  fps: z.number().int().min(12).max(60),
  totalDurationMs: z.number().int().min(0),
  totalFrames: z.number().int().min(0),
  shots: z.array(TimelineShotSchema),
  warnings: z.array(TimelineWarningSchema),
});

export const QaCheckItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  passed: z.boolean(),
  actual: z.string(),
  expected: z.string(),
});

export const QaReportSchema = z.object({
  generatedAt: z.string(),
  projectId: KebabIdSchema,
  passed: z.boolean(),
  outputFile: z.string(),
  srtFile: z.string().optional(),
  width: z.number().int(),
  height: z.number().int(),
  fps: z.number(),
  durationMs: z.number().int(),
  hasAudio: z.boolean(),
  fileSizeBytes: z.number().int(),
  loudnessLufs: z.number().nullable(),
  overflowWarnings: z.number().int().min(0),
  checks: z.array(QaCheckItemSchema),
});

export const PipelineStageStatusSchema = z.enum(['pending', 'running', 'done', 'failed', 'canceled', 'cached']);

export type Emotion = z.infer<typeof EmotionSchema>;
export type Pose = z.infer<typeof PoseSchema>;
export type MouthShape = z.infer<typeof MouthShapeSchema>;
export type HairStyle = z.infer<typeof HairStyleSchema>;
export type Accessory = z.infer<typeof AccessorySchema>;
export type CameraMove = z.infer<typeof CameraMoveSchema>;
export type TransitionType = z.infer<typeof TransitionSchema>;
export type CharacterSlot = z.infer<typeof CharacterSlotSchema>;
export type Character = z.infer<typeof CharacterSchema>;
export type Line = z.infer<typeof LineSchema>;
export type Shot = z.infer<typeof ShotSchema>;
export type Script = z.infer<typeof ScriptSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type AudioLineMeta = z.infer<typeof AudioLineMetaSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type PropMotion = z.infer<typeof PropMotionSchema>;
export type ShotPropPlacement = z.infer<typeof ShotPropPlacementSchema>;
export type ExplainerType = z.infer<typeof ExplainerTypeSchema>;
export type ExplainerBlock = z.infer<typeof ExplainerBlockSchema>;
export type TimelineLine = z.infer<typeof TimelineLineSchema>;
export type TimelineShot = z.infer<typeof TimelineShotSchema>;
export type TimelineWarning = z.infer<typeof TimelineWarningSchema>;
export type Timeline = z.infer<typeof TimelineSchema>;
export type QaReport = z.infer<typeof QaReportSchema>;
export type PipelineStageStatus = z.infer<typeof PipelineStageStatusSchema>;
