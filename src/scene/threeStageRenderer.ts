import * as THREE from 'three';
import {
  applySoftwareLookGrade,
  deterministicFrameNoiseSeed,
  LookPostPipeline,
  ProceduralIBLCache,
  resolveLookProfile,
  type EnvPresetId,
} from '../render/look';
import { hashStringToSeed } from '../shared/prng';
import type {
  CameraAngle,
  CameraMove,
  CameraPreset,
  CustomBackground,
  ShotSize,
  TimeOfDay,
} from '../shared/schemas';
import { buildThreeScene, type BuiltThreeScene } from './threeScenes';
import { disposeAllCachedThreeTextures } from './threeTextures';
import {
  CharacterFactory,
  type BuiltThreeCharacter,
} from '../characters/CharacterFactory';
import type { CharacterSpec, ProceduralClipId } from '../characters/CharacterSpec';
import type { PackLightingPreset } from '../packs/types';
import { resolvePackLightingPreset } from '../scene3d/core/LightingPresets';
import type { LightingPresetId } from '../scene3d/core/SceneDefinition';

export interface ThreeInWorldActorSpec {
  id: string;
  spec: CharacterSpec;
  position: [number, number, number];
  facingRad: number;
  clip?: ProceduralClipId;
}

export interface ThreeStickerBillboardSpec {
  id: string;
  /** World-space feet position in meters; feet Y MUST be locked to floor (0) or raised deck surface */
  worldPosition: [number, number, number];
  /** Physical card width in meters (matched to extracted character canvas aspect ratio) */
  widthM: number;
  /** Physical character height in meters (e.g. 1.70m adult standing, ~1.30m seated) */
  heightM: number;
  /** Optional vertical lift above worldPosition[1] (defaults to 0 so feet sit strictly at y = 0) */
  feetOffsetY?: number;
  /** Contact shadow half-width in meters */
  shadowRadiusX?: number;
  /** Contact shadow half-depth in meters */
  shadowRadiusZ?: number;
  /** Contact shadow opacity (0..1) */
  shadowAlpha?: number;
  /** Transparent character canvas extracted from PixiJS rig (with sticker outline & held prop) */
  canvas?: HTMLCanvasElement | null;
  /** Set false when pose/mouth/emotion hash did not change since previous frame to skip GPU texture upload */
  textureDirty?: boolean;
  /** Whether the actor is seated (activates secondary contact shadow on cushion at seatHeightM) */
  isSeated?: boolean;
  /** Height of seat cushion surface in meters when isSeated is true */
  seatHeightM?: number;
  /** Vertical elevation of feet above floor y = 0 (attenuates floor contact shadow) */
  feetElevationM?: number;
}

export interface GroundedCameraFramingInput {
  anchorWorldPos: [number, number, number];
  characterHeightM: number;
  stageWidth: number;
  stageHeight: number;
  screenHeightRatio?: readonly [number, number];
  safeZoneBottomPct?: number;
  cameraPreset?: CameraPreset;
  shotSize?: ShotSize;
  cameraAngle?: CameraAngle;
  isIndoor?: boolean;
  yawOffsetRad?: number;
  /** Optional pack telephoto/diorama FOV (e.g. 38 deg for sticker-diorama-25d) */
  packFovDeg?: number;
}

export interface GroundedCameraFramingResult {
  cameraPos: [number, number, number];
  targetPos: [number, number, number];
  fov: number;
  projectedFeet: ProjectedScreenPoint;
  projectedHead: ProjectedScreenPoint;
  screenHeightRatioActual: number;
  groundedFeetY: number;
}

export interface ProjectedActorScreenRect {
  id: string;
  feetX: number;
  feetY: number;
  headX: number;
  headY: number;
  heightPx: number;
  screenRatio: number;
  inFront: boolean;
}

export interface ThreePropGlowLight {
  /** Tọa độ ngang chuẩn hóa 0..1 trên khung hình */
  xNorm: number;
  /** Tọa độ dọc chuẩn hóa 0..1 trên khung hình */
  yNorm: number;
  /** Màu phát sáng dạng hex (#38BDF8...) */
  colorHex: string;
  /** Cường độ tương đối 0.5..2 */
  intensity?: number;
  /** Mức cộng thêm cho selective bloom khi đèn/đạo cụ bật sáng */
  bloomBoost?: number;
}

export interface ThreeStageRenderParams {
  backgroundId: string;
  customBackground?: CustomBackground;
  timeOfDay: TimeOfDay;
  cameraAngle: CameraAngle;
  shotSize: ShotSize;
  /** Extended 3D framing preset (wide, medium, closeup, over_shoulder, two_shot, top_down, desk_medium, reaction_closeup, cutaway_overview) */
  cameraPreset?: CameraPreset;
  cameraMove: CameraMove;
  shotProgress: number;
  shotLocalTimeMs: number;
  /** Total shot duration in milliseconds (used to pace snappy push-in against avgShotDurationSec) */
  shotDurationMs?: number;
  timeMs: number;
  seed: number;
  shotId: string;
  /** Vị trí ngang nhân vật đang nói chuẩn hóa 0..1 để lia nhẹ camera hướng về nhân vật */
  focusXNorm: number;
  /** Bật lớp bàn tiền cảnh 3D (vd: bàn gỗ xưởng phát minh ở góc trung/cận cảnh) */
  includeForegroundDesk: boolean;
  /** Opt-in atmospheric dust motes (default false — clean indoor air unless fx.dust: true) */
  enableDust?: boolean;
  /** Pack-level lighting preset bias (indoor_warm, candlelight, studio, neon, day, dusk, night) */
  lightingPreset?: PackLightingPreset;
  /** Explicit per-shot `light:` override from .vscript.md (highest priority) */
  shotLightingPreset?: LightingPresetId;
  /** Couple active/powered props to dynamic PointLight intensity + selective bloom boost */
  dynamicPropLight?: boolean;
  /** Nguồn sáng điểm động từ các đạo cụ phát sáng (bình Leyden, tia lửa điện, pin Volta...) */
  glowLights?: readonly ThreePropGlowLight[];
  /** Optional 3D characters rendered directly inside the Three.js scene with true depth testing and shadows */
  inWorldActors?: readonly ThreeInWorldActorSpec[];
  /** 2D/2.5D sticker characters rendered in a crisp post-bloom pass with hardware Z-buffer occlusion */
  stickerBillboards?: readonly ThreeStickerBillboardSpec[];
  /** Grounded 3D camera framing computed from true floor-locked anchor coordinates (never lifts 2D feet off y=0) */
  groundedFraming?: GroundedCameraFramingResult;
  /** Logical stage dimensions (e.g. 1080x1920 or 1920x1080) used when returning projectedActors screen coordinates */
  logicalStageWidth?: number;
  logicalStageHeight?: number;
  /** Optional pack telephoto FOV (e.g. 38 deg) */
  packFovDeg?: number;
  /** Pack avgShotDurationSec tuple for snappy push-in pacing */
  avgShotDurationSec?: readonly [number, number];
  /** Enable snappy ease-out camera push-in transitions */
  snappyCamera?: boolean;
  /** Enable subtle diorama bokeh DOF on background/foreground during close-up & medium shots */
  dioramaDofEnabled?: boolean;
}

export interface ThreeStageRenderOutput {
  bgCanvas: HTMLCanvasElement;
  fgCanvas: HTMLCanvasElement | null;
  hasForegroundDesk: boolean;
  projectedActors: Record<string, ProjectedActorScreenRect>;
}

export interface StickerBillboardStats {
  meshCreations: number;
  meshDisposals: number;
  textureUploads: number;
  dirtySkips: number;
}

export interface ProjectedScreenPoint {
  x: number;
  y: number;
  ndcX: number;
  ndcY: number;
  ndcZ: number;
  inFront: boolean;
  insideFrustum: boolean;
}

export interface CameraPresetConfig {
  id: CameraPreset;
  baseZIndoor: number;
  baseZOutdoor: number;
  cameraHeightM: number;
  targetHeightM: number;
  targetZ: number;
  fovPortrait: number;
  fovLandscape: number;
  yawOffsetRad: number;
}

/**
 * Standard 3D camera framing presets (1 unit = 1 meter, human height = 1.70m).
 * Tuned so an adult standing at z=0 is cleanly visible head-to-toe in `wide`/`medium`/`two_shot`
 * and framed cleanly above the safe-zone subtitle band on both 9:16 and 16:9.
 */
