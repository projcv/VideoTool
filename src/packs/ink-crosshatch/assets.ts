import type { PackAssetFilter } from '../types';

export const INK_CROSSHATCH_ASSETS: PackAssetFilter = {
  allowedSceneIds: '*',
  allowedPropIds: '*',
  allowedOverlayFx: ['none', 'night-vignette', 'rain', 'leaves', 'snow'],
  allowedTransitions: ['fade', 'cut', 'wipe', 'color-flash'],
  allowedCameraRigs: [
    'cam_wide',
    'cam_medium',
    'cam_closeup',
    'cam_over_shoulder',
    'camera-documentary-drift',
    'camera-static-clean',
  ],
};
