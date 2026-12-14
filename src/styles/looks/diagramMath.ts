import { StylePackManifestSchema } from '../../shared/schemas';
import type { ExplainerStyleTheme, FrameStyleContext, LookAdapter } from '../types';
import { createDeterministicGlFilter, setFilterVec2Uniform } from './glFilterUtils';

const DIAGRAM_MATH_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec2 uViewportSize;

void main() {
  vec4 base = texture(uTexture, vTextureCoord);
  if (base.a <= 0.001) {
    finalColor = base;
    return;
  }
  vec3 rgb = base.rgb / base.a;
  vec2 px = gl_FragCoord.xy;
  vec2 normPos = clamp(px / max(uViewportSize, vec2(1.0)), 0.0, 1.0);

  // Chuyển nền về không gian bảng tối obsidian (#0E0E10) trong khi giữ nét & điểm nhấn sắc nét
  float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
  float maxC = max(rgb.r, max(rgb.g, rgb.b));
  float minC = min(rgb.r, min(rgb.g, rgb.b));
  float sat = maxC - minC;

  vec3 obsidian = vec3(0.055, 0.062, 0.078);
  vec3 coolShift = rgb * vec3(0.84, 0.93, 1.04);
  // Nền ít bão hòa được kéo sâu về tông bảng tối, giữ nguyên chi tiết có màu nhấn
  float darkMix = clamp((1.0 - sat * 1.45) * 0.52, 0.10, 0.54);
  rgb = mix(coolShift, mix(obsidian, coolShift * 0.45, luma), darkMix);

  // Lưới tọa độ kỹ thuật Manim (lưới chính & lưới phụ tỉ lệ theo chiều rộng khung hình)
  float majorStep = max(24.0, uViewportSize.x / 10.0);
  float minorStep = majorStep * 0.25;
  vec2 majorDist = abs(fract(px / majorStep + 0.5) - 0.5) * majorStep;
  vec2 minorDist = abs(fract(px / minorStep + 0.5) - 0.5) * minorStep;

  float majorLine = 1.0 - smoothstep(0.6, 1.4, min(majorDist.x, majorDist.y));
  float minorLine = 1.0 - smoothstep(0.4, 1.1, min(minorDist.x, minorDist.y));
  vec3 gridCyan = vec3(0.161, 0.671, 0.792); // #29ABCA
  rgb = mix(rgb, gridCyan, minorLine * 0.045 + majorLine * 0.115);

  // Đường khung biên mảnh kiểu bảng sơ đồ kỹ thuật
  vec2 edgeDist = min(normPos, 1.0 - normPos) * uViewportSize;
  float frameInset = max(8.0, uViewportSize.x * 0.022);
  float borderBand = 1.0 - smoothstep(0.5, 1.8, abs(min(edgeDist.x, edgeDist.y) - frameInset));
  rgb = mix(rgb, gridCyan, borderBand * 0.26);

  // Nhẹ nhàng tối góc để tập trung vào biểu đồ & nhân vật trung tâm
  vec2 centered = normPos - 0.5;
  float vig = 1.0 - smoothstep(0.18, 0.58, dot(centered, centered)) * 0.26;
  rgb = clamp(rgb * vig, 0.0, 1.0);

  finalColor = vec4(rgb * base.a, base.a);
}
`;

export const DIAGRAM_MATH_MANIFEST = StylePackManifestSchema.parse({
  id: 'diagram-math',
  kind: 'look',
  name: 'Bảng sơ đồ & Toán học',
  description:
    'Nền bảng tối sắc nét với lưới tọa độ xanh Manim (#29ABCA), lý tưởng cho cảnh giải thích nguyên lý, biểu đồ và số liệu.',
  slot: 'exclusive',
  sceneTypes: ['story', 'explainer', 'data', 'title', 'transition'],
  conflictsWith: ['camera-punchy-shorts'],
  pairsWellWith: ['caption-math-plate', 'camera-documentary-drift', 'music-warm-ambient'],
  requires: [],
  limitations: [],
  params: {
    postFilterPasses: 1,
    gridColor: '#29ABCA',
  },
  preview: {
    accentHex: '#29ABCA',
    sampleBackgroundId: 'studio-board',
    badge: 'Tầng 1',
  },
  license: {
    spdx: 'MIT',
    attribution: 'Inspired by cth9191/animate math style (Copyright 2026 cth9191)',
    sourceUrl: 'https://github.com/cth9191/animate',
  },
});

export const DIAGRAM_MATH_EXPLAINER_THEME: ExplainerStyleTheme = {
  cardFill: 0x0e0e10,
  cardAlpha: 0.96,
  cardBorder: 0x29abca,
  cardBorderAlpha: 0.9,
  cardRadius: 12,
  shadowColor: 0x000000,
  shadowAlpha: 0.45,
  titleColor: 0xe2f5fa,
  labelColor: 0xcbd5e1,
  trackFill: 0x1a222d,
  seriesColors: [0x58c4dd, 0x83c167, 0xfacc15, 0xfc6255, 0x9a72ac],
  fontUi: 'Noto Serif, Georgia, Be Vietnam Pro, serif',
  fontMono: 'JetBrains Mono, monospace',
  showGrid: true,
  gridColor: 0x29abca,
};

function applyDiagramMathPostProcess(
  world: Parameters<NonNullable<LookAdapter['applyWorldPostProcess']>>[0],
  ctx: FrameStyleContext,
): void {
  const filterKey = 'look:diagram-math:main';
  const createFilter = () =>
    createDeterministicGlFilter({
      name: 'diagram-math-filter',
      fragment: DIAGRAM_MATH_FRAGMENT,
      uniforms: {
        uViewportSize: { value: new Float32Array([ctx.stageWidth, ctx.stageHeight]), type: 'vec2<f32>' },
      },
    });

  const filter = ctx.cache ? ctx.cache.getOrCreateFilter(filterKey, createFilter) : createFilter();
  setFilterVec2Uniform(filter, 'uViewportSize', ctx.stageWidth, ctx.stageHeight);
  world.filters = [filter];
}

export const DIAGRAM_MATH_LOOK_ADAPTER: LookAdapter = {
  manifest: DIAGRAM_MATH_MANIFEST,
  tier: 1,
  defaultCaptionStyle: 'math-plate',
  defaultInterLookTransition: 'color-flash',
  explainerTheme: DIAGRAM_MATH_EXPLAINER_THEME,
  applyWorldPostProcess: applyDiagramMathPostProcess,
};
