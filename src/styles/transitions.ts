import { Container, Graphics } from 'pixi.js';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { TransitionType } from '../shared/schemas';

export interface TransitionApplyInput {
  transition: TransitionType;
  shotIndex: number;
  shotLocalTimeMs: number;
  legacyTransitionProgress: number;
  stageWidth: number;
  stageHeight: number;
  seed: number;
  shotId: string;
  accentHex?: string;
}

export interface TransitionApplyResult {
  alpha: number;
  progress: number;
}

function easeOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - k, 3);
}

function easeInOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

function parseHexColor(hex?: string, fallback = 0x38bdf8): number {
  if (!hex) return fallback;
  const cleaned = hex.replace('#', '');
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Trả về thời lượng chuyển cảnh chuẩn (ms) theo từng loại transition */
export function getTransitionDurationMs(transition: TransitionType): number {
  switch (transition) {
    case 'cut':
      return 0;
    case 'color-flash':
      return 320;
    case 'paper-wipe':
      return 420;
    case 'whip-pan':
      return 380;
    case 'wipe':
    case 'fade':
    case 'slide':
    default:
      return 350;
  }
}

/** Tính tiến độ chuyển cảnh 0..1 hoàn toàn tất định (cảnh đầu tiên SH001 luôn là 1) */
export function computeTransitionProgress(
  transition: TransitionType,
  shotIndex: number,
  shotLocalTimeMs: number,
): number {
  if (transition === 'cut' || shotIndex === 0) return 1;
  const dur = getTransitionDurationMs(transition);
  if (dur <= 0) return 1;
  return Math.max(0, Math.min(1, shotLocalTimeMs / dur));
}

/**
 * Áp hiệu ứng chuyển cảnh lên container thế giới (và thêm lớp phủ gọn nhẹ nếu cần).
 * BẤT BIẾN: cut / fade / slide giữ nguyên công thức v3.1 theo legacyTransitionProgress.
 * Không tạo thêm RenderTexture hay Filter để giữ an toàn ngân sách 4GB VRAM.
 */
export function applyTransitionEffect(
  stage: Container,
  world: Container,
  input: TransitionApplyInput,
): TransitionApplyResult {
  const { transition, shotIndex, shotLocalTimeMs, stageWidth, stageHeight, seed, shotId } = input;

  // Giữ nguyên 100% nhánh cũ cho cut, fade, slide
  if (transition === 'cut' || shotIndex === 0) {
    return { alpha: 1, progress: 1 };
  }

  if (transition === 'fade') {
    const tr = easeOutCubic(input.legacyTransitionProgress);
    world.alpha = tr;
    return { alpha: tr, progress: input.legacyTransitionProgress };
  }

  if (transition === 'slide') {
    const tr = easeOutCubic(input.legacyTransitionProgress);
    world.x += (1 - tr) * 180;
    const alpha = 0.35 + 0.65 * tr;
    world.alpha = alpha;
    return { alpha, progress: input.legacyTransitionProgress };
  }

  const rawProgress = computeTransitionProgress(transition, shotIndex, shotLocalTimeMs);
  if (rawProgress >= 1) {
    return { alpha: 1, progress: 1 };
  }

  if (transition === 'wipe') {
    // Màn quét ngang sắc nét từ trái sang phải hé lộ cảnh mới
    const eased = easeInOutCubic(rawProgress);
    const coverX = eased * stageWidth;
    const coverW = Math.max(0, stageWidth - coverX);
    if (coverW > 1) {
      const overlay = new Graphics();
      overlay.rect(coverX, 0, coverW, stageHeight).fill({ color: 0x0b0e14, alpha: 0.96 });
      overlay.rect(coverX - 6, 0, 6, stageHeight).fill({ color: parseHexColor(input.accentHex, 0x38bdf8), alpha: 0.9 });
      stage.addChild(overlay);
    }
    return { alpha: 1, progress: rawProgress };
  }

  if (transition === 'paper-wipe') {
    // Tờ giấy mỹ thuật mép xé thủ công (răng cưa tất định theo PRNG) quét qua khi đổi look
    const eased = easeInOutCubic(rawProgress);
    const rng = createPrng(hashStringToSeed(`${seed}:${shotId}:paper-wipe`));
    const edgeX = stageWidth * (1 - eased) - 80 * eased;
    const segments = 26;
    const stepY = stageHeight / segments;

    const tornPoints: number[] = [];
    // Bắt đầu từ góc trên-trái của tờ giấy (đang rút sang trái)
    tornPoints.push(-120, -20);
    tornPoints.push(edgeX, -20);
    for (let i = 0; i <= segments; i += 1) {
      const y = i * stepY;
      const jag = rng.range(-26, 26);
      tornPoints.push(edgeX + jag, y);
    }
    tornPoints.push(-120, stageHeight + 20);

    // Đổ bóng giấy bên dưới mép xé
    const shadowPoints = tornPoints.map((val, idx) => (idx % 2 === 0 ? val + 18 : val + 10));

    const paperLayer = new Graphics();
    paperLayer.poly(shadowPoints).fill({ color: 0x0f172a, alpha: 0.34 });
    paperLayer.poly(tornPoints).fill({ color: 0xfaf3e0, alpha: 0.99 });

    // Đường chỉ màu nhấn mảnh chạy dọc cạnh giấy tạo điểm nhấn thị giác
    const accentColor = parseHexColor(input.accentHex, 0xf59e0b);
    paperLayer
      .rect(Math.max(-120, edgeX - 34), 0, 14, stageHeight)
      .fill({ color: accentColor, alpha: 0.25 });

    // Cảnh mới hơi bật nhẹ lên khi tờ giấy rút qua
    const lift = 0.96 + 0.04 * easeOutCubic(rawProgress);
    world.scale.set(world.scale.x * lift, world.scale.y * lift);
    stage.addChild(paperLayer);
    return { alpha: 1, progress: rawProgress };
  }

  if (transition === 'color-flash') {
    // Chớp màu thương hiệu ngắn (đạt đỉnh ở 22% đầu rồi tan nhanh), lý tưởng khi đổi sang diagram-math hoặc riso
    const accentColor = parseHexColor(input.accentHex, 0x29abca);
    const peak = 0.22;
    const flashIntensity =
      rawProgress < peak
        ? easeOutCubic(rawProgress / peak)
        : 1 - easeOutCubic((rawProgress - peak) / (1 - peak));

    const overlay = new Graphics();
    overlay.rect(0, 0, stageWidth, stageHeight).fill({
      color: accentColor,
      alpha: Math.max(0, Math.min(0.86, flashIntensity * 0.86)),
    });

    // Dải chéo sắc nét quét ngang khung trong nhịp flash
    const slashX = -stageWidth * 0.4 + rawProgress * stageWidth * 1.9;
    overlay
      .poly([
        slashX,
        0,
        slashX + 180,
        0,
        slashX - 140,
        stageHeight,
        slashX - 320,
        stageHeight,
      ])
      .fill({ color: 0xffffff, alpha: Math.max(0, flashIntensity * 0.42) });

    stage.addChild(overlay);
    return { alpha: 1, progress: rawProgress };
  }

  if (transition === 'whip-pan') {
    // Quét lia tốc độ cao kèm vệt nhòe chuyển động ngang (không dùng blur filter để tiết kiệm VRAM)
    const eased = easeOutCubic(rawProgress);
    const remain = 1 - eased;
    world.x += remain * 520;
    world.scale.set(world.scale.x * (1 + remain * 0.14), world.scale.y * (1 - remain * 0.04));

    if (remain > 0.04) {
      const streaks = new Graphics();
      const rng = createPrng(hashStringToSeed(`${seed}:${shotId}:whip-streaks`));
      const accentColor = parseHexColor(input.accentHex, 0x38bdf8);
      for (let i = 0; i < 14; i += 1) {
        const sy = rng.range(40, stageHeight - 40);
        const sh = rng.range(10, 42);
        const sw = rng.range(360, stageWidth * 0.95);
        const sx = rng.range(-120, stageWidth * 0.4) - (1 - remain) * 280;
        const color = i % 3 === 0 ? accentColor : 0xf8fafc;
        streaks.rect(sx, sy, sw, sh).fill({ color, alpha: remain * 0.32 });
      }
      stage.addChild(streaks);
    }
    return { alpha: 1, progress: rawProgress };
  }

  return { alpha: 1, progress: rawProgress };
}
