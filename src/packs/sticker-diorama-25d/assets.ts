import type { PackAssetFilter } from '../types';

export const STICKER_DIORAMA_25D_ASSETS: PackAssetFilter = {
  allowedSceneIds: '*',
  allowedPropIds: '*',
  allowedOverlayFx: ['none', 'sunbeams', 'fireworks', 'night-vignette', 'leaves', 'rain', 'snow'],
  allowedTransitions: ['cut', 'whip-pan', 'color-flash', 'slide', 'fade'],
  allowedCameraRigs: [
    'cam_wide',
    'cam_medium',
    'cam_closeup',
    'cam_two_shot',
    'camera-punchy-shorts',
    'camera-dynamic-basic',
  ],
};
