import { StylePackManifestSchema } from '../../shared/schemas';
import type { ExplainerStyleTheme, FrameStyleContext, LookAdapter } from '../types';
import { createDeterministicGlFilter, setFilterFloatUniform, setFilterVec2Uniform } from './glFilterUtils';

const PAPER_CUT_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform float uSeed;
uniform float uBoilStep;
uniform vec2 uViewportSize;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 uv = vTextureCoord;
  vec2 px = gl_FragCoord.xy;
  vec2 normPos = clamp(px / max(uViewportSize, vec2(1.0)), 0.0, 1.0);
  vec2 texel = uInputSize.zw;

  // Rung mép giấy nhẹ theo nhịp 2 khung hình (boil on 2s), hoàn toàn tất định theo uSeed + uBoilStep
  float boilAngle = uBoilStep * 1.61803 + uSeed * 0.017;
  float waveX = sin(normPos.y * 28.0 + boilAngle) * 0.45 + (valueNoise(normPos * 18.0 + uBoilStep * 0.37) - 0.5) * 0.9;
  float waveY = cos(normPos.x * 24.0 - boilAngle * 0.8) * 0.45 + (valueNoise(normPos * 18.0 + 13.7 + uBoilStep * 0.29) - 0.5) * 0.9;
  vec2 paperUv = uv + vec2(waveX, waveY) * texel * 1.15;

  vec4 base = texture(uTexture, paperUv);
  if (base.a <= 0.001) {
    finalColor = base;
    return;
  }
  vec3 rgb = base.rgb / base.a;

  // Phát hiện cạnh cắt giấy nhẹ (directional emboss từ ánh sáng phía trên-trái)
  vec3 tl = texture(uTexture, paperUv + vec2(-1.6, -1.6) * texel).rgb;
  vec3 br = texture(uTexture, paperUv + vec2(2.2, 2.6) * texel).rgb;
  float lumaC = dot(rgb, vec3(0.299, 0.587, 0.114));
  float lumaTL = dot(tl, vec3(0.299, 0.587, 0.114));
  float lumaBR = dot(br, vec3(0.299, 0.587, 0.114));
  float edgeHighlight = clamp((lumaC - lumaTL) * 0.32, -0.05, 0.09);
  float edgeShadow = clamp((lumaBR - lumaC) * 0.34, -0.07, 0.06);

  // Hạt sợi giấy mỹ thuật ấm áp
  float fineGrain = hash21(floor(px * 0.85) + vec2(uSeed * 0.13, 7.1)) - 0.5;
  float fiber = valueNoise(px * 0.085 + vec2(uSeed * 0.07, 3.3)) - 0.5;
  float paperTex = fineGrain * 0.048 + fiber * 0.042;

  // Ám giấy kem nhẹ & giảm nhẹ độ bão hòa gắt để ra chất giấy thủ công
  vec3 warmPaper = vec3(0.985, 0.955, 0.895);
  float gray = dot(rgb, vec3(0.299, 0.587, 0.114));
  rgb = mix(vec3(gray), rgb, 0.90);
  rgb = mix(rgb, rgb * warmPaper + vec3(0.025, 0.02, 0.01), 0.34);
  rgb += vec3(edgeHighlight - edgeShadow) + vec3(paperTex);

  // Viền tối mềm kiểu ánh đèn bàn thủ công (vignette)
  vec2 centered = normPos - 0.5;
  float dist = dot(centered, centered);
  float vig = 1.0 - smoothstep(0.16, 0.54, dist) * 0.22;
  rgb = clamp(rgb * vig, 0.0, 1.0);

  finalColor = vec4(rgb * base.a, base.a);
}
`;

export const PAPER_CUT_MANIFEST = StylePackManifestSchema.parse({
  id: 'paper-cut',
  kind: 'look',
  name: 'Giấy cắt lớp (Paper-cut)',
  description:
    'Chất liệu giấy thủ công cắt lớp ấm áp với hạt sợi giấy, ánh sáng mép nổi nhẹ và nhịp rung 2 khung hình tất định.',
  slot: 'exclusive',
  sceneTypes: ['story', 'explainer', 'data', 'title', 'transition'],
  conflictsWith: [],
  pairsWellWith: ['caption-paper-tag', 'camera-dynamic-basic', 'music-upbeat-story'],
  requires: [],
  limitations: [],
  params: {
    postFilterPasses: 1,
    boilFrames: 2,
  },
  preview: {
    accentHex: '#F59E0B',
    sampleBackgroundId: 'living-room',
    badge: 'Tầng 1',
  },
  license: {
    spdx: 'MIT',
    attribution: 'Inspired by cth9191/animate cut-paper style (Copyright 2026 cth9191)',
    sourceUrl: 'https://github.com/cth9191/animate',
  },
});

export const PAPER_CUT_EXPLAINER_THEME: ExplainerStyleTheme = {
  cardFill: 0xfaf3e0,
  cardAlpha: 0.97,
  cardBorder: 0x334155,
  cardBorderAlpha: 0.9,
  cardRadius: 16,
  shadowColor: 0x1e293b,
  shadowAlpha: 0.34,
  titleColor: 0x1e293b,
  labelColor: 0x334155,
  trackFill: 0xe7dcc3,
  seriesColors: [0xe05a47, 0x2a9d8f, 0xd97706, 0x3b6ea5, 0x8b5cf6],
  fontUi: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
  fontMono: 'JetBrains Mono, monospace',
};

function applyPaperCutPostProcess(world: Parameters<NonNullable<LookAdapter['applyWorldPostProcess']>>[0], ctx: FrameStyleContext): void {
  const filterKey = 'look:paper-cut:main';
  const createFilter = () =>
    createDeterministicGlFilter({
      name: 'paper-cut-filter',
      fragment: PAPER_CUT_FRAGMENT,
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

export const PAPER_CUT_LOOK_ADAPTER: LookAdapter = {
  manifest: PAPER_CUT_MANIFEST,
  tier: 1,
  defaultCaptionStyle: 'paper-tag',
  defaultInterLookTransition: 'paper-wipe',
  explainerTheme: PAPER_CUT_EXPLAINER_THEME,
  getDrawContext: (ctx) => ({
    lookId: 'paper-cut',
    strokeColor: 0x1e293b,
    strokeScale: 1.12,
    lineJitterPx: 0.9,
    boilStep: ctx.boilStep,
    seed: ctx.seed,
    dropShadow: {
      offsetX: 10,
      offsetY: 12,
      color: 0x0f172a,
      alpha: 0.26,
    },
    paperRimWidth: 6,
    paperRimColor: 0xfaf3e0,
  }),
  applyWorldPostProcess: applyPaperCutPostProcess,
};
