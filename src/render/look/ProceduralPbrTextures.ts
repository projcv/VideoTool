import * as THREE from 'three';
import { createPrng, hashStringToSeed } from '../../shared/prng';

export type ProceduralSurfaceFamily =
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
  | 'foliage'
  | 'grass'
  | 'soil'
  | 'sand'
  | 'stone'
  | 'water'
  | 'asphalt';

export interface ProceduralPbrMapSet {
  map: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
}

const PBR_MAP_CACHE = new Map<string, ProceduralPbrMapSet>();

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2d(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;

  const n00 = hash2d(x0, y0, seed);
  const n10 = hash2d(x1, y0, seed);
  const n01 = hash2d(x0, y1, seed);
  const n11 = hash2d(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

function fbmTileable(u: number, v: number, baseFreq: number, seed: number): number {
  const n1 = valueNoise2d(u * baseFreq, v * baseFreq, baseFreq, seed);
  const n2 = valueNoise2d(u * baseFreq * 2, v * baseFreq * 2, baseFreq * 2, seed + 17);
  const n3 = valueNoise2d(u * baseFreq * 4, v * baseFreq * 4, baseFreq * 4, seed + 53);
  return n1 * 0.56 + n2 * 0.29 + n3 * 0.15;
}

/**
 * Generates deterministic, tileable PBR texture triplets (albedo sRGB + linear roughnessMap + linear bumpMap)
 * using pure DataTextures so they work identically in browser WebGL and headless Node/Vitest.
 */
export function getProceduralPbrMaps(
  family: ProceduralSurfaceFamily,
  baseHex: number,
  seed = 1024,
  repeatX = 2,
  repeatY = 2,
): ProceduralPbrMapSet {
  const normSeed = Math.abs(Math.floor(seed)) % 4;
  const qHex =
    (((baseHex >> 16) & 0xf0) << 16) |
    (((baseHex >> 8) & 0xf0) << 8) |
    (baseHex & 0xf0);
  const isBrowser = typeof document !== 'undefined';
  const size = isBrowser
    ? (family === 'rug_ornate' ? 256 : 192)
    : (family === 'rug_ornate' ? 128 : 64);
  const key = `${family}:${qHex.toString(16)}:${normSeed}:${repeatX}x${repeatY}:${size}`;
  const cached = PBR_MAP_CACHE.get(key);
  if (cached) return cached;

  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const bumpData = new Uint8Array(size * size * 4);

  const baseR = (baseHex >> 16) & 0xff;
  const baseG = (baseHex >> 8) & 0xff;
  const baseB = baseHex & 0xff;
  const hSeed = hashStringToSeed(key);
  const rng = createPrng(hSeed);

  // Per-plank or per-brick tint variations to avoid uniform tiling
  const plankShades = Array.from({ length: 8 }, () => (rng.next() - 0.5) * 28);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const fbm = fbmTileable(u, v, 6, hSeed);
      const micro = fbmTileable(u, v, 14, hSeed + 99);

      let r = baseR;
      let g = baseG;
      let b = baseB;
      let rough = 0.72;
      let height = 0.5;

      switch (family) {
        case 'wood':
        case 'wood_dark': {
          const plankIdx = Math.floor(v * 6);
          const plankV = (v * 6) % 1;
          const seamDist = Math.min(plankV, 1 - plankV);
          const jointShift = (plankIdx % 2) * 0.5;
          const endJoint = Math.abs(((u + jointShift) % 1) - 0.5) > 0.485 ? 1 : 0;
          const grain = Math.sin((v * 26 + fbm * 2.4 + Math.sin(u * Math.PI * 2) * 0.35) * Math.PI);
          const shade = (plankShades[plankIdx % plankShades.length] ?? 0) + grain * 13 + (micro - 0.5) * 14;
          const groove = seamDist < 0.045 || endJoint > 0 ? -42 : 0;
          r = baseR + shade + groove;
          g = baseG + shade * 0.85 + groove;
          b = baseB + shade * 0.65 + groove;
          rough = groove < 0 ? 0.92 : 0.6 + (fbm - 0.5) * 0.22 - grain * 0.06;
          height = groove < 0 ? 0.14 : 0.52 + grain * 0.14 + (micro - 0.5) * 0.12;
          break;
        }
        case 'rug_ornate': {
          // Woven Persian/library rug with border frame, geometric medallions & fabric nap
          const edge = Math.min(u, 1 - u, v, 1 - v);
          const weave = ((x + y) % 2 === 0 ? 7 : -7) + (micro - 0.5) * 14;
          const isOuterBorder = edge < 0.085;
          const isInnerLine = edge >= 0.085 && edge < 0.12;
          const isGoldBand = edge >= 0.12 && edge < 0.155;
          const cx = Math.abs(u - 0.5);
          const cy = Math.abs(v - 0.5);
          const diamond = cx * 1.45 + cy * 1.05;
          const isMedallion = diamond < 0.24 || (diamond > 0.27 && diamond < 0.31);
          const motifCheck = Math.sin(u * Math.PI * 16) * Math.sin(v * Math.PI * 16) > 0.25;

          if (isOuterBorder) {
            r = baseR * 0.62 + weave;
            g = baseG * 0.6 + weave;
            b = baseB * 0.66 + weave;
          } else if (isInnerLine || (isGoldBand && motifCheck)) {
            // Antique desaturated gold trim
            r = 178 + weave;
            g = 145 + weave;
            b = 88 + weave;
          } else if (isMedallion) {
            // Subtle muted slate-gold inner medallion
            r = (diamond < 0.14 ? 168 : baseR * 0.78) + weave;
            g = (diamond < 0.14 ? 136 : baseG * 0.84) + weave;
            b = (diamond < 0.14 ? 86 : baseB * 0.95) + weave;
          } else {
            const patternShift = motifCheck ? 14 : -8;
            r = baseR + patternShift + weave + (fbm - 0.5) * 20;
            g = baseG + patternShift * 0.85 + weave + (fbm - 0.5) * 16;
            b = baseB + patternShift * 0.8 + weave + (fbm - 0.5) * 16;
          }
          rough = 0.88 + (micro - 0.5) * 0.1;
          height = 0.48 + ((x + y) % 2 === 0 ? 0.14 : -0.08) + (fbm - 0.5) * 0.18;
          break;
        }
        case 'brick': {
          const rows = 8;
          const cols = 4;
          const row = Math.floor(v * rows);
          const rv = (v * rows) % 1;
          const shift = (row % 2) * 0.5;
          const cu = ((u * cols + shift) % 1);
          const isMortar = rv < 0.09 || rv > 0.91 || cu < 0.05 || cu > 0.95;
          if (isMortar) {
            r = 148 + (micro - 0.5) * 22;
            g = 140 + (micro - 0.5) * 20;
            b = 132 + (micro - 0.5) * 18;
            rough = 0.94;
            height = 0.18;
          } else {
            const brickTint = plankShades[(row * 3 + Math.floor(u * cols)) % plankShades.length] ?? 0;
            const d = brickTint + (fbm - 0.5) * 26 + (micro - 0.5) * 16;
            r = baseR + d;
            g = baseG + d * 0.85;
            b = baseB + d * 0.75;
            rough = 0.82 + (fbm - 0.5) * 0.14;
            height = 0.62 + (micro - 0.5) * 0.24;
          }
          break;
        }
        case 'tile': {
          const grid = 4;
          const tu = (u * grid) % 1;
          const tv = (v * grid) % 1;
          const grout = tu < 0.045 || tu > 0.955 || tv < 0.045 || tv > 0.955;
          const idxTile = Math.floor(u * grid) + Math.floor(v * grid) * grid;
          const tint = (plankShades[idxTile % plankShades.length] ?? 0) * 0.45;
          if (grout) {
            r = baseR * 0.62;
            g = baseG * 0.62;
            b = baseB * 0.64;
            rough = 0.92;
            height = 0.18;
          } else {
            const d = tint + (fbm - 0.5) * 16;
            r = baseR + d;
            g = baseG + d;
            b = baseB + d;
            rough = 0.34 + (fbm - 0.5) * 0.12;
            height = 0.64 + (micro - 0.5) * 0.08;
          }
          break;
        }
        case 'fabric':
        case 'leather': {
          const isLeather = family === 'leather';
          const warp = Math.sin(u * Math.PI * 32) * 5;
          const weft = Math.sin(v * Math.PI * 32) * 5;
          const d = isLeather
            ? (fbm - 0.5) * 26 + (micro - 0.5) * 16
            : warp + weft + (fbm - 0.5) * 18;
          r = baseR + d;
          g = baseG + d;
          b = baseB + d;
          rough = isLeather ? 0.56 + (fbm - 0.5) * 0.18 : 0.88 + (micro - 0.5) * 0.1;
          height = 0.5 + (isLeather ? (micro - 0.5) * 0.28 : (warp + weft) * 0.025);
          break;
        }
        case 'wallpaper': {
          const stripe = Math.sin(u * Math.PI * 16) > 0.2 ? 9 : -6;
          const d = stripe + (fbm - 0.5) * 14 + (micro - 0.5) * 8;
          r = baseR + d;
          g = baseG + d * 0.95;
          b = baseB + d * 0.9;
          rough = 0.84 + (stripe > 0 ? -0.08 : 0.05);
          height = 0.5 + (stripe > 0 ? 0.1 : 0) + (micro - 0.5) * 0.1;
          break;
        }
        case 'metal':
        case 'brass': {
          const brush = Math.sin(u * Math.PI * 48 + fbm * 4) * 8 + (micro - 0.5) * 12;
          const patina = (fbm - 0.5) * 24;
          r = baseR + brush + patina;
          g = baseG + brush + patina * 0.9;
          b = baseB + brush + patina * 0.8;
          rough = (family === 'brass' ? 0.28 : 0.34) + (fbm - 0.5) * 0.18;
          height = 0.5 + brush * 0.015;
          break;
        }
        case 'grass':
        case 'foliage': {
          const blades = (micro - 0.5) * 34 + (fbm - 0.5) * 28;
          r = baseR + blades * 0.72;
          g = baseG + blades;
          b = baseB + blades * 0.55;
          rough = 0.84 + (fbm - 0.5) * 0.14;
          height = 0.5 + (micro - 0.5) * 0.42;
          break;
        }
        case 'sand':
        case 'soil': {
          const ripple = Math.sin(u * Math.PI * 10 + fbm * 3.2) * 10;
          const d = ripple + (fbm - 0.5) * 26 + (micro - 0.5) * 18;
          r = baseR + d;
          g = baseG + d * 0.94;
          b = baseB + d * 0.86;
          rough = 0.88 + (micro - 0.5) * 0.1;
          height = 0.5 + ripple * 0.02 + (micro - 0.5) * 0.28;
          break;
        }
        case 'asphalt':
        case 'concrete':
        case 'stone': {
          const wear = (fbm - 0.5) * 34 + (micro - 0.5) * 24;
          const speckle = micro > 0.78 ? 16 : micro < 0.22 ? -18 : 0;
          r = baseR + wear + speckle;
          g = baseG + wear + speckle;
          b = baseB + wear + speckle;
          rough = 0.82 + (fbm - 0.5) * 0.18;
          height = 0.5 + (fbm - 0.5) * 0.34 + (micro - 0.5) * 0.22;
          break;
        }
        case 'water': {
          const wave = Math.sin(u * Math.PI * 8 + fbm * 3) * 14 + Math.cos(v * Math.PI * 10) * 10;
          r = baseR + wave * 0.7;
          g = baseG + wave * 0.9;
          b = baseB + wave;
          rough = 0.14 + Math.abs(wave) * 0.005;
          height = 0.5 + wave * 0.02;
          break;
        }
        case 'plaster':
        case 'plaster_warm':
        default: {
          // Subtle trowel plaster texture + gentle crevice/grime variation
          const grime = (v < 0.15 ? -(0.15 - v) * 85 : 0) + (fbm - 0.5) * 22 + (micro - 0.5) * 12;
          r = baseR + grime;
          g = baseG + grime * 0.96;
          b = baseB + grime * 0.92;
          rough = 0.86 + (fbm - 0.5) * 0.12;
          height = 0.5 + (fbm - 0.5) * 0.2 + (micro - 0.5) * 0.14;
          break;
        }
      }

      const idx = (y * size + x) * 4;
      albedoData[idx] = clampByte(r);
      albedoData[idx + 1] = clampByte(g);
      albedoData[idx + 2] = clampByte(b);
      albedoData[idx + 3] = 255;

      const rVal = clampByte(rough * 255);
      roughData[idx] = rVal;
      roughData[idx + 1] = rVal;
      roughData[idx + 2] = rVal;
      roughData[idx + 3] = 255;

      const hVal = clampByte(height * 255);
      bumpData[idx] = hVal;
      bumpData[idx + 1] = hVal;
      bumpData[idx + 2] = hVal;
      bumpData[idx + 3] = 255;
    }
  }

  const configureTex = (data: Uint8Array, isSrgb: boolean): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  };

  const set: ProceduralPbrMapSet = {
    map: configureTex(albedoData, true),
    roughnessMap: configureTex(roughData, false),
    bumpMap: configureTex(bumpData, false),
  };
  PBR_MAP_CACHE.set(key, set);
  return set;
}

export function disposeProceduralPbrCache(): void {
  for (const set of PBR_MAP_CACHE.values()) {
    set.map.dispose();
    set.roughnessMap.dispose();
    set.bumpMap.dispose();
  }
  PBR_MAP_CACHE.clear();
}