export const CAMERA_FRAMING_PRESETS: Record<CameraPreset, CameraPresetConfig> = {
  wide: {
    id: 'wide',
    baseZIndoor: 5.05,
    baseZOutdoor: 5.9,
    cameraHeightM: 1.56, // Natural human eye-level (1.45–1.6m)
    targetHeightM: 1.24,
    targetZ: -1.45,
    fovPortrait: 48, // ~38mm equivalent — zero wide-angle distortion
    fovLandscape: 42,
    yawOffsetRad: 0,
  },
  medium: {
    id: 'medium',
    baseZIndoor: 4.2,
    baseZOutdoor: 4.75,
    cameraHeightM: 1.54,
    targetHeightM: 1.22,
    targetZ: -1.2,
    fovPortrait: 44, // ~42mm equivalent
    fovLandscape: 39,
    yawOffsetRad: 0,
  },
  closeup: {
    id: 'closeup',
    baseZIndoor: 3.35,
    baseZOutdoor: 3.65,
    cameraHeightM: 1.56,
    targetHeightM: 1.46,
    targetZ: -0.6,
    fovPortrait: 38, // ~50mm portrait lens
    fovLandscape: 34,
    yawOffsetRad: 0,
  },
  over_shoulder: {
    id: 'over_shoulder',
    baseZIndoor: 3.75,
    baseZOutdoor: 4.15,
    cameraHeightM: 1.58,
    targetHeightM: 1.4,
    targetZ: -1.2,
    fovPortrait: 43,
    fovLandscape: 38,
    yawOffsetRad: 0.24,
  },
  two_shot: {
    id: 'two_shot',
    baseZIndoor: 4.85,
    baseZOutdoor: 5.45,
    cameraHeightM: 1.58,
    targetHeightM: 1.22,
    targetZ: -1.35,
    fovPortrait: 47,
    fovLandscape: 41,
    yawOffsetRad: 0,
  },
  top_down: {
    id: 'top_down',
    baseZIndoor: 2.8,
    baseZOutdoor: 3.4,
    cameraHeightM: 4.85,
    targetHeightM: 0.25,
    targetZ: 0.1,
    fovPortrait: 48,
    fovLandscape: 44,
    yawOffsetRad: 0,
  },
  desk_medium: {
    id: 'desk_medium',
    baseZIndoor: 3.95,
    baseZOutdoor: 4.45,
    cameraHeightM: 1.52,
    targetHeightM: 1.24,
    targetZ: -1.1,
    fovPortrait: 43,
    fovLandscape: 38,
    yawOffsetRad: 0.08,
  },
  reaction_closeup: {
    id: 'reaction_closeup',
    baseZIndoor: 3.15,
    baseZOutdoor: 3.45,
    cameraHeightM: 1.58,
    targetHeightM: 1.48,
    targetZ: -0.55,
    fovPortrait: 36,
    fovLandscape: 32,
    yawOffsetRad: 0.04,
  },
  cutaway_overview: {
    id: 'cutaway_overview',
    baseZIndoor: 5.45,
    baseZOutdoor: 6.35,
    cameraHeightM: 2.35,
    targetHeightM: 1.15,
    targetZ: -1.3,
    fovPortrait: 49,
    fovLandscape: 43,
    yawOffsetRad: 0.18,
  },
};

interface CachedSceneEntry {
  key: string;
  built: BuiltThreeScene;
  lastUsedOrder: number;
}

// Khởi tạo sẵn vector & màu dùng chung cấp module để tránh tạo rác bộ nhớ trong mỗi khung hình
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _projVec = new THREE.Vector3();

export function computeDesiredThreeShortSide(params: {
  width: number;
  height: number;
  isSoftwareGl: boolean;
  renderMode?: 'preview' | 'export';
  maxTextureSize?: number;
}): number {
  if (params.isSoftwareGl) return 540;
  const shortSide = Math.min(params.width, params.height);
  const mode = params.renderMode ?? (shortSide >= 1080 ? 'export' : 'preview');
  if (mode === 'export') {
    const maxTex = params.maxTextureSize ?? 8192;
    if (maxTex <= 2048) return 720;
    if (maxTex < 4096) return 900;
    return Math.min(1080, Math.max(720, Math.round(shortSide)));
  }
  return Math.min(720, Math.max(540, Math.round(shortSide)));
}

/**
 * Compute VRAM-safe internal WebGL render dimensions while preserving the EXACT aspect ratio
 * for both portrait (9:16 -> 540x960..1080x1920) and landscape (16:9 -> 960x540..1920x1080).
 */
export function computeSafeThreeTargetSize(
  width: number,
  height: number,
  maxShortSide = 540,
): { width: number; height: number } {
  const safeInW = Math.max(240, Math.round(width));
  const safeInH = Math.max(240, Math.round(height));
  const aspect = safeInW / safeInH;

  if (safeInW >= safeInH) {
    // Landscape (e.g. 16:9): cap height at maxShortSide and derive width from aspect
    const targetH = Math.max(270, Math.min(maxShortSide, safeInH));
    const targetW = Math.max(320, Math.min(1920, Math.round(targetH * aspect)));
    return { width: targetW, height: targetH };
  }

  // Portrait (e.g. 9:16): cap width at maxShortSide and derive height from aspect
  const targetW = Math.max(270, Math.min(maxShortSide, safeInW));
  const targetH = Math.max(320, Math.min(1920, Math.round(targetW / aspect)));
  return { width: targetW, height: targetH };
}

/**
 * Project a 3D world-space point (meters) into 2D viewport pixel coordinates (origin top-left).
 */
export function projectWorldToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  viewportWidth: number,
  viewportHeight: number,
): ProjectedScreenPoint {
  camera.updateMatrixWorld();
  _projVec.copy(worldPos).project(camera);
  const x = (_projVec.x * 0.5 + 0.5) * viewportWidth;
  const y = (-_projVec.y * 0.5 + 0.5) * viewportHeight;
  const inFront = _projVec.z >= -1 && _projVec.z <= 1;
  const insideFrustum =
    inFront &&
    _projVec.x >= -1 &&
    _projVec.x <= 1 &&
    _projVec.y >= -1 &&
    _projVec.y <= 1;
  return {
    x,
    y,
    ndcX: _projVec.x,
    ndcY: _projVec.y,
    ndcZ: _projVec.z,
    inFront,
    insideFrustum,
  };
}

export function resolveEffectiveCameraPreset(
  cameraPreset: CameraPreset | undefined,
  shotSize: ShotSize,
  cameraAngle: CameraAngle,
): CameraPreset {
  if (cameraPreset) return cameraPreset;
  if (cameraAngle === 'top-down') return 'top_down';
  if (shotSize === 'close-up') return 'closeup';
  if (shotSize === 'medium') return 'medium';
  return 'wide';
}

/**
 * Compute grounded 3D camera position, target Y, and FOV so a floor-locked character
 * (feet strictly at `anchorWorldPos[1]`, normally `y = 0`) hits the pack's vertical
 * `screenHeightRatio` (e.g. 40%–55%) and stays cleanly above the bottom safe zone
 * WITHOUT EVER lifting the character's 2D feet off the 3D floor.
 */
