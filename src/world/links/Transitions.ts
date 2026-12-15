import type { TimeOfDay } from '../../shared/schemas';
import type { WorldTransitionId } from '../WorldDefinition';

export interface WorldTransitionSpec {
  id: WorldTransitionId;
  defaultDurationSec: number;
  labelVi: string;
  smoothCameraBlend: boolean;
}

export const WORLD_TRANSITIONS: Record<WorldTransitionId, WorldTransitionSpec> = {
  cut: { id: 'cut', defaultDurationSec: 0, labelVi: 'Cắt cảnh tức thời', smoothCameraBlend: false },
  fade: { id: 'fade', defaultDurationSec: 0.6, labelVi: 'Mờ dần chuyển cảnh', smoothCameraBlend: false },
  wipe: { id: 'wipe', defaultDurationSec: 0.55, labelVi: 'Quét màn chuyển vùng', smoothCameraBlend: false },
  door_open: { id: 'door_open', defaultDurationSec: 0.85, labelVi: 'Bước qua cửa (trong–ngoài nhà)', smoothCameraBlend: true },
  camera_fly: { id: 'camera_fly', defaultDurationSec: 1.5, labelVi: 'Camera bay liền mạch giữa vùng', smoothCameraBlend: true },
  time_lapse: { id: 'time_lapse', defaultDurationSec: 1.2, labelVi: 'Tua nhanh thời gian trong ngày', smoothCameraBlend: false },
  iris: { id: 'iris', defaultDurationSec: 0.7, labelVi: 'Đóng mở vòng tròn hoạt hình', smoothCameraBlend: false },
};

/** Maps continuous 0–24h world clock deterministically to discrete lighting TimeOfDay */
export function worldHourToTimeOfDay(hour24: number): TimeOfDay {
  const h = ((hour24 % 24) + 24) % 24;
  if (h >= 19.2 || h < 5.5) return 'night';
  if ((h >= 16.5 && h < 19.2) || (h >= 5.5 && h < 7.0)) return 'sunset';
  return 'day';
}
