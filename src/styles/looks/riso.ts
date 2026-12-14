import { StylePackManifestSchema } from '../../shared/schemas';
import type { ExplainerStyleTheme, FrameStyleContext, LookAdapter } from '../types';
import { createDeterministicGlFilter, setFilterFloatUniform, setFilterVec2Uniform } from './glFilterUtils';

const RISO_PRINT_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uSeed;
uniform float uBoilStep;
uniform vec2 uViewportSize;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = vTextureCoord;
  vec2 px = gl_FragCoord.xy;
  vec2 normPos = clamp(px / max(uViewportSize, vec2(1.0)), 0.0, 1.0);
  vec2 texel = uInputSize.zw;

  // Lệch bản mực Risograph nhẹ (~2.2px ở 1080p, tự tỉ lệ theo kích thước khung hình)
  float scalePx = max(1.0, uViewportSize.x / 460.0);
  float jitter = (hash21(vec2(uBoilStep, uSeed * 0.19)) - 0.5) * 0.35;
  vec2 offR = vec2(1.35 + jitter, -0.9) * scalePx * texel;
  vec2 offG = vec2(-0.55, 0.65 - jitter) * scalePx * texel;
  vec2 offB = vec2(-1.25, 1.05 + jitter) * scalePx * texel;

  vec4 cCenter = texture(uTexture, uv);
  if (cCenter.a <= 0.001) {
    finalColor = cCenter;
    return;
  }

  float r = texture(uTexture, uv + offR).r;
  float g = texture(uTexture, uv + offG).g;
  float b = texture(uTexture, uv + offB).b;
  vec3 rgb = vec3(r, g, b) / max(cCenter.a, 0.001);

  // Chấm lưới halftone xoay 45 độ đặc trưng của máy in Risograph
  float dotFreq = max(4.0, uViewportSize.x / 170.0);
  mat2 rot45 = mat2(0.7071, -0.7071, 0.7071, 0.7071);
  vec2 gridUv = fract((rot45 * px) / dotFreq) - 0.5;
  float dotDist = length(gridUv);
  float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
  float dotRadius = mix(0.46, 0.12, clamp(luma, 0.0, 1.0));
  float halftone = smoothstep(dotRadius - 0.10, dotRadius + 0.10, dotDist);

  // Pha màu 3 bản mực đậu nành (Teal #00A99D, Hồng huỳnh quang #FF4D6D, Vàng nghệ #F4B942) trên giấy kem
  vec3 paperCream = vec3(0.968, 0.945, 0.890);
  vec3 inkTeal = vec3(0.0, 0.663, 0.616);
  vec3 inkPink = vec3(1.0, 0.302, 0.427);
  vec3 inkYellow = vec3(0.957, 0.725, 0.259);

  float cInk = clamp(1.0 - rgb.r, 0.0, 1.0);
  float mInk = clamp(1.0 - rgb.g, 0.0, 1.0);
  float yInk = clamp(1.0 - rgb.b, 0.0, 1.0);

  // Trộn trừ mực trên nền giấy không tráng phủ (giữ 58% màu gốc để nhận diện nhân vật rõ ràng)
  vec3 risoSub = paperCream;
  risoSub *= mix(vec3(1.0), inkTeal, cInk * 0.78);
  risoSub *= mix(vec3(1.0), inkPink, mInk * 0.74);
  risoSub *= mix(vec3(1.0), inkYellow, yInk * 0.68);
  rgb = mix(rgb, risoSub, 0.48);

  // Áp nhẹ chấm halftone vào vùng trung gian và hạt giấy in
  float midWeight = 1.0 - abs(luma - 0.5) * 1.4;
  rgb *= 1.0 - (1.0 - halftone) * clamp(midWeight, 0.15, 0.85) * 0.13;

  float grain = (hash21(floor(px * 0.9) + vec2(uBoilStep * 3.1, uSeed * 0.23)) - 0.5) * 0.065;
  rgb += vec3(grain);

  // Viền mờ nhẹ đặc trưng bản in
  vec2 centered = normPos - 0.5;
  float vig = 1.0 - smoothstep(0.20, 0.58, dot(centered, centered)) * 0.18;
  rgb = clamp(rgb * vig, 0.0, 1.0);

  finalColor = vec4(rgb * cCenter.a, cCenter.a);
}
`;

export const RISO_MANIFEST = StylePackManifestSchema.parse({
  id: 'riso',
  kind: 'look',
  name: 'In Risograph 3 bản mực',
  description:
    'Hiệu ứng in ấn Risograph gồm 3 bản mực lệch register nhẹ, chấm lưới halftone 45° và hạt giấy mỹ thuật.',
  slot: 'exclusive',
  sceneTypes: ['story', 'explainer', 'data', 'title', 'transition'],
  conflictsWith: [],
  pairsWellWith: ['camera-dynamic-basic', 'caption-karaoke', 'music-upbeat-story'],
  requires: [],
  limitations: ['Chấm halftone nhẹ có thể làm mềm các đường nét rất mảnh ở chữ kích thước nhỏ.'],
  params: {
    postFilterPasses: 1,
    boilFrames: 2,
    plates: 3,
  },
  preview: {
    accentHex: '#EC4899',
    sampleBackgroundId: 'cafe',
    badge: 'Tầng 1',
  },
  license: {
    spdx: 'MIT',
    attribution: 'Inspired by cth9191/animate riso 3-ink print style (Copyright 2026 cth9191)',
    sourceUrl: 'https://github.com/cth9191/animate',
  },
});

export const RISO_EXPLAINER_THEME: ExplainerStyleTheme = {
  cardFill: 0xf7f1e3,
  cardAlpha: 0.96,
  cardBorder: 0xff4d6d,
  cardBorderAlpha: 0.92,
  cardRadius: 14,
  shadowColor: 0x1d2b53,
  shadowAlpha: 0.35,
  titleColor: 0x1d2b53,
  labelColor: 0x334155,
  trackFill: 0xe6dcc8,
  seriesColors: [0x00a99d, 0xff4d6d, 0xf4b942, 0x1d2b53, 0x7e57c2],
  fontUi: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
  fontMono: 'JetBrains Mono, monospace',
};

function applyRisoPostProcess(
  world: Parameters<NonNullable<LookAdapter['applyWorldPostProcess']>>[0],
  ctx: FrameStyleContext,
): void {
  const filterKey = 'look:riso:main';
  const createFilter = () =>
    createDeterministicGlFilter({
      name: 'riso-print-filter',
      fragment: RISO_PRINT_FRAGMENT,
      uniforms: {
        uSeed: { value: ctx.seed % 997, type: 'f32' },
        uBoilStep: { value: ctx.boilStep, type: 'f32' },
        uViewportSize: { value: new Float32Array([ctx.stageWidth, ctx.stageHeight]), type: 'vec2<f32>' },
      },
    });

  const filter = ctx.cache ? ctx.cache.getOrCreateFilter(filterKey, createFilter) : createFilter();
  setFilterFloatUniform(filter, 'uSeed', (ctx.seed % 997) + 1);
  setFilterFloatUniform(filter, 'uBoilStep', ctx.boilStep);
  setFilterVec2Uniform(filter, 'uViewportSize', ctx.stageWidth, ctx.stageHeight);
  world.filters = [filter];
}

export const RISO_LOOK_ADAPTER: LookAdapter = {
  manifest: RISO_MANIFEST,
  tier: 1,
  defaultCaptionStyle: 'bold-outline',
  defaultInterLookTransition: 'color-flash',
  explainerTheme: RISO_EXPLAINER_THEME,
  applyWorldPostProcess: applyRisoPostProcess,
};
