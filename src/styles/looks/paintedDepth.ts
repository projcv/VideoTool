import { Container, Graphics } from 'pixi.js';
import { createPrng, hashStringToSeed } from '../../shared/prng';
import { StylePackManifestSchema } from '../../shared/schemas';
import type { ExplainerStyleTheme, FrameStyleContext, LookAdapter } from '../types';
import { createDeterministicGlFilter, setFilterFloatUniform, setFilterVec2Uniform } from './glFilterUtils';

const PAINTED_DEPTH_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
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
  vec2 texel = uInputSize.zw;

  vec4 c0 = texture(uTexture, uv);
  if (c0.a <= 0.001) {
    finalColor = c0;
    return;
  }

  // Làm mềm nét vẽ kiểu màu vẽ tranh (painterly 5-tap blend nhẹ theo cạnh)
  vec3 cL = texture(uTexture, uv + vec2(-1.4, 0.0) * texel).rgb;
  vec3 cR = texture(uTexture, uv + vec2(1.4, 0.0) * texel).rgb;
  vec3 cU = texture(uTexture, uv + vec2(0.0, -1.4) * texel).rgb;
  vec3 cD = texture(uTexture, uv + vec2(0.0, 1.4) * texel).rgb;
  vec3 baseRgb = c0.rgb / c0.a;
  vec3 softRgb = (baseRgb * 2.4 + cL + cR + cU + cD) / 6.4;

  // Tách độ sâu mờ nhẹ vùng rìa trên/dưới (shallow depth-of-field 2.5D)
  float edgeBlurWeight = smoothstep(0.24, 0.56, length(normPos - vec2(0.5, 0.58))) * 0.42;
  vec3 rgb = mix(baseRgb, softRgb, 0.24 + edgeBlurWeight);

  // Ánh sáng ấm điện ảnh (warm highlights, cool indigo shadows)
  float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
  vec3 coolShadow = vec3(0.11, 0.13, 0.24);
  vec3 warmHighlight = vec3(1.06, 0.96, 0.84);
  rgb = mix(mix(rgb, coolShadow, 0.26), rgb * warmHighlight, smoothstep(0.18, 0.82, luma));

  // Nguồn sáng vàng ấm dịu từ góc trên-trái (đèn lồng / nắng chiều 2.5D)
  vec2 lightPos = vec2(0.22, 0.18);
  float lightDist = length((normPos - lightPos) * vec2(1.0, 1.35));
  float pulse = 0.94 + 0.06 * sin(uTimeSec * 2.1 + uSeed * 0.11);
  float warmGlow = exp(-lightDist * 2.4) * 0.20 * pulse;
  rgb += vec3(1.0, 0.78, 0.42) * warmGlow;

  // Hạt vải canvas nhẹ (tất định theo uSeed)
  float canvasGrain = (hash21(floor(px * 0.75) + vec2(uSeed * 0.17, 5.2)) - 0.5) * 0.036;
  rgb += vec3(canvasGrain);

  // Viền tối điện ảnh mềm giữ trọng tâm vào nhân vật 2D ở giữa
  vec2 centered = normPos - vec2(0.5, 0.52);
  float vig = 1.0 - smoothstep(0.18, 0.60, dot(centered, centered)) * 0.34;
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
 * Dựng lớp sàn phối cảnh 2.5D + sương chiều sâu + bụi sáng đèn lồng tất định cho look painted-depth.
 * Dùng hoàn toàn Graphics gọn nhẹ (0 RenderTexture phụ) để giữ an toàn 4GB VRAM.
 */
export function buildPaintedDepthStageLayers(params: {
  stageWidth: number;
  stageHeight: number;
  timeMs: number;
  seed: number;
  shotId: string;
}): { floorAndHaze: Container; lightMotes: Container } {
  const { stageWidth: w, stageHeight: h, timeMs, seed, shotId } = params;
  const horizonY = Math.round(h * 0.64);

  // 1. Sàn phối cảnh & sương chiều sâu (đặt giữa nền và nhân vật)
  const floorAndHaze = new Container();
  const floorG = new Graphics();

  // Dải sương ấm phía đường chân trời tạo tách lớp nền / tiền cảnh
  floorG.rect(0, horizonY - 140, w, 170).fill({ color: 0x1e1633, alpha: 0.22 });
  floorG.rect(0, horizonY - 45, w, 75).fill({ color: 0xf59e0b, alpha: 0.12 });

  // Mặt sàn phối cảnh tối ấm phía dưới
  floorG.rect(0, horizonY, w, h - horizonY).fill({ color: 0x161224, alpha: 0.28 });

  // Các tia lưới sàn hội tụ về điểm tụ (vanishing point)
  const vanishX = w * 0.5;
  const vanishY = horizonY - 40;
  for (let i = -5; i <= 5; i += 1) {
    const bottomX = vanishX + i * 240;
    floorG
      .moveTo(vanishX + i * 24, horizonY)
      .lineTo(bottomX, h)
      .stroke({ width: 2, color: 0xfde68a, alpha: 0.11 });
  }
  // Đường ngang phối cảnh thưa dần khi tiến gần mắt người xem
  const depthRows = [0.06, 0.15, 0.28, 0.45, 0.68, 0.92];
  for (const frac of depthRows) {
    const y = horizonY + (h - horizonY) * frac;
    floorG
      .moveTo(0, y)
      .lineTo(w, y)
      .stroke({ width: 1.5, color: 0xfde68a, alpha: 0.08 + frac * 0.06 });
  }
  floorAndHaze.addChild(floorG);

  // 2. Chùm sáng ấm & hạt bụi ánh sáng lơ lửng phía trước (đặt trên nhân vật)
  const lightMotes = new Container();
  const motesG = new Graphics();
  const tSec = timeMs / 1000;

  // Luồng sáng xiên mềm từ trên-trái
  motesG
    .poly([0, 0, w * 0.46, 0, w * 0.82, h * 0.85, w * 0.18, h * 0.85])
    .fill({ color: 0xfef08a, alpha: 0.055 });

  const rng = createPrng(hashStringToSeed(`${seed}:${shotId}:painted-motes`));
  for (let i = 0; i < 18; i += 1) {
    const baseX = rng.range(40, w - 40);
    const baseY = rng.range(180, h * 0.82);
    const radius = rng.range(2.2, 6.4);
    const speed = rng.range(0.35, 1.1);
    const phase = rng.range(0, Math.PI * 2);
    const mx = baseX + Math.sin(tSec * speed + phase) * 24;
    const my = baseY - ((tSec * 18 * speed + phase * 30) % 220) + 110;
    const alpha = 0.16 + 0.18 * (0.5 + 0.5 * Math.sin(tSec * 1.9 + phase));
    motesG.circle(mx, my, radius).fill({ color: 0xfde68a, alpha });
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
