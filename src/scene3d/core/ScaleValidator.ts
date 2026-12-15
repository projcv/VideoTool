import * as THREE from 'three';
import {
  METER_SPEC_TABLE,
  validateSceneScale,
  type SceneScaleObjectInput,
  type SceneScaleWarning,
} from '../../scene/worldScale';

export { METER_SPEC_TABLE, validateSceneScale };
export type { SceneScaleObjectInput, SceneScaleWarning };

export interface MeasuredBoundsM {
  widthM: number;
  heightM: number;
  depthM: number;
  minY: number;
  maxY: number;
}

/**
 * Measures real-world meter bounding box of a Three.js object or group.
 */
export function measureGroupBoundsM(object: THREE.Object3D): MeasuredBoundsM {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    widthM: Number.isFinite(size.x) ? size.x : 0,
    heightM: Number.isFinite(size.y) ? size.y : 0,
    depthM: Number.isFinite(size.z) ? size.z : 0,
    minY: Number.isFinite(box.min.y) ? box.min.y : 0,
    maxY: Number.isFinite(box.max.y) ? box.max.y : 0,
  };
}

/**
 * Automatically inspects named props inside a built 3D scene group and validates
 * their meter dimensions and floor grounding against METER_SPEC_TABLE.
 */
export function validateBuiltThreeSceneScale(
  root: THREE.Object3D,
  nameToSpec: Record<string, { specType: string; groundBound?: boolean }>,
  maxDeviation = 0.25,
): SceneScaleWarning[] {
  root.updateMatrixWorld(true);
  const inputs: SceneScaleObjectInput[] = [];

  for (const [objName, cfg] of Object.entries(nameToSpec)) {
    const target = root.getObjectByName(objName);
    if (!target) continue;
    const bounds = measureGroupBoundsM(target);
    inputs.push({
      id: objName,
      specType: cfg.specType,
      actualHeightM: bounds.heightM,
      actualWidthM: bounds.widthM,
      actualDepthM: bounds.depthM,
      bottomYM: bounds.minY,
      groundBound: cfg.groundBound ?? true,
    });
  }

  return validateSceneScale(inputs, maxDeviation);
}
