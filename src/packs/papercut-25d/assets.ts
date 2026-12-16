import type { PackAssetFilter } from '../types';

export const PAPERCUT_25D_ASSETS: PackAssetFilter = {
  allowedSceneIds: '*',
  allowedPropIds: '*',
  allowedOverlayFx: ['none', 'leaves', 'sunbeams', 'snow', 'night-vignette'],
  allowedTransitions: ['paper-wipe', 'fade', 'slide', 'cut'],
  allowedCameraRigs: [
    'cam_wide',
    'cam_medium',
    'cam_closeup',
    'cam_two_shot',
    'camera-dynamic-basic',
    'camera-documentary-drift',
  ],
};
