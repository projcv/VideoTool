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

export const PackIdSchema = z.enum([
  'sticker-diorama-25d',
  'classic-2d-cartoon',
  'painted-2d-parallax',
  'papercut-25d',
  'riso-editorial',
  'ink-crosshatch',
  'motion-diagram',
]);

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
  'hold',
  'throw-windup',
  'throw',
  'crouch-pickup',
  'wave',
  'cheer',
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
  'bun',
  'receding',
  'pigtails',
]);

export const FacialHairSchema = z.enum([
  'none',
  'stubble',
  'mustache',
  'goatee',
  'full-beard',
  'long-beard',
]);

export const AccessorySchema = z.enum([
  'none',
  'glasses',
  'sunglasses',
  'cap',
  'non-la',
  'bucket-hat',
  'headset',
  'tie',
  'scarf',
  'red-scarf',
  'bearskin-hat',
  'crown',
  'top-hat',
  'goggles',
  'spark-hair',
]);

export const TopStyleSchema = z.enum([
  't-shirt',
  'tank-top',
  'polo',
  'dress-shirt',
  'jacket',
  'ao-ba-ba',
  'ao-dai',
  'royal-guard',
  'inventor-vest',
  'lab-coat',
  'royal-cape',
]);

export const CharacterStyleSchema = z.enum([
  'classic',
  'stick-sticker',
  'chibi',
  'flat-minimal',
]);

export const BottomStyleSchema = z.enum([
  'long-pants',
  'shorts',
  'cargo-shorts',
  'skirt',
  'long-skirt',
]);

export const FootwearStyleSchema = z.enum([
  'sneakers',
  'dep-to-ong',
  'flip-flops',
  'sandals',
  'leather-shoes',
  'barefoot',
]);

export const AgeGroupSchema = z.enum(['kid', 'young', 'adult', 'middle-aged', 'senior']);

export const GenderSchema = z.enum(['male', 'female']);

export const CameraMoveSchema = z.enum([
  'static',
  'zoom-in',
  'zoom-out',
  'pan-left',
  'pan-right',
  'shake',
  'drift',
  'push-in',
  'whip-pan',
  'pull-out',
  'follow',
]);

export const SceneQualitySchema = z.enum(['standard', 'enhanced']);

export const CameraAngleSchema = z.enum(['eye-level', 'low-angle', 'high-angle', 'top-down']);

export const ShotSizeSchema = z.enum(['establishing', 'wide', 'medium', 'close-up']);

export const CameraPresetSchema = z.enum([
  'wide',
  'medium',
  'closeup',
  'over_shoulder',
  'two_shot',
  'top_down',
  'desk_medium',
  'reaction_closeup',
  'cutaway_overview',
]);

export const BeatOverlayTypeSchema = z.enum([
  'spark-burst',
  'shock-lines',
  'pulse-rings',
  'wave-line',
  'sweat-drop',
  'exclamation',
]);

export const ShotFxSchema = z.object({
  dust: z.boolean().optional(),
  fogDensity: z.number().min(0).max(1).optional(),
  beatOverlays: z.array(BeatOverlayTypeSchema).max(4).optional(),
});

export const TimeOfDaySchema = z.enum(['day', 'sunset', 'night']);

export const PropScaleModeSchema = z.enum(['legacy', 'world', 'handheld', 'tabletop', 'overlay']);

export const StandAtSchema = z.object({
  x: z.number().min(0).max(1),
  depth: z.number().min(0).max(1),
});

export const ExternalBackgroundSchema = z.object({
  imagePath: z.string().min(1).max(300),
  horizonY: z.number().min(200).max(1500).default(973),
  pxPerMeter: z.number().min(60).max(900).default(300),
  parallaxStrength: z.number().min(0).max(1).default(0.35),
  licenseNote: z.string().max(240).optional(),
});

export const TransitionSchema = z.enum([
  'cut',
  'fade',
  'slide',
  'wipe',
  'paper-wipe',
  'color-flash',
  'whip-pan',
]);

export const StylePackKindSchema = z.enum([
  'look',
  'environment',
  'camera',
  'transition',
  'caption',
  'music',
  'sfx',
  'fx',
  'topic',
  'storyFormula',
]);

