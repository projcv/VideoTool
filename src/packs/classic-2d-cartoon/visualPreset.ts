import type { PackCharacterPreset, PackEnginePreset } from '../types';

export const CLASSIC_2D_CARTOON_ENGINE: PackEnginePreset = {
  stageMode: 'pixi-2d',
  lookId: 'classic',
  lightingPreset: 'day',
  dynamicPropLight: false,
  allowExplainerBoard: false,
  cameraDefaults: {
    cameraPackId: 'camera-static-clean',
    defaultMove: 'static',
    defaultShotSize: 'medium',
    defaultAngle: 'eye-level',
    fovDeg: 45,
    autoDirectEnabled: true,
  },
};

export const CLASSIC_2D_CARTOON_CHARACTER: PackCharacterPreset = {
  rigStyle: 'classic',
  stickerOutlinePx: 0,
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
    'throw-windup',
    'throw',
    'crouch-pickup',
    'wave',
    'cheer',
  ],
  allowedExpressions: ['neutral', 'happy', 'sad', 'worried', 'surprised', 'angry', 'thinking'],
  screenHeightRatio: [0.36, 0.56],
  allowNoCharacter: true,
};
