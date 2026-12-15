import * as THREE from 'three';
import {
  applySeededImperfection,
  getPracticalGlowHaloTexture,
  upgradeSceneLook,
} from '../../render/look';
import type { BuiltThreeScene, SceneAnimable } from '../../scene/threeScenes';
import { createPrng, hashStringToSeed } from '../../shared/prng';
import type { TimeOfDay } from '../../shared/schemas';
import { createSceneMaterialTracker } from '../kits/materials/MaterialLibrary';
import { getPropDefinition } from '../kits/props/PropKit';
import { buildParametricRoomShell } from '../kits/shell/RoomShellGenerator';
import { buildThreePointLightRig, resolveLightingPreset } from './LightingPresets';
import type { SceneDefinition } from './SceneDefinition';

export interface BuildSceneDefinitionOptions {
  timeOfDay?: TimeOfDay;
  seed?: number;
  enableShadows?: boolean;
}

/**
 * Deterministically builds a full 3D Three.js scene directly from any SceneDefinition
 * using parametric RoomShellGenerator (indoor) or layered natural terrain + foliage + horizon (outdoor),
 * PropKit with seeded micro-imperfections, 3/4 camera framing, practical lighting, and LookProfile grading.
 */
export function buildSceneFromDefinition(
  def: SceneDefinition,
  options: BuildSceneDefinitionOptions = {},
): BuiltThreeScene {
  const timeOfDay: TimeOfDay = options.timeOfDay ?? 'day';
  const seed = options.seed ?? 1024;
  const enableShadows = options.enableShadows ?? false;
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';
  const rng = createPrng(hashStringToSeed(`scene_def:${def.id}:${seed}`));

  const tracker = createSceneMaterialTracker(seed);
  const bgGroup = new THREE.Group();
  bgGroup.name = `scene3d_${def.id}`;
  const fgGroup = new THREE.Group();
  fgGroup.name = `scene3d_fg_${def.id}`;
  const animables: SceneAnimable[] = [];

  const lighting = resolveLightingPreset(timeOfDay, def.isIndoor, def.lighting);
  bgGroup.add(buildThreePointLightRig(lighting, enableShadows));

  const isUrban = def.genres.includes('urban_street') || def.tags.some((t) => t.includes('phố') || t.includes('xe buýt'));
  const isHistorical = def.genres.includes('historical');
  const isSciFi = def.genres.includes('scifi_fantasy');

  if (def.isIndoor) {
    const wallKind = isHistorical ? 'stone' : isSciFi ? 'metal' : 'plaster_warm';
    const floorKind =
      def.id === 'home-kitchen' || def.genres.includes('medical_public')
        ? 'tile'
        : isHistorical
          ? 'stone'
          : 'wood';

    const shell = buildParametricRoomShell(
      {
        widthM: def.bounds.w,
        depthM: def.bounds.d,
        heightM: def.bounds.h,
        wallMaterial: wallKind,
        floorMaterial: floorKind,
        windowCount: isSciFi ? 0 : 1,
        hasDoor: true,
        isNight,
        skyColorHex: lighting.backgroundHex,
        hasPracticalFixture: true,
      },
      tracker,
    );
    bgGroup.add(shell);

    // Add a tasteful patterned accent rug (sized cleanly < 20% of frame) for residential/library/restaurant rooms
    if (
      def.genres.includes('residential') ||
      def.genres.includes('food_leisure') ||
      def.id === 'school-library'
    ) {
      const rugMat = tracker.makeMaterial('rug_ornate', isHistorical ? 0x6f2d2d : 0x4c5f73);
      const rug = tracker.makeBeveledBox(
        Math.min(2.6, def.bounds.w * 0.38),
        0.018,
        Math.min(1.85, def.bounds.d * 0.34),
        rugMat,
        0.008,
        false,
        true,
      );
      rug.name = 'indoor_patterned_rug';
      rug.position.set(0, 0.009, -0.45);
      rug.rotation.y = ((rng.next() - 0.5) * 2 * Math.PI) / 180;
      bgGroup.add(rug);
    }
  } else {
    // Outdoor undulating terrain mesh (never a sterile flat void!)
    const isWaterEdge = def.tags.some((t) => t.includes('sông') || t.includes('biển'));
    const groundKind = isUrban ? 'concrete' : isWaterEdge ? 'sand' : 'grass';
    const groundMat = tracker.makeMaterial(groundKind);
    const terrainGeo = tracker.trackGeo(
      new THREE.PlaneGeometry(def.bounds.w * 3.4, def.bounds.d * 3.4, 24, 24),
    );
    terrainGeo.rotateX(-Math.PI * 0.5);
    const posAttr = terrainGeo.getAttribute('position');
    for (let i = 0; i < posAttr.count; i += 1) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      // Keep center character & walkway zone flat (y = 0) while undulating outer perimeter naturally
      const edgeDist = Math.max(0, Math.hypot(x * 0.7, z * 0.7) - 3.6);
      const undulation =
        !isUrban && edgeDist > 0
          ? (Math.sin(x * 0.45 + seed * 0.1) * Math.cos(z * 0.38) * 0.42 + 0.18) *
            Math.min(1, edgeDist / 5.5)
          : 0;
      posAttr.setY(i, undulation);
    }
    terrainGeo.computeVertexNormals();
    const ground = new THREE.Mesh(terrainGeo, groundMat);
    ground.name = 'outdoor_terrain_ground';
    ground.receiveShadow = true;
    bgGroup.add(ground);

    if (isWaterEdge) {
      const waterMat = tracker.makeMaterial('water');
      const water = tracker.makeBox(def.bounds.w * 3.2, 0.1, def.bounds.d * 1.15, waterMat, false, true);
      water.name = 'outdoor_water';
      water.position.set(0, -0.02, -def.bounds.d * 0.65);
      bgGroup.add(water);
      animables.push({
        update: (timeSec) => {
          water.position.y = -0.02 + Math.sin(timeSec * 1.6) * 0.025;
        },
      });
    }

    // Layered distant natural hills / urban silhouette backdrop so horizon fades organically into fog
    const ridgeMatFar = tracker.makeMaterial(
      isUrban ? 'concrete' : 'stone',
      isNight ? 0x1b273c : isSunset ? 0x695055 : 0x5c758a,
    );
    const ridgeMatMid = tracker.makeMaterial(
      isUrban ? 'concrete' : 'foliage',
      isNight ? 0x1f2f3f : isSunset ? 0x735344 : 0x4b6e52,
    );
    for (let r = 0; r < 6; r += 1) {
      const rx = -14 + r * 5.6 + (rng.next() - 0.5) * 1.4;
      const rz = -def.bounds.d * 0.95 - (r % 2) * 3.8;
      if (isUrban) {
        const bh = 5.5 + rng.next() * 7.5;
        const bw = 2.6 + rng.next() * 1.8;
        const bldg = tracker.makeBeveledBox(bw, bh, 2.8, r % 2 === 0 ? ridgeMatFar : ridgeMatMid, 0.04, false, true);
        bldg.position.set(rx, bh * 0.5, rz);
        bgGroup.add(bldg);
        if (isNight || isSunset) {
          const litWinMat = tracker.makeMaterial('emissive_warm');
          for (let wy = 1.4; wy < bh - 1.0; wy += 1.35) {
            if (rng.next() > 0.45) {
              const win = tracker.makeBox(0.45, 0.55, 0.06, litWinMat, false, false);
              win.position.set(rx + (rng.next() - 0.5) * (bw * 0.45), wy, rz + 1.42);
              bgGroup.add(win);
            }
          }
        }
      } else {
        const hillR = 3.6 + rng.next() * 2.8;
        const hill = tracker.makeSphere(hillR, 14, 10, r % 2 === 0 ? ridgeMatFar : ridgeMatMid, false, true);
        hill.scale.set(1.45, 0.52 + rng.next() * 0.25, 0.9);
        hill.position.set(rx, -0.35, rz);
        bgGroup.add(hill);
      }
    }

    // Perimeter rock & foliage accents (instanced-friendly low draw-call scatter)
    const rockMat = tracker.makeMaterial('stone');
    const swayingFoliage: THREE.Object3D[] = [];
    const foliageMat = tracker.makeMaterial('foliage');
    for (let k = 0; k < 5; k += 1) {
      const side = k % 2 === 0 ? -1 : 1;
      const fx = side * (3.2 + rng.next() * 3.0);
      const fz = -2.2 - rng.next() * 4.5;
      const bush = tracker.makeSphere(0.42 + rng.next() * 0.26, 9, 7, foliageMat, true, true);
      bush.scale.set(1.2, 0.72, 1.1);
      bush.position.set(fx, 0.26, fz);
      bgGroup.add(bush);
      swayingFoliage.push(bush);

      if (k < 3) {
        const rock = tracker.makeSphere(0.24 + rng.next() * 0.16, 7, 6, rockMat, true, true);
        rock.scale.set(1.3, 0.65, 1.0);
        rock.position.set(fx + side * 0.5, 0.11, fz + 0.45);
        bgGroup.add(rock);
      }
    }
    if (swayingFoliage.length > 0) {
      animables.push({
        update: (timeSec) => {
          for (let i = 0; i < swayingFoliage.length; i += 1) {
            swayingFoliage[i]!.rotation.z = Math.sin(timeSec * 1.4 + i * 1.2) * 0.035;
          }
        },
      });
    }

    // Outdoor warm lantern / practical night lamp post along path
    if (isNight || isSunset) {
      const lanternLight = new THREE.PointLight(0xffb46b, isNight ? 5.2 : 2.2, 10.5, 2);
      lanternLight.name = 'outdoor_practical_lantern';
      lanternLight.position.set(2.3, 3.15, -2.8);
      bgGroup.add(lanternLight);

      const haloMat = tracker.trackMat(
        new THREE.SpriteMaterial({
          map: getPracticalGlowHaloTexture('#ffb46b'),
          transparent: true,
          opacity: isNight ? 0.56 : 0.28,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      const halo = new THREE.Sprite(haloMat);
      halo.position.copy(lanternLight.position);
      halo.scale.set(1.65, 1.65, 1);
      bgGroup.add(halo);
    }
  }

  // Instantiate declared props from PropKit with bottom-center pivots at y = 0 + seeded imperfection
  for (const placement of def.props) {
    const propDef = getPropDefinition(placement.propId);
    if (!propDef) continue;
    const propObj = propDef.build(tracker, seed + placement.variantSeed);
    propObj.name = placement.id;
    propObj.position.set(placement.pos[0], placement.pos[1], placement.pos[2]);
    propObj.rotation.y = placement.rotY;
    propObj.scale.setScalar(placement.scale);
    // Subtle seeded imperfection so no two props look robotically aligned
    applySeededImperfection(propObj, rng, 2.2, 0.018);
    bgGroup.add(propObj);
  }

  // Foreground framing element off to far margin (leaves 20-60% character zone & 62-80% subtitle zone clear)
  const fgSide = hashStringToSeed(`fg:${def.id}`) % 2 === 0 ? -1 : 1;
  const fgTrimMat = tracker.makeMaterial(def.isIndoor ? 'wood_dark' : 'foliage');
  const fgFrame = tracker.makeBeveledBox(0.32, 2.8, 0.24, fgTrimMat, 0.02, false, false);
  fgFrame.name = 'fg_depth_frame';
  fgFrame.position.set(fgSide * 2.75, 1.4, 2.15);
  fgGroup.add(fgFrame);

  const yawSign = hashStringToSeed(`yaw:${def.id}`) % 2 === 0 ? 1 : -1;
  const built: BuiltThreeScene = {
    bgGroup,
    fgGroup,
    animables,
    backgroundHex: lighting.backgroundHex,
    fogHex: lighting.fogHex,
    fogNear: lighting.fogNear,
    fogFar: lighting.fogFar,
    isIndoor: def.isIndoor,
    defaultYawOffsetRad: (def.isIndoor ? 0.2 : 0.16) * yawSign,
    dispose: () => {
      tracker.dispose();
    },
  };

  return upgradeSceneLook(built, {
    sceneId: def.id,
    timeOfDay,
    seed,
    enableShadows,
    genres: def.genres,
  });
}
