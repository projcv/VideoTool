import * as THREE from 'three';
import { getSafeZoneLayout, type ViewportAspectMode } from '../../layout/safeZones';
import {
  CAMERA_FRAMING_PRESETS,
  projectWorldToScreen,
  type CameraPresetConfig,
  type ProjectedScreenPoint,
} from '../../scene/threeStageRenderer';
import type { CameraPreset } from '../../shared/schemas';
import type { CameraRigSpec, Vec3 } from './SceneDefinition';

export interface ResolvedCameraPose {
  preset: CameraPreset;
  position: Vec3;
  lookAt: Vec3;
  fov: number;
  aspect: number;
  aspectMode: ViewportAspectMode;
}

const _tmpVec = new THREE.Vector3();

export function resolveCameraRigPose(
  rig: CameraRigSpec,
  viewportWidth: number,
  viewportHeight: number,
  isIndoor = true,
): ResolvedCameraPose {
  const safeZone = getSafeZoneLayout(viewportWidth, viewportHeight);
  const isLandscape = safeZone.aspectMode === '16:9';
  const baseSpec: CameraPresetConfig = CAMERA_FRAMING_PRESETS[rig.preset] ?? CAMERA_FRAMING_PRESETS.medium;

  const fov = isLandscape
    ? (rig.fovLandscape ?? baseSpec.fovLandscape)
    : (rig.fovPortrait ?? baseSpec.fovPortrait);
  const distZ = isIndoor ? baseSpec.baseZIndoor : baseSpec.baseZOutdoor;
  const xOffset = Math.sin(baseSpec.yawOffsetRad) * distZ;

  const position: Vec3 = rig.position ?? [xOffset, baseSpec.cameraHeightM, distZ];
  const lookAt: Vec3 = rig.lookAt ?? [0, baseSpec.targetHeightM, baseSpec.targetZ];

  return {
    preset: rig.preset,
    position,
    lookAt,
    fov,
    aspect: viewportWidth / Math.max(1, viewportHeight),
    aspectMode: safeZone.aspectMode,
  };
}

/**
 * Evaluates whether a standing character (heightM at worldPos) fits inside the
 * viewport frustum without clipping for a resolved camera pose.
 */
export function evaluateCharacterFraming(
  pose: ResolvedCameraPose,
  worldPos: Vec3,
  heightM: number,
  viewportWidth: number,
  viewportHeight: number,
): {
  feet: ProjectedScreenPoint;
  head: ProjectedScreenPoint;
  fullyVisible: boolean;
} {
  const camera = new THREE.PerspectiveCamera(pose.fov, pose.aspect, 0.1, 120);
  camera.position.set(...pose.position);
  camera.lookAt(...pose.lookAt);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  _tmpVec.set(worldPos[0], worldPos[1], worldPos[2]);
  const feet = projectWorldToScreen(_tmpVec, camera, viewportWidth, viewportHeight);

  _tmpVec.set(worldPos[0], worldPos[1] + heightM, worldPos[2]);
  const head = projectWorldToScreen(_tmpVec, camera, viewportWidth, viewportHeight);

  const fullyVisible =
    feet.insideFrustum &&
    head.insideFrustum &&
    head.y >= 0 &&
    feet.y <= viewportHeight &&
    head.y < feet.y;

  return { feet, head, fullyVisible };
}