export const StylePackSlotSchema = z.enum(['exclusive', 'additive']);

export const SceneTypeSchema = z.enum(['story', 'explainer', 'data', 'title', 'transition']);

export const WeatherFxSchema = z.enum([
  'none',
  'rain',
  'snow',
  'leaves',
  'sunbeams',
  'fireworks',
  'night-vignette',
]);

export const ScriptVersionSchema = z.enum(['3.1', '3.2']);

export const StylePackLicenseSchema = z.object({
  spdx: z.string().min(1),
  attribution: z.string().default(''),
  sourceUrl: z.string().optional(),
});

export const StylePackManifestSchema = z.object({
  id: KebabIdSchema,
  kind: StylePackKindSchema,
  name: z.string().min(1).max(80),
  description: z.string().min(1).max(280),
  slot: StylePackSlotSchema,
  sceneTypes: z
    .array(SceneTypeSchema)
    .default(['story', 'explainer', 'data', 'title', 'transition']),
  conflictsWith: z.array(KebabIdSchema).default([]),
  pairsWellWith: z.array(KebabIdSchema).default([]),
  requires: z.array(KebabIdSchema).default([]),
  limitations: z.array(z.string()).default([]),
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).default({}),
  preview: z.object({
    accentHex: z.string().regex(HEX_COLOR_REGEX).default('#38BDF8'),
    sampleBackgroundId: KebabIdSchema.optional(),
    badge: z.string().max(40).optional(),
  }),
  license: StylePackLicenseSchema,
});

export const ProjectMusicStyleSchema = z.object({
  pack: KebabIdSchema.default('music-lofi-daily'),
  volume: z.number().min(0).max(1).default(0.18),
  seed: z.number().int().min(1).default(1024),
});

export const ProjectStyleConfigSchema = z.object({
  primaryLook: KebabIdSchema.default('classic'),
  allowedLooks: z.array(KebabIdSchema).min(1).max(6).default(['classic']),
  maxLooks: z.number().int().min(1).max(6).default(3),
  topicPack: KebabIdSchema.default('personal-finance'),
  storyFormula: KebabIdSchema.default('problem-agitate-solve'),
  camera: KebabIdSchema.default('camera-static-clean'),
  caption: KebabIdSchema.default('caption-bold-outline'),
  music: ProjectMusicStyleSchema.default({
    pack: 'music-lofi-daily',
    volume: 0.18,
    seed: 1024,
  }),
  sfx: z.boolean().default(false),
  paletteHarmony: z.enum(['inherit-primary', 'per-look']).default('inherit-primary'),
  sceneQuality: SceneQualitySchema.default('standard'),
  autoDirect: z.boolean().default(false),
});

export const DEFAULT_PROJECT_STYLE: z.infer<typeof ProjectStyleConfigSchema> =
  ProjectStyleConfigSchema.parse({});

export const ClaimSchema = z.object({
  text: z.string().min(1).max(320),
  source: z.string().max(400).default(''),
  verified: z.boolean().default(false),
});

export const ShotSfxCueSchema = z.object({
  cue: KebabIdSchema,
  atMs: z.number().int().min(0).max(60000).default(0),
  volume: z.number().min(0).max(1).default(0.8),
});

export const CharacterSlotSchema = z.enum(['left', 'center', 'right']);

export const CharacterMotionSchema = z.enum([
  'none',
  'walk-in-left',
  'walk-in-right',
  'run-in-left',
  'run-in-right',
  'move-to',
  'run-to',
  'bounce',
  'float',
  'hop',
  'spin',
]);

export const CustomBackgroundStyleSchema = z.enum([
  'room',
  'outdoor',
  'studio',
  'minimal',
  'tech',
  'nature',
  'space',
]);

export const SafeAssetPathSchema = z
  .string()
  .min(1)
  .max(300)
  .refine(
    (p) => p.startsWith('/api/') && !p.includes('..') && !p.includes('\\'),
    'Đường dẫn tài nguyên phải là đường dẫn nội bộ hợp lệ bắt đầu bằng /api/',
  );

