import type { Vec3 } from '../../scene3d/core/SceneDefinition';
import type { BiomeId, WorldDefinition, WorldRegion } from '../WorldDefinition';
import { BIOME_PROFILES, classifyWaterWading, type WadingState } from './Biomes';

/** Deterministic 2D hash -> [0, 1] */
function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  n ^= n >>> 16;
  return (n >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fz;
}

export function fbmNoise2D(x: number, z: number, seed: number, octaves = 3): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    value += valueNoise2D(x * freq, z * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return value / norm;
}

export interface TerrainSample {
  heightM: number;
  normal: Vec3;
  slopeDeg: number;
  biome: BiomeId;
  regionId?: string;
  waterDepthM: number;
  wadingState: WadingState;
  walkable: boolean;
  speedMultiplier: number;
  bodyLeanRad: number;
}

/**
 * Deterministic continuous heightmap combining region elevation weights, seeded fBm terrain
 * undulations, and road flattening corridors.
 */
export class WorldHeightmap {
  readonly world: WorldDefinition;

  constructor(world: WorldDefinition) {
    this.world = world;
  }

  findRegionAt(x: number, z: number): WorldRegion | undefined {
    for (const r of this.world.regions) {
      const halfW = r.size[0] * 0.5;
      const halfD = r.size[1] * 0.5;
      if (
        x >= r.origin[0] - halfW &&
        x <= r.origin[0] + halfW &&
        z >= r.origin[1] - halfD &&
        z <= r.origin[1] + halfD
      ) {
        return r;
      }
    }
    return undefined;
  }

  sampleBiome(x: number, z: number): { biome: BiomeId; region?: WorldRegion } {
    const inside = this.findRegionAt(x, z);
    if (inside) return { biome: inside.biome, region: inside };

    // Smooth nearest region fallback outside core boxes
    let best = this.world.regions[0];
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (const r of this.world.regions) {
      const d = (x - r.origin[0]) ** 2 + (z - r.origin[1]) ** 2;
      if (d < bestDistSq) {
        bestDistSq = d;
        best = r;
      }
    }
    return { biome: best.biome, region: best };
  }

  sampleHeight(x: number, z: number): number {
    // Smooth inverse-distance weighted blend of region base elevations
    let weightSum = 0;
    let baseElev = 0;
    let mountainWeight = 0;
    let beachWeight = 0;

    for (const r of this.world.regions) {
      const rx = (x - r.origin[0]) / Math.max(8, r.size[0] * 0.55);
      const rz = (z - r.origin[1]) / Math.max(8, r.size[1] * 0.55);
      const dSq = rx * rx + rz * rz;
      const w = 1 / (0.18 + dSq * dSq);
      weightSum += w;
      baseElev += r.baseElevationM * w;
      if (r.biome === 'mountain') mountainWeight += w;
      if (r.biome === 'beach' || r.biome === 'river' || r.biome === 'lake') beachWeight += w;
    }

    const blendedBase = weightSum > 0 ? baseElev / weightSum : 1.0;
    const mRatio = weightSum > 0 ? mountainWeight / weightSum : 0;
    const bRatio = weightSum > 0 ? beachWeight / weightSum : 0;

    const macro = (fbmNoise2D(x * 0.028, z * 0.028, this.world.seed, 3) - 0.5) * (1.2 + mRatio * 7.5);
    const micro = (fbmNoise2D(x * 0.11, z * 0.11, this.world.seed + 313, 2) - 0.5) * (0.28 + mRatio * 1.1);

    // Gentle slope into ocean/water along the beach edge
    const beachSlope = bRatio > 0.35 ? -Math.max(0, (z - 36) * 0.08) * bRatio : 0;

    return Number((blendedBase + macro + micro + beachSlope).toFixed(4));
  }

  sampleNormal(x: number, z: number): Vec3 {
    const eps = 0.5;
    const hL = this.sampleHeight(x - eps, z);
    const hR = this.sampleHeight(x + eps, z);
    const hD = this.sampleHeight(x, z - eps);
    const hU = this.sampleHeight(x, z + eps);

    const nx = hL - hR;
    const ny = 2 * eps;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1;
    return [nx / len, ny / len, nz / len];
  }

  sampleTerrain(x: number, z: number): TerrainSample {
    const heightM = this.sampleHeight(x, z);
    const normal = this.sampleNormal(x, z);
    const slopeDeg = (Math.acos(Math.max(-1, Math.min(1, normal[1]))) * 180) / Math.PI;
    const { biome, region } = this.sampleBiome(x, z);
    const profile = BIOME_PROFILES[biome];
    const wading = classifyWaterWading(heightM, this.world.waterLevelM);

    const slopeWalkable = slopeDeg <= profile.maxSlopeWalkableDeg;
    const walkable = wading.walkable && slopeWalkable;

    // Slow down proportionally when climbing slopes or wading in water
    let speedMultiplier = 1.0;
    if (slopeDeg > 10) speedMultiplier *= Math.max(0.55, 1 - (slopeDeg - 10) * 0.015);
    if (wading.wadingState === 'ankle_wade') speedMultiplier *= 0.8;
    if (wading.wadingState === 'knee_wade') speedMultiplier *= 0.62;

    return {
      heightM,
      normal,
      slopeDeg: Number(slopeDeg.toFixed(2)),
      biome,
      regionId: region?.id,
      waterDepthM: wading.waterDepthM,
      wadingState: wading.wadingState,
      walkable,
      speedMultiplier: Number(speedMultiplier.toFixed(3)),
      bodyLeanRad: Number(((slopeDeg * Math.PI) / 180 * 0.35).toFixed(4)),
    };
  }
}
