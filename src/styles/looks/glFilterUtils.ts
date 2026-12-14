import { defaultFilterVert, Filter, GlProgram, UniformGroup } from 'pixi.js';

export interface SinglePassFilterConfig {
  name: string;
  fragment: string;
  uniforms: Record<string, { value: number | Float32Array; type: 'f32' | 'vec2<f32>' | 'vec4<f32>' }>;
}

function sanitizeGlslAscii(source: string): string {
  // WebGL Spec 6.20 forbids non-ASCII bytes anywhere in GLSL (including comments)
  return source.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ');
}

/**
 * Tạo bộ lọc PixiJS v8 tùy biến 1-pass (0 dependency ngoài, tương thích WebGL1 & WebGL2).
 * Được lưu và tái sử dụng thông qua StyleResourceCache để giữ vững ngân sách 4GB VRAM (GTX 1650).
 */
export function createDeterministicGlFilter(config: SinglePassFilterConfig): Filter {
  const glProgram = GlProgram.from({
    vertex: defaultFilterVert,
    fragment: sanitizeGlslAscii(config.fragment),
    name: config.name,
    preferredVertexPrecision: 'highp',
    preferredFragmentPrecision: 'highp',
  });

  const uniformGroup = new UniformGroup(config.uniforms);

  return new Filter({
    glProgram,
    resources: {
      styleUniforms: uniformGroup,
    },
    padding: 0,
    antialias: 'off',
    clipToViewport: true,
  });
}

/** Cập nhật an toàn một uniform float trên filter đã cache */
export function setFilterFloatUniform(filter: Filter, uniformName: string, value: number): void {
  const resources = filter.resources as Record<string, { uniforms?: Record<string, unknown> }>;
  const group = resources.styleUniforms;
  if (group?.uniforms && uniformName in group.uniforms) {
    group.uniforms[uniformName] = value;
  }
}

/** Cập nhật an toàn một uniform vec2 trên filter đã cache */
export function setFilterVec2Uniform(filter: Filter, uniformName: string, x: number, y: number): void {
  const resources = filter.resources as Record<string, { uniforms?: Record<string, unknown> }>;
  const group = resources.styleUniforms;
  if (group?.uniforms && uniformName in group.uniforms) {
    const target = group.uniforms[uniformName];
    if (target instanceof Float32Array && target.length >= 2) {
      target[0] = x;
      target[1] = y;
    } else {
      group.uniforms[uniformName] = new Float32Array([x, y]);
    }
  }
}
