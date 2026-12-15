import type { Vec3 } from '../scene3d/core/SceneDefinition';

export interface GazeAngles {
  yawRad: number;
  pitchRad: number;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Computes natural neck/head gaze angles toward a 3D target point with anatomical clamping
 * (max ±58° horizontal yaw, ±32° vertical pitch) and deterministic smooth ease-in.
 */
export function solveGazeAngles(
  eyeOrigin: Vec3,
  bodyFacingRad: number,
  targetPos: Vec3,
  blend01 = 1,
): GazeAngles {
  const dx = targetPos[0] - eyeOrigin[0];
  const dy = targetPos[1] - eyeOrigin[1];
  const dz = targetPos[2] - eyeOrigin[2];

  const worldYaw = Math.atan2(dx, dz);
  const relYaw = normalizeAngle(worldYaw - bodyFacingRad);
  const horizDist = Math.max(0.05, Math.hypot(dx, dz));
  const relPitch = Math.atan2(dy, horizDist);

  const maxYaw = (58 * Math.PI) / 180;
  const maxPitch = (32 * Math.PI) / 180;
  const t = Math.max(0, Math.min(1, blend01));
  const smooth = t * t * (3 - 2 * t);

  return {
    yawRad: Math.max(-maxYaw, Math.min(maxYaw, relYaw)) * smooth,
    pitchRad: Math.max(-maxPitch, Math.min(maxPitch, relPitch)) * smooth,
  };
}
