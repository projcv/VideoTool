import { z } from 'zod';
import { HEX_COLOR_REGEX, KebabIdSchema } from '../../shared/schemas';

export const SceneCategorySchema = z.enum(['outdoor', 'indoor', 'studio', 'abstract']);
export const TimeOfDaySchema = z.enum(['day', 'sunset', 'night']);
export const CameraAngleSchema = z.enum(['eye-level', 'low-angle', 'high-angle', 'top-down']);
export const ShotSizeSchema = z.enum(['establishing', 'wide', 'medium', 'close-up']);

export const ScaleAnchorSchema = z.object({
  label: z.string().min(1),
  realHeightM: z.number().positive(),
  note: z.string().optional(),
});

export const StandZoneSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  /** Giới hạn trục X trên sân khấu 1080px */
  minX: z.number().min(40).max(1040),
  maxX: z.number().min(40).max(1040),
  /** Giới hạn tọa độ chân Y trên mặt đất ở góc ngang tầm mắt (minY = xa nhất, maxY = gần nhất) */
  minY: z.number().min(400).max(1760),
  maxY: z.number().min(400).max(1760),
});

export const LightingProfileSchema = z.object({
  /** Góc chiếu ngang (deg, -60 = từ trái sang phải, +60 = từ phải sang trái) */
  sunAzimuthDeg: z.number().min(-90).max(90),
  /** Độ cao mặt trời/nguồn sáng (deg, 10..85) */
  sunElevationDeg: z.number().min(5).max(88),
  skyTop: z.string().regex(HEX_COLOR_REGEX),
  skyMid: z.string().regex(HEX_COLOR_REGEX),
  skyHorizon: z.string().regex(HEX_COLOR_REGEX),
  sunColor: z.string().regex(HEX_COLOR_REGEX),
  hazeColor: z.string().regex(HEX_COLOR_REGEX),
  hazeAlpha: z.number().min(0).max(0.8),
  ambientTint: z.string().regex(HEX_COLOR_REGEX),
  ambientStrength: z.number().min(0).max(0.45),
  shadowColor: z.string().regex(HEX_COLOR_REGEX),
  shadowAlpha: z.number().min(0.08).max(0.65),
  windowLitRatio: z.number().min(0).max(1),
});

export const SceneReferenceSchema = z.object({
  id: KebabIdSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  category: SceneCategorySchema,
  defaultTimeOfDay: TimeOfDaySchema.default('day'),
  /** Kích thước không gian thực (mét) */
  spaceDimsM: z.object({
    widthM: z.number().positive(),
    depthM: z.number().positive(),
    heightM: z.number().positive(),
  }),
  /** Các mốc neo tỷ lệ thật (cửa 2.1m, tầng nhà 3.2m, bàn 0.75m...) */
  scaleAnchors: z.array(ScaleAnchorSchema).min(1),
  /** Đường chân trời mặc định theo từng góc máy */
  horizonByAngle: z.object({
    'eye-level': z.number().min(400).max(1400),
    'low-angle': z.number().min(600).max(1500),
    'high-angle': z.number().min(300).max(1100),
  }),
  vanishingPoint: z.object({
    xRatio: z.number().min(0.1).max(0.9).default(0.5),
  }),
  /** Các vùng mặt đất nhân vật được phép đứng */
  standZones: z.array(StandZoneSchema).min(1),
  /** Mô tả 5 lớp độ sâu */
  layerPlan: z.object({
    sky: z.string(),
    far: z.string(),
    mid: z.string(),
    near: z.string(),
    ground: z.string(),
    foregroundOptional: z.string().optional(),
  }),
  lighting: z.object({
    day: LightingProfileSchema,
    sunset: LightingProfileSchema,
    night: LightingProfileSchema,
  }),
  recommendedAngles: z.array(CameraAngleSchema).min(1),
  recommendedShotSizes: z.array(ShotSizeSchema).min(1),
  /** Nhóm đạo cụ bị cấm / cảnh báo trái bối cảnh (vd: 'vehicle' trong 'indoor') */
  forbiddenPropCategories: z.array(z.string()).default([]),
  refImages: z
    .array(
      z.object({
        path: z.string(),
        source: z.string(),
        license: z.string(),
        notes: z.string().optional(),
      }),
    )
    .default([]),
  assumptions: z.array(z.string()).default([]),
});

export type SceneCategory = z.infer<typeof SceneCategorySchema>;
export type TimeOfDay = z.infer<typeof TimeOfDaySchema>;
export type LightingProfile = z.infer<typeof LightingProfileSchema>;
export type StandZone = z.infer<typeof StandZoneSchema>;
export type SceneReference = z.infer<typeof SceneReferenceSchema>;
