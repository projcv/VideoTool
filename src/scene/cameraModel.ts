import { REF_GROUND_Y, RIG_ADULT_EYE_PX } from './worldScale';

export type CameraAngle = 'eye-level' | 'low-angle' | 'high-angle' | 'top-down';
export type ShotSize = 'establishing' | 'wide' | 'medium' | 'close-up';

export const STAGE_W_REF = 1080;
export const STAGE_H_REF = 1920;
export const SAFE_TOP_REF = Math.round(STAGE_H_REF * 0.12); // 230
export const SAFE_BOTTOM_REF = Math.round(STAGE_H_REF * 0.8); // 1536

/**
 * Độ cao đường chân trời mặc định theo góc máy (khung 1080×1920).
 *
 * Bất biến quan trọng ở `eye-level` (cameraHeightM = 1.50 m):
 * Với nhân vật trưởng thành đứng tại yRef = 1410, tầm mắt ở y_eye = 1410 - 437 = 973 px.
 * Đặt horizonY = 973 px đảm bảo theo định luật phối cảnh:
 *   y_eye(y_feet) = y_feet - 437 * ((y_feet - 973) / (1410 - 973)) = 973 (KHỚP CHÍNH XÁC ĐƯỜNG CHÂN TRỜI Ở MỌI ĐỘ SÂU!).
 */
export const DEFAULT_HORIZON_BY_ANGLE: Record<CameraAngle, number> = {
  'eye-level': REF_GROUND_Y - RIG_ADULT_EYE_PX, // 973 px
  'low-angle': 1240, // Đường chân trời thấp -> công trình & nhân vật vươn cao hùng vĩ
  'high-angle': 640, // Đường chân trời cao -> nhìn rõ mặt đất / không gian từ trên xuống
  'top-down': 0, // Phẳng từ trên xuống (dành cho sơ đồ / bản đồ)
};

export const DEFAULT_CAMERA_HEIGHT_BY_ANGLE: Record<CameraAngle, number> = {
  'eye-level': 1.5,
  'low-angle': 0.55,
  'high-angle': 3.4,
  'top-down': 8.0,
};

export interface LayerParallaxFactors {
  sky: number;
  far: number;
  mid: number;
  ground: number;
  foreground: number;
}

/** Hệ số parallax theo lớp độ sâu (xa dịch ít, gần dịch nhiều, tiền cảnh dịch mạnh hơn 1.0) */
export const DEFAULT_PARALLAX_FACTORS: LayerParallaxFactors = {
  sky: 0.08,
  far: 0.24,
  mid: 0.54,
  ground: 1.0,
  foreground: 1.26,
};

export interface PerspectiveCameraConfig {
  cameraAngle: CameraAngle;
  shotSize: ShotSize;
  cameraHeightM: number;
  /** Đường chân trời tuyệt đối trên trục Y (0..1920), với top-down = 0 */
  horizonY: number;
  /** Điểm biến mất theo trục X (mặc định giữa khung 540) */
  vanishingX: number;
  /** Tỉ lệ phóng đại framing theo cỡ cảnh */
  framingScale: number;
  /** Độ dịch framing theo trục X/Y để giữ headroom & không chạm phụ đề */
  framingOffsetX: number;
  framingOffsetY: number;
  /** Độ mờ nhẹ hậu cảnh (0..1) cho close-up */
  backgroundBlurAmount: number;
  /** Tọa độ chân tham chiếu ở độ sâu 0 (gần nhất) và 1 (xa nhất) */
  nearGroundY: number;
  farGroundY: number;
  parallax: LayerParallaxFactors;
}

/**
 * Tính đường chân trời (horizonY) từ góc máy, độ cao máy và cấu hình bối cảnh (nếu có).
 * Giữ chính xác bất biến mắt người trùng đường chân trời khi `eye-level` ở độ cao máy mặc định 1.5 m.
 */
