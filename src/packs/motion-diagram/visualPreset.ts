import type { PackCharacterPreset, PackEnginePreset } from '../types';

export const MOTION_DIAGRAM_ENGINE: PackEnginePreset = {
  stageMode: 'remotion-diagram',
  lookId: 'diagram-math',
  lightingPreset: 'studio',
  dynamicPropLight: false,
  allowExplainerBoard: true,
  cameraDefaults: {
    cameraPackId: 'camera-documentary-drift',
    defaultMove: 'static',
    defaultShotSize: 'wide',
    defaultAngle: 'eye-level',
    fovDeg: 45,
    autoDirectEnabled: false,
  },
};

export const MOTION_DIAGRAM_CHARACTER: PackCharacterPreset = {
  rigStyle: 'flat-minimal',
  stickerOutlinePx: 0,
  snappyTransitions: true,
  allowedPoses: ['idle', 'talk', 'point', 'think', 'hold'],
  allowedExpressions: ['neutral', 'happy', 'thinking', 'surprised'],
  screenHeightRatio: [0.24, 0.40],
  allowNoCharacter: true,
};
