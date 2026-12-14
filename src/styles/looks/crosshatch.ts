import { StylePackManifestSchema } from '../../shared/schemas';
import type { ExplainerStyleTheme, FrameStyleContext, LookAdapter } from '../types';
import { createDeterministicGlFilter, setFilterFloatUniform, setFilterVec2Uniform } from './glFilterUtils';

const CROSSHATCH_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uSeed;
uniform float uBoilStep;
uniform vec2 uViewportSize;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = vTextureCoord;
  vec2 px = gl_FragCoord.xy;
  vec2 texel = uInputSize.zw;

  vec4 base = texture(uTexture, uv);
  if (base.a <= 0.001) {
    finalColor = base;
    return;
  }
  vec3 rgb = base.rgb / base.a;
  float luma = dot(rgb, vec3(0.299, 0.587, 0.114));

  // Phát hiện nét viền mực (edge detection 4 hướng)
  vec3 lC = texture(uTexture, uv + vec2(-1.2, 0.0) * texel).rgb;
  vec3 rC = texture(uTexture, uv + vec2(1.2, 0.0) * texel).rgb;
  vec3 uC = texture(uTexture, uv + vec2(0.0, -1.2) * texel).rgb;
  vec3 dC = texture(uTexture, uv + vec2(0.0, 1.2) * texel).rgb;
  float edge = length(lC - rC) + length(uC - dC);
  float inkEdge = smoothstep(0.18, 0.52, edge);

  // Nét gạch chéo bút mực theo 3 cấp độ tối, tự tỉ lệ theo chiều rộng khung hình
  float spacing = max(4.5, uViewportSize.x / 135.0);
  float jitter = (hash21(vec2(floor(px.y / 14.0), uBoilStep + uSeed * 0.13)) - 0.5) * 0.7;

  float diagA = abs(fract((px.x + px.y + jitter) / spacing) - 0.5);
  float diagB = abs(fract((px.x - px.y - jitter) / spacing) - 0.5);
  float horiz = abs(fract((px.y + jitter) / (spacing * 1.15)) - 0.5);

  float hatch1 = (luma < 0.72) ? (1.0 - smoothstep(0.06, 0.16, diagA)) : 0.0;
  float hatch2 = (luma < 0.48) ? (1.0 - smoothstep(0.06, 0.16, diagB)) : 0.0;
  float hatch3 = (luma < 0.26) ? (1.0 - smoothstep(0.06, 0.15, horiz)) : 0.0;
  float hatchInk = clamp(hatch1 * 0.36 + hatch2 * 0.34 + hatch3 * 0.32, 0.0, 0.72);

  // Nền sổ tay kem ngà + giữ màu nước nhẹ từ nhân vật/bối cảnh để vẫn dễ nhận diện
  vec3 sketchPaper = vec3(0.984, 0.968, 0.935);
  vec3 inkColor = vec3(0.11, 0.14, 0.22);
  vec3 watercolorTint = mix(vec3(luma), rgb, 0.62);
  vec3 tinted = mix(sketchPaper * (0.45 + 0.55 * luma), watercolorTint * sketchPaper, 0.66);

  // Gộp nét gạch chéo & nét viền bút mực
  tinted = mix(tinted, inkColor, clamp(hatchInk * 0.62 + inkEdge * 0.78, 0.0, 0.88));

  // Hạt giấy sổ tay nhẹ
  float grain = (hash21(floor(px * 0.85) + vec2(uSeed * 0.21, 9.7)) - 0.5) * 0.04;
  tinted = clamp(tinted + vec3(grain), 0.0, 1.0);

  finalColor = vec4(tinted * base.a, base.a);
}
`;

export const CROSSHATCH_MANIFEST = StylePackManifestSchema.parse({
  id: 'crosshatch',
  kind: 'look',
  name: 'Phác thảo bút mực (Crosshatch)',
  description:
    'Nét vẽ bút mực gạch chéo trên giấy sổ tay ngà kem kết hợp màu nước nhẹ, mang phong vị minh họa sách báo.',
  slot: 'exclusive',
  sceneTypes: ['story', 'explainer', 'data', 'title', 'transition'],
  conflictsWith: [],
  pairsWellWith: ['caption-paper-tag', 'camera-documentary-drift', 'music-lofi-daily'],
  requires: [],
  limitations: ['Nét gạch chéo mảnh có thể làm giảm độ bão hòa của màu áo quá nhạt.'],
  params: {
    postFilterPasses: 1,
    boilFrames: 2,
  },
  preview: {
    accentHex: '#64748B',
    sampleBackgroundId: 'street-cafe',
    badge: 'Tầng 2',
  },
  license: {
    spdx: 'MIT',
    attribution: 'Inspired by cth9191/animate crosshatch ink style (Copyright 2026 cth9191)',
    sourceUrl: 'https://github.com/cth9191/animate',
  },
});

export const CROSSHATCH_EXPLAINER_THEME: ExplainerStyleTheme = {
  cardFill: 0xfbf8f1,
  cardAlpha: 0.97,
  cardBorder: 0x1e293b,
  cardBorderAlpha: 0.94,
  cardRadius: 10,
  shadowColor: 0x0f172a,
  shadowAlpha: 0.26,
  titleColor: 0x0f172a,
  labelColor: 0x334155,
  trackFill: 0xe2e8f0,
  seriesColors: [0x1e3a8a, 0xb91c1c, 0x047857, 0xb45309, 0x475569],
  fontUi: 'Noto Serif, Georgia, Be Vietnam Pro, serif',
  fontMono: 'JetBrains Mono, monospace',
};

function applyCrosshatchPostProcess(
  world: Parameters<NonNullable<LookAdapter['applyWorldPostProcess']>>[0],
  ctx: FrameStyleContext,
): void {
  const filterKey = 'look:crosshatch:main';
  const createFilter = () =>
    createDeterministicGlFilter({
      name: 'crosshatch-filter',
      fragment: CROSSHATCH_FRAGMENT,
      uniforms: {
        uSeed: { value: (ctx.seed % 997) + 1, type: 'f32' },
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

export const CROSSHATCH_LOOK_ADAPTER: LookAdapter = {
  manifest: CROSSHATCH_MANIFEST,
  tier: 2,
  defaultCaptionStyle: 'paper-tag',
  defaultInterLookTransition: 'paper-wipe',
  explainerTheme: CROSSHATCH_EXPLAINER_THEME,
  applyWorldPostProcess: applyCrosshatchPostProcess,
};