export function computeHorizonY(params: {
  cameraAngle: CameraAngle;
  cameraHeightM?: number;
  sceneHorizonOverride?: Partial<Record<CameraAngle, number>>;
}): number {
  const { cameraAngle, sceneHorizonOverride } = params;
  if (cameraAngle === 'top-down') return 0;

  const baseHorizon = sceneHorizonOverride?.[cameraAngle] ?? DEFAULT_HORIZON_BY_ANGLE[cameraAngle];
  const defaultH = DEFAULT_CAMERA_HEIGHT_BY_ANGLE[cameraAngle];
  const actualH = params.cameraHeightM ?? defaultH;

  if (Math.abs(actualH - defaultH) < 0.01) {
    return baseHorizon;
  }

  // Nâng máy cao hơn -> đường chân trời đi lên (horizonY giảm); hạ máy -> horizonY tăng
  const deltaM = actualH - defaultH;
  const shifted = baseHorizon - deltaM * 95;
  return Math.round(Math.max(360, Math.min(1320, shifted)));
}

/**
 * Công thức phối cảnh chuẩn (Mục 5.1):
 *   scale(y_feet) = scaleRef * (y_feet - horizonY) / (yRef - horizonY)
 *   depthZ ∝ 1 / (y_feet - horizonY)
 *
 * Bảo đảm đơn điệu tăng theo y_feet (càng gần đáy khung hình -> càng lớn, càng sát horizonY -> càng nhỏ).
 */
export function computePerspectiveScaleAtY(params: {
  yFeet: number;
  horizonY: number;
  cameraAngle?: CameraAngle;
  yRef?: number;
  scaleRef?: number;
}): number {
  const { yFeet, horizonY, cameraAngle = 'eye-level' } = params;
  const yRef = params.yRef ?? REF_GROUND_Y;
  const scaleRef = params.scaleRef ?? 1.0;

  if (cameraAngle === 'top-down') {
    return scaleRef;
  }

  const refSpan = Math.max(120, yRef - horizonY);
  const footSpan = Math.max(48, yFeet - horizonY);
  const ratio = footSpan / refSpan;
  return Math.max(0.18, Math.min(2.6, scaleRef * ratio));
}

/** Tính độ sâu tương đối z (càng nhỏ càng gần camera, càng lớn càng xa về đường chân trời) */
export function computeRelativeDepthZ(yFeet: number, horizonY: number, yRef = REF_GROUND_Y): number {
  const refSpan = Math.max(120, yRef - horizonY);
  const footSpan = Math.max(48, yFeet - horizonY);
  return Number((refSpan / footSpan).toFixed(4));
}

/**
 * Quy đổi vị trí đứng chuẩn hóa `standAt: { x: 0..1, depth: 0..1 }`
 * (depth = 0 gần camera nhất, depth = 1 xa nhất trong standZone)
 * sang tọa độ sân khấu `(x, yFeet)` và `perspectiveScale`.
 */
export function resolveStandAtToStage(params: {
  standAt: { x: number; depth: number };
  zone: { minX: number; maxX: number; minY: number; maxY: number };
  horizonY: number;
  cameraAngle: CameraAngle;
}): { x: number; yFeet: number; perspectiveScale: number; depthZ: number } {
  const nx = Math.max(0, Math.min(1, params.standAt.x));
  const nd = Math.max(0, Math.min(1, params.standAt.depth));

  const x = Math.round(params.zone.minX + (params.zone.maxX - params.zone.minX) * nx);
  // depth = 0 -> maxY (gần nhất); depth = 1 -> minY (xa nhất về phía chân trời)
  const rawY = params.zone.maxY - (params.zone.maxY - params.zone.minY) * nd;
  const minSafeY = params.cameraAngle === 'top-down' ? 420 : params.horizonY + 80;
  const yFeet = Math.round(Math.max(minSafeY, Math.min(1680, rawY)));
  const perspectiveScale = computePerspectiveScaleAtY({
    yFeet,
    horizonY: params.horizonY,
    cameraAngle: params.cameraAngle,
  });
  const depthZ = computeRelativeDepthZ(yFeet, params.horizonY);

  return { x, yFeet, perspectiveScale, depthZ };
}

/**
 * Tính framing máy quay (tỉ lệ & độ dịch khung) theo `shotSize`, `cameraAngle` và tâm đối tượng đang nói,
 * đảm bảo headroom chuẩn và không để mặt nhân vật lọt vào vùng phụ đề/UI Shorts (SAFE_TOP / SAFE_BOTTOM).
 */
