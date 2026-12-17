import { defaultFilterVert, Filter, GlProgram, UniformGroup } from 'pixi.js';

/** Total radial samples per fragment for smooth isotropic die-cut distance field (24 outer + 12 inner). */
export const STICKER_OUTLINE_SAMPLE_COUNT = 36;

const STICKER_OUTLINE_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputPixel;
uniform float uThickness;
uniform vec4 uColor;
uniform vec3 uBodyTint;
uniform vec3 uRimColor;
uniform float uRimIntensity;
uniform vec2 uRimDir;

void main() {
  vec2 uv = vTextureCoord;
  vec2 texel = uInputPixel.zw;
  vec4 src = texture(uTexture, uv);

  // Interior character body: apply subtle scene key-light tint + directional prop rim light,
  // while leaving the outer die-cut border 100% pure uColor (#FFFFFF).
  vec3 tintedSrcRgb = src.rgb * uBodyTint;

  if (uRimIntensity > 0.005 && src.a > 0.15) {
    // Detect silhouette edge facing uRimDir (towards nearest glowing prop)
    vec2 rimStep = normalize(uRimDir) * max(2.0, uThickness * 0.65) * texel;
    float edgeOutA = texture(uTexture, uv + rimStep).a;
    float edgeOutA2 = texture(uTexture, uv + rimStep * 1.75).a;
    float rimMask = smoothstep(0.92, 0.12, min(edgeOutA, edgeOutA2)) * src.a;
    tintedSrcRgb += uRimColor * (rimMask * uRimIntensity * 0.55);
  }

  // Fast path: opaque interior pixels skip outer distance field sampling
  if (src.a >= 0.995) {
    finalColor = vec4(clamp(tintedSrcRgb, 0.0, 1.0), src.a);
    return;
  }

  float rOuter = max(1.5, uThickness);
  float rMid = rOuter * 0.56;
  float minDist = rOuter + 2.0;
  float maxA = src.a;

  // 24 outer ring samples for smooth non-scalloped silhouette around fingers & sharp corners
  for (int i = 0; i < 24; i++) {
    float ang = float(i) * 0.26179939;
    vec2 dir = vec2(cos(ang), sin(ang));
    float aOut = texture(uTexture, uv + dir * rOuter * texel).a;
    if (aOut > 0.08) {
      maxA = max(maxA, aOut);
      float estD = rOuter * (1.0 - clamp(aOut, 0.0, 1.0) * 0.35);
      minDist = min(minDist, estD);
    }
  }

  // 12 staggered mid-ring samples guarantee zero gaps on thin limbs & hair strands
  for (int j = 0; j < 12; j++) {
    float ang = float(j) * 0.52359878 + 0.13089969;
    vec2 dir = vec2(cos(ang), sin(ang));
    float aMid = texture(uTexture, uv + dir * rMid * texel).a;
    if (aMid > 0.08) {
      maxA = max(maxA, aMid);
      float estD = rMid * (1.0 - clamp(aMid, 0.0, 1.0) * 0.45);
      minDist = min(minDist, estD);
    }
  }

  // Smooth distance-field anti-aliased edge falloff (no jagged steps)
  float distCoverage = smoothstep(rOuter + 0.85, rOuter - 0.85, minDist);
  float alphaCoverage = smoothstep(0.10, 0.55, maxA);
  float borderMask = clamp(max(distCoverage * alphaCoverage, alphaCoverage * 0.92), 0.0, 1.0) * uColor.a;

  // Pure #FFFFFF die-cut outline (never tinted by scene key light or prop rim)
  vec3 borderPremul = uColor.rgb * borderMask;

  // Composite premultiplied tinted character over pure white die-cut sticker outline
  vec3 outRgb = clamp(tintedSrcRgb, 0.0, 1.0) + borderPremul * (1.0 - src.a);
  float outA = clamp(src.a + borderMask * (1.0 - src.a), 0.0, 1.0);
  finalColor = vec4(outRgb, outA);
}
`;

let cachedProgram: GlProgram | null = null;
const cachedFiltersByKey = new Map<string, Filter>();

function getStickerProgram(): GlProgram {
  if (!cachedProgram) {
    cachedProgram = GlProgram.from({
      vertex: defaultFilterVert,
      fragment: STICKER_OUTLINE_FRAGMENT,
      name: 'cartoon-studio-sticker-outline-v2',
      preferredVertexPrecision: 'highp',
      preferredFragmentPrecision: 'highp',
    });
  }
  return cachedProgram;
}

export interface StickerOutlineLightingParams {
  thicknessPx?: number;
  bodyTintHex?: number;
  rimColorHex?: number;
  rimIntensity?: number;
  rimDirX?: number;
  rimDirY?: number;
}

export interface ComputedCharacterLightingTint {
  /** Subtle tinted RGB hex applied strictly to the character body (never to the #FFFFFF sticker border) */
  bodyTintHex: number;
  /** Nearest glowing prop rim color hex */
  rimColorHex: number;
  /** Rim intensity 0..0.48 */
  rimIntensity: number;
  /** Rim light direction vector in screen space (x: -1 left .. +1 right, y: -1 up .. +1 down) */
  rimDirX: number;
  rimDirY: number;
}

/**
 * Compute proportional sticker outline thickness as ~1.1% (1.0%–1.2%) of character height on screen,
 * clamped to crisp visible bounds [3.5, 16] px so wide shots aren't blobby and close-ups stay crisp.
 */
export function computeProportionalStickerOutlinePx(
  characterHeightPx: number,
  ratio = 0.011,
): number {
  const safeH = Math.max(240, Math.min(2000, characterHeightPx));
  const clampedRatio = Math.max(0.01, Math.min(0.012, ratio));
  const raw = safeH * clampedRatio;
  return Math.max(3.5, Math.min(16, Math.round(raw * 2) / 2));
}

/**
 * Compute subtle scene-harmonized body tint (blending 12%–18% of scene key light toward white)
 * plus directional rim light from the nearest active glowing prop.
 * The die-cut sticker border always stays 100% pure #FFFFFF.
 */
export function computeCharacterLightingTint(params: {
  keyColorHex: number;
  lightingPresetId?: string;
  actorScreenXNorm?: number;
  actorScreenYNorm?: number;
  glowLights?: ReadonlyArray<{
    xNorm: number;
    yNorm: number;
    colorHex: string;
    intensity?: number;
  }>;
}): ComputedCharacterLightingTint {
  const keyHex = params.keyColorHex ?? 0xffffff;
  const kr = (keyHex >> 16) & 0xff;
  const kg = (keyHex >> 8) & 0xff;
  const kb = keyHex & 0xff;

  // Keep body tint subtle so character palette stays legible while feeling lit by the room
  const preset = params.lightingPresetId ?? 'indoor_warm';
  const tintStrength =
    preset === 'night' || preset === 'candlelight' || preset === 'neon'
      ? 0.16
      : preset === 'dusk'
        ? 0.14
        : 0.11;

  const br = Math.round(255 * (1 - tintStrength) + kr * tintStrength);
  const bg = Math.round(255 * (1 - tintStrength) + kg * tintStrength);
  const bb = Math.round(255 * (1 - tintStrength) + kb * tintStrength);
  const bodyTintHex = (br << 16) | (bg << 8) | bb;

  // Find strongest / closest active prop glow light for directional inner rim
  let bestRimColorHex = 0xffe4b5;
  let bestRimIntensity = 0;
  let bestDirX = 1;
  let bestDirY = -0.25;

  const ax = params.actorScreenXNorm ?? 0.5;
  const ay = params.actorScreenYNorm ?? 0.65;
  for (const gl of params.glowLights ?? []) {
    const dx = gl.xNorm - ax;
    const dy = gl.yNorm - ay;
    const dist = Math.max(0.08, Math.hypot(dx, dy));
    const power = (gl.intensity ?? 1.0) / (0.45 + dist * 1.4);
    if (power > bestRimIntensity) {
      const clean = gl.colorHex.replace('#', '');
      const parsed = Number.parseInt(clean, 16);
      bestRimColorHex = Number.isNaN(parsed) ? 0xffe4b5 : parsed;
      bestRimIntensity = Math.min(0.48, power * 0.28);
      bestDirX = Math.abs(dx) < 0.02 ? 1 : Math.sign(dx);
      bestDirY = Math.max(-0.6, Math.min(0.4, dy));
    }
  }

  return {
    bodyTintHex,
    rimColorHex: bestRimColorHex,
    rimIntensity: Number(bestRimIntensity.toFixed(3)),
    rimDirX: Number(bestDirX.toFixed(2)),
    rimDirY: Number(bestDirY.toFixed(2)),
  };
}

function hexToRgbFloat(hex: number): [number, number, number] {
  return [
    ((hex >> 16) & 0xff) / 255,
    ((hex >> 8) & 0xff) / 255,
    (hex & 0xff) / 255,
  ];
}

/**
 * Update uniform lighting/rim/thickness parameters on an existing cached Sticker Outline Filter
 * without recreating the Filter or GlProgram.
 */
export function updateStickerOutlineFilter(
  filter: Filter,
  params: StickerOutlineLightingParams,
): void {
  const uniforms = (filter.resources as { stickerUniforms?: UniformGroup } | undefined)?.stickerUniforms?.uniforms;
  if (!uniforms) return;

  if (params.thicknessPx !== undefined) {
    const safeThickness = Math.max(2, Math.min(18, Math.round(params.thicknessPx * 2) / 2));
    uniforms.uThickness = safeThickness;
    filter.padding = Math.ceil(safeThickness) + 10;
  }
  if (params.bodyTintHex !== undefined) {
    const [r, g, b] = hexToRgbFloat(params.bodyTintHex);
    const arr = uniforms.uBodyTint as Float32Array | undefined;
    if (arr && arr.length >= 3) {
      arr[0] = r;
      arr[1] = g;
      arr[2] = b;
    }
  }
  if (params.rimColorHex !== undefined) {
    const [r, g, b] = hexToRgbFloat(params.rimColorHex);
    const arr = uniforms.uRimColor as Float32Array | undefined;
    if (arr && arr.length >= 3) {
      arr[0] = r;
      arr[1] = g;
      arr[2] = b;
    }
  }
  if (params.rimIntensity !== undefined) {
    uniforms.uRimIntensity = Math.max(0, Math.min(0.6, params.rimIntensity));
  }
  if (params.rimDirX !== undefined || params.rimDirY !== undefined) {
    const arr = uniforms.uRimDir as Float32Array | undefined;
    if (arr && arr.length >= 2) {
      if (params.rimDirX !== undefined) arr[0] = params.rimDirX;
      if (params.rimDirY !== undefined) arr[1] = params.rimDirY;
    }
  }
}

/**
 * Tạo hoặc tái sử dụng bộ lọc viền trắng cắt sticker (die-cut white sticker border) 36-mẫu mượt cho PixiJS v8.
 * Hỗ trợ nhuộm nhẹ thân nhân vật theo key light + viền phản quang (rim light) từ đạo cụ phát sáng
 * mà vẫn giữ nguyên viền cắt sticker trắng tinh khiết #FFFFFF.
 */
export function createStickerOutlineFilter(
  thicknessPx = 9.5,
  colorHex = 0xffffff,
  options?: { uncached?: boolean } & StickerOutlineLightingParams,
): Filter | null {
  const safeThickness = Math.max(2, Math.min(18, Math.round(thicknessPx * 2) / 2));
  const useCache = !options?.uncached && !options?.bodyTintHex && !options?.rimIntensity;
  const cacheKey = `${safeThickness}:${colorHex}`;
  if (useCache) {
    const existing = cachedFiltersByKey.get(cacheKey);
    if (existing) return existing;
  }

  try {
    const [r, g, b] = hexToRgbFloat(colorHex);
    const [tr, tg, tb] = hexToRgbFloat(options?.bodyTintHex ?? 0xffffff);
    const [rr, rg, rb] = hexToRgbFloat(options?.rimColorHex ?? 0xffe4b5);

    const filter = new Filter({
      glProgram: getStickerProgram(),
      resources: {
        stickerUniforms: new UniformGroup({
          uThickness: { value: safeThickness, type: 'f32' },
          uColor: { value: new Float32Array([r, g, b, 1.0]), type: 'vec4<f32>' },
          uBodyTint: { value: new Float32Array([tr, tg, tb]), type: 'vec3<f32>' },
          uRimColor: { value: new Float32Array([rr, rg, rb]), type: 'vec3<f32>' },
          uRimIntensity: { value: options?.rimIntensity ?? 0.0, type: 'f32' },
          uRimDir: { value: new Float32Array([options?.rimDirX ?? 1.0, options?.rimDirY ?? -0.25]), type: 'vec2<f32>' },
        }),
      },
      padding: Math.ceil(safeThickness) + 10,
      antialias: 'off',
      clipToViewport: false,
    });

    if (useCache && cachedFiltersByKey.size < 16) {
      cachedFiltersByKey.set(cacheKey, filter);
    }
    return filter;
  } catch {
    return null;
  }
}
