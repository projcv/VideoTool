import * as THREE from 'three';
import type { TimeOfDay } from '../../shared/schemas';

export interface StylizedWaterOptions {
  timeOfDay: TimeOfDay;
  /** World Z coordinate of the shoreline edge where foam & wet transition peak */
  shoreZ: number;
  /** Sun / moon world direction (normalized) */
  sunDir?: THREE.Vector3;
}

export interface StylizedWaterSurface {
  material: THREE.MeshStandardMaterial;
  update: (timeSec: number) => void;
}

/**
 * Creates a stylized-realism PBR water material using MeshStandardMaterial + onBeforeCompile
 * so it receives real Three.js lights, shadows, fog, and PMREM environment reflections while
 * adding deterministic GLSL dual-scrolling ripples, Fresnel sky tint, depth color gradient,
 * sun specular glitter, and animated shoreline foam.
 *
 * Also sets crisp base PBR properties so headless/software rasterizers render clean water.
 */
export function createStylizedWaterMaterial(opts: StylizedWaterOptions): StylizedWaterSurface {
  const isNight = opts.timeOfDay === 'night';
  const isSunset = opts.timeOfDay === 'sunset';

  const shallowColor = new THREE.Color(isNight ? 0x15354d : isSunset ? 0x3b6e78 : 0x368c94);
  const deepColor = new THREE.Color(isNight ? 0x08172b : isSunset ? 0x1a3854 : 0x1a5678);
  const skyReflectColor = new THREE.Color(isNight ? 0x26436e : isSunset ? 0xe09060 : 0x8cc6e8);
  const foamColor = new THREE.Color(isNight ? 0x7da4c4 : isSunset ? 0xf5d6b8 : 0xeaf4f8);
  const sunGlitterColor = new THREE.Color(isNight ? 0x9ec5ff : isSunset ? 0xffbf7a : 0xfff5d6);
  const sunDir = (opts.sunDir ?? new THREE.Vector3(0.42, 0.58, -0.68)).clone().normalize();

  const uniforms = {
    uWaterTime: { value: 0 },
    uShoreZ: { value: opts.shoreZ },
    uShallowCol: { value: shallowColor },
    uDeepCol: { value: deepColor },
    uSkyReflectCol: { value: skyReflectColor },
    uFoamCol: { value: foamColor },
    uGlitterCol: { value: sunGlitterColor },
    uSunDir: { value: sunDir },
  };

  const material = new THREE.MeshStandardMaterial({
    color: shallowColor.clone().lerp(deepColor, 0.45),
    roughness: 0.14,
    metalness: 0.28,
    envMapIntensity: isNight ? 0.55 : 0.95,
  });

  material.userData.isWaterSurface = true;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = uniforms.uWaterTime;
    shader.uniforms.uShoreZ = uniforms.uShoreZ;
    shader.uniforms.uShallowCol = uniforms.uShallowCol;
    shader.uniforms.uDeepCol = uniforms.uDeepCol;
    shader.uniforms.uSkyReflectCol = uniforms.uSkyReflectCol;
    shader.uniforms.uFoamCol = uniforms.uFoamCol;
    shader.uniforms.uGlitterCol = uniforms.uGlitterCol;
    shader.uniforms.uSunDir = uniforms.uSunDir;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterTime;
        varying vec3 vWaterWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wPos0 = modelMatrix * vec4(transformed, 1.0);
        float swell = sin(wPos0.x * 0.55 + uWaterTime * 1.15) * 0.022
                    + cos(wPos0.z * 0.85 - uWaterTime * 1.45) * 0.018;
        transformed.y += swell;
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterTime;
        uniform float uShoreZ;
        uniform vec3 uShallowCol;
        uniform vec3 uDeepCol;
        uniform vec3 uSkyReflectCol;
        uniform vec3 uFoamCol;
        uniform vec3 uGlitterCol;
        uniform vec3 uSunDir;
        varying vec3 vWaterWorldPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 1. Depth gradient based on distance from shoreline
        float shoreDist = max(0.0, uShoreZ - vWaterWorldPos.z);
        float depthT = smoothstep(0.0, 12.0, shoreDist);
        vec3 baseWater = mix(uShallowCol, uDeepCol, depthT);

        // 2. Dual scrolling deterministic wave ripples
        float w1 = sin(vWaterWorldPos.x * 1.9 + vWaterWorldPos.z * 1.3 + uWaterTime * 1.8) * 0.5 + 0.5;
        float w2 = cos(vWaterWorldPos.x * 2.7 - vWaterWorldPos.z * 2.2 - uWaterTime * 1.35) * 0.5 + 0.5;
        float ripple = (w1 * 0.55 + w2 * 0.45);
        vec3 rippleNormal = normalize(vec3((w1 - 0.5) * 0.22, 1.0, (w2 - 0.5) * 0.22));

        // 3. Fresnel sky reflection
        vec3 viewW = normalize(cameraPosition - vWaterWorldPos);
        float fresnel = pow(1.0 - max(dot(viewW, rippleNormal), 0.0), 3.2);
        baseWater = mix(baseWater, uSkyReflectCol, clamp(fresnel * 0.62, 0.0, 0.72));

        // 4. Sun/moon specular glitter along wave crests
        vec3 halfV = normalize(uSunDir + viewW);
        float spec = pow(max(dot(rippleNormal, halfV), 0.0), 42.0) * (0.45 + 0.55 * ripple);
        baseWater += uGlitterCol * spec * 0.65;

        // 5. Animated shoreline foam band right near the water's edge
        float shoreWave = sin(vWaterWorldPos.x * 1.4 + uWaterTime * 1.9) * 0.28 + cos(vWaterWorldPos.x * 3.1 - uWaterTime * 1.2) * 0.14;
        float foamDist = abs(shoreDist - (0.35 + shoreWave * 0.35));
        float foamBand = (1.0 - smoothstep(0.0, 0.42, foamDist)) * (0.55 + 0.45 * w1);
        float edgeFoam = (1.0 - smoothstep(0.0, 0.28, shoreDist)) * 0.85;
        float foamMask = clamp(max(foamBand * 0.62, edgeFoam), 0.0, 0.9);

        diffuseColor.rgb = mix(baseWater, uFoamCol, foamMask);`,
      );
  };

  material.customProgramCacheKey = () => `stylized_water_v1_${opts.timeOfDay}`;

  return {
    material,
    update: (timeSec: number) => {
      uniforms.uWaterTime.value = timeSec;
    },
  };
}
