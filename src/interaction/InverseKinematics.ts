import type { Vec3, WalkableObstacle } from '../scene3d/core/SceneDefinition';

export interface TwoBoneIKResult {
  shoulderPitchRad: number;
  shoulderYawRad: number;
  elbowBendRad: number;
  reachable: boolean;
}

/**
 * Analytic 2-bone Inverse Kinematics solver (e.g. shoulder -> elbow -> wrist, or hip -> knee -> ankle).
 * Purely deterministic and allocation-free.
 */
export function solveTwoBoneIK(
  origin: Vec3,
  target: Vec3,
  upperLenM: number,
  lowerLenM: number,
): TwoBoneIKResult {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  const dz = target[2] - origin[2];

  const rawDist = Math.hypot(dx, dy, dz);
  const minReach = Math.abs(upperLenM - lowerLenM) + 0.01;
  const maxReach = Math.max(minReach, upperLenM + lowerLenM - 0.005);
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));

  // Law of cosines for elbow interior angle
  const cosElbow = Math.max(
    -1,
    Math.min(1, (upperLenM * upperLenM + lowerLenM * lowerLenM - dist * dist) / (2 * upperLenM * lowerLenM)),
  );
  const elbowInterior = Math.acos(cosElbow);
  const elbowBendRad = Math.PI - elbowInterior;

  // Law of cosines for shoulder offset angle
  const cosAlpha = Math.max(
    -1,
    Math.min(1, (upperLenM * upperLenM + dist * dist - lowerLenM * lowerLenM) / (2 * upperLenM * dist)),
  );
  const alpha = Math.acos(cosAlpha);

  const horizDist = Math.hypot(dx, dz);
  const basePitch = Math.atan2(dy, Math.max(1e-5, horizDist));
  const shoulderPitchRad = -(basePitch + alpha);
  const shoulderYawRad = Math.atan2(dx, dz);

  return {
    shoulderPitchRad,
    shoulderYawRad,
    elbowBendRad,
    reachable: rawDist <= maxReach + 0.02,
  };
}

/**
 * Resolves a character's vertical capsule (radiusM) against 2D AABB prop obstacles so
 * actors never clip through tables, sofas, or walls.
 */
export function resolveCapsuleAabbCollision(
  x: number,
  z: number,
  radiusM: number,
  obstacles: readonly WalkableObstacle[],
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number },
): { x: number; z: number; collided: boolean } {
  let rx = x;
  let rz = z;
  let collided = false;

  for (const obs of obstacles) {
    const closestX = Math.max(obs.minX, Math.min(obs.maxX, rx));
    const closestZ = Math.max(obs.minZ, Math.min(obs.maxZ, rz));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radiusM * radiusM) {
      collided = true;
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radiusM - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        // Inside AABB: push out along nearest face
        const dLeft = Math.abs(rx - obs.minX);
        const dRight = Math.abs(obs.maxX - rx);
        const dBack = Math.abs(rz - obs.minZ);
        const dFront = Math.abs(obs.maxZ - rz);
        const minEdge = Math.min(dLeft, dRight, dBack, dFront);
        if (minEdge === dLeft) rx = obs.minX - radiusM;
        else if (minEdge === dRight) rx = obs.maxX + radiusM;
        else if (minEdge === dBack) rz = obs.minZ - radiusM;
        else rz = obs.maxZ + radiusM;
      }
    }
  }

  if (bounds) {
    const clampedX = Math.max(bounds.minX, Math.min(bounds.maxX, rx));
    const clampedZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, rz));
    if (clampedX !== rx || clampedZ !== rz) {
      collided = true;
      rx = clampedX;
      rz = clampedZ;
    }
  }

  return { x: rx, z: rz, collided };
}

/**
 * Deterministic parabolic trajectory for `throw` actions.
 */
export function evaluateThrowTrajectory(
  start: Vec3,
  end: Vec3,
  progress01: number,
  arcHeightM = 0.85,
): Vec3 {
  const t = Math.max(0, Math.min(1, progress01));
  const x = start[0] + (end[0] - start[0]) * t;
  const z = start[2] + (end[2] - start[2]) * t;
  const linearY = start[1] + (end[1] - start[1]) * t;
  const arc = 4 * arcHeightM * t * (1 - t);
  return [x, linearY + arc, z];
}
