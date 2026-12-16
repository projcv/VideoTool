import type { WalkableSpec } from './SceneDefinition';

export interface Point2D {
  x: number;
  z: number;
}

interface GridCell {
  cx: number;
  cz: number;
}

/**
 * Deterministic 2D grid walkable map with A* pathfinding and obstacle carving.
 * Uses real-world meters (default 0.2m resolution, 0.3m character padding).
 */
export class WalkableMap {
  readonly spec: WalkableSpec;
  readonly cols: number;
  readonly rows: number;
  readonly cellSizeM: number;
  private readonly blocked: Uint8Array;

  constructor(spec: WalkableSpec, agentRadiusM = 0.28) {
    this.spec = spec;
    this.cellSizeM = spec.cellSizeM || 0.2;
    this.cols = Math.max(2, Math.ceil((spec.maxX - spec.minX) / this.cellSizeM));
    this.rows = Math.max(2, Math.ceil((spec.maxZ - spec.minZ) / this.cellSizeM));
    this.blocked = new Uint8Array(this.cols * this.rows);

    for (let rz = 0; rz < this.rows; rz += 1) {
      for (let cx = 0; cx < this.cols; cx += 1) {
        const pt = this.cellToWorld(cx, rz);
        const hit = spec.obstacles.some(
          (obs) =>
            pt.x >= obs.minX - agentRadiusM &&
            pt.x <= obs.maxX + agentRadiusM &&
            pt.z >= obs.minZ - agentRadiusM &&
            pt.z <= obs.maxZ + agentRadiusM,
        );
        if (hit) {
          this.blocked[rz * this.cols + cx] = 1;
        }
      }
    }
  }

  private inBounds(cx: number, cz: number): boolean {
    return cx >= 0 && cx < this.cols && cz >= 0 && cz < this.rows;
  }

  private worldToCell(x: number, z: number): GridCell {
    const cx = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.spec.minX) / this.cellSizeM)));
    const cz = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.spec.minZ) / this.cellSizeM)));
    return { cx, cz };
  }

  private cellToWorld(cx: number, cz: number): Point2D {
    return {
      x: this.spec.minX + (cx + 0.5) * this.cellSizeM,
      z: this.spec.minZ + (cz + 0.5) * this.cellSizeM,
    };
  }

  private isCellBlocked(cx: number, cz: number): boolean {
    if (!this.inBounds(cx, cz)) return true;
    return this.blocked[cz * this.cols + cx] === 1;
  }

  isWalkable(x: number, z: number): boolean {
    if (x < this.spec.minX || x > this.spec.maxX || z < this.spec.minZ || z > this.spec.maxZ) {
      return false;
    }
    const { cx, cz } = this.worldToCell(x, z);
    return !this.isCellBlocked(cx, cz);
  }

  /** Clamps a world coordinate to the nearest walkable cell center (deterministic spiral search). */
  clampToWalkable(x: number, z: number): Point2D {
    const clampedX = Math.max(this.spec.minX, Math.min(this.spec.maxX, x));
    const clampedZ = Math.max(this.spec.minZ, Math.min(this.spec.maxZ, z));
    const start = this.worldToCell(clampedX, clampedZ);
    if (!this.isCellBlocked(start.cx, start.cz)) {
      return { x: clampedX, z: clampedZ };
    }

    const maxRadius = Math.max(this.cols, this.rows);
    for (let r = 1; r <= maxRadius; r += 1) {
      let best: { pt: Point2D; distSq: number } | null = null;
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const cx = start.cx + dx;
          const cz = start.cz + dz;
          if (!this.isCellBlocked(cx, cz)) {
            const pt = this.cellToWorld(cx, cz);
            const distSq = (pt.x - clampedX) ** 2 + (pt.z - clampedZ) ** 2;
            if (!best || distSq < best.distSq) {
              best = { pt, distSq };
            }
          }
        }
      }
      if (best) return best.pt;
    }
    return { x: clampedX, z: clampedZ };
  }

  private hasLineOfSight(a: Point2D, b: Point2D): boolean {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / (this.cellSizeM * 0.5)));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (!this.isWalkable(a.x + dx * t, a.z + dz * t)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Computes a deterministic, smoothed obstacle-avoiding path in meters using 8-way A*.
   * Automatically snaps blocked endpoints to the nearest walkable cell so callers never crash.
   */
  findPath(startWorld: Point2D, goalWorld: Point2D): Point2D[] {
    const safeStart = this.clampToWalkable(startWorld.x, startWorld.z);
    const safeGoal = this.clampToWalkable(goalWorld.x, goalWorld.z);

    if (this.hasLineOfSight(safeStart, safeGoal)) {
      return [safeStart, safeGoal];
    }

    const startCell = this.worldToCell(safeStart.x, safeStart.z);
    const goalCell = this.worldToCell(safeGoal.x, safeGoal.z);
    const total = this.cols * this.rows;
    const startIdx = startCell.cz * this.cols + startCell.cx;
    const goalIdx = goalCell.cz * this.cols + goalCell.cx;

    const gScore = new Float64Array(total).fill(Number.POSITIVE_INFINITY);
    const fScore = new Float64Array(total).fill(Number.POSITIVE_INFINITY);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const openSet = new Set<number>([startIdx]);

    const heuristic = (aCx: number, aCz: number, bCx: number, bCz: number) =>
      Math.hypot(aCx - bCx, aCz - bCz);

    gScore[startIdx] = 0;
    fScore[startIdx] = heuristic(startCell.cx, startCell.cz, goalCell.cx, goalCell.cz);

    const dirs = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [-1, -1, Math.SQRT2],
    ] as const;

    while (openSet.size > 0) {
      let current = -1;
      let bestF = Number.POSITIVE_INFINITY;
      for (const idx of openSet) {
        const f = fScore[idx];
        if (f < bestF || (f === bestF && idx < current)) {
          bestF = f;
          current = idx;
        }
      }

      if (current === goalIdx) {
        const rawPoints: Point2D[] = [];
        let cursor = current;
        while (cursor !== -1) {
          const cz = Math.floor(cursor / this.cols);
          const cx = cursor % this.cols;
          rawPoints.push(this.cellToWorld(cx, cz));
          cursor = cameFrom[cursor];
        }
        rawPoints.reverse();
        rawPoints[0] = safeStart;
        rawPoints[rawPoints.length - 1] = safeGoal;
        return this.smoothPath(rawPoints);
      }

      openSet.delete(current);
      closed[current] = 1;

      const curZ = Math.floor(current / this.cols);
      const curX = current % this.cols;

      for (const [dx, dz, cost] of dirs) {
        const nx = curX + dx;
        const nz = curZ + dz;
        if (this.isCellBlocked(nx, nz)) continue;
        // Prevent corner cutting across diagonal obstacles
        if (dx !== 0 && dz !== 0) {
          if (this.isCellBlocked(curX + dx, curZ) || this.isCellBlocked(curX, curZ + dz)) {
            continue;
          }
        }
        const nIdx = nz * this.cols + nx;
        if (closed[nIdx]) continue;

        const tentativeG = gScore[current] + cost;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = current;
          gScore[nIdx] = tentativeG;
          fScore[nIdx] = tentativeG + heuristic(nx, nz, goalCell.cx, goalCell.cz);
          openSet.add(nIdx);
        }
      }
    }

    // Fallback: direct clamped endpoint if no path exists
    return [safeStart, safeGoal];
  }

  private smoothPath(points: Point2D[]): Point2D[] {
    if (points.length <= 2) return points;
    const smoothed: Point2D[] = [points[0]];
    let anchorIdx = 0;

    while (anchorIdx < points.length - 1) {
      let nextIdx = points.length - 1;
      for (let i = points.length - 1; i > anchorIdx + 1; i -= 1) {
        if (this.hasLineOfSight(points[anchorIdx], points[i])) {
          nextIdx = i;
          break;
        }
      }
      smoothed.push(points[nextIdx]);
      anchorIdx = nextIdx;
    }

    return smoothed;
  }
}