export function computeGroundedCameraFraming(
  input: GroundedCameraFramingInput,
): GroundedCameraFramingResult {
  const stageW = Math.max(240, input.stageWidth);
  const stageH = Math.max(240, input.stageHeight);
  const isLandscape = stageW >= stageH;
  const effectivePreset = resolveEffectiveCameraPreset(
    input.cameraPreset,
    input.shotSize ?? 'wide',
    input.cameraAngle ?? 'eye-level',
  );
  const presetCfg = CAMERA_FRAMING_PRESETS[effectivePreset];

  const [minRatio, maxRatio] = input.screenHeightRatio ?? (isLandscape ? [0.42, 0.58] : [0.42, 0.54]);
  const targetRatio = Math.max(0.28, Math.min(0.72, (minRatio + maxRatio) * 0.5));
  const safeBottomPct = Math.max(0.08, Math.min(0.32, input.safeZoneBottomPct ?? (isLandscape ? 0.14 : 0.22)));

  let fov = isLandscape ? presetCfg.fovLandscape : presetCfg.fovPortrait;
  if (input.packFovDeg && input.packFovDeg >= 24 && input.packFovDeg <= 65) {
    // Respect pack telephoto diorama FOV (e.g. 38 deg) with subtle modulation by shot size
    const shotFovDelta =
      input.shotSize === 'close-up'
        ? -3
        : input.shotSize === 'wide' || input.shotSize === 'establishing'
          ? 2
          : 0;
    fov = Math.max(28, Math.min(54, input.packFovDeg + shotFovDelta - (isLandscape ? 3 : 0)));
  }
  if (input.cameraAngle === 'low-angle') fov += 2;
  const halfFovRad = ((fov * 0.5) * Math.PI) / 180;
  const tanHalfFov = Math.max(0.18, Math.tan(halfFovRad));

  const charH = Math.max(0.9, Math.min(2.3, input.characterHeightM || 1.7));
  const [ax, ay, az] = input.anchorWorldPos;
  const groundedFeetY = ay;

  // Solve camera distance analytically: visible height at character depth = 2 * dist * tan(fov/2)
  // => targetRatio = charH / (2 * dist * tanHalfFov) => dist = charH / (2 * targetRatio * tanHalfFov)
  const idealDist = charH / (2 * targetRatio * tanHalfFov);
  const minDist = input.isIndoor === false ? 2.4 : 2.15;
  const maxDist = input.isIndoor === false ? 8.6 : 7.4;
  const dist = Math.max(minDist, Math.min(maxDist, idealDist));

  // Position feet above subtitle safe zone by aiming camera slightly downward (targetY < mid-height)
  const visibleHeightAtActor = 2 * dist * tanHalfFov;
  const desiredFeetNormY = Math.min(0.84, Math.max(0.62, 1 - safeBottomPct - 0.035));
  // NDC y = 1 - 2 * normY => feet should sit at offset (0.5 - desiredFeetNormY) * visibleHeight below targetY
  const desiredTargetY = Math.max(
    groundedFeetY + charH * 0.28,
    Math.min(
      groundedFeetY + charH * 0.78,
      groundedFeetY + (desiredFeetNormY - 0.5) * visibleHeightAtActor,
    ),
  );

  let camHeight = Math.max(1.15, Math.min(2.1, desiredTargetY + 0.28));
  if (input.cameraAngle === 'low-angle') {
    camHeight = Math.max(0.82, groundedFeetY + 0.92);
  } else if (input.cameraAngle === 'high-angle') {
    camHeight = groundedFeetY + 2.35;
  } else if (input.cameraAngle === 'top-down') {
    camHeight = groundedFeetY + 4.3;
  }

  const yaw = (input.yawOffsetRad ?? 0) + presetCfg.yawOffsetRad;
  const camX = ax + Math.sin(yaw) * dist;
  const camZ = az + Math.cos(yaw) * dist;

  const probeCam = new THREE.PerspectiveCamera(fov, stageW / stageH, 0.1, 140);
  probeCam.position.set(camX, camHeight, camZ);
  probeCam.lookAt(ax, desiredTargetY, az);
  probeCam.updateMatrixWorld();
  probeCam.updateProjectionMatrix();

  const feetVec = new THREE.Vector3(ax, groundedFeetY, az);
  const headVec = new THREE.Vector3(ax, groundedFeetY + charH, az);
  const projectedFeet = projectWorldToScreen(feetVec, probeCam, stageW, stageH);
  const projectedHead = projectWorldToScreen(headVec, probeCam, stageW, stageH);
  const screenHeightRatioActual = Math.abs(projectedFeet.y - projectedHead.y) / stageH;

  return {
    cameraPos: [Number(camX.toFixed(3)), Number(camHeight.toFixed(3)), Number(camZ.toFixed(3))],
    targetPos: [Number(ax.toFixed(3)), Number(desiredTargetY.toFixed(3)), Number(az.toFixed(3))],
    fov,
    projectedFeet,
    projectedHead,
    screenHeightRatioActual: Number(screenHeightRatioActual.toFixed(4)),
    groundedFeetY,
  };
}

export interface BuiltStickerBillboardMesh {
  group: THREE.Group;
  planeMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  shadowMesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  seatShadowMesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  texture: THREE.CanvasTexture | null;
  dispose: () => void;
}

const STICKER_BILLBOARD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STICKER_BILLBOARD_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uWarmTint;
  uniform float uWarmStrength;
  uniform vec3 uRimColor;
  uniform float uRimStrength;
  uniform vec3 uOutlineColor;
  uniform float uOutlineWidth;
  uniform float uUseOutline;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);

    if (uUseOutline > 0.5) {
      float maxAlpha = tex.a;
      vec2 stepUv = vec2(uOutlineWidth, uOutlineWidth * 0.8);
      maxAlpha = max(maxAlpha, texture2D(uMap, vUv + vec2( stepUv.x,  0.0)).a);
      maxAlpha = max(maxAlpha, texture2D(uMap, vUv + vec2(-stepUv.x,  0.0)).a);
      maxAlpha = max(maxAlpha, texture2D(uMap, vUv + vec2( 0.0,  stepUv.y)).a);
      maxAlpha = max(maxAlpha, texture2D(uMap, vUv + vec2( 0.0, -stepUv.y)).a);
      maxAlpha = max(maxAlpha, texture2D(uMap, vUv + vec2( stepUv.x,  stepUv.y) * 0.707).a);
      maxAlpha = max(maxAlpha, texture2D(uMap, vUv + vec2(-stepUv.x,  stepUv.y) * 0.707).a);
      maxAlpha = max(maxAlpha, texture2D(uMap, vUv + vec2( stepUv.x, -stepUv.y) * 0.707).a);
      maxAlpha = max(maxAlpha, texture2D(uMap, vUv + vec2(-stepUv.x, -stepUv.y) * 0.707).a);

      float outlineMask = smoothstep(0.12, 0.35, maxAlpha);
      if (outlineMask < 0.05) discard;

      vec3 shaded = mix(tex.rgb, tex.rgb * uWarmTint, uWarmStrength);
      vec3 finalRgb = mix(uOutlineColor, shaded, smoothstep(0.32, 0.72, tex.a));
      gl_FragColor = vec4(finalRgb, outlineMask * uOpacity);
    } else {
      if (tex.a < 0.02) discard;
      vec3 shaded = mix(tex.rgb, tex.rgb * uWarmTint, uWarmStrength);

      if (uRimStrength > 0.005) {
        float edgeAlpha = texture2D(uMap, vUv + vec2(0.006, -0.004)).a;
        float rimMask = clamp((tex.a - edgeAlpha) * 1.8, 0.0, 1.0);
        shaded = mix(shaded, uRimColor, rimMask * uRimStrength);
      }

      gl_FragColor = vec4(shaded, tex.a * uOpacity);
    }

    #include <colorspace_fragment>
  }
