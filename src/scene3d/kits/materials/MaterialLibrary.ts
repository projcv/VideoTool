import * as THREE from 'three';
import {
  createBeveledBoxGeometry,
  getProceduralPbrMaps,
  harmonizeHexColor,
  type ProceduralSurfaceFamily,
} from '../../../render/look';
import { createPrng } from '../../../shared/prng';

export type MaterialKind =
  | 'wood'
  | 'wood_dark'
  | 'plaster'
  | 'plaster_warm'
  | 'brick'
  | 'concrete'
  | 'tile'
  | 'fabric'
  | 'rug_ornate'
  | 'leather'
  | 'wallpaper'
  | 'metal'
  | 'brass'
  | 'glass'
  | 'foliage'
  | 'grass'
  | 'sand'
  | 'water'
  | 'stone'
  | 'emissive_warm'
  | 'emissive_cool';

export interface MaterialTracker {
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
  makeBox: (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    castShadow?: boolean,
    receiveShadow?: boolean,
  ) => THREE.Mesh;
  makeBeveledBox: (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    bevelRadius?: number,
    castShadow?: boolean,
    receiveShadow?: boolean,
  ) => THREE.Mesh;
  makeCyl: (
    rt: number,
    rb: number,
    h: number,
    seg: number,
    mat: THREE.Material,
    castShadow?: boolean,
    receiveShadow?: boolean,
  ) => THREE.Mesh;
  makeSphere: (
    r: number,
    ws: number,
    hs: number,
    mat: THREE.Material,
    castShadow?: boolean,
    receiveShadow?: boolean,
  ) => THREE.Mesh;
  makeMaterial: (kind: MaterialKind, colorOverride?: number) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Stylized-realism PBR defaults with realistic roughness/metalness separation
 * and harmonized, filmic base colors (zero harsh toy saturation).
 */
const MATERIAL_DEFAULTS: Record<
  MaterialKind,
  {
    color: number;
    roughness: number;
    metalness: number;
    pbrFamily?: ProceduralSurfaceFamily;
    bumpScale?: number;
    repeat?: [number, number];
    transparent?: boolean;
    opacity?: number;
    emissive?: number;
    emissiveIntensity?: number;
  }
> = {
  wood: { color: 0x9e734e, roughness: 0.7, metalness: 0.03, pbrFamily: 'wood', bumpScale: 0.02, repeat: [2, 2] },
  wood_dark: { color: 0x563925, roughness: 0.64, metalness: 0.04, pbrFamily: 'wood_dark', bumpScale: 0.022, repeat: [2, 2] },
  plaster: { color: 0xe6e0d6, roughness: 0.88, metalness: 0.0, pbrFamily: 'plaster', bumpScale: 0.015, repeat: [3, 2] },
  plaster_warm: { color: 0xeadfce, roughness: 0.87, metalness: 0.0, pbrFamily: 'plaster_warm', bumpScale: 0.016, repeat: [3, 2] },
  brick: { color: 0x945243, roughness: 0.85, metalness: 0.02, pbrFamily: 'brick', bumpScale: 0.03, repeat: [3, 2] },
  concrete: { color: 0x87909b, roughness: 0.86, metalness: 0.03, pbrFamily: 'concrete', bumpScale: 0.022, repeat: [3, 3] },
  tile: { color: 0xd8dde3, roughness: 0.36, metalness: 0.06, pbrFamily: 'tile', bumpScale: 0.018, repeat: [3, 3] },
  fabric: { color: 0x455c74, roughness: 0.91, metalness: 0.0, pbrFamily: 'fabric', bumpScale: 0.024, repeat: [2, 2] },
  rug_ornate: { color: 0x733232, roughness: 0.92, metalness: 0.0, pbrFamily: 'rug_ornate', bumpScale: 0.028, repeat: [1, 1] },
  leather: { color: 0x6b422e, roughness: 0.56, metalness: 0.04, pbrFamily: 'leather', bumpScale: 0.022, repeat: [2, 2] },
  wallpaper: { color: 0xd8cdb9, roughness: 0.84, metalness: 0.0, pbrFamily: 'wallpaper', bumpScale: 0.014, repeat: [4, 2] },
  metal: { color: 0x4d5968, roughness: 0.32, metalness: 0.84, pbrFamily: 'metal', bumpScale: 0.012, repeat: [2, 2] },
  brass: { color: 0xb8863b, roughness: 0.28, metalness: 0.88, pbrFamily: 'brass', bumpScale: 0.01, repeat: [2, 2] },
  glass: { color: 0xc2dce8, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.42 },
  foliage: { color: 0x3e6b47, roughness: 0.82, metalness: 0.0, pbrFamily: 'foliage', bumpScale: 0.028, repeat: [2, 2] },
  grass: { color: 0x5c7d44, roughness: 0.88, metalness: 0.0, pbrFamily: 'grass', bumpScale: 0.03, repeat: [5, 5] },
  sand: { color: 0xd4be9a, roughness: 0.9, metalness: 0.0, pbrFamily: 'sand', bumpScale: 0.024, repeat: [4, 4] },
  water: { color: 0x2c7a96, roughness: 0.16, metalness: 0.08, pbrFamily: 'water', bumpScale: 0.02, repeat: [4, 4], transparent: true, opacity: 0.84 },
  stone: { color: 0x77736e, roughness: 0.86, metalness: 0.04, pbrFamily: 'stone', bumpScale: 0.026, repeat: [3, 3] },
  emissive_warm: {
    color: 0xffecd1,
    roughness: 0.35,
    metalness: 0.0,
    emissive: 0xffb46b,
    emissiveIntensity: 1.85,
  },
  emissive_cool: {
    color: 0xd6effa,
    roughness: 0.3,
    metalness: 0.0,
    emissive: 0x5ec8e5,
    emissiveIntensity: 1.9,
  },
};

/**
 * Generates a lightweight seeded procedural DataTexture (wood grain / plaster noise / tile)
 * kept for backwards-compatible unit tests and direct micro-surface usage.
 */
export function createSeededMicroTexture(
  kind: 'wood' | 'plaster' | 'tile' | 'grass',
  baseHex: number,
  seed: number,
  size = 32,
): THREE.DataTexture {
  const rng = createPrng(seed);
  const data = new Uint8Array(size * size * 4);
  const baseR = (baseHex >> 16) & 0xff;
  const baseG = (baseHex >> 8) & 0xff;
  const baseB = baseHex & 0xff;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let delta = (rng.next() - 0.5) * 14;
      if (kind === 'wood') {
        delta += Math.sin((y / size) * Math.PI * 8 + Math.sin(x * 0.25)) * 12;
      } else if (kind === 'tile') {
        if (x === 0 || y === 0 || x === size / 2 || y === size / 2) {
          delta = -26;
        }
      } else if (kind === 'grass') {
        delta += (x + y) % 3 === 0 ? 8 : -6;
      }

      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(baseR + delta)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG + delta)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB + delta)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createSceneMaterialTracker(seed = 1024): MaterialTracker {
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const textures: THREE.Texture[] = [];
  const cache = new Map<string, THREE.MeshStandardMaterial>();

  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const makeMaterial = (kind: MaterialKind, colorOverride?: number): THREE.MeshStandardMaterial => {
    const isEmissive = kind === 'emissive_warm' || kind === 'emissive_cool';
    const rawColor = colorOverride ?? MATERIAL_DEFAULTS[kind].color;
    const harmonizedColor = isEmissive ? rawColor : harmonizeHexColor(rawColor, 0.56, 0.82);
    const key = `${kind}:${harmonizedColor.toString(16)}`;
    const existing = cache.get(key);
    if (existing) return existing;

    const spec = MATERIAL_DEFAULTS[kind];
    const maps = spec.pbrFamily
      ? getProceduralPbrMaps(
          spec.pbrFamily,
          harmonizedColor,
          seed,
          spec.repeat?.[0] ?? 2,
          spec.repeat?.[1] ?? 2,
        )
      : null;

    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: maps ? 0xffffff : harmonizedColor,
        map: maps?.map ?? null,
        roughnessMap: maps?.roughnessMap ?? null,
        bumpMap: maps?.bumpMap ?? null,
        bumpScale: spec.bumpScale ?? 0.018,
        roughness: spec.roughness,
        metalness: spec.metalness,
        transparent: spec.transparent ?? false,
        opacity: spec.opacity ?? 1,
        emissive: spec.emissive ?? 0x000000,
        emissiveIntensity: spec.emissiveIntensity ?? 0,
      }),
    );
    cache.set(key, mat);
    return mat;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  const makeBeveledBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    bevelRadius = 0.016,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(createBeveledBoxGeometry(w, h, d, bevelRadius)), mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  const makeCyl = (
    rt: number,
    rb: number,
    h: number,
    seg: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rt, rb, h, seg)), mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  const makeSphere = (
    r: number,
    ws: number,
    hs: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r, ws, hs)), mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  return {
    trackMat,
    trackGeo,
    trackTex,
    makeBox,
    makeBeveledBox,
    makeCyl,
    makeSphere,
    makeMaterial,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      geometries.length = 0;
      materials.length = 0;
      textures.length = 0;
      cache.clear();
    },
  };
}
