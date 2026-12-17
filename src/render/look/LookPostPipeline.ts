import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { createPrng, hashStringToSeed } from '../../shared/prng';
import type { LookProfile } from './LookProfile';

/**
 * Deterministic filmic color grading + subtle vignette + seeded film grain + optional closeup edge softness.
 * Uses pure shader math with an explicit uniform seed and zero temporal history.
 */
const LookGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uShadowsRGB: { value: new THREE.Vector3(1, 1, 1) },
    uHighlightsRGB: { value: new THREE.Vector3(1, 1, 1) },
    uSaturation: { value: 0.96 },
    uContrast: { value: 1.04 },
    uVignetteStrength: { value: 0.22 },
    uVignetteSoftness: { value: 0.6 },
    uGrainStrength: { value: 0.015 },
    uFrameSeed: { value: 0.123 },
    uCloseupSoftness: { value: 0.0 },
    uDofStrength: { value: 0.0 },
    uDofFocusY: { value: 0.56 },
    uTexelSize: { value: new THREE.Vector2(1 / 540, 1 / 960) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uShadowsRGB;
    uniform vec3 uHighlightsRGB;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignetteStrength;
    uniform float uVignetteSoftness;
    uniform float uGrainStrength;
    uniform float uFrameSeed;
    uniform float uCloseupSoftness;
    uniform float uDofStrength;
    uniform float uDofFocusY;
    uniform vec2 uTexelSize;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 col = base.rgb;

      // Subtle deterministic diorama bokeh DOF (8-tap Poisson disc on foreground/background bands)
      float dofAmount = max(uDofStrength, uCloseupSoftness * 0.65);
      if (dofAmount > 0.005) {
        vec2 centered = (vUv - vec2(0.5, uDofFocusY)) * vec2(0.75, 1.35);
        float coc = smoothstep(0.16, 0.72, length(centered)) * dofAmount;
        if (coc > 0.006) {
          vec2 radius = uTexelSize * (3.2 * coc);
          vec3 acc = col * 0.20;
          acc += texture2D(tDiffuse, vUv + vec2( 0.92,  0.38) * radius).rgb * 0.10;
          acc += texture2D(tDiffuse, vUv + vec2(-0.92, -0.38) * radius).rgb * 0.10;
          acc += texture2D(tDiffuse, vUv + vec2(-0.38,  0.92) * radius).rgb * 0.10;
          acc += texture2D(tDiffuse, vUv + vec2( 0.38, -0.92) * radius).rgb * 0.10;
          acc += texture2D(tDiffuse, vUv + vec2( 0.62, -0.62) * radius * 0.65).rgb * 0.10;
          acc += texture2D(tDiffuse, vUv + vec2(-0.62,  0.62) * radius * 0.65).rgb * 0.10;
          acc += texture2D(tDiffuse, vUv + vec2( 0.62,  0.62) * radius * 0.65).rgb * 0.10;
          acc += texture2D(tDiffuse, vUv + vec2(-0.62, -0.62) * radius * 0.65).rgb * 0.10;
          col = mix(col, acc, clamp(coc * 0.85, 0.0, 0.78));
        }
      }

      // Split-tone warm/cool grading by luminance
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 gradeMul = mix(uShadowsRGB, uHighlightsRGB, smoothstep(0.15, 0.82, luma));
      col *= gradeMul;

      // Gentle S-curve contrast around mid-grey
      col = (col - 0.5) * uContrast + 0.5;
      col = max(col, vec3(0.0));

      // Saturation discipline
      float luma2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma2), col, uSaturation);

      // Subtle optical vignette
      vec2 vPos = (vUv - 0.5) * 2.0;
      float vigDist = dot(vPos, vPos);
      float vig = 1.0 - smoothstep(uVignetteSoftness, 1.65, vigDist) * uVignetteStrength;
      col *= vig;

      // Deterministic per-frame seeded micro film grain
      if (uGrainStrength > 0.0001) {
        float n = hash12(floor(vUv / uTexelSize) + vec2(uFrameSeed * 197.3, uFrameSeed * 83.7)) - 0.5;
        col += vec3(n * uGrainStrength);
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), base.a);
    }
  `,
};

/**
 * Lightweight deterministic WebGL post-processing pipeline using Three.js EffectComposer:
 * RenderPass -> selective UnrealBloomPass -> LookGradeShaderPass -> OutputPass.
 * Automatically bypassed on software WebGL to preserve >= 30 fps while keeping software fallback grading.
 */
export class LookPostPipeline {
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private outputPass: OutputPass | null = null;
  private width = 0;
  private height = 0;

  init(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
  ): boolean {
    this.dispose();
    this.width = width;
    this.height = height;

    try {
      const rt = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: 0,
      });
      const composer = new EffectComposer(renderer, rt);
      composer.setPixelRatio(1);
      composer.setSize(width, height);

      const renderPass = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(128, Math.round(width * 0.5)), Math.max(128, Math.round(height * 0.5))),
        0.24,
        0.42,
        0.88,
      );
      const gradePass = new ShaderPass(LookGradeShader);
      gradePass.uniforms.uTexelSize.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
      const outputPass = new OutputPass();

      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(gradePass);
      composer.addPass(outputPass);

      this.composer = composer;
      this.renderPass = renderPass;
      this.bloomPass = bloomPass;
      this.gradePass = gradePass;
      this.outputPass = outputPass;
      return true;
    } catch {
      this.dispose();
      return false;
    }
  }

  render(
    profile: LookProfile,
    frameSeed: number,
    isCloseup: boolean,
    bloomBoost = 0,
    dofStrength = 0,
    dofFocusY = 0.56,
  ): boolean {
    if (!this.composer || !this.bloomPass || !this.gradePass) return false;

    const safeBoost = Math.max(0, Math.min(0.45, bloomBoost));
    this.bloomPass.enabled = profile.post.bloomEnabled || safeBoost > 0.01;
    this.bloomPass.threshold = Math.max(0.55, profile.post.bloomThreshold - safeBoost * 0.28);
    this.bloomPass.strength = profile.post.bloomStrength + safeBoost;
    this.bloomPass.radius = profile.post.bloomRadius + safeBoost * 0.18;

    const u = this.gradePass.uniforms;
    u.uShadowsRGB.value.set(...profile.post.gradeShadowsRGB);
    u.uHighlightsRGB.value.set(...profile.post.gradeHighlightsRGB);
    u.uSaturation.value = profile.post.saturation;
    u.uContrast.value = profile.post.contrast;
    u.uVignetteStrength.value = profile.post.vignetteStrength;
    u.uVignetteSoftness.value = profile.post.vignetteSoftness;
    u.uGrainStrength.value = profile.post.grainStrength;
    u.uFrameSeed.value = frameSeed;
    u.uCloseupSoftness.value = isCloseup ? profile.post.closeupSoftness : 0.0;
    u.uDofStrength.value = Math.max(0, Math.min(1, dofStrength));
    u.uDofFocusY.value = Math.max(0.25, Math.min(0.8, dofFocusY));

    this.composer.render();
    return true;
  }

  resize(width: number, height: number): void {
    if (!this.composer || (width === this.width && height === this.height)) return;
    this.width = width;
    this.height = height;
    this.composer.setSize(width, height);
    this.bloomPass?.resolution.set(
      Math.max(128, Math.round(width * 0.5)),
      Math.max(128, Math.round(height * 0.5)),
    );
    this.gradePass?.uniforms.uTexelSize.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
  }

  dispose(): void {
    this.bloomPass?.dispose();
    this.gradePass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.gradePass = null;
    this.outputPass = null;
  }
}

/**
 * Fast, deterministic 2D canvas look grade fallback for Software WebGL devices
 * so vignette, subtle split-tone mood, and micro grain stay consistent without multi-pass GPU stall.
 */
export function applySoftwareLookGrade(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  profile: LookProfile,
  seed: number,
): void {
  ctx.save();
  // Subtle optical vignette
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.hypot(cx, cy);
  const grad = ctx.createRadialGradient(cx, cy, maxR * 0.42, cx, cy, maxR * 1.05);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(8, 12, 22, ${(profile.post.vignetteStrength * 0.72).toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Very light mood color veil
  if (profile.envPreset === 'candlelight' || profile.envPreset === 'night') {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle =
      profile.envPreset === 'candlelight'
        ? 'rgba(42, 26, 18, 0.16)'
        : 'rgba(18, 32, 58, 0.16)';
    ctx.fillRect(0, 0, width, height);
  }

  // Deterministic micro grain speckles (low cost, zero per-pixel readback)
  if (profile.post.grainStrength > 0.005) {
    const rng = createPrng(hashStringToSeed(`sw_grain:${seed}`));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 90; i += 1) {
      ctx.fillRect(rng.next() * width, rng.next() * height, 2, 2);
    }
  }
  ctx.restore();
}
