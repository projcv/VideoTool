import * as THREE from 'three';
import type { BuiltThreeScene } from '../../scene/threeScenes';
import { createPrng, hashStringToSeed } from '../../shared/prng';
import type { TimeOfDay } from '../../shared/schemas';
import type { SceneGenre } from '../../scene3d/core/SceneDefinition';
import {
  applyBottomTopAO,
  applySeededImperfection,
  createContactShadowMesh,
  getPracticalGlowHaloTexture,
} from './LookGeometry';
import {
  harmonizeThreeColor,
  resolveLookProfile,
  type LookProfile,
} from './LookProfile';
import {
  getProceduralPbrMaps,
  type ProceduralSurfaceFamily,
} from './ProceduralPbrTextures';

export interface UpgradeSceneLookOptions {
  sceneId: string;
  timeOfDay: TimeOfDay;
  seed: number;
  enableShadows: boolean;
  genres?: readonly SceneGenre[];
  customStyle?: string;
}

const _hsl = { h: 0, s: 0, l: 0 };

function inferSurfaceFamily(
  mesh: THREE.Mesh,
  mat: THREE.MeshStandardMaterial,
  isIndoor: boolean,
  sceneId: string,
): ProceduralSurfaceFamily {
  const n = (mesh.name || '').toLowerCase();
  if (n.includes('rug') || n.includes('carpet')) return 'rug_ornate';
  if (n.includes('wood') || n.includes('floor') && isIndoor) return 'wood';
  if (n.includes('wall') || n.includes('ceiling')) return isIndoor ? 'plaster_warm' : 'concrete';
  if (n.includes('road') || n.includes('street') || n.includes('asphalt')) return 'asphalt';
  if (n.includes('water') || n.includes('ocean') || n.includes('river')) return 'water';
  if (n.includes('sand') || n.includes('beach')) return 'sand';
  if (n.includes('grass') || n.includes('meadow') || n.includes('ground') && !isIndoor) return 'grass';
  if (n.includes('brick')) return 'brick';
  if (n.includes('tile')) return 'tile';
  if (n.includes('stone') || n.includes('rock')) return 'stone';
  if (n.includes('fabric') || n.includes('blanket') || n.includes('sofa')) return 'fabric';
  if (
    n.includes('bus') ||
    n.includes('car') ||
    n.includes('vehicle') ||
    n.includes('window') ||
    n.includes('windshield') ||
    n.includes('glass') ||
    n.includes('metal') ||
    mat.metalness > 0.45
  ) {
    return 'metal';
  }

  mat.color.getHSL(_hsl);
  // Heuristic from hue/roughness when mesh has no explicit name
  if (!isIndoor && _hsl.h > 0.19 && _hsl.h < 0.44 && mat.roughness >= 0.7) {
    return 'grass';
  }
  if (!isIndoor && (sceneId.includes('beach') || sceneId.includes('river')) && _hsl.h > 0.08 && _hsl.h < 0.17) {
    return 'sand';
  }
  if (isIndoor && _hsl.h >= 0.03 && _hsl.h <= 0.13 && _hsl.l < 0.48) {
    return 'wood_dark';
  }
  if (isIndoor && mat.roughness >= 0.88 && _hsl.s > 0.25 && (_hsl.h < 0.05 || _hsl.h > 0.92)) {
    return 'rug_ornate';
  }
  if (mat.roughness <= 0.42) return 'tile';
  return isIndoor ? 'plaster_warm' : 'concrete';
}

/**
 * Applies the unified stylized-realism LookProfile across any BuiltThreeScene (all 40 scenes):
 * - Desaturates harsh toy colors to a harmonious 60/30/10 palette
 * - Attaches procedural albedo + roughness + bump PBR maps to untextured large surfaces
 * - Enforces 2048px soft shadows, low night ambient, and real decay=2 practical lights + halos
 * - Injects grounded contact shadows and indoor floor-wall AO strips
 * - Applies subtle seeded imperfection and ensures non-frontal 3/4 camera framing
 */
