import { z } from 'zod';
import { CameraPresetSchema } from '../../shared/schemas';

export const SceneGenreSchema = z.enum([
  'residential',
  'school',
  'office_business',
  'urban_street',
  'nature_rural',
  'food_leisure',
  'medical_public',
  'historical',
  'science_education',
  'scifi_fantasy',
]);
export type SceneGenre = z.infer<typeof SceneGenreSchema>;

export const SceneModeSchema = z.enum(['full3d', '2.5d_layered']);
export type SceneMode = z.infer<typeof SceneModeSchema>;

export const AnchorKindSchema = z.enum([
  'stand',
  'sit',
  'behind_surface',
  'prop_surface',
  'lie',
  'lean',
  'use',
  'hold',
  'look_at',
  'enter',
  'exit',
  'place_on',
]);
export type AnchorKind = z.infer<typeof AnchorKindSchema>;

export const LightingPresetIdSchema = z.enum([
  'day',
  'night',
  'dusk',
  'indoor_warm',
  'neon',
  'overcast',
  'studio',
  'candlelight',
]);
export type LightingPresetId = z.infer<typeof LightingPresetIdSchema>;

export const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof Vec3Schema>;

export const SceneAnchorSchema = z.object({
  id: z.string().min(1),
  kind: AnchorKindSchema,
  position: Vec3Schema,
  /** Facing yaw in radians (0 = facing +Z toward camera) */
  facingRad: z.number().default(0),
  /** Optional explicit unit facing vector [dx, dy, dz] for semantic sit/behind_surface anchors */
  facingDir: Vec3Schema.optional(),
  /** Optional seat/surface height in meters for sit/behind_surface/prop_surface anchors */
  surfaceHeightM: z.number().min(0).optional(),
  /** Explicit alias for seat cushion height in meters on sit anchors */
  seatHeight: z.number().min(0).optional(),
  tags: z.array(z.string()).default([]),
});
export type SceneAnchor = z.infer<typeof SceneAnchorSchema>;

export const WalkableObstacleSchema = z.object({
  id: z.string().min(1),
  minX: z.number(),
  maxX: z.number(),
  minZ: z.number(),
  maxZ: z.number(),
});
export type WalkableObstacle = z.infer<typeof WalkableObstacleSchema>;

export const WalkableSpecSchema = z.object({
  minX: z.number(),
  maxX: z.number(),
  minZ: z.number(),
  maxZ: z.number(),
  cellSizeM: z.number().min(0.1).max(0.5).default(0.2),
  obstacles: z.array(WalkableObstacleSchema).default([]),
});
export type WalkableSpec = z.infer<typeof WalkableSpecSchema>;

export const CameraRigSpecSchema = z.object({
  id: z.string().min(1),
  preset: CameraPresetSchema,
  position: Vec3Schema.optional(),
  lookAt: Vec3Schema.optional(),
  fovPortrait: z.number().min(20).max(75).optional(),
  fovLandscape: z.number().min(20).max(75).optional(),
});
export type CameraRigSpec = z.infer<typeof CameraRigSpecSchema>;

export const PropPlacementSchema = z.object({
  id: z.string().min(1),
  propId: z.string().min(1),
  pos: Vec3Schema,
  rotY: z.number().default(0),
  scale: z.number().positive().default(1),
  variantSeed: z.number().int().default(0),
  snapTo: z.string().optional(),
});
export type PropPlacement = z.infer<typeof PropPlacementSchema>;

export const SceneBudgetSchema = z.object({
  maxTriangles: z.number().int().positive().default(45000),
  maxDrawCalls: z.number().int().positive().default(120),
  maxTextureMB: z.number().positive().default(32),
});
export type SceneBudget = z.infer<typeof SceneBudgetSchema>;

export const SceneVariantSchema = z.object({
  timeOfDay: z.enum(['day', 'sunset', 'night']).optional(),
  weather: z.enum(['clear', 'rain', 'snow', 'fog']).optional(),
  mood: z.enum(['warm', 'cool', 'dramatic', 'calm']).optional(),
});
export type SceneVariant = z.infer<typeof SceneVariantSchema>;

export const SceneDefinitionSchema = z.object({
  id: z.string().min(1),
  /** Legacy backgroundId alias in BACKGROUND_MANIFEST (if different from id) */
  legacyId: z.string().optional(),
  name: z.object({
    vi: z.string().min(1),
    en: z.string().min(1),
  }),
  genres: z.array(SceneGenreSchema).min(1),
  tags: z.array(z.string()).default([]),
  mode: SceneModeSchema.default('full3d'),
  isIndoor: z.boolean().default(true),
  units: z.literal('meter').default('meter'),
  bounds: z.object({
    w: z.number().positive(),
    d: z.number().positive(),
    h: z.number().positive(),
  }),
  props: z.array(PropPlacementSchema).default([]),
  anchors: z.array(SceneAnchorSchema).min(1),
  walkable: WalkableSpecSchema,
  lighting: LightingPresetIdSchema.default('day'),
  cameraRigs: z.array(CameraRigSpecSchema).min(1),
  variants: z.array(SceneVariantSchema).default([]),
  budget: SceneBudgetSchema.default({
    maxTriangles: 45000,
    maxDrawCalls: 120,
    maxTextureMB: 32,
  }),
});
export type SceneDefinition = z.infer<typeof SceneDefinitionSchema>;
