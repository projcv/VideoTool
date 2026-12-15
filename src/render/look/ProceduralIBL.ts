import * as THREE from 'three';
import type { EnvPresetId } from './LookProfile';

interface ProceduralEnvPalette {
  zenithHex: number;
  horizonHex: number;
  groundHex: number;
  keyPanelHex: number;
  keyPanelIntensity: number;
  fillPanelHex: number;
  fillPanelIntensity: number;
  accentPanelHex: number;
  accentPanelIntensity: number;
}

const ENV_PALETTES: Record<EnvPresetId, ProceduralEnvPalette> = {
  day: {
    zenithHex: 0x4f86c6,
    horizonHex: 0xcbe2f5,
    groundHex: 0x6b604e,
    keyPanelHex: 0xfff0cc,
    keyPanelIntensity: 3.4,
    fillPanelHex: 0xaad0f5,
    fillPanelIntensity: 1.4,
    accentPanelHex: 0xf7ead6,
    accentPanelIntensity: 0.9,
  },
  indoor_warm: {
    zenithHex: 0xd9cab8,
    horizonHex: 0xede1cf,
    groundHex: 0x574331,
    keyPanelHex: 0xffe4bc,
    keyPanelIntensity: 2.8,
    fillPanelHex: 0x9ec0e0,
    fillPanelIntensity: 1.2,
    accentPanelHex: 0xffb870,
    accentPanelIntensity: 1.5,
  },
  dusk: {
    zenithHex: 0x2c3563,
    horizonHex: 0xd97d54,
    groundHex: 0x3b2a22,
    keyPanelHex: 0xff9f59,
    keyPanelIntensity: 3.2,
    fillPanelHex: 0x6b88b8,
    fillPanelIntensity: 1.2,
    accentPanelHex: 0xffc680,
    accentPanelIntensity: 1.4,
  },
  night: {
    zenithHex: 0x070d1f,
    horizonHex: 0x162847,
    groundHex: 0x0c111b,
    keyPanelHex: 0x6f8cff,
    keyPanelIntensity: 1.5,
    fillPanelHex: 0x2a3f66,
    fillPanelIntensity: 0.7,
    accentPanelHex: 0xffb46b,
    accentPanelIntensity: 2.2,
  },
  candlelight: {
    zenithHex: 0x111420,
    horizonHex: 0x231a15,
    groundHex: 0x140d08,
    keyPanelHex: 0xffb46b,
    keyPanelIntensity: 2.6,
    fillPanelHex: 0x526b99,
    fillPanelIntensity: 0.85,
    accentPanelHex: 0xffcf87,
    accentPanelIntensity: 1.8,
  },
  overcast: {
    zenithHex: 0xaab8c9,
    horizonHex: 0xdbe3ec,
    groundHex: 0x68727d,
    keyPanelHex: 0xf4f8fc,
    keyPanelIntensity: 2.2,
    fillPanelHex: 0xc2d0e0,
    fillPanelIntensity: 1.4,
    accentPanelHex: 0xe6eef7,
    accentPanelIntensity: 0.8,
  },
  neon: {
    zenithHex: 0x070b1a,
    horizonHex: 0x13203d,
    groundHex: 0x0b0f1c,
    keyPanelHex: 0x4cc9f0,
    keyPanelIntensity: 2.8,
    fillPanelHex: 0x9b5de5,
    fillPanelIntensity: 1.6,
    accentPanelHex: 0xf77f00,
    accentPanelIntensity: 1.1,
  },
};

function buildGradientSkyEnvTexture(pal: ProceduralEnvPalette): THREE.DataTexture {
  const w = 64;
  const h = 32;
  const data = new Uint8Array(w * h * 4);
  const zenith = new THREE.Color(pal.zenithHex);
  const horizon = new THREE.Color(pal.horizonHex);
  const ground = new THREE.Color(pal.groundHex);
  const c = new THREE.Color();

  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1); // 0 = top, 0.5 = horizon, 1 = bottom
    if (v < 0.52) {
      const t = Math.pow(v / 0.52, 1.35);
      c.copy(zenith).lerp(horizon, t);
    } else {
      const t = Math.min(1, (v - 0.52) / 0.48);
      c.copy(horizon).lerp(ground, Math.pow(t, 0.75));
    }
    const r = Math.min(255, Math.round(Math.pow(c.r, 1 / 2.2) * 255));
    const g = Math.min(255, Math.round(Math.pow(c.g, 1 / 2.2) * 255));
    const b = Math.min(255, Math.round(Math.pow(c.b, 1 / 2.2) * 255));
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates and caches offline procedural PMREM environment textures per mood/time
 * (day, dusk, night, indoor_warm, overcast, neon, candlelight) with zero network fetches.
 */
export class ProceduralIBLCache {
  private readonly targets = new Map<EnvPresetId, THREE.WebGLRenderTarget>();

  getEnvironmentTexture(
    renderer: THREE.WebGLRenderer,
    preset: EnvPresetId,
  ): THREE.Texture {
    const existing = this.targets.get(preset);
    if (existing) return existing.texture;

    const pal = ENV_PALETTES[preset];
    const envScene = new THREE.Scene();
    const disposables: Array<{ dispose: () => void }> = [];

    const skyTex = buildGradientSkyEnvTexture(pal);
    disposables.push(skyTex);

    const domeGeo = new THREE.SphereGeometry(18, 24, 16);
    const domeMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
    });
    disposables.push(domeGeo, domeMat);
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // Calibrated studio/window softbox light panels for specular life on wood, metal & glass
    const addLightPanel = (
      hex: number,
      intensity: number,
      size: [number, number],
      pos: [number, number, number],
    ) => {
      const col = new THREE.Color(hex).multiplyScalar(intensity);
      const geo = new THREE.PlaneGeometry(size[0], size[1]);
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
      disposables.push(geo, mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
    };

    addLightPanel(pal.keyPanelHex, pal.keyPanelIntensity, [6.5, 4.5], [7, 7, 5]);
    addLightPanel(pal.fillPanelHex, pal.fillPanelIntensity, [7.5, 5.0], [-8, 4.5, 4]);
    addLightPanel(pal.accentPanelHex, pal.accentPanelIntensity, [4.5, 3.2], [2.5, 2.2, -8]);

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();

    for (const d of disposables) d.dispose();
    this.targets.set(preset, rt);
    return rt.texture;
  }

  dispose(): void {
    for (const rt of this.targets.values()) {
      rt.dispose();
    }
    this.targets.clear();
  }
}
