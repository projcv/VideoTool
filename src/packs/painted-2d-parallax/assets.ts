import type { PackAssetFilter } from '../types';

export const PAINTED_2D_PARALLAX_ASSETS: PackAssetFilter = {
  allowedSceneIds: '*',
  allowedPropIds: '*',
  allowedOverlayFx: ['none', 'sunbeams', 'leaves', 'rain', 'snow', 'night-vignette'],
  allowedTransitions: ['fade', 'slide', 'cut', 'wipe'],
  allowedCameraRigs: [
    'cam_wide',
    'cam_medium',
    'cam_closeup',
    'cam_two_shot',
    'camera-documentary-drift',
    'camera-static-clean',
  ],
};