export const CustomBackgroundSchema = z.object({
  id: KebabIdSchema.optional(),
  label: z.string().min(1).max(80).optional(),
  description: z.string().max(200).optional(),
  style: CustomBackgroundStyleSchema.default('room'),
  skyTop: z.string().regex(HEX_COLOR_REGEX).default('#0F172A'),
  skyBottom: z.string().regex(HEX_COLOR_REGEX).default('#1E293B'),
  wall: z.string().regex(HEX_COLOR_REGEX).default('#1E293B'),
  floor: z.string().regex(HEX_COLOR_REGEX).default('#334155'),
  accent: z.string().regex(HEX_COLOR_REGEX).default('#38BDF8'),
  timeOfDay: z.enum(['day', 'sunset', 'night']).default('day'),
  subtitle: z.string().max(80).optional(),
  imagePath: SafeAssetPathSchema.optional(),
});

export const CharacterSchema = z.object({
  id: KebabIdSchema,
  name: z.string().min(1).max(60),
  seed: z.number().int().min(1),
  rigStyle: CharacterStyleSchema.default('classic'),
  stickerOutline: z.boolean().optional(),
  gender: GenderSchema.default('male'),
  ageGroup: AgeGroupSchema.default('adult'),
  voiceId: z.string().min(1).max(80).default('auto'),
  parts: z.object({
    hairStyle: HairStyleSchema,
    facialHair: FacialHairSchema.default('none'),
    accessory: AccessorySchema,
    topStyle: TopStyleSchema.default('t-shirt'),
    bottomStyle: BottomStyleSchema.default('long-pants'),
    footwearStyle: FootwearStyleSchema.default('sneakers'),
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

export const AspectRatioSchema = z.enum(['9:16', '16:9']);

export function getStageDimensionsForAspectRatio(
  aspectRatio: '9:16' | '16:9' = '9:16',
  preset: 'final-1080p' | 'draft-540p' = 'final-1080p',
): { width: number; height: number } {
  if (aspectRatio === '16:9') {
    return preset === 'draft-540p' ? { width: 960, height: 540 } : { width: 1920, height: 1080 };
  }
  return preset === 'draft-540p' ? { width: 540, height: 960 } : { width: 1080, height: 1920 };
}

export const LineSchema = z.object({
  id: KebabIdSchema.optional(),
  speaker: KebabIdSchema,
  text: z.string().min(1, 'Nội dung thoại không được để trống').max(400),
  emotion: EmotionSchema.default('neutral'),
  pose: PoseSchema.optional(),
});

export const CharacterInteractionSchema = z.enum([
  'none',
  'skip-stone',
  'throw-prop',
  'pick-up-prop',
  'drink-sip',
  'read-book',
  'wave-greet',
  'fish-cast',
]);

export type CharacterInteraction = z.infer<typeof CharacterInteractionSchema>;

export const ShotCharacterPlacementSchema = z.object({
  characterId: KebabIdSchema,
  slot: CharacterSlotSchema.default('center'),
  anchorId: z.string().min(1).max(64).optional(),
  facing: z.enum(['left', 'right']).default('right'),
  initialPose: PoseSchema.default('idle'),
  initialEmotion: EmotionSchema.default('neutral'),
  x: z.number().min(40).max(1880).optional(),
  y: z.number().min(360).max(1760).optional(),
  scale: z.number().min(0.55).max(1.6).default(1),
  motion: CharacterMotionSchema.default('none'),
  toSlot: CharacterSlotSchema.optional(),
  toX: z.number().min(40).max(1880).optional(),
  toY: z.number().min(360).max(1760).optional(),
  speed: z.number().min(0.2).max(4).optional(),
  startAtMs: z.number().int().min(0).max(60000).default(0),
  durationMs: z.number().int().min(200).max(30000).optional(),
  standAt: StandAtSchema.optional(),
  heldPropId: KebabIdSchema.optional(),
  heldHand: z.enum(['right', 'left']).optional(),
  interaction: CharacterInteractionSchema.optional(),
  interactionAtMs: z.number().int().min(0).max(60000).optional(),
  interactionTargetX: z.number().min(40).max(1040).optional(),
  interactionTargetY: z.number().min(400).max(1850).optional(),
});

export const PropMotionSchema = z.enum([
  'none',
  'float',
  'spin',
  'spin-ccw',
  'orbit',
  'run',
  'fly',
  'arc-jump',
  'skip-water',
  'throw-arc',
  'swing',
  'shake',
  'bounce',
  'pulse',
  'move-to',
]);

export const CustomObjectShapeSchema = z.enum([
  'circle',
  'ellipse',
  'rect',
  'roundRect',
  'polygon',
  'line',
  'star',
  'ring',
  'text',
]);

export const CustomPartMotionSchema = z.enum([
  'none',
  'spin',
  'spin-ccw',
  'wag',
  'flap-left',
  'flap-right',
  'leg-left',
  'leg-right',
  'pulse',
  'blink',
]);

export const CustomObjectPartSchema = z.object({
  shape: CustomObjectShapeSchema,
  x: z.number().min(-400).max(400).default(0),
  y: z.number().min(-400).max(400).default(0),
  width: z.number().min(1).max(600).optional(),
  height: z.number().min(1).max(600).optional(),
  radius: z.number().min(1).max(300).optional(),
  radiusX: z.number().min(1).max(300).optional(),
  radiusY: z.number().min(1).max(300).optional(),
  cornerRadius: z.number().min(0).max(120).optional(),
  points: z.array(z.number().min(-400).max(400)).min(4).max(48).optional(),
  starPoints: z.number().int().min(3).max(12).optional(),
  innerRadius: z.number().min(1).max(260).optional(),
  text: z.string().max(40).optional(),
  fontSize: z.number().min(10).max(96).optional(),
  fill: z.string().regex(HEX_COLOR_REGEX).optional(),
  alpha: z.number().min(0).max(1).optional(),
  stroke: z.string().regex(HEX_COLOR_REGEX).optional(),
  strokeWidth: z.number().min(0).max(20).optional(),
  rotationDeg: z.number().min(-360).max(360).optional(),
  partMotion: CustomPartMotionSchema.optional(),
  motionSpeed: z.number().min(0.1).max(8).optional(),
});

export const CustomObjectKindSchema = z.enum(['composite', 'animal', 'planet', 'vehicle', 'badge']);

export const CustomObjectSchema = z.object({
  id: KebabIdSchema.optional(),
  label: z.string().min(1).max(60).optional(),
  description: z.string().max(200).optional(),
  kind: CustomObjectKindSchema.default('composite'),
  basePropId: KebabIdSchema.optional(),
  imagePath: SafeAssetPathSchema.optional(),
  primaryColor: z.string().regex(HEX_COLOR_REGEX).optional(),
  secondaryColor: z.string().regex(HEX_COLOR_REGEX).optional(),
  accentColor: z.string().regex(HEX_COLOR_REGEX).optional(),
  hasRings: z.boolean().optional(),
  defaultScale: z.number().min(0.25).max(3.5).optional(),
  defaultMotion: PropMotionSchema.optional(),
  glow: z.boolean().optional(),
  stickerOutline: z.boolean().optional(),
  parts: z.array(CustomObjectPartSchema).max(24).default([]),
});

export const NamedCustomBackgroundSchema = CustomBackgroundSchema.extend({ id: KebabIdSchema });
export const NamedCustomObjectSchema = CustomObjectSchema.extend({ id: KebabIdSchema });

export const StudioLibrarySchema = z.object({
  version: z.literal(1).default(1),
  updatedAt: z.string().default(() => new Date().toISOString()),
  characters: z.array(CharacterSchema).max(60).default([]),
  customBackgrounds: z.array(NamedCustomBackgroundSchema).max(60).default([]),
  customObjects: z.array(NamedCustomObjectSchema).max(80).default([]),
});

export const ShotPropPlacementSchema = z.object({
  propId: KebabIdSchema,
  label: z.string().max(48).optional(),
  color: z.string().regex(HEX_COLOR_REGEX).optional(),
  customObject: CustomObjectSchema.optional(),
  layer: z.enum(['mid', 'foreground']).default('mid'),
  x: z.number().min(-400).max(2320),
  y: z.number().min(-400).max(2320),
  scale: z.number().min(0.25).max(3.5).default(1),
  facing: z.enum(['left', 'right']).optional(),
  rotationDeg: z.number().min(-360).max(360).optional(),
  motion: PropMotionSchema.default('none'),
  speed: z.number().min(0.1).max(6).optional(),
  selfSpin: z.boolean().optional(),
  loop: z.boolean().optional(),
  toX: z.number().min(-400).max(2320).optional(),
  toY: z.number().min(-400).max(2320).optional(),
  orbitCenterX: z.number().min(-400).max(2320).optional(),
  orbitCenterY: z.number().min(-400).max(2320).optional(),
  orbitRadiusX: z.number().min(10).max(800).optional(),
  orbitRadiusY: z.number().min(10).max(800).optional(),
  orbitStartDeg: z.number().min(-360).max(360).optional(),
  arcHeight: z.number().min(20).max(700).optional(),
  startAtMs: z.number().int().min(0).max(60000).default(0),
  durationMs: z.number().int().min(200).max(30000).optional(),
  scaleMode: PropScaleModeSchema.optional(),
  realSizeM: z.number().min(0.05).max(50).optional(),
  standAt: StandAtSchema.optional(),
  glow: z.boolean().optional(),
  glowColor: z.string().regex(HEX_COLOR_REGEX).optional(),
  state: z.enum(['idle', 'active', 'on', 'off', 'powered', 'open', 'closed']).optional(),
  stickerOutline: z.boolean().optional(),
  attachedCharacterId: KebabIdSchema.optional(),
  attachedHand: z.enum(['right', 'left']).optional(),
  releaseAtMs: z.number().int().min(0).max(60000).optional(),
  bounceCount: z.number().int().min(1).max(8).optional(),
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
  customBackground: CustomBackgroundSchema.optional(),
  characters: z.array(ShotCharacterPlacementSchema).min(0).max(3),
  props: z.array(ShotPropPlacementSchema).max(16).default([]),
  explainer: ExplainerBlockSchema.optional(),
  lines: z.array(LineSchema).min(1).max(10),
  camera: CameraMoveSchema.default('static'),
  transition: TransitionSchema.default('cut'),
  durationHintMs: z.number().int().min(1500).max(60000).optional(),
  // Trường mở rộng tùy chọn Spec v3.2 (giữ tương thích ngược 100% với v3.1)
  look: KebabIdSchema.optional(),
  sceneType: SceneTypeSchema.optional(),
  weather: WeatherFxSchema.optional(),
  sfx: z.array(ShotSfxCueSchema).max(8).optional(),
  showSpeechBubble: z.boolean().optional(),
  // Trường mở rộng tùy chọn hệ bối cảnh, phối cảnh & góc máy (Enhanced Scene)
  timeOfDay: TimeOfDaySchema.optional(),
  lightingPreset: z
    .enum(['day', 'dusk', 'night', 'indoor_warm', 'candlelight', 'studio', 'neon', 'overcast'])
    .optional(),
  cameraAngle: CameraAngleSchema.optional(),
  shotSize: ShotSizeSchema.optional(),
  cameraPreset: CameraPresetSchema.optional(),
  cameraHeightM: z.number().min(0.3).max(12).optional(),
  externalBackground: ExternalBackgroundSchema.optional(),
  fx: ShotFxSchema.optional(),
  // Optional v3.2/v4.0 declarative interactions & linked world location
  actions: z
    .array(
      z.object({
        t: z.number().min(0),
        durationSec: z.number().positive().max(60).optional(),
        actor: z.string().min(1),
        do: z.string().min(1),
        target: z.string().min(1).optional(),
        item: z.string().optional(),
        from: z.string().optional(),
        sync: z.string().optional(),
        mode: z.enum(['walk', 'run', 'bicycle', 'motorbike', 'bus', 'boat', 'train']).optional(),
        reaction: z.enum(['surprise', 'laugh', 'cry', 'nod', 'shake_head', 'shrug']).optional(),
      }),
    )
    .max(40)
    .optional(),
  location: z
    .object({
      region: z.string().min(1),
      landmark: z.string().min(1).optional(),
    })
    .optional(),
  worldTransition: z
    .object({
      type: z.enum(['cut', 'fade', 'wipe', 'door_open', 'camera_fly', 'time_lapse', 'iris']),
      duration: z.number().min(0).max(5).optional(),
    })
    .optional(),
});

export const ScriptSchema = z.object({
  version: ScriptVersionSchema.optional(),
  packId: PackIdSchema.optional(),
  packVersion: z.string().min(1).max(32).optional(),
  meta: z.object({
    topic: z.string().min(1).max(240),
    language: z.literal('vi').default('vi'),
    targetDurationMs: z.number().int().min(15000).max(300000).default(62000),
    seed: z.number().int().min(1).default(1024),
  }),
  world: z
    .object({
      id: z.string().min(1),
      mode: z.enum(['continuous', 'linked']).default('continuous'),
    })
    .optional(),
  style: ProjectStyleConfigSchema.optional(),
  claims: z.array(ClaimSchema).max(60).optional(),
  customBackgrounds: z.array(CustomBackgroundSchema.extend({ id: KebabIdSchema })).max(30).default([]),
  customObjects: z.array(CustomObjectSchema.extend({ id: KebabIdSchema })).max(40).default([]),
  shots: z.array(ShotSchema).min(1).max(40),
});

export const CaptionStyleSchema = z.enum([
  'classic-box',
  'bold-outline',
  'minimal-bar',
  'karaoke',
  'paper-tag',
  'math-plate',
]);

export const SettingsSchema = z.object({
  aspectRatio: AspectRatioSchema.default('9:16'),
  width: z.number().int().min(360).max(2160).default(1080),
  height: z.number().int().min(360).max(3840).default(1920),
  fps: z.number().int().min(12).max(60).default(30),
  geminiModel: z.string().min(1).default('gemini-4-hydrogen'),
  ttsBaseUrl: z.string().default('http://127.0.0.1:8000'),
  ttsPreferLocal: z.boolean().default(true),
  ttsFallbackGemini: z.boolean().default(false),
  ttsVoice: z.string().min(1).default('default'),
  ttsMaleVoice: z.string().min(1).default('auto'),
  ttsFemaleVoice: z.string().min(1).default('auto'),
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
  exportShowShotCodeHud: z.boolean().default(false),
  exportPreset: z.enum(['final-1080p', 'draft-540p']).default('final-1080p'),
  crf: z.number().int().min(14).max(32).default(18),
  encoder: z.enum(['libx264', 'h264_nvenc', 'h264_videotoolbox', 'h264_qsv']).default('libx264'),
  exportEngine: z.enum(['ffmpeg-direct', 'remotion-renderer']).default('ffmpeg-direct'),
  productionProfileId: z.string().default('general-shorts'),
  ttsPronunciationMap: z.record(z.string(), z.string()).default({ Boong: 'Bong' }),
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
  packId: PackIdSchema.optional(),
  packVersion: z.string().min(1).max(32).optional(),
  sourceVscript: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  settings: SettingsSchema,
  style: ProjectStyleConfigSchema.default(DEFAULT_PROJECT_STYLE),
  characters: z.array(CharacterSchema).min(1),
  script: ScriptSchema,
  audioMap: z.record(z.string(), AudioLineMetaSchema).default({}),
});

export const TimelineWordSchema = z.object({
  text: z.string(),
  startMs: z.number().int().min(0),
  endMs: z.number().int().min(0),
  emphasis: z.boolean().default(false),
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
  words: z.array(TimelineWordSchema).default([]),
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

export type Gender = z.infer<typeof GenderSchema>;
export type CharacterMotion = z.infer<typeof CharacterMotionSchema>;
export type CustomBackgroundStyle = z.infer<typeof CustomBackgroundStyleSchema>;
export type CustomBackground = z.infer<typeof CustomBackgroundSchema>;
export type ShotCharacterPlacement = z.infer<typeof ShotCharacterPlacementSchema>;
export type Emotion = z.infer<typeof EmotionSchema>;
export type Pose = z.infer<typeof PoseSchema>;
export type MouthShape = z.infer<typeof MouthShapeSchema>;
export type HairStyle = z.infer<typeof HairStyleSchema>;
export type FacialHair = z.infer<typeof FacialHairSchema>;
export type Accessory = z.infer<typeof AccessorySchema>;
export type TopStyle = z.infer<typeof TopStyleSchema>;
export type BottomStyle = z.infer<typeof BottomStyleSchema>;
export type FootwearStyle = z.infer<typeof FootwearStyleSchema>;
export type AgeGroup = z.infer<typeof AgeGroupSchema>;
export type CameraMove = z.infer<typeof CameraMoveSchema>;
export type TransitionType = z.infer<typeof TransitionSchema>;
export type CharacterSlot = z.infer<typeof CharacterSlotSchema>;
export type CharacterStyle = z.infer<typeof CharacterStyleSchema>;
export type Character = z.infer<typeof CharacterSchema>;
export type Line = z.infer<typeof LineSchema>;
export type Shot = z.infer<typeof ShotSchema>;
export type Script = z.infer<typeof ScriptSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type AudioLineMeta = z.infer<typeof AudioLineMetaSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type PropMotion = z.infer<typeof PropMotionSchema>;
export type CustomObjectShape = z.infer<typeof CustomObjectShapeSchema>;
export type CustomPartMotion = z.infer<typeof CustomPartMotionSchema>;
export type CustomObjectPart = z.infer<typeof CustomObjectPartSchema>;
export type CustomObjectKind = z.infer<typeof CustomObjectKindSchema>;
export type CustomObject = z.infer<typeof CustomObjectSchema>;
export type ShotPropPlacement = z.infer<typeof ShotPropPlacementSchema>;
export type ExplainerType = z.infer<typeof ExplainerTypeSchema>;
export type ExplainerBlock = z.infer<typeof ExplainerBlockSchema>;
export type TimelineWord = z.infer<typeof TimelineWordSchema>;
export type TimelineLine = z.infer<typeof TimelineLineSchema>;
export type TimelineShot = z.infer<typeof TimelineShotSchema>;
export type TimelineWarning = z.infer<typeof TimelineWarningSchema>;
export type Timeline = z.infer<typeof TimelineSchema>;
export type QaReport = z.infer<typeof QaReportSchema>;
export type PipelineStageStatus = z.infer<typeof PipelineStageStatusSchema>;
export type StylePackKind = z.infer<typeof StylePackKindSchema>;
export type StylePackSlot = z.infer<typeof StylePackSlotSchema>;
export type SceneType = z.infer<typeof SceneTypeSchema>;
export type WeatherFx = z.infer<typeof WeatherFxSchema>;
export type ScriptVersion = z.infer<typeof ScriptVersionSchema>;
export type StylePackLicense = z.infer<typeof StylePackLicenseSchema>;
export type StylePackManifest = z.infer<typeof StylePackManifestSchema>;
export type ProjectMusicStyle = z.infer<typeof ProjectMusicStyleSchema>;
export type ProjectStyleConfig = z.infer<typeof ProjectStyleConfigSchema>;
export type Claim = z.infer<typeof ClaimSchema>;
export type ShotSfxCue = z.infer<typeof ShotSfxCueSchema>;
export type CaptionStyle = z.infer<typeof CaptionStyleSchema>;
export type SceneQuality = z.infer<typeof SceneQualitySchema>;
export type CameraAngle = z.infer<typeof CameraAngleSchema>;
export type ShotSize = z.infer<typeof ShotSizeSchema>;
export type CameraPreset = z.infer<typeof CameraPresetSchema>;
export type BeatOverlayType = z.infer<typeof BeatOverlayTypeSchema>;
export type ShotFx = z.infer<typeof ShotFxSchema>;
export type TimeOfDay = z.infer<typeof TimeOfDaySchema>;
export type PropScaleMode = z.infer<typeof PropScaleModeSchema>;
export type StandAt = z.infer<typeof StandAtSchema>;
export type ExternalBackground = z.infer<typeof ExternalBackgroundSchema>;
export type NamedCustomBackground = z.infer<typeof NamedCustomBackgroundSchema>;
export type NamedCustomObject = z.infer<typeof NamedCustomObjectSchema>;
export type AspectRatio = z.infer<typeof AspectRatioSchema>;
export type StudioLibrary = z.infer<typeof StudioLibrarySchema>;
