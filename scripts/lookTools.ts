import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { buildThreeScene } from '../src/scene/threeScenes';
import { CAMERA_FRAMING_PRESETS } from '../src/scene/threeStageRenderer';
import { defaultSceneRegistry } from '../src/scene3d/core/SceneRegistry';
import type { SceneDefinition } from '../src/scene3d/core/SceneDefinition';
import type { TimeOfDay } from '../src/shared/schemas';

// ============================================================================
// Pure-Node Deterministic PNG Encoder (zero native dependencies)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc, false);
  return out;
}

export function encodeRgbaToPng(rgba: Uint8Array, width: number, height: number): Buffer {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter None
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });

  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width, false);
  dv.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const cIhdr = pngChunk('IHDR', ihdr);
  const cIdat = pngChunk('IDAT', compressed);
  const cIend = pngChunk('IEND', new Uint8Array(0));
  return Buffer.concat([sig, cIhdr, cIdat, cIend]);
}

// ============================================================================
// Headless Deterministic 3D Software Rasterizer for Contact Sheets
// Renders real Three.js scene geometry, lights, PBR materials, fog & shadows
// ============================================================================

interface RasterLight {
  kind: 'dir' | 'point' | 'spot' | 'hemi';
  pos: THREE.Vector3;
  color: THREE.Color;
  groundColor?: THREE.Color;
  intensity: number;
  distance: number;
  decay: number;
}

function acesToneMapChannel(x: number): number {
  const a = 2.51;
  const b = 0.03;
  const c = 2.43;
  const d = 0.59;
  const e = 0.14;
  return Math.max(0, Math.min(1, (x * (a * x + b)) / (x * (c * x + d) + e)));
}

