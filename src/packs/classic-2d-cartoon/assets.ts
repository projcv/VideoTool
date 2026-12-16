import type { PackAssetFilter } from '../types';

export const CLASSIC_2D_CARTOON_ASSETS: PackAssetFilter = {
  allowedSceneIds: '*',
  allowedPropIds: '*',
  allowedOverlayFx: ['none', 'rain', 'snow', 'leaves', 'sunbeams', 'fireworks', 'night-vignette'],
  allowedTransitions: ['cut', 'fade', 'slide', 'wipe', 'color-flash'],
  allowedCameraRigs: [
    'cam_wide',
    'cam_medium',
    'cam_closeup',
    'cam_two_shot',
    'cam_over_shoulder',
    'camera-static-clean',
    'camera-dynamic-basic',
  ],
};
