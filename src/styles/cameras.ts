import { computeSpringCameraShake } from '../remotion/motionPhysics';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { CameraMove } from '../shared/schemas';

export interface CameraTransformInput {
  camera: CameraMove;
  cameraPackId?: string;
  shotProgress: number;
  shotLocalTimeMs: number;
  seed: number;
  shotId: string;
  /** Vị trí X mục tiêu (0..1080) dùng cho chế độ bám theo nhân vật (`follow`) */
  focusX?: number;
}

export interface CameraTransformResult {
  camX: number;
  camY: number;
  camScale: number;
  camRotation: number;
}

function easeOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - k, 3);
}

function easeInOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

/**
 * Tính biến đổi máy quay hoàn toàn tất định theo shotProgress + shotLocalTimeMs + seed.
 * BẤT BIẾN: Khi cameraPackId là 'camera-static-clean' (mặc định v3.1) hoặc không truyền,
 * 6 chế độ cũ (static, zoom-in, zoom-out, pan-left, pan-right, shake) giữ công thức khớp 100% v3.1.
 */
export function computeCameraTransform(input: CameraTransformInput): CameraTransformResult {
  const p = Math.max(0, Math.min(1, input.shotProgress));
  const packId = input.cameraPackId ?? 'camera-static-clean';

  let camScale = 1;
  let camX = 0;
  let camY = 0;
  let camRotation = 0;

  switch (input.camera) {
    case 'zoom-in':
      camScale = 1 + 0.08 * p;
      break;
    case 'zoom-out':
      camScale = 1.08 - 0.08 * p;
      break;
    case 'pan-left':
      camScale = 1.06;
      camX = 28 - 56 * p;
      break;
    case 'pan-right':
      camScale = 1.06;
      camX = -28 + 56 * p;
      break;
    case 'shake': {
      // Rung chấn bằng xung tắt dần Remotion (liên tục, tắt gọn trong ~0.65s, không giật ngẫu nhiên)
      camScale = 1.025;
      const shake = computeSpringCameraShake({
        shotLocalTimeMs: input.shotLocalTimeMs,
        fps: 30,
        seed: input.seed,
        shotId: input.shotId,
      });
      camX = shake.x;
      camY = shake.y;
      camRotation = shake.rotation;
      break;
    }
    case 'drift': {
      // Máy quay trôi tài liệu êm dịu, pha ban đầu tất định theo seed + shotId
      const phaseRng = createPrng(hashStringToSeed(`${input.seed}:${input.shotId}:drift`));
      const phase = phaseRng.range(0, Math.PI * 2);
      const tSec = input.shotLocalTimeMs / 1000;
      camScale = 1.045 + 0.02 * p;
      camX = Math.sin(tSec * 0.65 + phase) * 18;
      camY = Math.cos(tSec * 0.45 + phase * 0.7) * 10;
      camRotation = Math.sin(tSec * 0.35 + phase) * 0.004;
      break;
    }
    case 'push-in': {
      // Đẩy cận điện ảnh có gia tốc đầu-cuối êm, hơi nâng tầm nhìn tập trung vào khuôn mặt/sơ đồ
      const eased = easeInOutCubic(p);
      camScale = 1 + 0.13 * eased;
      camY = -16 * eased;
      break;
    }
    case 'whip-pan': {
      // Lia ngang nhanh trong 260ms đầu cảnh rồi khóa khung vững vàng
      const whipDur = 260;
      const whipT = Math.min(1, input.shotLocalTimeMs / whipDur);
      const eased = easeOutCubic(whipT);
      const dirRng = createPrng(hashStringToSeed(`${input.seed}:${input.shotId}:whip`));
      const dir = dirRng.next() < 0.5 ? 1 : -1;
      camScale = 1.03 + (1 - eased) * 0.03;
      camX = (1 - eased) * 140 * dir;
      camRotation = (1 - eased) * 0.012 * dir;
      break;
    }
    case 'pull-out': {
      // Lùi máy mượt từ cận ra toàn cảnh để hé lộ bối cảnh xung quanh
      const eased = easeInOutCubic(p);
      camScale = 1.15 - 0.15 * eased;
      camY = -14 * (1 - eased);
      break;
    }
    case 'follow': {
      // Bám mượt theo vị trí nhân vật đang nói/di chuyển với biên độ an toàn
      const targetOffset = ((input.focusX ?? 540) - 540) * -0.26;
      const clampedOffset = Math.max(-96, Math.min(96, targetOffset));
      camScale = 1.07;
      camX = clampedOffset * easeOutCubic(Math.min(1, p * 2.4 + 0.15));
      camY = -8 * Math.sin(p * Math.PI);
      break;
    }
    case 'static':
    default: {
      // Khi cảnh để static, gói camera dự án (nếu khác camera-static-clean) bổ sung nhịp động nhẹ
      if (packId === 'camera-dynamic-basic') {
        const eased = easeInOutCubic(p);
        camScale = 1 + 0.035 * eased;
        camX = Math.sin(p * Math.PI) * 8;
      } else if (packId === 'camera-documentary-drift') {
        const phaseRng = createPrng(hashStringToSeed(`${input.seed}:${input.shotId}:doc-drift`));
        const phase = phaseRng.range(0, Math.PI * 2);
        const tSec = input.shotLocalTimeMs / 1000;
        camScale = 1.04 + 0.018 * p;
        camX = Math.sin(tSec * 0.52 + phase) * 14;
        camY = Math.cos(tSec * 0.38 + phase) * 8;
      } else if (packId === 'camera-punchy-shorts') {
        const punchT = Math.min(1, input.shotLocalTimeMs / 240);
        const eased = easeOutCubic(punchT);
        camScale = 1.085 - 0.06 * eased + 0.025 * p;
        camY = (1 - eased) * 10;
      }
      break;
    }
  }

  return { camX, camY, camScale, camRotation };
}