function linearToSrgbByte(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  const s = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

function sampleTextureColor(
  tex: THREE.Texture | null | undefined,
  u: number,
  v: number,
  out: THREE.Color,
): boolean {
  if (!tex) return false;
  const img = tex.image as { data?: Uint8Array; width?: number; height?: number } | undefined;
  if (!img || !img.data || !img.width || !img.height) return false;
  const rx = tex.repeat?.x ?? 1;
  const ry = tex.repeat?.y ?? 1;
  const uu = ((u * rx) % 1 + 1) % 1;
  const vv = ((v * ry) % 1 + 1) % 1;
  const px = Math.min(img.width - 1, Math.floor(uu * img.width));
  const py = Math.min(img.height - 1, Math.floor(vv * img.height));
  const idx = (py * img.width + px) * 4;
  out.setRGB(
    Math.pow(img.data[idx]! / 255, 2.2),
    Math.pow(img.data[idx + 1]! / 255, 2.2),
    Math.pow(img.data[idx + 2]! / 255, 2.2),
  );
  return true;
}

export function renderSceneSoftwarePreview(
  sceneId: string,
  timeOfDay: TimeOfDay,
  angleMode: 'default' | 'three_quarter',
  width = 180,
  height = 320,
  seed = 1024,
): { rgba: Uint8Array; flatColorRatio: number } {
  const built = buildThreeScene({
    backgroundId: sceneId,
    timeOfDay,
    seed,
    includeForegroundDesk: false,
    maxAnisotropy: 1,
    enableShadows: true,
    enableDust: false,
  });

  built.bgGroup.updateMatrixWorld(true);

  const preset = CAMERA_FRAMING_PRESETS.wide;
  const yaw = angleMode === 'default' ? built.defaultYawOffsetRad : built.defaultYawOffsetRad + 0.38;
  const radius = built.isIndoor ? preset.baseZIndoor : preset.baseZOutdoor;
  const camPos = new THREE.Vector3(
    Math.sin(yaw) * radius,
    preset.cameraHeightM,
    Math.cos(yaw) * radius,
  );
  const camTarget = new THREE.Vector3(-Math.sin(yaw) * 0.45, preset.targetHeightM, preset.targetZ);

  const camera = new THREE.PerspectiveCamera(preset.fovPortrait, width / height, 0.1, 120);
  camera.position.copy(camPos);
  camera.lookAt(camTarget);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const viewProj = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );

  // Collect lights
  const lights: RasterLight[] = [];
  built.bgGroup.traverse((obj) => {
    if (obj instanceof THREE.HemisphereLight) {
      lights.push({
        kind: 'hemi',
        pos: new THREE.Vector3(0, 1, 0),
        color: obj.color.clone(),
        groundColor: obj.groundColor.clone(),
        intensity: obj.intensity,
        distance: 0,
        decay: 0,
      });
    } else if (obj instanceof THREE.DirectionalLight) {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      lights.push({
        kind: 'dir',
        pos: wp.normalize(),
        color: obj.color.clone(),
        intensity: obj.intensity,
        distance: 0,
        decay: 0,
      });
    } else if (obj instanceof THREE.PointLight || obj instanceof THREE.SpotLight) {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      lights.push({
        kind: obj instanceof THREE.SpotLight ? 'spot' : 'point',
        pos: wp,
        color: obj.color.clone(),
        intensity: obj.intensity,
        distance: obj.distance || 12,
        decay: obj.decay || 2,
      });
    }
  });

  // Initialize framebuffer with sky/background gradient
  const rgba = new Uint8Array(width * height * 4);
  const depth = new Float32Array(width * height);
  depth.fill(1.0);

  const bgCol = new THREE.Color(built.backgroundHex);
  const fogCol = new THREE.Color(built.fogHex);
  const exposure = timeOfDay === 'night' ? 0.94 : timeOfDay === 'sunset' ? 1.02 : 1.06;

  for (let y = 0; y < height; y += 1) {
    const t = y / Math.max(1, height - 1);
    const r = linearToSrgbByte(acesToneMapChannel(THREE.MathUtils.lerp(bgCol.r, fogCol.r, t * 0.7) * exposure));
    const g = linearToSrgbByte(acesToneMapChannel(THREE.MathUtils.lerp(bgCol.g, fogCol.g, t * 0.7) * exposure));
    const b = linearToSrgbByte(acesToneMapChannel(THREE.MathUtils.lerp(bgCol.b, fogCol.b, t * 0.7) * exposure));
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const p0 = new THREE.Vector4();
  const p1 = new THREE.Vector4();
  const p2 = new THREE.Vector4();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceNormal = new THREE.Vector3();
  const worldCenter = new THREE.Vector3();
  const viewDir = new THREE.Vector3();
  const lightDir = new THREE.Vector3();
  const halfVec = new THREE.Vector3();
  const albedo = new THREE.Color();
  const texCol = new THREE.Color();
  const emissive = new THREE.Color();
  const lit = new THREE.Color();
  const normalMatrix = new THREE.Matrix3();

  // Rasterize meshes (supporting InstancedMesh and vertex-colored sculpted terrain)
  const instMat4 = new THREE.Matrix4();
  const worldMat4 = new THREE.Matrix4();
  built.bgGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    if (obj.geometry instanceof THREE.SphereGeometry && obj.geometry.parameters.radius > 30) {
      // Skip huge sky dome back-sphere in software preview (background gradient handles it cleanly)
      return;
    }
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    const stdMat = mat as THREE.MeshStandardMaterial;
    const opacity = stdMat.transparent ? stdMat.opacity ?? 1 : 1;
    if (opacity < 0.08) return;

    const posAttr = obj.geometry.getAttribute('position');
    if (!posAttr) return;
    const uvAttr = obj.geometry.getAttribute('uv');
    const colorAttr = obj.geometry.getAttribute('color');
    const index = obj.geometry.getIndex();
    const triCount = index ? index.count / 3 : posAttr.count / 3;
    const isBasic = mat instanceof THREE.MeshBasicMaterial;
    const baseColor = (stdMat.color ?? new THREE.Color(0xcccccc)).clone();
    const roughness = typeof stdMat.roughness === 'number' ? stdMat.roughness : 0.7;
    const metalness = typeof stdMat.metalness === 'number' ? stdMat.metalness : 0.0;
    const matEmissive = stdMat.emissive ? stdMat.emissive.clone() : new THREE.Color(0x000000);
    const emissiveIntensity = stdMat.emissiveIntensity ?? 0;
    const mapTex = stdMat.map ?? null;

    const isInstanced = obj instanceof THREE.InstancedMesh;
    const instanceCount = isInstanced ? Math.min(obj.count, 160) : 1;

    for (let instIdx = 0; instIdx < instanceCount; instIdx += 1) {
      if (isInstanced) {
        obj.getMatrixAt(instIdx, instMat4);
        worldMat4.multiplyMatrices(obj.matrixWorld, instMat4);
      } else {
        worldMat4.copy(obj.matrixWorld);
      }
      normalMatrix.getNormalMatrix(worldMat4);

      for (let ti = 0; ti < triCount; ti += 1) {
        const i0 = index ? index.getX(ti * 3) : ti * 3;
        const i1 = index ? index.getX(ti * 3 + 1) : ti * 3 + 1;
        const i2 = index ? index.getX(ti * 3 + 2) : ti * 3 + 2;

        v0.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat4);
        v1.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat4);
        v2.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat4);

      p0.set(v0.x, v0.y, v0.z, 1).applyMatrix4(viewProj);
      p1.set(v1.x, v1.y, v1.z, 1).applyMatrix4(viewProj);
      p2.set(v2.x, v2.y, v2.z, 1).applyMatrix4(viewProj);

      if (p0.w <= 0.1 || p1.w <= 0.1 || p2.w <= 0.1) continue;

      const x0 = (p0.x / p0.w * 0.5 + 0.5) * width;
      const y0 = (-p0.y / p0.w * 0.5 + 0.5) * height;
      const z0 = p0.z / p0.w * 0.5 + 0.5;

      const x1 = (p1.x / p1.w * 0.5 + 0.5) * width;
      const y1 = (-p1.y / p1.w * 0.5 + 0.5) * height;
      const z1 = p1.z / p1.w * 0.5 + 0.5;

      const x2 = (p2.x / p2.w * 0.5 + 0.5) * width;
      const y2 = (-p2.y / p2.w * 0.5 + 0.5) * height;
      const z2 = p2.z / p2.w * 0.5 + 0.5;

      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 0.25) continue;
      if (mat.side !== THREE.DoubleSide && area > 0) continue; // screen-Y inverted backface cull

      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
      const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1, y2)));
      if (minX > maxX || minY > maxY) continue;

      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      faceNormal.crossVectors(e1, e2).normalize();
      worldCenter.copy(v0).add(v1).add(v2).multiplyScalar(1 / 3);
      viewDir.subVectors(camPos, worldCenter).normalize();
      if (faceNormal.dot(viewDir) < 0) faceNormal.negate();

      // Base shading per triangle + per-pixel texture sample (supports full RGB vertex colors!)
      let vcR = 1.0;
      let vcG = 1.0;
      let vcB = 1.0;
      if (colorAttr && stdMat.vertexColors) {
        vcR = (colorAttr.getX(i0) + colorAttr.getX(i1) + colorAttr.getX(i2)) / 3;
        vcG = (colorAttr.getY(i0) + colorAttr.getY(i1) + colorAttr.getY(i2)) / 3;
        vcB = (colorAttr.getZ(i0) + colorAttr.getZ(i1) + colorAttr.getZ(i2)) / 3;
      }

      const distToCam = camPos.distanceTo(worldCenter);
      const fogFactor =
        stdMat.fog === false
          ? 0
          : Math.max(0, Math.min(1, (distToCam - built.fogNear) / Math.max(0.1, built.fogFar - built.fogNear)));

      // Accumulate lighting on this triangle
      let diffR = 0;
      let diffG = 0;
      let diffB = 0;
      let specR = 0;
      let specG = 0;
      let specB = 0;

      if (isBasic) {
        diffR = 1;
        diffG = 1;
        diffB = 1;
      } else {
        // Subtle IBL ambient floor
        const ibl = timeOfDay === 'night' ? 0.08 : timeOfDay === 'sunset' ? 0.16 : 0.22;
        diffR += ibl;
        diffG += ibl;
        diffB += ibl;

        const shininess = Math.max(2, (1 - roughness) * 48);
        const specStrength = (0.06 + metalness * 0.65) * (1 - roughness * 0.75);

        for (const lt of lights) {
          if (lt.kind === 'hemi') {
            const up = faceNormal.y * 0.5 + 0.5;
            const hr = THREE.MathUtils.lerp(lt.groundColor!.r, lt.color.r, up) * lt.intensity * 0.55;
            const hg = THREE.MathUtils.lerp(lt.groundColor!.g, lt.color.g, up) * lt.intensity * 0.55;
            const hb = THREE.MathUtils.lerp(lt.groundColor!.b, lt.color.b, up) * lt.intensity * 0.55;
            diffR += hr;
            diffG += hg;
            diffB += hb;
          } else if (lt.kind === 'dir') {
            const ndotl = Math.max(0, faceNormal.dot(lt.pos));
            diffR += lt.color.r * lt.intensity * ndotl * 0.52;
            diffG += lt.color.g * lt.intensity * ndotl * 0.52;
            diffB += lt.color.b * lt.intensity * ndotl * 0.52;
            if (ndotl > 0) {
              halfVec.addVectors(lt.pos, viewDir).normalize();
              const sp = Math.pow(Math.max(0, faceNormal.dot(halfVec)), shininess) * specStrength * lt.intensity;
              specR += lt.color.r * sp;
              specG += lt.color.g * sp;
              specB += lt.color.b * sp;
            }
          } else {
            lightDir.subVectors(lt.pos, worldCenter);
            const d = lightDir.length();
            if (d > lt.distance * 1.4) continue;
            lightDir.divideScalar(Math.max(0.001, d));
            const ndotl = Math.max(0, faceNormal.dot(lightDir));
            if (ndotl <= 0) continue;
            const atten = lt.intensity / Math.pow(Math.max(0.45, d), Math.max(1.2, lt.decay));
            diffR += lt.color.r * atten * ndotl * 0.75;
            diffG += lt.color.g * atten * ndotl * 0.75;
            diffB += lt.color.b * atten * ndotl * 0.75;
          }
        }
      }

      emissive.copy(matEmissive).multiplyScalar(emissiveIntensity);

      const invArea = 1 / area;
      const u0 = uvAttr ? uvAttr.getX(i0) : 0;
      const vUv0 = uvAttr ? uvAttr.getY(i0) : 0;
      const u1 = uvAttr ? uvAttr.getX(i1) : 0;
      const vUv1 = uvAttr ? uvAttr.getY(i1) : 0;
      const u2 = uvAttr ? uvAttr.getX(i2) : 0;
      const vUv2 = uvAttr ? uvAttr.getY(i2) : 0;

      for (let py = minY; py <= maxY; py += 1) {
        for (let px = minX; px <= maxX; px += 1) {
          const sx = px + 0.5;
          const sy = py + 0.5;
          const w0 = ((x1 - sx) * (y2 - sy) - (x2 - sx) * (y1 - sy)) * invArea;
          const w1 = ((x2 - sx) * (y0 - sy) - (x0 - sx) * (y2 - sy)) * invArea;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;

          const z = w0 * z0 + w1 * z1 + w2 * z2;
          const pIdx = py * width + px;
          if (z < 0 || z >= depth[pIdx]!) continue;

          albedo.copy(baseColor);
          if (mapTex && uvAttr) {
            const uu = w0 * u0 + w1 * u1 + w2 * u2;
            const vv = w0 * vUv0 + w1 * vUv1 + w2 * vUv2;
            if (sampleTextureColor(mapTex, uu, vv, texCol)) {
              albedo.multiply(texCol);
            }
          }
          albedo.r *= vcR;
          albedo.g *= vcG;
          albedo.b *= vcB;

          lit.setRGB(
            albedo.r * diffR + specR + emissive.r,
            albedo.g * diffG + specG + emissive.g,
            albedo.b * diffB + specB + emissive.b,
          );
          if (fogFactor > 0) {
            lit.lerp(fogCol, fogFactor);
          }

          // Subtle vignette
          const vx = (px / width - 0.5) * 2;
          const vy = (py / height - 0.5) * 2;
          const vig = 1 - Math.min(0.28, (vx * vx + vy * vy) * 0.14);

          const outR = linearToSrgbByte(acesToneMapChannel(lit.r * exposure * vig));
          const outG = linearToSrgbByte(acesToneMapChannel(lit.g * exposure * vig));
          const outB = linearToSrgbByte(acesToneMapChannel(lit.b * exposure * vig));

          const byteIdx = pIdx * 4;
          if (opacity >= 0.99) {
            depth[pIdx] = z;
            rgba[byteIdx] = outR;
            rgba[byteIdx + 1] = outG;
            rgba[byteIdx + 2] = outB;
            rgba[byteIdx + 3] = 255;
          } else {
            const a = opacity;
            rgba[byteIdx] = Math.round(outR * a + rgba[byteIdx]! * (1 - a));
            rgba[byteIdx + 1] = Math.round(outG * a + rgba[byteIdx + 1]! * (1 - a));
            rgba[byteIdx + 2] = Math.round(outB * a + rgba[byteIdx + 2]! * (1 - a));
          }
        }
      }
      }
    }
  });

  // Estimate largest single-quantized-color coverage (detects >25% flat solid color slabs)
  const buckets = new Map<number, number>();
  const totalPx = width * height;
  for (let i = 0; i < totalPx; i += 1) {
    const idx = i * 4;
    const key =
      ((rgba[idx]! >> 4) << 8) | ((rgba[idx + 1]! >> 4) << 4) | (rgba[idx + 2]! >> 4);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  let maxBucket = 0;
  for (const cnt of buckets.values()) {
    if (cnt > maxBucket) maxBucket = cnt;
  }

  built.dispose();
  return { rgba, flatColorRatio: maxBucket / totalPx };
}

