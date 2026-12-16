import type { PackCharacterPreset, PackEnginePreset } from '../types';

export const RISO_EDITORIAL_ENGINE: PackEnginePreset = {
  stageMode: 'pixi-2d',
  lookId: 'riso',
  lightingPreset: 'studio',
  dynamicPropLight: false,
  allowExplainerBoard: true,
  cameraDefaults: {
    cameraPackId: 'camera-dynamic-basic',
    defaultMove: 'zoom-in',
    defaultShotSize: 'medium',
    defaultAngle: 'eye-level',
    fovDeg: 45,
    autoDirectEnabled: true,
  },
};

export const RISO_EDITORIAL_CHARACTER: PackCharacterPreset = {
  rigStyle: 'flat-minimal',
  stickerOutlinePx: 0,
  snappyTransitions: true,
  allowedPoses: ['idle', 'talk', 'point', 'shrug', 'think', 'hold', 'wave', 'cheer'],
  allowedExpressions: ['neutral', 'happy', 'surprised', 'worried', 'angry', 'thinking', 'sad'],
  screenHeightRatio: [0.34, 0.52],
  allowNoCharacter: true,
};
