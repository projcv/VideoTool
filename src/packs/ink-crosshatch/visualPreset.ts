import type { PackCharacterPreset, PackEnginePreset } from '../types';

export const INK_CROSSHATCH_ENGINE: PackEnginePreset = {
  stageMode: 'pixi-2d',
  lookId: 'crosshatch',
  lightingPreset: 'night',
  dynamicPropLight: false,
  allowExplainerBoard: false,
  cameraDefaults: {
    cameraPackId: 'camera-documentary-drift',
    defaultMove: 'zoom-in',
    defaultShotSize: 'medium',
    defaultAngle: 'low-angle',
    fovDeg: 40,
    autoDirectEnabled: true,
  },
};

export const INK_CROSSHATCH_CHARACTER: PackCharacterPreset = {
  rigStyle: 'classic',
  stickerOutlinePx: 0,
  snappyTransitions: false,
  allowedPoses: ['idle', 'talk', 'point', 'shrug', 'walk-1', 'walk-2', 'sit', 'think', 'hold'],
  allowedExpressions: ['neutral', 'worried', 'surprised', 'angry', 'thinking', 'sad', 'happy'],
  screenHeightRatio: [0.36, 0.54],
  allowNoCharacter: true,
};
