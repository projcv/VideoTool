import { defaultFilterVert, Filter, GlProgram, UniformGroup } from 'pixi.js';

const STICKER_OUTLINE_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputPixel;
uniform float uThickness;
uniform vec4 uColor;

void main() {
  vec2 uv = vTextureCoord;
  vec2 texel = uInputPixel.zw;
  vec4 src = texture(uTexture, uv);

  // Fast path: opaque interior pixels do not need outer border sampling
  if (src.a >= 0.995) {
    finalColor = src;
    return;
  }

  float maxA = src.a;
  float rOuter = max(1.0, uThickness);
  float rInner = rOuter * 0.55;

  // 12 outer ring samples + 8 inner ring samples for continuous sticker border on thin limbs
  for (int i = 0; i < 12; i++) {
    float ang = float(i) * 0.52359878;
    vec2 dir = vec2(cos(ang), sin(ang));
    maxA = max(maxA, texture(uTexture, uv + dir * rOuter * texel).a);
  }
  for (int j = 0; j < 8; j++) {
    float ang = float(j) * 0.78539816 + 0.39269908;
    vec2 dir = vec2(cos(ang), sin(ang));
    maxA = max(maxA, texture(uTexture, uv + dir * rInner * texel).a);
  }

  float borderMask = smoothstep(0.14, 0.52, maxA) * uColor.a;
  vec3 borderPremul = uColor.rgb * borderMask;

  // Composite premultiplied source over sticker outline
  vec3 outRgb = src.rgb + borderPremul * (1.0 - src.a);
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
      name: 'cartoon-studio-sticker-outline',
      preferredVertexPrecision: 'highp',
      preferredFragmentPrecision: 'highp',
    });
  }
  return cachedProgram;
}

/**
 * Tạo hoặc tái sử dụng bộ lọc viền trắng cắt sticker (die-cut white sticker border) 1-pass cho PixiJS v8.
 * Hoàn toàn tất định, không dùng hàm ngẫu nhiên theo thời gian thực, dùng chung GlProgram để tiết kiệm VRAM.
 */
export function createStickerOutlineFilter(
  thicknessPx = 6.5,
  colorHex = 0xffffff,
): Filter | null {
  const safeThickness = Math.max(2, Math.min(14, Math.round(thicknessPx * 2) / 2));
  const cacheKey = `${safeThickness}:${colorHex}`;
  const existing = cachedFiltersByKey.get(cacheKey);
  if (existing) return existing;

  try {
    const r = ((colorHex >> 16) & 0xff) / 255;
    const g = ((colorHex >> 8) & 0xff) / 255;
    const b = (colorHex & 0xff) / 255;

    const filter = new Filter({
      glProgram: getStickerProgram(),
      resources: {
        stickerUniforms: new UniformGroup({
          uThickness: { value: safeThickness, type: 'f32' },
          uColor: { value: new Float32Array([r, g, b, 1.0]), type: 'vec4<f32>' },
        }),
      },
      padding: Math.ceil(safeThickness) + 8,
      antialias: 'off',
      clipToViewport: false,
    });

    if (cachedFiltersByKey.size < 12) {
      cachedFiltersByKey.set(cacheKey, filter);
    }
    return filter;
  } catch {
    return null;
  }
}