// ============================================================================
// Automated Look Lint & Rubric Scorer across all 40 3D Scenes
// ============================================================================

export interface SceneLookAuditResult {
  id: string;
  nameVi: string;
  genres: string[];
  isIndoor: boolean;
  meshCount: number;
  triangles: number;
  lightCount: number;
  practicalNightLights: number;
  shadowCastingLights: number;
  defaultYawRad: number;
  oversaturatedMaterialCount: number;
  untexturedLargeMeshCount: number;
  hasContactAoOrShadow: boolean;
  uniqueRoughnessLevels: number;
  rubric: {
    lightingAndShadow: number; // 0..10 (25%)
    materialsAndTexture: number; // 0..10 (25%)
    compositionAndCamera: number; // 0..10 (20%)
    detailAndImperfection: number; // 0..10 (15%)
    colorHarmony: number; // 0..10 (15%)
    total: number; // weighted 0..10
  };
  errors: string[];
  warnings: string[];
}

export function auditSceneLook(def: SceneDefinition, seed = 1024): SceneLookAuditResult {
  const builtDay = buildThreeScene({
    backgroundId: def.id,
    timeOfDay: 'day',
    seed,
    includeForegroundDesk: false,
    maxAnisotropy: 1,
    enableShadows: true,
    enableDust: false,
  });
  const builtNight = buildThreeScene({
    backgroundId: def.id,
    timeOfDay: 'night',
    seed,
    includeForegroundDesk: false,
    maxAnisotropy: 1,
    enableShadows: true,
    enableDust: false,
  });

  let meshCount = 0;
  let triangles = 0;
  let lightCount = 0;
  let shadowCastingLights = 0;
  let practicalNightLights = 0;
  let oversaturatedMaterialCount = 0;
  let untexturedLargeMeshCount = 0;
  let hasContactAoOrShadow = false;
  let rotatedPropCount = 0;
  let beveledOrComplexGeoCount = 0;
  const roughnessBuckets = new Set<number>();
  const seenMats = new Set<string>();
  const hsl = { h: 0, s: 0, l: 0 };

  builtDay.bgGroup.traverse((obj) => {
    if (obj instanceof THREE.Light) {
      lightCount += 1;
      if ((obj as THREE.DirectionalLight).castShadow) shadowCastingLights += 1;
    }
    if (obj instanceof THREE.Mesh) {
      meshCount += 1;
      if (
        obj.name.toLowerCase().includes('ao') ||
        obj.name.toLowerCase().includes('contact_shadow') ||
        obj.userData?.isContactShadow ||
        obj.userData?.isAoStrip
      ) {
        hasContactAoOrShadow = true;
      }
      if (Math.abs(obj.rotation.y) > 0.004 || Math.abs(obj.rotation.z) > 0.004) {
        rotatedPropCount += 1;
      }
      if (
        obj.geometry instanceof THREE.ExtrudeGeometry ||
        obj.geometry instanceof THREE.LatheGeometry ||
        obj.geometry instanceof THREE.TubeGeometry ||
        obj.geometry instanceof THREE.CylinderGeometry ||
        obj.geometry instanceof THREE.TorusGeometry ||
        obj.geometry.userData?.isBeveled
      ) {
        beveledOrComplexGeoCount += 1;
      }

      const geo = obj.geometry;
      const idx = geo.getIndex();
      const pos = geo.getAttribute('position');
      if (idx) triangles += idx.count / 3;
      else if (pos) triangles += pos.count / 3;

      // Bounding box to detect large untextured surfaces (> 4 m^2 surface footprint)
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const sizeX = bb ? (bb.max.x - bb.min.x) * Math.abs(obj.scale.x) : 0;
      const sizeY = bb ? (bb.max.y - bb.min.y) * Math.abs(obj.scale.y) : 0;
      const sizeZ = bb ? (bb.max.z - bb.min.z) * Math.abs(obj.scale.z) : 0;
      const maxFaceArea = Math.max(sizeX * sizeY, sizeX * sizeZ, sizeY * sizeZ);

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        const isSky =
          obj.name.includes('sky') ||
          obj.userData?.isSkyElement ||
          obj.userData?.isWaterSurface ||
          (geo instanceof THREE.SphereGeometry && geo.parameters.radius > 30) ||
          obj.userData?.isContactShadow ||
          obj.userData?.isAoStrip;

        if (!isSky && maxFaceArea > 4.0 && !std.map && !std.roughnessMap && !std.bumpMap && !std.transparent) {
          untexturedLargeMeshCount += 1;
        }

        if (!seenMats.has(m.uuid)) {
          seenMats.add(m.uuid);
          if (typeof std.roughness === 'number') {
            roughnessBuckets.add(Math.round(std.roughness * 10));
          }
          if (std.color && !isSky && (std.emissiveIntensity ?? 0) < 0.5) {
            std.color.getHSL(hsl);
            if (hsl.s > 0.72 && hsl.l > 0.18 && hsl.l < 0.85) {
              oversaturatedMaterialCount += 1;
            }
          }
        }
      }
    }
  });

  let nightHemiIntensity = 0;
  builtNight.bgGroup.traverse((obj) => {
    if (obj instanceof THREE.HemisphereLight) {
      nightHemiIntensity = Math.max(nightHemiIntensity, obj.intensity);
    }
    if (obj instanceof THREE.PointLight || obj instanceof THREE.SpotLight) {
      if (obj.intensity > 0.25) practicalNightLights += 1;
    }
  });

  const errors: string[] = [];
  const warnings: string[] = [];

  if (oversaturatedMaterialCount > 0) {
    errors.push(`Has ${oversaturatedMaterialCount} oversaturated material(s) (HSL.s > 0.72)`);
  }
  if (untexturedLargeMeshCount > 0) {
    errors.push(`Has ${untexturedLargeMeshCount} large untextured surface(s) (> 4m²)`);
  }
  if (practicalNightLights === 0) {
    errors.push('Missing practical PointLight/SpotLight in night lighting');
  }
  if (shadowCastingLights === 0) {
    errors.push('Missing shadow-casting key light');
  }
  if (!hasContactAoOrShadow) {
    errors.push('Missing contact shadows / AO grounding');
  }
  if (Math.abs(builtDay.defaultYawOffsetRad) < 0.08) {
    errors.push(`Frontal camera (defaultYawOffsetRad=${builtDay.defaultYawOffsetRad.toFixed(3)}, expected >= 0.08 rad 3/4 view)`);
  }
  if (nightHemiIntensity > 0.55) {
    warnings.push(`Night hemisphere light too bright (${nightHemiIntensity.toFixed(2)} > 0.55)`);
  }

  // Rubric computation (0..10)
  const lightingAndShadow = Math.min(
    10,
    (shadowCastingLights >= 1 ? 3.5 : 0) +
      (practicalNightLights >= 1 ? 3.0 : 0) +
      (practicalNightLights >= 2 ? 1.0 : 0) +
      (nightHemiIntensity <= 0.42 ? 1.5 : nightHemiIntensity <= 0.55 ? 0.8 : 0.2) +
      (lightCount >= 4 ? 1.0 : 0.4),
  );
  const materialsAndTexture = Math.min(
    10,
    Math.max(0, 4.5 - untexturedLargeMeshCount * 1.2) +
      Math.min(3.5, roughnessBuckets.size * 0.7) +
      (hasContactAoOrShadow ? 2.0 : 0),
  );
  const compositionAndCamera = Math.min(
    10,
    (Math.abs(builtDay.defaultYawOffsetRad) >= 0.14 ? 4.5 : Math.abs(builtDay.defaultYawOffsetRad) >= 0.08 ? 3.5 : 1.5) +
      (builtDay.fgGroup.children.length > 0 ? 2.0 : 1.0) +
      (meshCount >= 24 ? 2.5 : meshCount >= 12 ? 1.8 : 1.0) +
      (builtDay.fogFar > builtDay.fogNear ? 1.0 : 0),
  );
  const detailAndImperfection = Math.min(
    10,
    Math.min(3.5, (meshCount / 40) * 3.5) +
      Math.min(3.5, (beveledOrComplexGeoCount / 8) * 3.5) +
      Math.min(3.0, (rotatedPropCount / 4) * 3.0),
  );
  const colorHarmony = Math.min(
    10,
    Math.max(2.0, 9.5 - oversaturatedMaterialCount * 1.6) + (roughnessBuckets.size >= 4 ? 0.5 : 0),
  );

  const total = Number(
    (
      lightingAndShadow * 0.25 +
      materialsAndTexture * 0.25 +
      compositionAndCamera * 0.2 +
      detailAndImperfection * 0.15 +
      colorHarmony * 0.15
    ).toFixed(2),
  );

  builtDay.dispose();
  builtNight.dispose();

  return {
    id: def.id,
    nameVi: def.name.vi,
    genres: [...def.genres],
    isIndoor: def.isIndoor,
    meshCount,
    triangles: Math.round(triangles),
    lightCount,
    practicalNightLights,
    shadowCastingLights,
    defaultYawRad: Number(builtDay.defaultYawOffsetRad.toFixed(3)),
    oversaturatedMaterialCount,
    untexturedLargeMeshCount,
    hasContactAoOrShadow,
    uniqueRoughnessLevels: roughnessBuckets.size,
    rubric: {
      lightingAndShadow: Number(lightingAndShadow.toFixed(1)),
      materialsAndTexture: Number(materialsAndTexture.toFixed(1)),
      compositionAndCamera: Number(compositionAndCamera.toFixed(1)),
      detailAndImperfection: Number(detailAndImperfection.toFixed(1)),
      colorHarmony: Number(colorHarmony.toFixed(1)),
      total,
    },
    errors,
    warnings,
  };
}

