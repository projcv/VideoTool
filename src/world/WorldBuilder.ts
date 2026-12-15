import * as THREE from 'three';
import { buildThreePointLightRig, resolveLightingPreset } from '../scene3d/core/LightingPresets';
import { inspectSceneGeometryStats, type SceneGeometryStats } from '../scene3d/core/Quality';
import type { Vec3 } from '../scene3d/core/SceneDefinition';
import type { WorldCameraRig, WorldDefinition } from './WorldDefinition';
import { worldHourToTimeOfDay } from './links/Transitions';
import { buildWorldInstancedScatter } from './scatter/Scatter';
import { BIOME_PROFILES } from './terrain/Biomes';
import { WorldHeightmap } from './terrain/Heightmap';

export interface BuiltWorldScene {
  root: THREE.Group;
  heightmap: WorldHeightmap;
  stats: SceneGeometryStats;
  totalInstances: number;
  preloadedRegionIds: string[];
  evaluateCameraPose: (
    rig: WorldCameraRig,
    focusWorldXZ: [number, number],
    timeSec: number,
  ) => { position: Vec3; lookAt: Vec3 };
  dispose: () => void;
}

/**
 * Deterministic preload-barrier WorldBuilder: builds all requested regions up front
 * (terrain mesh with biome vertex splat colors, toon water plane, road splines,
 * InstancedMesh scatter, and unified lighting rig) so video exports are 100% deterministic.
 */
export function buildWorldThreeScene(
  world: WorldDefinition,
  options?: {
    activeRegionIds?: readonly string[];
    hour24?: number;
    terrainResolution?: number;
  },
): BuiltWorldScene {
  const heightmap = new WorldHeightmap(world);
  const hour24 = options?.hour24 ?? world.timeOfDay.start;
  const timeOfDay = worldHourToTimeOfDay(hour24);
  const activeRegionIds = options?.activeRegionIds
    ? [...options.activeRegionIds]
    : world.regions.map((r) => r.id);

  const root = new THREE.Group();
  root.name = `world_${world.id}`;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Unified light rig matching world time-of-day
  const lightPreset = resolveLightingPreset(timeOfDay, false);
  root.add(buildThreePointLightRig(lightPreset, false));

  // Compute bounding box of active regions
  const selectedRegions = world.regions.filter((r) => activeRegionIds.includes(r.id));
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const r of selectedRegions) {
    minX = Math.min(minX, r.origin[0] - r.size[0] * 0.55);
    maxX = Math.max(maxX, r.origin[0] + r.size[0] * 0.55);
    minZ = Math.min(minZ, r.origin[1] - r.size[1] * 0.55);
    maxZ = Math.max(maxZ, r.origin[1] + r.size[1] * 0.55);
  }
  const spanX = Math.max(40, maxX - minX);
  const spanZ = Math.max(40, maxZ - minZ);
  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;

  // Vertex-colored terrain mesh (splat by biome + slope)
  const segs = Math.max(24, Math.min(80, options?.terrainResolution ?? 48));
  const terrainGeo = new THREE.PlaneGeometry(spanX, spanZ, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i += 1) {
    const wx = posAttr.getX(i) + centerX;
    const wz = posAttr.getZ(i) + centerZ;
    const sample = heightmap.sampleTerrain(wx, wz);
    posAttr.setY(i, sample.heightM);

    const profile = BIOME_PROFILES[sample.biome];
    const hex = sample.slopeDeg > 24 ? profile.slopeRockHex : profile.groundColorHex;
    tmpColor.setHex(hex);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  geometries.push(terrainGeo);

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });
  materials.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = 'world_terrain';
  terrainMesh.position.set(centerX, 0, centerZ);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Stylized toon water plane
  const waterGeo = new THREE.PlaneGeometry(spanX * 1.15, spanZ * 1.15);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: timeOfDay === 'night' ? 0x0c3559 : 0x0ea5e9,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  geometries.push(waterGeo);
  materials.push(waterMat);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'world_water';
  waterMesh.position.set(centerX, world.waterLevelM, centerZ);
  root.add(waterMesh);

  // Road / trail ribbon segments connecting regions
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x9c8b76, roughness: 0.92 });
  materials.push(roadMat);
  const regionMap = new Map(world.regions.map((r) => [r.id, r]));
  for (const edge of world.edges) {
    const a = regionMap.get(edge.from);
    const b = regionMap.get(edge.to);
    if (!a || !b) continue;
    const pts: Array<[number, number]> = [a.origin, ...(edge.route ?? []), b.origin];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.2) continue;
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      const my = heightmap.sampleHeight(mx, mz) + 0.06;
      const roadGeo = new THREE.BoxGeometry(edge.kind === 'road' ? 3.2 : 1.6, 0.08, len);
      geometries.push(roadGeo);
      const seg = new THREE.Mesh(roadGeo, roadMat);
      seg.position.set(mx, my, mz);
      seg.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      root.add(seg);
    }
  }

  // Deterministic InstancedMesh scatter
  const scatter = buildWorldInstancedScatter(world, heightmap, activeRegionIds);
  root.add(scatter.group);

  const stats = inspectSceneGeometryStats(root);

  /**
   * Evaluates world camera rig poses while clamping camera Y strictly above terrain + 1.4m
   * so cameras never clip through hills or mountains.
   */
  const evaluateCameraPose = (
    rig: WorldCameraRig,
    focusWorldXZ: [number, number],
    timeSec: number,
  ): { position: Vec3; lookAt: Vec3 } => {
    const fx = focusWorldXZ[0];
    const fz = focusWorldXZ[1];
    const fy = heightmap.sampleHeight(fx, fz);

    let cx = fx;
    let cy = fy + 2.2;
    let cz = fz + 8.0;

    switch (rig) {
      case 'establishing':
        cx = fx + Math.sin(timeSec * 0.18) * 18;
        cz = fz + 22;
        cy = fy + 14;
        break;
      case 'drone_orbit': {
        const ang = timeSec * 0.35;
        cx = fx + Math.cos(ang) * 16;
        cz = fz + Math.sin(ang) * 16;
        cy = fy + 10.5;
        break;
      }
      case 'parallax_pan':
        cx = fx - 6 + timeSec * 1.4;
        cz = fz + 10;
        cy = fy + 3.4;
        break;
      case 'route_dolly':
        cx = fx + Math.sin(timeSec * 0.25) * 3.5;
        cz = fz + 7.5;
        cy = fy + 3.2;
        break;
      case 'follow':
      default:
        cx = fx;
        cz = fz + 5.8;
        cy = fy + 2.1;
        break;
    }

    // Terrain collision safety: camera stays at least 1.4m above local terrain height
    const camGround = heightmap.sampleHeight(cx, cz);
    const safeCy = Math.max(cy, camGround + 1.4, world.waterLevelM + 1.2);

    return {
      position: [Number(cx.toFixed(3)), Number(safeCy.toFixed(3)), Number(cz.toFixed(3))],
      lookAt: [Number(fx.toFixed(3)), Number((fy + 1.3).toFixed(3)), Number(fz.toFixed(3))],
    };
  };

  return {
    root,
    heightmap,
    stats,
    totalInstances: scatter.totalInstances,
    preloadedRegionIds: activeRegionIds,
    evaluateCameraPose,
    dispose: () => {
      scatter.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