export function resolvePerspectiveCamera(params: {
  cameraAngle?: CameraAngle;
  shotSize?: ShotSize;
  cameraHeightM?: number;
  focusX?: number;
  focusFeetY?: number;
  focusEyeY?: number;
  sceneHorizonOverride?: Partial<Record<CameraAngle, number>>;
  vanishingX?: number;
  hasExplainer?: boolean;
}): PerspectiveCameraConfig {
  const cameraAngle: CameraAngle = params.cameraAngle ?? 'eye-level';
  const shotSize: ShotSize = params.shotSize ?? 'wide';
  const cameraHeightM = params.cameraHeightM ?? DEFAULT_CAMERA_HEIGHT_BY_ANGLE[cameraAngle];
  const horizonY = computeHorizonY({
    cameraAngle,
    cameraHeightM,
    sceneHorizonOverride: params.sceneHorizonOverride,
  });
  const vanishingX = params.vanishingX ?? STAGE_W_REF * 0.5;

  const focusX = params.focusX ?? STAGE_W_REF * 0.5;
  const focusFeetY = params.focusFeetY ?? REF_GROUND_Y;
  const focusEyeY = params.focusEyeY ?? focusFeetY - RIG_ADULT_EYE_PX;

  let framingScale = 1.0;
  let framingOffsetX = 0;
  let framingOffsetY = 0;
  let backgroundBlurAmount = 0;

  // Nếu cảnh có bảng explainer lớn, giữ framing gọn để không che biểu đồ
  if (!params.hasExplainer) {
    switch (shotSize) {
      case 'establishing':
        // Toàn cảnh rộng: giữ toàn bộ chiều sâu không gian, hơi lùi khung
        framingScale = 0.92;
        framingOffsetY = cameraAngle === 'low-angle' ? 40 : cameraAngle === 'high-angle' ? -45 : 10;
        break;

      case 'wide':
        framingScale = 1.0;
        framingOffsetY = 0;
        break;

      case 'medium': {
        // Trung cảnh (từ eo/đầu gối lên đỉnh đầu): đưa mắt nhân vật vào khoảng quy tắc 1/3 trên (~760 px)
        framingScale = 1.34;
        const desiredEyeScreenY = 760;
        const deltaX = (STAGE_W_REF / 2 - focusX) * 0.52;
        const deltaY = desiredEyeScreenY - (STAGE_H_REF / 2 + (focusEyeY - STAGE_H_REF / 2) * framingScale);
        framingOffsetX = Math.max(-210, Math.min(210, deltaX));
        framingOffsetY = Math.max(-240, Math.min(260, deltaY));
        backgroundBlurAmount = 0.25;
        break;
      }

      case 'close-up': {
        // Cận cảnh mặt/vai: lấy rõ biểu cảm, bảo đảm mặt nằm giữa vùng an toàn (680..1080) tránh hẳn phụ đề đáy
        framingScale = 1.82;
        const desiredEyeScreenY = 790;
        const deltaX = (STAGE_W_REF / 2 - focusX) * 0.78;
        const deltaY = desiredEyeScreenY - (STAGE_H_REF / 2 + (focusEyeY - STAGE_H_REF / 2) * framingScale);
        framingOffsetX = Math.max(-420, Math.min(420, deltaX));
        framingOffsetY = Math.max(-340, Math.min(360, deltaY));
        backgroundBlurAmount = 0.65;
        break;
      }
    }
  }

  const nearGroundY = cameraAngle === 'top-down' ? 1560 : Math.min(1620, Math.max(horizonY + 260, 1520));
  const farGroundY = cameraAngle === 'top-down' ? 520 : Math.min(nearGroundY - 120, Math.max(horizonY + 110, 1250));

  return {
    cameraAngle,
    shotSize,
    cameraHeightM,
    horizonY,
    vanishingX,
    framingScale,
    framingOffsetX: Math.round(framingOffsetX),
    framingOffsetY: Math.round(framingOffsetY),
    backgroundBlurAmount,
    nearGroundY,
    farGroundY,
    parallax: DEFAULT_PARALLAX_FACTORS,
  };
}
