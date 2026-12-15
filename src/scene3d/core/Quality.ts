import * as THREE from 'three';

export type RenderQualityTier = 'preview' | 'standard' | 'production';

export interface QualityProfile {
  tier: RenderQualityTier;
  maxShortSidePx: number;
  enableShadows: boolean;
  shadowMapSize: number;
  maxAnisotropy: number;
  maxTriangles: number;
  maxDrawCalls: number;
  toneMapping: THREE.ToneMapping;
  toneMappingExposure: number;
}

export const QUALITY_PROFILES: Record<RenderQualityTier, QualityProfile> = {
  preview: {
    tier: 'preview',
    maxShortSidePx: 480,
    enableShadows: false,
    shadowMapSize: 512,
    maxAnisotropy: 2,
    maxTriangles: 35000,
    maxDrawCalls: 100,
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1.04,
  },
  standard: {
    tier: 'standard',
    maxShortSidePx: 540,
    enableShadows: true,
    shadowMapSize: 1024,
    maxAnisotropy: 4,
    maxTriangles: 45000,
    maxDrawCalls: 120,
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1.05,
  },
  production: {
    tier: 'production',
    maxShortSidePx: 720,
    enableShadows: true,
    shadowMapSize: 2048,
    maxAnisotropy: 8,
    maxTriangles: 65000,
    maxDrawCalls: 150,
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1.05,
  },
};

export interface SceneGeometryStats {
  triangles: number;
  drawCalls: number;
  meshCount: number;
}

/**
 * Counts approximate triangle and draw-call budget of a built Three.js group
 * for automated performance validation (GTX 1650 >= 30fps target).
 */
export function inspectSceneGeometryStats(root: THREE.Object3D): SceneGeometryStats {
  let triangles = 0;
  let drawCalls = 0;
  let meshCount = 0;

  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      meshCount += 1;
      drawCalls += 1;
      const geo = obj.geometry;
      const triPerInstance = geo.index
        ? geo.index.count / 3
        : (geo.attributes.position?.count ?? 0) / 3;
      triangles += Math.round(triPerInstance * obj.count);
      return;
    }
    if (obj instanceof THREE.Mesh) {
      meshCount += 1;
      drawCalls += 1;
      const geo = obj.geometry;
      const tri = geo.index
        ? geo.index.count / 3
        : (geo.attributes.position?.count ?? 0) / 3;
      triangles += Math.round(tri);
    }
  });

  return { triangles, drawCalls, meshCount };
}
