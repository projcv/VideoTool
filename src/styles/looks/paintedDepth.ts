import { Container, Graphics } from 'pixi.js';
import { createPrng, hashStringToSeed } from '../../shared/prng';
import { StylePackManifestSchema } from '../../shared/schemas';
import type { ExplainerStyleTheme, FrameStyleContext, LookAdapter } from '../types';
import { createDeterministicGlFilter, setFilterFloatUniform, setFilterVec2Uniform } from './glFilterUtils';

const PAINTED_DEPTH_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputPixel;
uniform float uSeed;
uniform float uTimeSec;
uniform vec2 uViewportSize;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = vTextureCoord;
  vec2 px = gl_FragCoord.xy;
  vec2 normPos = clamp(px / max(uViewportSize, vec2(1.0)), 0.0, 1.0);
  vec2 texel = uInputPixel.zw;

  vec4 c0 = texture(uTexture, uv);
  if (c0.a <= 0.001) {
    finalColor = c0;
    return;
  }

  // Painterly 5-tap edge soften
  vec3 cL = texture(uTexture, uv + vec2(-1.4, 0.0) * texel).rgb;
  vec3 cR = texture(uTexture, uv + vec2(1.4, 0.0) * texel).rgb;
  vec3 cU = texture(uTexture, uv + vec2(0.0, -1.4) * texel).rgb;
  vec3 cD = texture(uTexture, uv + vec2(0.0, 1.4) * texel).rgb;
  vec3 baseRgb = c0.rgb / c0.a;
  vec3 softRgb = (baseRgb * 2.4 + cL + cR + cU + cD) / 6.4;

  // Shallow edge depth blur
  float edgeBlurWeight = smoothstep(0.24, 0.56, length(normPos - vec2(0.5, 0.58))) * 0.42;
  vec3 rgb = mix(baseRgb, softRgb, 0.24 + edgeBlurWeight);

  // Subtle studio 3-point tonal depth (cool shadows + warm key highlights)
  float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
  vec3 deepShadow = rgb * vec3(0.91, 0.94, 1.03);
  vec3 softHighlight = rgb * vec3(1.04, 1.01, 0.95);
  rgb = mix(deepShadow, softHighlight, smoothstep(0.18, 0.85, luma));

  // Selective soft highlight bloom (emulates Stage3D UnrealBloomPass on bright accents)
  vec3 b1 = texture(uTexture, uv + vec2( 2.8,  2.8) * texel).rgb;
  vec3 b2 = texture(uTexture, uv + vec2(-2.8,  2.8) * texel).rgb;
  vec3 b3 = texture(uTexture, uv + vec2( 2.8, -2.8) * texel).rgb;
  vec3 b4 = texture(uTexture, uv + vec2(-2.8, -2.8) * texel).rgb;
  vec3 bloomAvg = (b1 + b2 + b3 + b4) * 0.25;
  float bloomLuma = dot(bloomAvg, vec3(0.299, 0.587, 0.114));
  float bloomMask = smoothstep(0.68, 0.95, bloomLuma);
  rgb = clamp(rgb + bloomAvg * bloomMask * 0.16, 0.0, 1.0);

  // Deterministic subtle canvas grain
  float canvasGrain = (hash21(floor(px * 0.75) + vec2(uSeed * 0.17, 5.2)) - 0.5) * 0.026;
  rgb += vec3(canvasGrain);

  // Soft neutral cinematic vignette
  vec2 centered = normPos - vec2(0.5, 0.52);
  float vig = 1.0 - smoothstep(0.24, 0.68, dot(centered, centered)) * 0.24;
  rgb = clamp(rgb * vig, 0.0, 1.0);

  finalColor = vec4(rgb * c0.a, c0.a);
}
`;

export const PAINTED_DEPTH_MANIFEST = StylePackManifestSchema.parse({
  id: 'painted-depth',
  kind: 'look',
  name: 'Tranh vẽ chiều sâu 2.5D',
  description:
    'Nhân vật 2D nổi khối trong không gian tranh vẽ 2.5D nhiều lớp: sàn phối cảnh, parallax theo máy quay, ánh sáng đèn ấm và bóng đổ dưới chân.',
  slot: 'exclusive',
  sceneTypes: ['story', 'explainer', 'data', 'title', 'transition'],
  conflictsWith: [],
  pairsWellWith: ['camera-documentary-drift', 'caption-karaoke', 'music-warm-ambient'],
  requires: [],
  limitations: ['Nặng GPU hơn classic (ngân sách ≤ 2,5x, vẫn giữ 1 pass shader tái sử dụng).'],
  params: {
    postFilterPasses: 1,
    parallaxEnabled: true,
    perspectiveFloor: true,
  },
  preview: {
    accentHex: '#A855F7',
    sampleBackgroundId: 'living-room',
    badge: 'Tầng 3 · 2.5D',
  },
  license: {
    spdx: 'MIT',
    attribution: 'Inspired by fahniazz/claude-shorts-skills 2D-in-3D painted diorama style',
    sourceUrl: 'https://github.com/fahniazz/claude-shorts-skills',
  },
});

export const PAINTED_DEPTH_EXPLAINER_THEME: ExplainerStyleTheme = {
  cardFill: 0x1b1726,
  cardAlpha: 0.94,
  cardBorder: 0xf59e0b,
  cardBorderAlpha: 0.85,
  cardRadius: 18,
  shadowColor: 0x05030a,
  shadowAlpha: 0.52,
  titleColor: 0xfef3c7,
  labelColor: 0xe2e8f0,
  trackFill: 0x2c243d,
  seriesColors: [0xf59e0b, 0x38bdf8, 0xc084fc, 0x34d399, 0xfb7185],
  fontUi: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
  fontMono: 'JetBrains Mono, monospace',
};

/**
 * Dựng lớp sàn phối cảnh 2.5D + sương chiều sâu + bụi sáng điện ảnh tất định cho look painted-depth.
 * Dùng hoàn toàn Graphics gọn nhẹ (0 RenderTexture phụ) để giữ an toàn 4GB VRAM.
 */
export function buildPaintedDepthStageLayers(params: {
  stageWidth: number;
  stageHeight: number;
  timeMs: number;
  seed: number;
  shotId: string;
  horizonY?: number;
}): { floorAndHaze: Container; lightMotes: Container } {
  const { stageWidth: w, stageHeight: h, timeMs, seed, shotId } = params;
  const horizonY = params.horizonY ?? Math.round(h * 0.64);

  // 1. Sàn phối cảnh & sương chiều sâu nhiều tầng mềm (đặt giữa nền và nhân vật)
  const floorAndHaze = new Container();
  const floorG = new Graphics();

  // Dải sương khí quyển chuyển êm quanh đường chân trời (không tạo vạch cứng)
  const hazeBands = 6;
  for (let b = 0; b < hazeBands; b += 1) {
    const frac = b / (hazeBands - 1);
    const bandH = 38 + frac * 110;
    const alpha = (1 - frac * 0.72) * 0.032;
    floorG.rect(0, horizonY - bandH * 0.7, w, bandH).fill({ color: 0x1e1b38, alpha });
  }

  // Mặt sàn phối cảnh tối dịu phía dưới
  floorG.rect(0, horizonY, w, h - horizonY).fill({ color: 0x141224, alpha: 0.18 });

  // Các tia lưới sàn hội tụ mảnh về điểm tụ
  const vanishX = w * 0.5;
  for (let i = -5; i <= 5; i += 1) {
    const bottomX = vanishX + i * 240;
    floorG
      .moveTo(vanishX + i * 24, horizonY)
      .lineTo(bottomX, h)
      .stroke({ width: 1.5, color: 0xe2e8f0, alpha: 0.065 });
  }
  const depthRows = [0.06, 0.15, 0.28, 0.45, 0.68, 0.92];
  for (const frac of depthRows) {
    const y = horizonY + (h - horizonY) * frac;
    floorG
      .moveTo(0, y)
      .lineTo(w, y)
      .stroke({ width: 1.2, color: 0xe2e8f0, alpha: 0.045 + frac * 0.04 });
  }
  floorAndHaze.addChild(floorG);

  // 2. Hạt bụi bokeh ánh sáng mềm lơ lửng (KHÔNG vẽ mảng đa giác tia sáng cạnh cứng giả)
  const lightMotes = new Container();
  const motesG = new Graphics();
  const tSec = timeMs / 1000;

  const rng = createPrng(hashStringToSeed(`${seed}:${shotId}:painted-motes`));
  for (let i = 0; i < 16; i += 1) {
    const baseX = rng.range(50, w - 50);
    const baseY = rng.range(200, h * 0.8);
    const radius = rng.range(1.8, 4.4);
    const speed = rng.range(0.35, 1.0);
    const phase = rng.range(0, Math.PI * 2);
    const mx = baseX + Math.sin(tSec * speed + phase) * 22;
    const my = baseY - ((tSec * 16 * speed + phase * 30) % 210) + 105;
    const alpha = 0.12 + 0.16 * (0.5 + 0.5 * Math.sin(tSec * 1.8 + phase));
    // Quầng bokeh mềm nhiều lớp đồng tâm
    motesG.circle(mx, my, radius * 2.8).fill({ color: 0xfef3c7, alpha: alpha * 0.18 });
    motesG.circle(mx, my, radius * 1.6).fill({ color: 0xfef9c3, alpha: alpha * 0.4 });
    motesG.circle(mx, my, radius).fill({ color: 0xffffff, alpha: alpha * 0.85 });
  }
  lightMotes.addChild(motesG);

  return { floorAndHaze, lightMotes };
}

function applyPaintedDepthPostProcess(
  world: Parameters<NonNullable<LookAdapter['applyWorldPostProcess']>>[0],
  ctx: FrameStyleContext,
): void {
  const filterKey = 'look:painted-depth:main';
  const createFilter = () =>
    createDeterministicGlFilter({
      name: 'painted-depth-filter',
      fragment: PAINTED_DEPTH_FRAGMENT,
      uniforms: {
        uSeed: { value: (ctx.seed % 997) + 1, type: 'f32' },
        uTimeSec: { value: ctx.timeMs / 1000, type: 'f32' },
        uViewportSize: { value: new Float32Array([ctx.stageWidth, ctx.stageHeight]), type: 'vec2<f32>' },
      },
    });

  const filter = ctx.cache ? ctx.cache.getOrCreateFilter(filterKey, createFilter) : createFilter();
  setFilterFloatUniform(filter, 'uSeed', (ctx.seed % 997) + 1);
  setFilterFloatUniform(filter, 'uTimeSec', ctx.timeMs / 1000);
  setFilterVec2Uniform(filter, 'uViewportSize', ctx.stageWidth, ctx.stageHeight);
  world.filters = [filter];
}

export const PAINTED_DEPTH_LOOK_ADAPTER: LookAdapter = {
  manifest: PAINTED_DEPTH_MANIFEST,
  tier: 3,
  defaultCaptionStyle: 'karaoke',
  defaultInterLookTransition: 'fade',
  explainerTheme: PAINTED_DEPTH_EXPLAINER_THEME,
  getDrawContext: (ctx) => ({
    lookId: 'painted-depth',
    strokeColor: 0x1e1633,
    strokeScale: 1.05,
    lineJitterPx: 0,
    boilStep: ctx.boilStep,
    seed: ctx.seed,
    dropShadow: {
      offsetX: 0,
      offsetY: 16,
      color: 0x05030a,
      alpha: 0.42,
    },
  }),
  applyWorldPostProcess: applyPaintedDepthPostProcess,
};
