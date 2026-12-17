import type { PackCharacterPreset, PackEnginePreset } from '../types';

export const STICKER_DIORAMA_25D_ENGINE: PackEnginePreset = {
  stageMode: 'three-25d',
  lookId: 'classic',
  lightingPreset: 'indoor_warm',
  dynamicPropLight: true,
  allowExplainerBoard: false,
  cameraDefaults: {
    cameraPackId: 'camera-punchy-shorts',
    defaultMove: 'push-in',
    defaultShotSize: 'medium',
    defaultAngle: 'eye-level',
    fovDeg: 38,
    autoDirectEnabled: true,
  },
};

export const STICKER_DIORAMA_25D_CHARACTER: PackCharacterPreset = {
  rigStyle: 'stick-sticker',
  stickerOutlinePx: 10,
  snappyTransitions: true,
  allowedPoses: [
    'idle',
    'talk',
    'point',
    'shrug',
    'think',
    'hold',
    'throw-windup',
    'throw',
    'wave',
    'cheer',
  ],
  allowedExpressions: ['neutral', 'happy', 'surprised', 'worried', 'angry', 'thinking', 'sad'],
  screenHeightRatio: [0.40, 0.55],
  allowNoCharacter: true,
};
