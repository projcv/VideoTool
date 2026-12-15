import { z } from 'zod';

export const BiomeIdSchema = z.enum([
  'beach',
  'forest',
  'mountain',
  'rice_field',
  'village',
  'city',
  'river',
  'lake',
  'desert',
  'snow',
]);
export type BiomeId = z.infer<typeof BiomeIdSchema>;

export const WorldModeSchema = z.enum(['continuous', 'linked']);
export type WorldMode = z.infer<typeof WorldModeSchema>;

export const WorldTransitionIdSchema = z.enum([
  'cut',
  'fade',
  'wipe',
  'door_open',
  'camera_fly',
  'time_lapse',
  'iris',
]);
export type WorldTransitionId = z.infer<typeof WorldTransitionIdSchema>;

export const WorldCameraRigSchema = z.enum([
  'establishing',
  'follow',
  'drone_orbit',
  'parallax_pan',
  'route_dolly',
]);
export type WorldCameraRig = z.infer<typeof WorldCameraRigSchema>;

export const WorldEdgeKindSchema = z.enum([
  'walk',
  'road',
  'trail',
  'river',
  'stairs',
  'teleport',
]);
export type WorldEdgeKind = z.infer<typeof WorldEdgeKindSchema>;

export const WorldPortalKindSchema = z.enum(['door', 'gate', 'tunnel', 'boat', 'vehicle']);
export type WorldPortalKind = z.infer<typeof WorldPortalKindSchema>;

export const LandmarkSchema = z.object({
  id: z.string().min(1),
  name: z.object({ vi: z.string().min(1), en: z.string().min(1) }),
  position: z.tuple([z.number(), z.number()]),
  tags: z.array(z.string()).default([]),
});
export type Landmark = z.infer<typeof LandmarkSchema>;

export const WorldRegionSchema = z.object({
  id: z.string().min(1),
  name: z.object({ vi: z.string().min(1), en: z.string().min(1) }),
  biome: BiomeIdSchema,
  sceneId: z.string().optional(),
  origin: z.tuple([z.number(), z.number()]),
  size: z.tuple([z.number().positive(), z.number().positive()]),
  baseElevationM: z.number().default(1.0),
  landmarks: z.array(LandmarkSchema).default([]),
});
export type WorldRegion = z.infer<typeof WorldRegionSchema>;

export const WorldEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  kind: WorldEdgeKindSchema,
  route: z.array(z.tuple([z.number(), z.number()])).optional(),
  transition: WorldTransitionIdSchema.optional(),
});
export type WorldEdge = z.infer<typeof WorldEdgeSchema>;

export const PortalAnchorRefSchema = z.object({
  regionId: z.string().optional(),
  landmarkId: z.string().optional(),
  sceneId: z.string().optional(),
  anchorId: z.string().min(1),
});
export type PortalAnchorRef = z.infer<typeof PortalAnchorRefSchema>;

export const WorldPortalSchema = z.object({
  id: z.string().min(1),
  a: PortalAnchorRefSchema,
  b: PortalAnchorRefSchema,
  kind: WorldPortalKindSchema,
  transition: WorldTransitionIdSchema.default('door_open'),
});
export type WorldPortal = z.infer<typeof WorldPortalSchema>;

export const WorldWeatherSpecSchema = z.object({
  type: z.enum(['clear', 'rain', 'snow', 'fog']).default('clear'),
  wind: z.number().min(0).max(1).default(0.2),
  fogDensity: z.number().min(0).max(1).default(0.1),
});
export type WorldWeatherSpec = z.infer<typeof WorldWeatherSpecSchema>;

export const WorldDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.object({ vi: z.string().min(1), en: z.string().min(1) }),
  seed: z.number().int().min(1),
  units: z.literal('meter').default('meter'),
  mode: WorldModeSchema.default('continuous'),
  waterLevelM: z.number().default(0.0),
  regions: z.array(WorldRegionSchema).min(1),
  edges: z.array(WorldEdgeSchema).default([]),
  portals: z.array(WorldPortalSchema).default([]),
  timeOfDay: z.object({
    start: z.number().min(0).max(24).default(9.0),
    scale: z.number().min(0).max(120).default(1.0),
  }),
  weather: WorldWeatherSpecSchema.default({ type: 'clear', wind: 0.2, fogDensity: 0.1 }),
  budget: z.object({
    maxTriangles: z.number().int().positive().default(90000),
    maxDrawCalls: z.number().int().positive().default(180),
    maxInstances: z.number().int().positive().default(800),
  }),
});
export type WorldDefinition = z.infer<typeof WorldDefinitionSchema>;