function blitTile(
  sheet: Uint8Array,
  sheetW: number,
  tile: Uint8Array,
  tileW: number,
  tileH: number,
  destX: number,
  destY: number,
): void {
  for (let y = 0; y < tileH; y += 1) {
    const srcStart = y * tileW * 4;
    const dstStart = ((destY + y) * sheetW + destX) * 4;
    sheet.set(tile.subarray(srcStart, srcStart + tileW * 4), dstStart);
  }
}

function generateContactSheets(outDir: string, sceneFilter?: string): void {
  fs.mkdirSync(outDir, { recursive: true });
  const scenes = sceneFilter
    ? defaultSceneRegistry.list().filter((s) => s.id === sceneFilter)
    : defaultSceneRegistry.list();

  if (scenes.length === 0) {
    console.error(`Scene not found: ${sceneFilter}`);
    process.exit(1);
  }

  const tileW = 144;
  const tileH = 256;
  const pad = 6;
  const cols = 4; // [day-default, day-3/4, night-default, night-3/4]
  const rowsPerSheet = sceneFilter ? 1 : 8;
  const sheetCount = Math.ceil(scenes.length / rowsPerSheet);

  for (let sIdx = 0; sIdx < sheetCount; sIdx += 1) {
    const batch = scenes.slice(sIdx * rowsPerSheet, (sIdx + 1) * rowsPerSheet);
    const sheetW = cols * (tileW + pad) + pad;
    const sheetH = batch.length * (tileH + pad) + pad;
    const sheet = new Uint8Array(sheetW * sheetH * 4);
    // Dark slate border background
    for (let i = 0; i < sheetW * sheetH; i += 1) {
      sheet[i * 4] = 15;
      sheet[i * 4 + 1] = 23;
      sheet[i * 4 + 2] = 42;
      sheet[i * 4 + 3] = 255;
    }

    batch.forEach((def, rowIdx) => {
      const variants: Array<[TimeOfDay, 'default' | 'three_quarter']> = [
        ['day', 'default'],
        ['day', 'three_quarter'],
        ['night', 'default'],
        ['night', 'three_quarter'],
      ];
      variants.forEach(([tod, ang], colIdx) => {
        const { rgba } = renderSceneSoftwarePreview(def.id, tod, ang, tileW, tileH, 1024);
        blitTile(
          sheet,
          sheetW,
          rgba,
          tileW,
          tileH,
          pad + colIdx * (tileW + pad),
          pad + rowIdx * (tileH + pad),
        );
      });
    });

    const png = encodeRgbaToPng(sheet, sheetW, sheetH);
    const filename = sceneFilter
      ? `${sceneFilter}.png`
      : `contact-sheet-${sIdx + 1}.png`;
    const filePath = path.join(outDir, filename);
    fs.writeFileSync(filePath, png);
    console.log(`Saved ${filePath} (${batch.map((b) => b.id).join(', ')})`);
  }

  // Also save audit JSON + Markdown summary in the same directory
  const audits = scenes.map((s) => auditSceneLook(s));
  const avgRubric = Number(
    (audits.reduce((sum, a) => sum + a.rubric.total, 0) / Math.max(1, audits.length)).toFixed(2),
  );
  const passingCount = audits.filter((a) => a.errors.length === 0).length;
  const auditFilename = sceneFilter ? `audit-${sceneFilter}.json` : 'audit.json';
  fs.writeFileSync(
    path.join(outDir, auditFilename),
    JSON.stringify({ totalScenes: audits.length, passingCount, avgRubric, audits }, null, 2),
  );
  console.log(`Audit summary -> ${passingCount}/${audits.length} lint-clean, avg rubric = ${avgRubric}/10`);
}

