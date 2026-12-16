import type { PackAssetFilter } from '../types';

export const RISO_EDITORIAL_ASSETS: PackAssetFilter = {
  allowedSceneIds: '*',
  allowedPropIds: '*',
  allowedOverlayFx: ['none', 'sunbeams', 'night-vignette', 'leaves'],
  allowedTransitions: ['color-flash', 'cut', 'slide', 'wipe', 'fade'],
  allowedCameraRigs: [
    'cam_wide',
    'cam_medium',
    'cam_closeup',
    'camera-dynamic-basic',
    'camera-punchy-shorts',
  ],
};