`;

export interface StickerContactShadowPose {
  offsetX: number;
  offsetZ: number;
  scaleX: number;
  scaleZ: number;
  rotationZ: number;
  opacity: number;
}

/**
 * Compute directional contact shadow offset, elongation, and height-based opacity
 * opposite the scene's key light vector so characters feel physically grounded in the lighting.
 */
export function computeDirectionalContactShadow(params: {
  keyLightPosition?: readonly [number, number, number];
  baseRadiusX?: number;
  baseRadiusZ?: number;
  baseAlpha?: number;
  feetElevationM?: number;
}): StickerContactShadowPose {
  const [kx, ky, kz] = params.keyLightPosition ?? [2.8, 3.8, 3.2];
  const horizLen = Math.hypot(kx, kz);
  const dirX = horizLen > 0.05 ? -kx / horizLen : 0;
  const dirZ = horizLen > 0.05 ? -kz / horizLen : 0;
  const elevAngle = Math.atan2(Math.max(0.6, ky), Math.max(0.4, horizLen));
  const stretch = Math.max(1.0, Math.min(1.48, 1.0 + (1.0 - Math.sin(elevAngle)) * 0.65));
  const elevM = Math.max(0, params.feetElevationM ?? 0);
  const heightFade = Math.max(0.12, 1.0 - elevM * 0.85);
  const shiftMag = 0.09 + (stretch - 1.0) * 0.16;

  return {
    offsetX: Number((dirX * shiftMag).toFixed(3)),
    offsetZ: Number((dirZ * shiftMag).toFixed(3)),
    scaleX: Number(((params.baseRadiusX ?? 0.38) * stretch * (1 + elevM * 0.25)).toFixed(3)),
    scaleZ: Number(((params.baseRadiusZ ?? 0.22) * (1 + elevM * 0.18)).toFixed(3)),
    rotationZ: Number(Math.atan2(dirZ, dirX).toFixed(3)),
    opacity: Number(((params.baseAlpha ?? 0.38) * heightFade).toFixed(3)),
  };
}

let sharedContactShadowTex: THREE.CanvasTexture | null = null;

function getSharedContactShadowTexture(): THREE.CanvasTexture | null {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(6, 10, 22, 0.85)');
    grad.addColorStop(0.52, 'rgba(6, 10, 22, 0.42)');
    grad.addColorStop(1, 'rgba(6, 10, 22, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    sharedContactShadowTex = tex;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Builds a true 3D depth-tested sticker character billboard plane anchored strictly at
 * `spec.worldPosition` (`y = 0` floor contact) with mipmapped smooth alpha blending,
 * directional ground contact shadow (`y = 0.005`), and secondary seat cushion shadow.
 */
export function createStickerBillboardMesh(
  spec: ThreeStickerBillboardSpec,
  options?: { maxAnisotropy?: number; useMsaa?: boolean },
): BuiltStickerBillboardMesh {
  const group = new THREE.Group();
  group.name = `sticker_billboard_${spec.id}`;
  group.position.set(spec.worldPosition[0], spec.worldPosition[1], spec.worldPosition[2]);

  let texture: THREE.CanvasTexture | null = null;
  if (spec.canvas) {
    texture = new THREE.CanvasTexture(spec.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = Math.max(1, Math.min(16, options?.maxAnisotropy ?? 4));
    texture.needsUpdate = true;
  }

  const planeGeo = new THREE.PlaneGeometry(Math.max(0.3, spec.widthM), Math.max(0.5, spec.heightM));
  const useMsaa = Boolean(options?.useMsaa);
  const planeMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uWarmTint: { value: new THREE.Color(0xfff1dc) },
      uWarmStrength: { value: 0.14 },
      uRimColor: { value: new THREE.Color(0x56cfe1) },
      uRimStrength: { value: 0.16 },
      uOutlineColor: { value: new THREE.Color(0xffffff) },
      uOutlineWidth: { value: 0.008 },
      uUseOutline: { value: 0.0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: STICKER_BILLBOARD_VERTEX,
    fragmentShader: STICKER_BILLBOARD_FRAGMENT,
    transparent: true,
    alphaTest: 0.02,
    alphaToCoverage: useMsaa,
    depthTest: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const planeMesh = new THREE.Mesh(planeGeo, planeMat);
  planeMesh.name = `sticker_billboard_plane_${spec.id}`;
  // Bottom edge strictly locked to feet level (worldPosition[1] + feetOffsetY)
  planeMesh.position.set(0, Math.max(0.5, spec.heightM) * 0.5 + (spec.feetOffsetY ?? 0), 0);
  planeMesh.renderOrder = 20;
  group.add(planeMesh);

  const shadowGeo = new THREE.CircleGeometry(1, 28);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSharedContactShadowTexture(),
    color: 0x050816,
    transparent: true,
    opacity: spec.shadowAlpha ?? 0.36,
    depthTest: true,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.name = `sticker_contact_shadow_${spec.id}`;
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, 0.005, 0);
  shadowMesh.scale.set(spec.shadowRadiusX ?? 0.38, spec.shadowRadiusZ ?? 0.22, 1);
  shadowMesh.renderOrder = 10;
  group.add(shadowMesh);

  // Secondary soft cushion shadow visible when actor is seated on sofa/bench/chair
  const seatShadowGeo = new THREE.CircleGeometry(1, 24);
  const seatShadowMat = new THREE.MeshBasicMaterial({
    map: getSharedContactShadowTexture(),
    color: 0x050816,
    transparent: true,
    opacity: 0.32,
    depthTest: true,
    depthWrite: false,
  });
  const seatShadowMesh = new THREE.Mesh(seatShadowGeo, seatShadowMat);
  seatShadowMesh.name = `sticker_seat_shadow_${spec.id}`;
  seatShadowMesh.rotation.x = -Math.PI / 2;
  seatShadowMesh.position.set(0, Math.max(0.01, (spec.seatHeightM ?? 0.44) + 0.008), 0);
  seatShadowMesh.scale.set(0.32, 0.24, 1);
  seatShadowMesh.visible = Boolean(spec.isSeated);
  seatShadowMesh.renderOrder = 11;
  group.add(seatShadowMesh);

  return {
    group,
    planeMesh,
    shadowMesh,
    seatShadowMesh,
    texture,
    dispose: () => {
      planeGeo.dispose();
      planeMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      seatShadowGeo.dispose();
      seatShadowMat.dispose();
      texture?.dispose();
    },
  };
}

function parseHexColorInt(hex: string, fallback = 0x38bdf8): number {
  const clean = hex.replace('#', '');
  const parsed = Number.parseInt(clean, 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

let cachedSoftwareWebGl: boolean | null = null;
let activeThreeStageRenderers = 0;

/** Dò xem trình duyệt có đang dùng phần mềm dựng WebGL (SwiftShader/llvmpipe) để tiết chế chi phí */
function detectSoftwareWebGl(): boolean {
  if (cachedSoftwareWebGl !== null) return cachedSoftwareWebGl;
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedSoftwareWebGl = false;
      return false;
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(
      debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    const isSw = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    cachedSoftwareWebGl = isSw;
    return isSw;
  } catch {
    cachedSoftwareWebGl = false;
    return false;
  }
}

function buildSceneCacheKey(params: ThreeStageRenderParams): string {
  const customKey = params.customBackground
    ? `${params.customBackground.id ?? ''}:${params.customBackground.subtitle ?? ''}:${params.customBackground.style}:${params.customBackground.skyTop}:${params.customBackground.wall}:${params.customBackground.floor}:${params.customBackground.accent}`
    : 'none';
  return `${params.backgroundId}|${params.timeOfDay}|${params.includeForegroundDesk ? 'fg1' : 'fg0'}|${params.enableDust ? 'dust1' : 'dust0'}|${customKey}|${params.seed}`;
}

/**
 * Bộ kết xuất bối cảnh 3D thời gian thực hoàn toàn tất định bằng Three.js (r170+).
 * - Tự dựng phòng/phố/cung điện 3D thực thụ có phối cảnh góc máy (eye-level, low-angle, high-angle, top-down).
 * - Tách 2 lớp rõ ràng: bgCanvas (bối cảnh sau nhân vật) và fgCanvas trong suốt (bàn làm việc tiền cảnh che chân nhân vật).
 * - Tương thích 100% với bộ xuất video FFmpeg 30fps và hệ kiểm thử không có DOM.
 */
export class ThreeStageRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private bgScene: THREE.Scene | null = null;
  private fgScene: THREE.Scene | null = null;
  /** Dedicated crisp overlay scene for 2.5D sticker billboards rendered AFTER bloom/grade/grain/DOF with hardware Z-buffer depth test */
  private stickerScene: THREE.Scene | null = null;
  private depthOnlyMat: THREE.MeshBasicMaterial | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private iblCache: ProceduralIBLCache | null = null;
  private activeEnvPreset: EnvPresetId | null = null;
  private postPipeline: LookPostPipeline | null = null;

  private bgOutCanvas: HTMLCanvasElement | null = null;
  private bgOutCtx: CanvasRenderingContext2D | null = null;
  private fgOutCanvas: HTMLCanvasElement | null = null;
  private fgOutCtx: CanvasRenderingContext2D | null = null;

  private bgGlowLights: THREE.PointLight[] = [];
  private fgGlowLights: THREE.PointLight[] = [];

  private readonly sceneCache = new Map<string, CachedSceneEntry>();
  private readonly maxCachedScenes = 4;
  private useCounter = 0;
  private activeBgGroup: THREE.Group | null = null;
  private activeFgGroup: THREE.Group | null = null;
  private inWorldActorGroup: THREE.Group | null = null;
  private readonly cachedActors = new Map<string, BuiltThreeCharacter>();
  private stickerBillboardGroup: THREE.Group | null = null;
  private readonly cachedBillboards = new Map<
    string,
    { built: BuiltStickerBillboardMesh; widthM: number; heightM: number }
  >();
  private billboardStats: StickerBillboardStats = {
    meshCreations: 0,
    meshDisposals: 0,
    textureUploads: 0,
    dirtySkips: 0,
  };

  private width = 540;
  private height = 960;
  private isSoftwareGl = false;
  private maxAnisotropy = 4;
  private ready = false;

  init(width: number, height: number, options?: { renderMode?: 'preview' | 'export' }): boolean {
    if (typeof document === 'undefined') return false;
    const isSw = detectSoftwareWebGl();
    const desiredShortSide = computeDesiredThreeShortSide({
      width,
      height,
      isSoftwareGl: isSw,
      renderMode: options?.renderMode,
    });
    const safeTarget = computeSafeThreeTargetSize(width, height, desiredShortSide);
    const targetW = safeTarget.width;
    const targetH = safeTarget.height;
    if (this.ready && this.width === targetW && this.height === targetH) return true;
    if (this.ready) {
      this.destroy();
    }

    this.width = targetW;
    this.height = targetH;
    this.isSoftwareGl = isSw;

    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(this.width, this.height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled = !this.isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.addEventListener(
        'webglcontextlost',
        (evt) => {
          evt.preventDefault();
          this.ready = false;
        },
        false,
      );

      // VRAM fallback: if GPU maxTextureSize is constrained, step down target resolution cleanly
      const maxTexSize = renderer.capabilities.maxTextureSize ?? 8192;
      const clampedShortSide = computeDesiredThreeShortSide({
        width,
        height,
        isSoftwareGl: isSw,
        renderMode: options?.renderMode,
        maxTextureSize: maxTexSize,
      });
      if (clampedShortSide < desiredShortSide) {
        const vramSafe = computeSafeThreeTargetSize(width, height, clampedShortSide);
        this.width = vramSafe.width;
        this.height = vramSafe.height;
        renderer.setSize(this.width, this.height, false);
      }

      this.maxAnisotropy = this.isSoftwareGl
        ? 1
        : Math.min(16, renderer.capabilities.getMaxAnisotropy());

      // Offline procedural PMREM IBL cache (zero network fetches, dedicated preset per mood/time)
      const iblCache = new ProceduralIBLCache();
      const initialEnvTex = iblCache.getEnvironmentTexture(renderer, 'indoor_warm');

      const bgScene = new THREE.Scene();
      bgScene.environment = initialEnvTex;
      bgScene.environmentIntensity = 0.3;

      const fgScene = new THREE.Scene();
      fgScene.environment = initialEnvTex;
      fgScene.environmentIntensity = 0.32;

      const stickerScene = new THREE.Scene();
      const depthOnlyMat = new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: true,
        depthTest: true,
      });

      // 2 đèn điểm động cho đạo cụ phát sáng (bình Leyden xanh, tia lửa vàng, pin Volta...)
      this.bgGlowLights = [
        new THREE.PointLight(0x38bdf8, 0, 9.5, 2),
        new THREE.PointLight(0xfacc15, 0, 9.5, 2),
      ];
      this.fgGlowLights = [
        new THREE.PointLight(0x38bdf8, 0, 7.5, 2),
        new THREE.PointLight(0xfacc15, 0, 7.5, 2),
      ];
      for (const l of this.bgGlowLights) bgScene.add(l);
      for (const l of this.fgGlowLights) fgScene.add(l);

      const camera = new THREE.PerspectiveCamera(48, this.width / this.height, 0.1, 140);

      // Lightweight EffectComposer post-pipeline (selective bloom + split-tone grading + diorama DOF + vignette + seeded grain)
      const postPipeline = new LookPostPipeline();
      if (!this.isSoftwareGl) {
        postPipeline.init(renderer, bgScene, camera, this.width, this.height);
      }
      this.iblCache = iblCache;
      this.activeEnvPreset = 'indoor_warm';
      this.postPipeline = postPipeline;

      const bgOutCanvas = document.createElement('canvas');
      bgOutCanvas.width = this.width;
      bgOutCanvas.height = this.height;
      const bgOutCtx = bgOutCanvas.getContext('2d');

      const fgOutCanvas = document.createElement('canvas');
      fgOutCanvas.width = this.width;
      fgOutCanvas.height = this.height;
      const fgOutCtx = fgOutCanvas.getContext('2d');

      if (!bgOutCtx || !fgOutCtx) {
        depthOnlyMat.dispose();
        renderer.dispose();
        return false;
      }

      this.renderer = renderer;
      this.bgScene = bgScene;
      this.fgScene = fgScene;
      this.stickerScene = stickerScene;
      this.depthOnlyMat = depthOnlyMat;
      this.camera = camera;
      this.bgOutCanvas = bgOutCanvas;
      this.bgOutCtx = bgOutCtx;
      this.fgOutCanvas = fgOutCanvas;
      this.fgOutCtx = fgOutCtx;
      this.ready = true;
      activeThreeStageRenderers += 1;
      return true;
    } catch {
      this.destroy();
      return false;
    }
  }

  isReady(): boolean {
    return this.ready;
  }

  getBgCanvas(): HTMLCanvasElement | null {
    return this.bgOutCanvas;
  }

  getFgCanvas(): HTMLCanvasElement | null {
    return this.fgOutCanvas;
  }

  getCamera(): THREE.PerspectiveCamera | null {
    return this.camera;
  }

  private syncInWorldActors(actors: readonly ThreeInWorldActorSpec[] | undefined, timeSec: number): void {
    if (!this.bgScene) return;
    if (!actors || actors.length === 0) {
      if (this.inWorldActorGroup) {
        this.inWorldActorGroup.visible = false;
      }
      return;
    }

    if (!this.inWorldActorGroup) {
      this.inWorldActorGroup = new THREE.Group();
      this.inWorldActorGroup.name = 'in_world_actors';
      this.bgScene.add(this.inWorldActorGroup);
    }
    this.inWorldActorGroup.visible = true;

    const activeIds = new Set<string>();
    for (const spec of actors) {
      activeIds.add(spec.id);
      let inst = this.cachedActors.get(spec.id);
      if (!inst) {
        inst = CharacterFactory.buildThreeCharacter(spec.spec);
        inst.root.name = `actor3d_${spec.id}`;
        this.cachedActors.set(spec.id, inst);
        this.inWorldActorGroup.add(inst.root);
      }
      inst.root.visible = true;
      inst.root.position.set(spec.position[0], spec.position[1], spec.position[2]);
      inst.root.rotation.set(0, spec.facingRad, 0);
      inst.applyClip(spec.clip ?? 'idle', timeSec);
    }

    for (const [id, inst] of this.cachedActors.entries()) {
      if (!activeIds.has(id)) {
        inst.root.visible = false;
      }
    }
  }

  getStickerBillboardStats(): StickerBillboardStats {
    return { ...this.billboardStats };
  }

  resetStickerBillboardStats(): void {
    this.billboardStats = {
      meshCreations: 0,
      meshDisposals: 0,
      textureUploads: 0,
      dirtySkips: 0,
    };
  }

  /**
   * Synchronize sticker billboard meshes inside the dedicated crisp `stickerScene`.
   * Compares ONLY physical world dimensions (widthM/heightM) — NEVER canvas object identity —
   * so meshes, materials, and CanvasTextures are reused cleanly across frames with zero GC churn.
   */
  syncStickerBillboards(
    specs: readonly ThreeStickerBillboardSpec[] | undefined,
    keyLightPosition?: readonly [number, number, number],
    harmony?: { warmTintHex?: number; warmStrength?: number; rimColorHex?: number; rimStrength?: number },
  ): void {
    const hostScene = this.stickerScene ?? this.bgScene;
    if (!hostScene) return;
    if (!specs || specs.length === 0) {
      if (this.stickerBillboardGroup) {
        this.stickerBillboardGroup.visible = false;
      }
      return;
    }

    if (!this.stickerBillboardGroup) {
      this.stickerBillboardGroup = new THREE.Group();
      this.stickerBillboardGroup.name = 'sticker_billboards';
      hostScene.add(this.stickerBillboardGroup);
    }
    this.stickerBillboardGroup.visible = true;

    const activeIds = new Set<string>();
    const camX = this.camera?.position.x ?? 0;
    const camZ = this.camera?.position.z ?? 4;

    for (const spec of specs) {
      activeIds.add(spec.id);
      let entry = this.cachedBillboards.get(spec.id);
      const dimsChanged =
        !entry ||
        Math.abs(entry.widthM - spec.widthM) > 0.02 ||
        Math.abs(entry.heightM - spec.heightM) > 0.02;

      if (!entry || dimsChanged) {
        if (entry) {
          this.stickerBillboardGroup.remove(entry.built.group);
          entry.built.dispose();
          this.billboardStats.meshDisposals += 1;
        }
        const built = createStickerBillboardMesh(spec, {
          maxAnisotropy: this.maxAnisotropy,
          useMsaa: !this.isSoftwareGl,
        });
        this.stickerBillboardGroup.add(built.group);
        this.billboardStats.meshCreations += 1;
        if (built.texture) {
          this.billboardStats.textureUploads += 1;
        }
        entry = {
          built,
          widthM: spec.widthM,
          heightM: spec.heightM,
        };
        this.cachedBillboards.set(spec.id, entry);
      } else if (spec.canvas) {
        const shouldUpload = spec.textureDirty !== false;
        if (!entry.built.texture) {
          const tex = new THREE.CanvasTexture(spec.canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.anisotropy = Math.max(1, Math.min(16, this.maxAnisotropy));
          tex.needsUpdate = true;
          entry.built.texture = tex;
          entry.built.planeMesh.material.uniforms.uMap!.value = tex;
          entry.built.planeMesh.material.needsUpdate = true;
          this.billboardStats.textureUploads += 1;
        } else if (shouldUpload) {
          if (entry.built.texture.image !== spec.canvas) {
            entry.built.texture.image = spec.canvas;
          }
          entry.built.texture.needsUpdate = true;
          this.billboardStats.textureUploads += 1;
        } else {
          this.billboardStats.dirtySkips += 1;
        }
      }

      const b = entry.built;
      b.group.visible = true;
      b.group.position.set(spec.worldPosition[0], spec.worldPosition[1], spec.worldPosition[2]);
      b.planeMesh.position.set(0, Math.max(0.5, spec.heightM) * 0.5 + (spec.feetOffsetY ?? 0), 0);
      if (harmony) {
        const uniforms = b.planeMesh.material.uniforms;
        if (harmony.warmTintHex !== undefined) {
          (uniforms.uWarmTint!.value as THREE.Color).setHex(harmony.warmTintHex);
        }
        if (harmony.warmStrength !== undefined) {
          uniforms.uWarmStrength!.value = harmony.warmStrength;
        }
        if (harmony.rimColorHex !== undefined) {
          (uniforms.uRimColor!.value as THREE.Color).setHex(harmony.rimColorHex);
        }
        if (harmony.rimStrength !== undefined) {
          uniforms.uRimStrength!.value = harmony.rimStrength;
        }
      }
      // Cylindrical Y-billboard facing camera so character stays upright on y = 0 floor without pitching backward
      const yawToCam = Math.atan2(camX - spec.worldPosition[0], camZ - spec.worldPosition[2]);
      b.planeMesh.rotation.set(0, yawToCam, 0);

      // Directional contact shadow aligned with scene key light + height attenuation
      const shadowPose = computeDirectionalContactShadow({
        keyLightPosition,
        baseRadiusX: spec.shadowRadiusX ?? 0.38,
        baseRadiusZ: spec.shadowRadiusZ ?? 0.22,
        baseAlpha: spec.shadowAlpha ?? 0.38,
        feetElevationM: spec.feetElevationM ?? spec.feetOffsetY ?? 0,
      });
      b.shadowMesh.position.set(shadowPose.offsetX, 0.005, shadowPose.offsetZ);
      b.shadowMesh.rotation.set(-Math.PI / 2, 0, shadowPose.rotationZ);
      b.shadowMesh.scale.set(shadowPose.scaleX, shadowPose.scaleZ, 1);
      b.shadowMesh.material.opacity = shadowPose.opacity;

      // Secondary contact shadow directly on seat cushion when sitting
      const isSeated = Boolean(spec.isSeated);
      b.seatShadowMesh.visible = isSeated;
      if (isSeated) {
        b.seatShadowMesh.position.set(
          shadowPose.offsetX * 0.45,
          Math.max(0.01, (spec.seatHeightM ?? 0.44) + 0.008),
          shadowPose.offsetZ * 0.45,
        );
        b.seatShadowMesh.material.opacity = Math.min(0.4, shadowPose.opacity * 0.9);
      }
    }

    for (const [id, entry] of this.cachedBillboards.entries()) {
      if (!activeIds.has(id)) {
        entry.built.group.visible = false;
      }
    }
  }

  private getOrBuildScene(params: ThreeStageRenderParams): BuiltThreeScene {
    const key = buildSceneCacheKey(params);
    const existing = this.sceneCache.get(key);
    if (existing) {
      this.useCounter += 1;
      existing.lastUsedOrder = this.useCounter;
      return existing.built;
    }

    // Dọn bớt bối cảnh cũ nhất nếu vượt quá ngưỡng bộ nhớ LRU
    if (this.sceneCache.size >= this.maxCachedScenes) {
      let oldestKey: string | null = null;
      let oldestOrder = Number.POSITIVE_INFINITY;
      for (const [k, entry] of this.sceneCache.entries()) {
        if (entry.lastUsedOrder < oldestOrder) {
          oldestOrder = entry.lastUsedOrder;
          oldestKey = k;
        }
      }
      if (oldestKey) {
        const evicted = this.sceneCache.get(oldestKey);
        if (evicted) {
          if (this.activeBgGroup === evicted.built.bgGroup && this.bgScene) {
            this.bgScene.remove(this.activeBgGroup);
            this.activeBgGroup = null;
          }
          if (this.activeFgGroup === evicted.built.fgGroup && this.fgScene) {
            this.fgScene.remove(this.activeFgGroup);
            this.activeFgGroup = null;
          }
          evicted.built.dispose();
        }
        this.sceneCache.delete(oldestKey);
      }
    }

    const built = buildThreeScene({
      backgroundId: params.backgroundId,
      customBackground: params.customBackground,
      timeOfDay: params.timeOfDay,
      seed: params.seed,
      includeForegroundDesk: params.includeForegroundDesk,
      maxAnisotropy: this.maxAnisotropy,
      enableShadows: !this.isSoftwareGl,
      enableDust: Boolean(params.enableDust),
    });
    this.useCounter += 1;
    this.sceneCache.set(key, { key, built, lastUsedOrder: this.useCounter });
    return built;
  }

  private updateCamera(params: ThreeStageRenderParams, built: BuiltThreeScene): void {
    const camera = this.camera;
    if (!camera) return;

    const p = Math.max(0, Math.min(1, params.shotProgress));
    const tSec = params.shotLocalTimeMs / 1000;
    const isLandscape = this.width >= this.height;

    // 1. Tham số cơ bản theo preset/shotSize (hỗ trợ đủ 6 preset: wide, medium, closeup, over_shoulder, two_shot, top_down)
    const effectivePreset = resolveEffectiveCameraPreset(params.cameraPreset, params.shotSize, params.cameraAngle);
    const presetCfg = CAMERA_FRAMING_PRESETS[effectivePreset];

    let baseZ = built.isIndoor ? presetCfg.baseZIndoor : presetCfg.baseZOutdoor;
    let baseY = presetCfg.cameraHeightM;
    let targetY = presetCfg.targetHeightM;
    let targetZ = presetCfg.targetZ;
    let baseFov = isLandscape ? presetCfg.fovLandscape : presetCfg.fovPortrait;

    if (!params.cameraPreset && params.shotSize === 'establishing') {
      baseZ = built.isIndoor ? 5.65 : 6.8;
      baseY = built.isIndoor ? 2.2 : 2.55;
      targetY = 1.45;
      baseFov = isLandscape ? 48 : 56;
    }

    // 2. Biến thiên chiều cao & góc nhìn thật theo góc máy 3D (cameraAngle)
    if (params.cameraAngle === 'low-angle') {
      baseY = Math.max(0.82, baseY - 0.85);
      targetY += 0.55;
      baseFov += 3;
    } else if (params.cameraAngle === 'high-angle') {
      baseY += 1.35;
      targetY -= 0.4;
    } else if (params.cameraAngle === 'top-down' && effectivePreset !== 'top_down') {
      baseY += 2.75;
      baseZ = Math.max(2.6, baseZ - 1.25);
      targetY = 0.25;
      targetZ = 0.15;
    }

    // 3. Góc nhìn xiên 3/4 đặc trưng của từng phòng + preset yaw + hướng nhẹ về nhân vật đang nói
    const focusDelta = (params.focusXNorm - 0.5) * 0.42;
    let yawRad = built.defaultYawOffsetRad + presetCfg.yawOffsetRad + focusDelta * 0.1;
    let dollyDelta = 0;
    let panX = focusDelta * 0.3;
    let panY = 0;
    let rollZ = 0;

    // 4. Chuyển động máy quay 3D thật (cameraMove) — mượt, hỗ trợ snappy ease-out theo avgShotDurationSec
    const smoothP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const avgMidSec = params.avgShotDurationSec
      ? (params.avgShotDurationSec[0] + params.avgShotDurationSec[1]) * 0.5
      : 3.0;
    const shotSec = params.shotDurationMs ? Math.max(1.2, params.shotDurationMs / 1000) : avgMidSec;
    const snappyPace = Math.max(0.85, Math.min(1.65, avgMidSec / shotSec));
    const snappyEaseOutP = 1 - Math.pow(1 - Math.min(1, p * snappyPace), 3);
    const pushCurve = params.snappyCamera ? snappyEaseOutP : smoothP;

    switch (params.cameraMove) {
      case 'zoom-in':
        dollyDelta = -0.58 * pushCurve;
        break;
      case 'zoom-out':
        dollyDelta = -0.52 * (1 - smoothP);
        break;
      case 'push-in':
        dollyDelta = -0.68 * pushCurve;
        panY = 0.05 * pushCurve;
        break;
      case 'pull-out':
        dollyDelta = 0.58 * pushCurve;
        panY = 0.03 * pushCurve;
        break;
      case 'pan-left':
        panX += 0.34 - 0.68 * smoothP;
        yawRad += 0.042 - 0.084 * smoothP;
        break;
      case 'pan-right':
        panX += -0.34 + 0.68 * smoothP;
        yawRad += -0.042 + 0.084 * smoothP;
        break;
      case 'whip-pan': {
        const settle = 1 - Math.pow(1 - Math.min(1, p * 2.2), 3);
        panX += (1 - settle) * 0.42;
        yawRad += (1 - settle) * 0.05;
        break;
      }
      case 'follow':
        panX += focusDelta * 0.24;
        dollyDelta = -0.22 * smoothP;
        break;
      case 'drift':
        panX += Math.sin(tSec * 0.65) * 0.15;
        panY += Math.cos(tSec * 0.52) * 0.045;
        yawRad += Math.sin(tSec * 0.48) * 0.022;
        break;
      case 'shake': {
        // Rung chấn điện ảnh liên tục và tắt dần nhanh trong ~0.6s (không nhảy bước ngẫu nhiên từng khung)
        const phase = (hashStringToSeed(`3dshake:${params.seed}:${params.shotId}`) % 628) / 100;
        const decay = Math.exp(-tSec * 4.2);
        panX += (Math.sin(tSec * 26 + phase) * 0.024 + Math.sin(tSec * 41 + phase * 1.6) * 0.01) * decay;
        panY += Math.cos(tSec * 22 + phase * 1.2) * 0.016 * decay;
        rollZ = Math.sin(tSec * 18 + phase) * 0.0045 * decay;
        break;
      }
      case 'static':
      default:
        // Hơi thở nhẹ của máy quay (giống Studio2D CameraRig) để không gian 2.5D có chiều sâu sống động
        panX += Math.sin(tSec * 0.42) * 0.022;
        panY += Math.sin(tSec * 1.6) * 0.016;
        break;
    }

    if (params.groundedFraming) {
      const gf = params.groundedFraming;
      const [gx, gy, gz] = gf.cameraPos;
      const [tx, ty, tz] = gf.targetPos;
      const dx = gx - tx;
      const dz = gz - tz;
      const baseDist = Math.max(1.8, Math.hypot(dx, dz));
      const newDist = Math.max(1.8, baseDist + dollyDelta * 0.65);
      const scaleD = newDist / baseDist;
      const breatheY = params.cameraMove === 'shake' ? 0 : Math.sin(tSec * 1.6) * 0.014;
      _camPos.set(tx + dx * scaleD + panX * 0.45, gy + panY * 0.5 + breatheY, tz + dz * scaleD);
      _camTarget.set(tx + panX * 0.25, ty, tz);
      camera.fov = gf.fov;
      camera.aspect = this.width / this.height;
      camera.position.copy(_camPos);
      camera.lookAt(_camTarget);
      if (rollZ !== 0) {
        camera.rotateZ(rollZ);
      }
      camera.updateProjectionMatrix();
      return;
    }

    const radius = Math.max(2.3, baseZ + dollyDelta);
    const sinY = Math.sin(yawRad);
    const cosY = Math.cos(yawRad);

    _camPos.set(sinY * radius + panX, baseY + panY, cosY * radius);
    _camTarget.set(panX * 0.55 - sinY * 0.45, targetY, targetZ);

    camera.fov = baseFov;
    camera.aspect = this.width / this.height;
    camera.position.copy(_camPos);
    camera.lookAt(_camTarget);
    if (rollZ !== 0) {
      camera.rotateZ(rollZ);
    }
    camera.updateProjectionMatrix();
  }

  private updateGlowLights(glowLights: readonly ThreePropGlowLight[] | undefined, timeSec: number): void {
    for (let i = 0; i < this.bgGlowLights.length; i += 1) {
      const bgLt = this.bgGlowLights[i]!;
      const fgLt = this.fgGlowLights[i]!;
      const spec = glowLights?.[i];
      if (!spec) {
        bgLt.intensity = 0;
        fgLt.intensity = 0;
        continue;
      }
      const pulse = 0.88 + 0.16 * Math.sin(timeSec * 5.2 + i * 2.1);
      const baseInt = (spec.intensity ?? 1.15) * 6.8 * pulse;
      const wx = (spec.xNorm - 0.5) * 3.0;
      const wy = Math.max(0.45, Math.min(2.6, (1 - spec.yNorm) * 3.1));
      const wz = 0.55;
      const colInt = parseHexColorInt(spec.colorHex, 0x38bdf8);

      bgLt.color.setHex(colInt);
      bgLt.position.set(wx, wy, wz);
      bgLt.intensity = baseInt;

      fgLt.color.setHex(colInt);
      fgLt.position.set(wx, wy + 0.18, 1.55);
      fgLt.intensity = baseInt * 0.85;
    }
  }

  renderStage(params: ThreeStageRenderParams): ThreeStageRenderOutput | null {
    if (!this.ready || !this.renderer || !this.bgScene || !this.fgScene || !this.camera || !this.bgOutCanvas || !this.bgOutCtx || !this.fgOutCanvas || !this.fgOutCtx) {
      return null;
    }

    const gl = this.renderer.getContext();
    if (!gl || gl.isContextLost()) {
      this.ready = false;
      return null;
    }

    try {
      const built = this.getOrBuildScene(params);

      // Gắn đúng nhóm bối cảnh và tiền cảnh vào 2 scene WebGL
      if (this.activeBgGroup !== built.bgGroup) {
        if (this.activeBgGroup) this.bgScene.remove(this.activeBgGroup);
        this.bgScene.add(built.bgGroup);
        this.activeBgGroup = built.bgGroup;
      }
      if (this.activeFgGroup !== built.fgGroup) {
        if (this.activeFgGroup) this.fgScene.remove(this.activeFgGroup);
        if (built.fgGroup.children.length > 0) {
          this.fgScene.add(built.fgGroup);
          this.activeFgGroup = built.fgGroup;
        } else {
          this.activeFgGroup = null;
        }
      }

      // Cập nhật nền bầu trời, sương mù chiều sâu, phơi sáng và cường độ phản xạ theo thời điểm trong ngày
      _tmpColor.setHex(built.backgroundHex);
      this.bgScene.background = _tmpColor;
      if (!this.bgScene.fog || !(this.bgScene.fog instanceof THREE.Fog)) {
        this.bgScene.fog = new THREE.Fog(built.fogHex, built.fogNear, built.fogFar);
      } else {
        this.bgScene.fog.color.setHex(built.fogHex);
        this.bgScene.fog.near = built.fogNear;
        this.bgScene.fog.far = built.fogFar;
      }
      const isSpaceBg = params.customBackground?.style === 'space';
      const lookProfile = resolveLookProfile({
        sceneId: params.backgroundId,
        timeOfDay: params.timeOfDay,
        isIndoor: built.isIndoor,
        customStyle: params.customBackground?.style,
      });
      const packLightCfg =
        params.lightingPreset || params.shotLightingPreset
          ? resolvePackLightingPreset(
              params.lightingPreset,
              params.timeOfDay,
              built.isIndoor,
              params.shotLightingPreset,
            )
          : null;

      // Switch procedural PMREM IBL map when resolved lighting preset changes (cached, zero network)
      const resolvedLightId = packLightCfg?.id;
      const desiredEnvPreset: EnvPresetId =
        resolvedLightId === 'candlelight'
          ? 'candlelight'
          : resolvedLightId === 'neon'
            ? 'neon'
            : resolvedLightId === 'night'
              ? 'night'
              : resolvedLightId === 'dusk'
                ? 'dusk'
                : resolvedLightId === 'indoor_warm'
                  ? 'indoor_warm'
                  : resolvedLightId === 'day'
                    ? 'day'
                    : lookProfile.envPreset;
      if (this.iblCache && this.activeEnvPreset !== desiredEnvPreset) {
        const envTex = this.iblCache.getEnvironmentTexture(this.renderer, desiredEnvPreset);
        this.bgScene.environment = envTex;
        this.fgScene.environment = envTex;
        this.activeEnvPreset = desiredEnvPreset;
      }

      this.bgScene.environmentIntensity = isSpaceBg ? 0.1 : lookProfile.lighting.envIntensity;
      this.fgScene.environmentIntensity = isSpaceBg ? 0.14 : Math.min(0.45, lookProfile.lighting.envIntensity + 0.08);
      const baseExposure = packLightCfg ? packLightCfg.exposure : lookProfile.lighting.exposure;
      this.renderer.toneMappingExposure = isSpaceBg ? 1.0 : baseExposure;

      // Cập nhật animation tất định (kim đồng hồ, ánh nến, cánh đồng, mây...)
      const timeSec = params.timeMs / 1000;
      for (const anim of built.animables) {
        anim.update(timeSec);
      }

      // Cập nhật camera 3D, nhân vật 3D / sticker billboards trong thế giới và ánh sáng phát quang từ đạo cụ
      this.syncInWorldActors(params.inWorldActors, timeSec);
      this.updateCamera(params, built);
      const stickerWarmHex = packLightCfg?.keyColorHex ?? lookProfile.characterTintHex;
      const stickerWarmStrength = isSpaceBg ? 0.05 : Math.min(0.26, Math.max(0.10, lookProfile.characterTintAlpha));
      this.syncStickerBillboards(params.stickerBillboards, packLightCfg?.keyPosition, {
        warmTintHex: stickerWarmHex,
        warmStrength: stickerWarmStrength,
        rimColorHex: lookProfile.characterRimHex,
        rimStrength: isSpaceBg ? 0.08 : 0.16,
      });
      this.updateGlowLights(params.glowLights, timeSec);

      // Lượt 1: Dựng lớp bối cảnh 3D chính qua LookPostPipeline (GPU) hoặc direct + software look grade (SwiftShader)
      // Lưu ý: stickerBillboards nằm trong stickerScene riêng nên KHÔNG bị bloom, color-grade hay grain làm loá/ngả màu viền trắng!
      this.renderer.setClearColor(built.backgroundHex, 1);
      this.renderer.clear();
      const frameIndex = Math.round(params.timeMs * 0.03);
      const frameSeed = deterministicFrameNoiseSeed(params.seed, frameIndex);
      const effectivePreset = resolveEffectiveCameraPreset(params.cameraPreset, params.shotSize, params.cameraAngle);
      const isCloseup =
        effectivePreset === 'closeup' ||
        effectivePreset === 'reaction_closeup' ||
        params.shotSize === 'close-up';
      const dynamicBloomBoost =
        params.dynamicPropLight && params.glowLights && params.glowLights.length > 0
          ? Math.min(
              0.38,
              params.glowLights.reduce((acc, g) => acc + (g.bloomBoost ?? 0.14), 0),
            )
          : 0;
      const dofStrength = params.dioramaDofEnabled
        ? isCloseup
          ? 0.58
          : effectivePreset === 'medium' || effectivePreset === 'desk_medium'
            ? 0.24
            : 0.0
        : isCloseup
          ? 0.26
          : 0.0;

      const usedPost =
        !this.isSoftwareGl && this.postPipeline
          ? this.postPipeline.render(lookProfile, frameSeed, isCloseup, dynamicBloomBoost, dofStrength, 0.56)
          : false;
      if (!usedPost) {
        this.renderer.render(this.bgScene, this.camera);
      }

      // Lượt 1B: Kết xuất lớp sticker sắc nét SAU post-process (giữ nguyên viền trắng #FFFFFF tinh khiết)
      // nhưng vẫn chạy depth-only prepass từ bgScene để bàn/ghế 3D tiền cảnh che khuất chân nhân vật chính xác 100%!
      const hasStickers = Boolean(params.stickerBillboards && params.stickerBillboards.length > 0 && this.stickerScene);
      if (usedPost && hasStickers && this.stickerScene && this.depthOnlyMat) {
        const prevAutoClear = this.renderer.autoClear;
        const prevBg = this.bgScene.background;
        this.renderer.autoClear = false;
        this.renderer.clearDepth();
        this.bgScene.background = null;
        this.bgScene.overrideMaterial = this.depthOnlyMat;
        this.renderer.render(this.bgScene, this.camera);
        this.bgScene.overrideMaterial = null;
        this.bgScene.background = prevBg;
        this.renderer.render(this.stickerScene, this.camera);
        this.renderer.autoClear = prevAutoClear;
      }

      this.bgOutCtx.clearRect(0, 0, this.width, this.height);
      this.bgOutCtx.drawImage(this.renderer.domElement, 0, 0, this.width, this.height);
      if (!usedPost) {
        applySoftwareLookGrade(this.bgOutCtx, this.width, this.height, lookProfile, params.seed + frameIndex);
        if (hasStickers && this.stickerScene && this.depthOnlyMat) {
          const prevAutoClear = this.renderer.autoClear;
          const prevBg = this.bgScene.background;
          this.renderer.setClearColor(0x000000, 0);
          this.renderer.clear();
          this.renderer.autoClear = false;
          this.bgScene.background = null;
          this.bgScene.overrideMaterial = this.depthOnlyMat;
          this.renderer.render(this.bgScene, this.camera);
          this.bgScene.overrideMaterial = null;
          this.bgScene.background = prevBg;
          this.renderer.render(this.stickerScene, this.camera);
          this.renderer.autoClear = prevAutoClear;
          this.bgOutCtx.drawImage(this.renderer.domElement, 0, 0, this.width, this.height);
        }
      }

      // Lượt 2 (tùy chọn): Dựng lớp tiền cảnh 3D trong suốt (bàn làm việc gỗ) để kẹp nhân vật 2D phía sau
      const hasFg = built.fgGroup.children.length > 0;
      if (hasFg) {
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear();
        this.renderer.render(this.fgScene, this.camera);
        this.fgOutCtx.clearRect(0, 0, this.width, this.height);
        this.fgOutCtx.drawImage(this.renderer.domElement, 0, 0, this.width, this.height);
      }

      // Project all world-anchored actors into logical stage pixel coordinates for speech bubbles / captions / QA
      const projW = params.logicalStageWidth ?? this.width;
      const projH = params.logicalStageHeight ?? this.height;
      const projectedActors: Record<string, ProjectedActorScreenRect> = {};
      if (params.stickerBillboards) {
        for (const sb of params.stickerBillboards) {
          const feetPt = projectWorldToScreen(
            new THREE.Vector3(sb.worldPosition[0], sb.worldPosition[1], sb.worldPosition[2]),
            this.camera,
            projW,
            projH,
          );
          const headPt = projectWorldToScreen(
            new THREE.Vector3(sb.worldPosition[0], sb.worldPosition[1] + sb.heightM, sb.worldPosition[2]),
            this.camera,
            projW,
            projH,
          );
          const heightPx = Math.abs(feetPt.y - headPt.y);
          projectedActors[sb.id] = {
            id: sb.id,
            feetX: feetPt.x,
            feetY: feetPt.y,
            headX: headPt.x,
            headY: headPt.y,
            heightPx,
            screenRatio: heightPx / Math.max(1, projH),
            inFront: feetPt.inFront && headPt.inFront,
          };
        }
      }

      return {
        bgCanvas: this.bgOutCanvas,
        fgCanvas: hasFg ? this.fgOutCanvas : null,
        hasForegroundDesk: hasFg,
        projectedActors,
      };
    } catch {
      this.ready = false;
      return null;
    }
  }

  destroy(): void {
    for (const entry of this.sceneCache.values()) {
      entry.built.dispose();
    }
    this.sceneCache.clear();
    this.activeBgGroup = null;
    this.activeFgGroup = null;
    for (const inst of this.cachedActors.values()) {
      inst.dispose();
    }
    this.cachedActors.clear();
    this.inWorldActorGroup = null;
    for (const entry of this.cachedBillboards.values()) {
      entry.built.dispose();
    }
    this.cachedBillboards.clear();
    this.stickerBillboardGroup = null;

    const wasReady = this.ready;
    this.ready = false;
    if (wasReady) {
      activeThreeStageRenderers = Math.max(0, activeThreeStageRenderers - 1);
    }

    if (this.postPipeline) {
      this.postPipeline.dispose();
      this.postPipeline = null;
    }
    if (this.iblCache) {
      this.iblCache.dispose();
      this.iblCache = null;
      this.activeEnvPreset = null;
    }
    // Chỉ giải phóng bộ nhớ đệm texture dùng chung khi không còn phiên bản ThreeStageRenderer nào hoạt động
    if (activeThreeStageRenderers === 0) {
      disposeAllCachedThreeTextures();
    }

    if (this.renderer) {
      const gl = this.renderer.getContext();
      this.renderer.dispose();
      try {
        if (gl && !gl.isContextLost()) {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
      } catch {
        // Bỏ qua nếu ngữ cảnh đã được giải phóng bởi trình duyệt
      }
      this.renderer = null;
    }
    if (this.depthOnlyMat) {
      this.depthOnlyMat.dispose();
      this.depthOnlyMat = null;
    }
    this.bgScene = null;
    this.fgScene = null;
    this.stickerScene = null;
    this.camera = null;
    this.bgOutCanvas = null;
    this.bgOutCtx = null;
    this.fgOutCanvas = null;
    this.fgOutCtx = null;
    this.bgGlowLights = [];
    this.fgGlowLights = [];
  }
}
