import type { PackAssetFilter } from '../types';

export const MOTION_DIAGRAM_ASSETS: PackAssetFilter = {
  allowedSceneIds: [
    'studio-board',
    'classroom',
    'science-lab',
    'space-station',
    'office',
    'bank',
    'ancient-library',
    'inventor-workshop',
  ],
  allowedPropIds: '*',
  allowedOverlayFx: ['none', 'night-vignette'],
  allowedTransitions: ['fade', 'cut', 'slide', 'wipe'],
  allowedCameraRigs: [
    'cam_wide',
    'cam_medium',
    'camera-static-clean',
    'camera-documentary-drift',
  ],
};