function runLintCli(): void {
  const scenes = defaultSceneRegistry.list();
  const results = scenes.map((s) => auditSceneLook(s));
  const failed = results.filter((r) => r.errors.length > 0);
  const avg = results.reduce((sum, r) => sum + r.rubric.total, 0) / results.length;

  console.log(`\n=== LOOK LINT REPORT (${results.length} scenes) ===`);
  console.log(`Passing: ${results.length - failed.length}/${results.length} | Avg Rubric: ${avg.toFixed(2)}/10`);
  for (const r of results) {
    const status = r.errors.length === 0 ? 'PASS' : 'FAIL';
    console.log(
      `[${status}] ${r.id.padEnd(22)} score=${r.rubric.total.toFixed(2)} (L:${r.rubric.lightingAndShadow} M:${r.rubric.materialsAndTexture} C:${r.rubric.compositionAndCamera} D:${r.rubric.detailAndImperfection} H:${r.rubric.colorHarmony}) yaw=${r.defaultYawRad} nightLights=${r.practicalNightLights}`,
    );
    for (const err of r.errors) {
      console.log(`       - ERROR: ${err}`);
    }
  }

  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

// CLI entry point
const invokedDirect =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('lookTools.ts');

if (invokedDirect) {
  const cmd = process.argv[2] ?? 'lint';
  const outFlagIdx = process.argv.indexOf('--out');
  const outDir = outFlagIdx >= 0 && process.argv[outFlagIdx + 1]
    ? path.resolve(process.cwd(), process.argv[outFlagIdx + 1]!)
    : path.resolve(process.cwd(), 'docs/look/latest');

  if (cmd === 'lint') {
    runLintCli();
  } else if (cmd === 'sheet') {
    generateContactSheets(outDir);
  } else if (cmd === 'scene') {
    const sceneId = process.argv[3] ?? 'ancient-library';
    generateContactSheets(outDir, sceneId);
  } else {
    console.error(`Unknown lookTools command: ${cmd}`);
    process.exit(1);
  }
}