/** Minimum horizontal foot clearance radius (in meters) around solid furniture AABBs */
export const MIN_FOOT_CLEARANCE_M = 0.25;

/**
 * Checks whether (x, z) is strictly inside walkable bounds AND maintains at least
 * `clearanceM` (default 0.25m) distance from every obstacle AABB.
 */
export function isWalkableWithClearance(
  spec: WalkableSpec,
  x: number,
  z: number,
  clearanceM = MIN_FOOT_CLEARANCE_M,
): boolean {
  if (x < spec.minX || x > spec.maxX || z < spec.minZ || z > spec.maxZ) {
    return false;
  }
  for (const obs of spec.obstacles) {
    if (
      x >= obs.minX - clearanceM &&
      x <= obs.maxX + clearanceM &&
      z >= obs.minZ - clearanceM &&
      z <= obs.maxZ + clearanceM
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Deterministically snaps an XZ coordinate to the nearest walkable floor spot that
 * maintains `clearanceM` (default 0.25m) from all solid furniture AABBs.
 */
export function snapToClearWalkableXZ(
  spec: WalkableSpec,
  x: number,
  z: number,
  clearanceM = MIN_FOOT_CLEARANCE_M,
): Point2D {
  const clampedX = Math.max(spec.minX, Math.min(spec.maxX, x));
  const clampedZ = Math.max(spec.minZ, Math.min(spec.maxZ, z));
  if (isWalkableWithClearance(spec, clampedX, clampedZ, clearanceM)) {
    return { x: Number(clampedX.toFixed(3)), z: Number(clampedZ.toFixed(3)) };
  }
  const map = new WalkableMap(spec, Math.max(clearanceM, 0.25));
  const snapped = map.clampToWalkable(clampedX, clampedZ);
  return { x: Number(snapped.x.toFixed(3)), z: Number(snapped.z.toFixed(3)) };
}

