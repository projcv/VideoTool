import type { PackCharacterPreset, PackEnginePreset } from '../types';

export const PAPERCUT_25D_ENGINE: PackEnginePreset = {
  stageMode: 'three-25d',
  lookId: 'paper-cut',
  lightingPreset: 'indoor_warm',
  dynamicPropLight: false,
  allowExplainerBoard: false,
  cameraDefaults: {
    cameraPackId: 'camera-dynamic-basic',
    defaultMove: 'zoom-in',
    defaultShotSize: 'medium',
    defaultAngle: 'eye-level',
    fovDeg: 42,
    autoDirectEnabled: true,
  },
};

export const PAPERCUT_25D_CHARACTER: PackCharacterPreset = {
  rigStyle: 'classic',
  stickerOutlinePx: 4,
  snappyTransitions: false,
  allowedPoses: [
    'idle',
    'talk',
    'point',
    'shrug',
    'walk-1',
    'walk-2',
    'sit',
    'think',
    'hold',
    'wave',
    'cheer',
  ],
  allowedExpressions: ['neutral', 'happy', 'sad', 'worried', 'surprised', 'thinking'],
  screenHeightRatio: [0.34, 0.52],
  allowNoCharacter: true,
};