export function upgradeSceneLook(
  built: BuiltThreeScene,
  opts: UpgradeSceneLookOptions,
): BuiltThreeScene & { lookProfile: LookProfile } {
  const profile = resolveLookProfile({
    sceneId: opts.sceneId,
    timeOfDay: opts.timeOfDay,
    isIndoor: built.isIndoor,
    genres: opts.genres,
    customStyle: opts.customStyle,
  });

  const rng = createPrng(hashStringToSeed(`look_upgrade:${opts.sceneId}:${opts.seed}`));
  const extraDisposables: Array<{ dispose: () => void }> = [];
  const isNight = opts.timeOfDay === 'night';
  const isSciFi = profile.envPreset === 'neon';

  // 1. Inspect & upgrade lighting rig
  let hasShadowKey = false;
  let practicalLightCount = 0;
  let hasExistingAo = false;
  let hasRotatedProp = false;

  built.bgGroup.traverse((obj) => {
    if (obj instanceof THREE.HemisphereLight) {
      if (isNight) {
        obj.intensity = Math.min(obj.intensity, Math.max(0.24, profile.lighting.hemiIntensity * 1.2));
      }
    } else if (obj instanceof THREE.DirectionalLight) {
      if (obj.castShadow) {
        hasShadowKey = true;
        obj.shadow.mapSize.set(profile.lighting.shadowMapSize, profile.lighting.shadowMapSize);
        obj.shadow.bias = profile.lighting.shadowBias;
        obj.shadow.normalBias = profile.lighting.shadowNormalBias;
        obj.shadow.radius = 3;
      }
    } else if (obj instanceof THREE.PointLight || obj instanceof THREE.SpotLight) {
      // Ensure physically plausible decay = 2 on practical lights
      obj.decay = 2;
      if (obj.intensity > 0.25) {
        practicalLightCount += 1;
      }
    } else if (obj instanceof THREE.Mesh) {
      if (
        obj.name.toLowerCase().includes('ao') ||
        obj.name.toLowerCase().includes('contact_shadow') ||
        obj.userData?.isContactShadow ||
        obj.userData?.isAoStrip
      ) {
        hasExistingAo = true;
      }
      if (Math.abs(obj.rotation.y) > 0.004 || Math.abs(obj.rotation.z) > 0.004) {
        hasRotatedProp = true;
      }
    }
  });

  // Guarantee shadow-casting directional key when shadows are enabled
  if (opts.enableShadows && !hasShadowKey) {
    const fallbackKey = new THREE.DirectionalLight(
      profile.lighting.keyColorHex,
      profile.lighting.keyIntensity * 0.65,
    );
    fallbackKey.name = 'look_key_shadow';
    fallbackKey.position.set(4.2, 6.8, 4.4);
    fallbackKey.castShadow = true;
    fallbackKey.shadow.mapSize.set(profile.lighting.shadowMapSize, profile.lighting.shadowMapSize);
    fallbackKey.shadow.camera.near = 0.5;
    fallbackKey.shadow.camera.far = 30;
    fallbackKey.shadow.camera.left = -8;
    fallbackKey.shadow.camera.right = 8;
    fallbackKey.shadow.camera.top = 8;
    fallbackKey.shadow.camera.bottom = -8;
    fallbackKey.shadow.bias = profile.lighting.shadowBias;
    fallbackKey.shadow.normalBias = profile.lighting.shadowNormalBias;
    fallbackKey.shadow.radius = 3;
    built.bgGroup.add(fallbackKey);
  }

  // 2. Harmonize materials & attach procedural PBR maps to untextured large surfaces
  const processedMats = new Set<string>();
  const propCandidatesForShadow: Array<{ x: number; z: number; w: number; d: number }> = [];
  const propCandidatesForJitter: THREE.Object3D[] = [];
  built.bgGroup.updateMatrixWorld(true);
  const worldBox = new THREE.Box3();
  const boxSize = new THREE.Vector3();
  const boxCenter = new THREE.Vector3();

  const processGroup = (root: THREE.Group, allowShadowGather: boolean) => {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const geo = obj.geometry;
      const isSky =
        obj.name.toLowerCase().includes('sky') ||
        (geo instanceof THREE.SphereGeometry && geo.parameters.radius > 30) ||
        Boolean(obj.userData?.isSkyElement) ||
        Boolean(obj.userData?.isWaterSurface) ||
        Boolean(obj.userData?.isContactShadow) ||
        Boolean(obj.userData?.isAoStrip);
      if (isSky) return;

      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const sx = bb ? (bb.max.x - bb.min.x) * Math.abs(obj.scale.x) : 0;
      const sy = bb ? (bb.max.y - bb.min.y) * Math.abs(obj.scale.y) : 0;
      const sz = bb ? (bb.max.z - bb.min.z) * Math.abs(obj.scale.z) : 0;
      const maxFaceArea = Math.max(sx * sy, sx * sz, sy * sz);

      // Gather strictly grounded indoor furniture footprints for subtle contact shadows (never floating outdoor blobs)
      if (
        allowShadowGather &&
        built.isIndoor &&
        propCandidatesForShadow.length < 10 &&
        sx > 0.35 &&
        sx < 3.4 &&
        sy > 0.35 &&
        sy < 2.6 &&
        sz > 0.25 &&
        sz < 2.8
      ) {
        worldBox.setFromObject(obj);
        if (worldBox.min.y >= -0.04 && worldBox.min.y <= 0.06 && Math.abs(worldBox.max.x - worldBox.min.x) < 3.6) {
          worldBox.getSize(boxSize);
          worldBox.getCenter(boxCenter);
          if (Math.abs(boxCenter.x) < 6.5 && boxCenter.z > -8.5 && boxCenter.z < 3.5) {
            propCandidatesForShadow.push({
              x: boxCenter.x,
              z: boxCenter.z,
              w: Math.min(2.6, boxSize.x * 1.18),
              d: Math.min(2.2, boxSize.z * 1.18),
            });
            const n = obj.name.toLowerCase();
            if (!n.includes('wall') && !n.includes('floor') && !n.includes('shell') && !n.includes('door') && !n.includes('window')) {
              propCandidatesForJitter.push(obj);
            }
          }
        }
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;

        // Handle unlit MeshBasicMaterial surfaces (e.g. legacy sun spheres, window sky backdrops, paper lanterns)
        if (m instanceof THREE.MeshBasicMaterial) {
          const alreadyVisited = processedMats.has(m.uuid);
          if (!alreadyVisited) {
            processedMats.add(m.uuid);
            harmonizeThreeColor(m.color, Math.min(0.66, profile.palette.maxSaturation + 0.06));
          }
          if (maxFaceArea > 3.2 && !m.map && !m.transparent) {
            const maps = getProceduralPbrMaps('plaster', m.color.getHex(), opts.seed + 7, 1, 1);
            m.map = maps.map;
            m.color.setHex(0xffffff);
            m.needsUpdate = true;
          }
          continue;
        }

        if (!(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial)) {
          continue;
        }
        const alreadyVisited = processedMats.has(m.uuid);
        if (!alreadyVisited) {
          processedMats.add(m.uuid);
          if ((m.emissiveIntensity ?? 0) < 0.55) {
            harmonizeThreeColor(m.color, profile.palette.maxSaturation);
          }
          // Avoid dead uniform plastic roughness = 0.5
          if (Math.abs(m.roughness - 0.5) < 0.02 && m.metalness < 0.2) {
            m.roughness = 0.74;
          }
        }

        // Attach procedural PBR map triplet to any large untextured opaque surface (> 3.2 m²)
        if (
          maxFaceArea > 3.2 &&
          !m.map &&
          !m.roughnessMap &&
          !m.bumpMap &&
          !m.transparent &&
          !m.userData?.isWaterSurface
        ) {
          const family = inferSurfaceFamily(obj, m, built.isIndoor, opts.sceneId);
          const repX = family === 'rug_ornate' ? 1 : Math.max(1, Math.min(6, Math.round(Math.max(sx, sz) * 0.45)));
          const repY = family === 'rug_ornate' ? 1 : Math.max(1, Math.min(6, Math.round(Math.max(sy, sz) * 0.45)));
          const maps = getProceduralPbrMaps(family, m.color.getHex(), opts.seed, repX, repY);
          m.map = maps.map;
          m.roughnessMap = maps.roughnessMap;
          m.bumpMap = maps.bumpMap;
          m.bumpScale = family === 'rug_ornate' || family === 'fabric' ? 0.024 : 0.018;
          // Preserve white tint when baseColor is baked into map so colors stay faithful
          m.color.setHex(0xffffff);
          m.needsUpdate = true;
        }
      }

      // Subtle vertical AO vertex color on tall architectural walls/pillars without vertexColors yet
      if (built.isIndoor && sy > 1.8 && maxFaceArea > 5.0 && !geo.getAttribute('color') && !Array.isArray(obj.material)) {
        const std = obj.material as THREE.MeshStandardMaterial;
        if (std && (std instanceof THREE.MeshStandardMaterial) && !std.transparent) {
          applyBottomTopAO(geo, 0.78, 1.0);
          std.vertexColors = true;
          std.needsUpdate = true;
        }
      }
    });
  };

  processGroup(built.bgGroup, true);
  processGroup(built.fgGroup, false);

  // 3. Inject grounded contact shadows + indoor corner/baseboard AO
  const aoGroup = new THREE.Group();
  aoGroup.name = 'look_ao_grounding';

  if (built.isIndoor && !hasExistingAo) {
    const stripMat = new THREE.MeshBasicMaterial({
      color: 0x0b0e16,
      transparent: true,
      opacity: profile.aoOpacity * 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const backStripGeo = new THREE.PlaneGeometry(10.0, 0.45);
    extraDisposables.push(stripMat, backStripGeo);
    const backStrip = new THREE.Mesh(backStripGeo, stripMat);
    backStrip.name = 'look_ao_floor_back';
    backStrip.rotation.x = -Math.PI * 0.5;
    backStrip.position.set(0, 0.004, -3.4);
    backStrip.userData.isAoStrip = true;
    aoGroup.add(backStrip);
  }

  // Place deduplicated subtle radial contact shadows beneath major grounded indoor furniture
  const usedShadowSpots: Array<[number, number]> = [];
  for (const cand of propCandidatesForShadow) {
    if (usedShadowSpots.some(([ux, uz]) => Math.hypot(ux - cand.x, uz - cand.z) < 0.75)) {
      continue;
    }
    usedShadowSpots.push([cand.x, cand.z]);
    const cs = createContactShadowMesh(cand.w, cand.d, Math.min(0.32, profile.aoOpacity));
    cs.mesh.position.set(cand.x, 0.004, cand.z);
    extraDisposables.push(cs.geometry, cs.material);
    aoGroup.add(cs.mesh);
    if (usedShadowSpots.length >= 6) break;
  }

  // For outdoor scenes with no existing AO, add subtle floor-edge AO strip along back horizon base (never floating mid-frame blob!)
  if (!built.isIndoor && !hasExistingAo && usedShadowSpots.length === 0) {
    const edgeAoMat = new THREE.MeshBasicMaterial({
      color: 0x0b1018,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    const edgeAoGeo = new THREE.PlaneGeometry(18, 0.4);
    extraDisposables.push(edgeAoMat, edgeAoGeo);
    const edgeAo = new THREE.Mesh(edgeAoGeo, edgeAoMat);
    edgeAo.name = 'look_ao_ground_edge';
    edgeAo.rotation.x = -Math.PI * 0.5;
    edgeAo.position.set(0, 0.002, -9.5);
    edgeAo.userData.isAoStrip = true;
    aoGroup.add(edgeAo);
  }

  if (aoGroup.children.length > 0) {
    built.bgGroup.add(aoGroup);
  }

  // 4. Ensure every night scene (and cozy dusk/indoor scenes) has real decay=2 practical light + emissive glow halo
  if (isNight && practicalLightCount === 0) {
    const practicalGroup = new THREE.Group();
    practicalGroup.name = 'look_practical_night_lights';

    const warmHex = isSciFi ? 0x5ec8e5 : profile.lighting.practicalColorHex;
    const warmStr = isSciFi ? '#5ec8e5' : '#ffb46b';
    const lampX = built.isIndoor ? 1.55 : 2.35;
    const lampY = built.isIndoor ? 2.15 : 3.25;
    const lampZ = built.isIndoor ? -1.85 : -3.4;

    const pt = new THREE.PointLight(
      warmHex,
      profile.lighting.practicalIntensity,
      profile.lighting.practicalDistance,
      2, // physically accurate inverse-square decay
    );
    pt.name = 'practical_point_light';
    pt.position.set(lampX, lampY, lampZ);
    practicalGroup.add(pt);

    // Subtle emissive practical bulb + soft radial halo sprite
    const bulbGeo = new THREE.SphereGeometry(built.isIndoor ? 0.085 : 0.14, 10, 8);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: warmHex,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.0,
    });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.name = 'practical_lamp_bulb';
    bulb.position.set(lampX, lampY + 0.04, lampZ);
    extraDisposables.push(bulbGeo, bulbMat);
    practicalGroup.add(bulb);

    const haloMat = new THREE.SpriteMaterial({
      map: getPracticalGlowHaloTexture(warmStr),
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.name = 'practical_lamp_halo';
    halo.position.set(lampX, lampY + 0.02, lampZ);
    const haloScale = built.isIndoor ? 1.15 : 1.95;
    halo.scale.set(haloScale, haloScale, 1);
    extraDisposables.push(haloMat);
    practicalGroup.add(halo);

    // Secondary cool window/moonlight rim accent on opposite side for warm-cool contrast
    const moonAccent = new THREE.PointLight(0x6f8cff, 1.85, 11, 2);
    moonAccent.name = 'practical_cool_counter';
    moonAccent.position.set(-lampX * 1.15, lampY + 0.45, lampZ - 0.6);
    practicalGroup.add(moonAccent);

    built.bgGroup.add(practicalGroup);
  }

  // 5. Subtle seeded imperfection on loose props so scenes aren't robotically aligned
  if (!hasRotatedProp && propCandidatesForJitter.length > 0) {
    for (let i = 0; i < Math.min(6, propCandidatesForJitter.length); i += 1) {
      applySeededImperfection(propCandidatesForJitter[i]!, rng, 2.2, 0.015);
    }
  }

  // 6. Enforce non-frontal 3/4 default camera framing when scene defaulted to 0
  if (Math.abs(built.defaultYawOffsetRad) < 0.1) {
    built.defaultYawOffsetRad = profile.defaultYawRad;
  }

  // Chain disposers cleanly
  const prevDispose = built.dispose;
  const upgraded = built as BuiltThreeScene & { lookProfile: LookProfile };
  upgraded.lookProfile = profile;
  upgraded.dispose = () => {
    prevDispose();
    for (const d of extraDisposables) {
      d.dispose();
    }
    extraDisposables.length = 0;
  };
  return upgraded;
}
