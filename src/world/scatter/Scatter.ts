import * as THREE from 'three';
import { createPrng } from '../../shared/prng';
import type { WorldDefinition } from '../WorldDefinition';
import { BIOME_PROFILES } from '../terrain/Biomes';
import type { WorldHeightmap } from '../terrain/Heightmap';

export interface ScatterBuildResult {
  group: THREE.Group;
  totalInstances: number;
  drawCalls: number;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();

/**
 * Deterministic biome-aware InstancedMesh scatter builder (trees, rocks, houses, lanterns)
 * staying strictly inside `world.budget.maxInstances` for GTX 1650 >= 30fps performance.
 */
export function buildWorldInstancedScatter(
  world: WorldDefinition,
  heightmap: WorldHeightmap,
  activeRegionIds?: readonly string[],
): ScatterBuildResult {
  const group = new THREE.Group();
  group.name = `world_scatter_${world.id}`;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const regions = activeRegionIds
    ? world.regions.filter((r) => activeRegionIds.includes(r.id))
    : world.regions;

  const perRegionBudget = Math.max(
    8,
    Math.floor(world.budget.maxInstances / Math.max(1, regions.length)),
  );

  const treeTransforms: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
  const rockTransforms: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
  const houseTransforms: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];

  const rng = createPrng(world.seed + 777);

  for (const region of regions) {
    const profile = BIOME_PROFILES[region.biome];
    const targetCount = Math.min(perRegionBudget, Math.round(perRegionBudget * profile.scatterDensity));
    const halfW = region.size[0] * 0.46;
    const halfD = region.size[1] * 0.46;

    for (let i = 0; i < targetCount; i += 1) {
      const x = region.origin[0] + (rng.next() * 2 - 1) * halfW;
      const z = region.origin[1] + (rng.next() * 2 - 1) * halfD;
      const sample = heightmap.sampleTerrain(x, z);
      if (sample.waterDepthM > 0.05 || sample.slopeDeg > 34) continue;

      // Avoid placing scatter directly on top of landmarks
      const nearLandmark = region.landmarks.some(
        (lm) => Math.hypot(lm.position[0] - x, lm.position[1] - z) < 3.5,
      );
      if (nearLandmark) continue;

      const kind = profile.propKinds[Math.floor(rng.next() * profile.propKinds.length)];
      const item = {
        x,
        y: sample.heightM,
        z,
        s: 0.8 + rng.next() * 0.45,
        ry: rng.next() * Math.PI * 2,
      };
      if (kind === 'tree') treeTransforms.push(item);
      else if (kind === 'house') houseTransforms.push(item);
      else rockTransforms.push(item);
    }
  }

  let drawCalls = 0;

  if (treeTransforms.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.2, 7);
    const canopyGeo = new THREE.ConeGeometry(1.15, 2.4, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2d7a42, roughness: 0.82 });
    geometries.push(trunkGeo, canopyGeo);
    materials.push(trunkMat, canopyMat);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeTransforms.length);
    trunks.name = 'scatter_tree_trunks';
    canopies.name = 'scatter_tree_canopies';

    treeTransforms.forEach((tr, idx) => {
      _dummy.position.set(tr.x, tr.y + 1.1 * tr.s, tr.z);
      _dummy.rotation.set(0, tr.ry, 0);
      _dummy.scale.setScalar(tr.s);
      _dummy.updateMatrix();
      trunks.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(tr.x, tr.y + 2.85 * tr.s, tr.z);
      _dummy.updateMatrix();
      canopies.setMatrixAt(idx, _dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    group.add(trunks, canopies);
    drawCalls += 2;
  }

  if (rockTransforms.length > 0) {
    const rockGeo = new THREE.DodecahedronGeometry(0.65, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
    geometries.push(rockGeo);
    materials.push(rockMat);

    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
    rocks.name = 'scatter_rocks';
    rockTransforms.forEach((tr, idx) => {
      _dummy.position.set(tr.x, tr.y + 0.35 * tr.s, tr.z);
      _dummy.rotation.set(0, tr.ry, 0);
      _dummy.scale.set(tr.s * 1.2, tr.s * 0.8, tr.s);
      _dummy.updateMatrix();
      rocks.setMatrixAt(idx, _dummy.matrix);
    });
    rocks.instanceMatrix.needsUpdate = true;
    group.add(rocks);
    drawCalls += 1;
  }

  if (houseTransforms.length > 0) {
    const houseGeo = new THREE.BoxGeometry(4.2, 3.2, 3.6);
    const houseMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.85 });
    geometries.push(houseGeo);
    materials.push(houseMat);

    const houses = new THREE.InstancedMesh(houseGeo, houseMat, houseTransforms.length);
    houses.name = 'scatter_houses';
    houseTransforms.forEach((tr, idx) => {
      _dummy.position.set(tr.x, tr.y + 1.6 * tr.s, tr.z);
      _dummy.rotation.set(0, tr.ry, 0);
      _dummy.scale.setScalar(tr.s);
      _dummy.updateMatrix();
      houses.setMatrixAt(idx, _dummy.matrix);
    });
    houses.instanceMatrix.needsUpdate = true;
    group.add(houses);
    drawCalls += 1;
  }

  const totalInstances = treeTransforms.length + rockTransforms.length + houseTransforms.length;

  return {
    group,
    totalInstances,
    drawCalls,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
