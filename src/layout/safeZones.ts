/**
 * Shared Safe Zones & Framing Layout for 9:16 (Vertical Shorts/Reels/TikTok)
 * and 16:9 (Horizontal YouTube/Landscape).
 *
 * Single source of truth consumed by:
 * - PixiJS frame composer (preview & FFmpeg export)
 * - Karaoke / box caption renderer
 * - Remotion React caption overlay
 * - Automated framing & non-overlap tests
 */

export type ViewportAspectMode = '9:16' | '16:9';

export interface SafeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SafeZoneBands {
  /** Top platform chrome / HUD margin (normalized 0..1) */
  topMarginRatio: number;
  /** Bottom platform chrome / description margin (normalized 0..1) */
  bottomMarginRatio: number;
  /** Primary character / subject focus vertical band (normalized 0..1) */
  characterTopRatio: number;
  characterBottomRatio: number;
  /** Subtitle / caption vertical band (normalized 0..1) */
  captionTopRatio: number;
  captionBottomRatio: number;
  /** Horizontal left/right safe padding ratios (normalized 0..1) */
  captionLeftRatio: number;
  captionRightRatio: number;
}

export interface SafeZoneLayout {
  aspectMode: ViewportAspectMode;
  stageWidth: number;
  stageHeight: number;
  isLandscape: boolean;
  bands: SafeZoneBands;
  safeTop: number;
  safeBottom: number;
  characterBand: SafeRect;
  captionBand: SafeRect;
  /** Default Y coordinate where character feet touch the ground without entering captionBand */
  characterGroundY: number;
  /** Target character height in px for default medium/full-body framing */
  recommendedCharHeightPx: number;
  /** Slot X positions for left / center / right actors */
  slotX: Record<'left' | 'center' | 'right', number>;
}

/**
 * Canonical normalized safe-zone bands:
 * - 9:16: character focus 20%–60%, captions 62%–80%, bottom UI 80%–100%, horizontal 16% margins
 * - 16:9: character focus 14%–75%, captions 78%–92%, bottom UI 92%–100%, horizontal 12% margins
 */
export const SAFE_ZONE_BANDS: Record<ViewportAspectMode, SafeZoneBands> = {
  '9:16': {
    topMarginRatio: 0.12,
    bottomMarginRatio: 0.2,
    characterTopRatio: 0.2,
    characterBottomRatio: 0.6,
    captionTopRatio: 0.62,
    captionBottomRatio: 0.8,
    captionLeftRatio: 0.16,
    captionRightRatio: 0.16,
  },
  '16:9': {
    topMarginRatio: 0.08,
    bottomMarginRatio: 0.08,
    characterTopRatio: 0.14,
    characterBottomRatio: 0.75,
    captionTopRatio: 0.78,
    captionBottomRatio: 0.92,
    captionLeftRatio: 0.12,
    captionRightRatio: 0.12,
  },
};

export function detectAspectMode(width: number, height: number): ViewportAspectMode {
  return width > height ? '16:9' : '9:16';
}

export interface SafeZoneOptions {
  /** Optional pack-defined bottom safe zone margin percentage (e.g. 22–26 in 9:16 Shorts/TikTok) */
  safeZoneBottomPct?: number;
}

export function getSafeZoneLayout(
  stageWidth = 1080,
  stageHeight = 1920,
  options?: SafeZoneOptions,
): SafeZoneLayout {
  const w = Math.max(320, Math.round(stageWidth));
  const h = Math.max(240, Math.round(stageHeight));
  const aspectMode = detectAspectMode(w, h);
  const isLandscape = aspectMode === '16:9';
  const baseBands = SAFE_ZONE_BANDS[aspectMode];
  const requestedBottomRatio =
    typeof options?.safeZoneBottomPct === 'number' && Number.isFinite(options.safeZoneBottomPct)
      ? Math.max(
          isLandscape ? 0.08 : 0.2,
          Math.min(isLandscape ? 0.18 : 0.28, options.safeZoneBottomPct / 100),
        )
      : baseBands.bottomMarginRatio;
  const captionBottomRatio = Number((1 - requestedBottomRatio).toFixed(4));
  const captionTopRatio = isLandscape
    ? Math.min(baseBands.captionTopRatio, Math.max(0.7, captionBottomRatio - 0.14))
    : Math.min(baseBands.captionTopRatio, Math.max(0.58, captionBottomRatio - 0.16));
  const bands: SafeZoneBands = {
    ...baseBands,
    bottomMarginRatio: requestedBottomRatio,
    captionTopRatio,
    captionBottomRatio,
  };

  const safeTop = Math.round(h * bands.topMarginRatio);
  const safeBottom = Math.round(h * bands.captionBottomRatio);

  const charTop = Math.round(h * bands.characterTopRatio);
  const charBottom = Math.round(h * bands.characterBottomRatio);
  const capTop = Math.round(h * bands.captionTopRatio);
  const capBottom = Math.round(h * bands.captionBottomRatio);
  const capLeft = Math.round(w * bands.captionLeftRatio);
  const capRight = Math.round(w * (1 - bands.captionRightRatio));

  const characterBand: SafeRect = {
    x: Math.round(w * 0.1),
    y: charTop,
    width: Math.round(w * 0.8),
    height: Math.max(120, charBottom - charTop),
  };

  const captionBand: SafeRect = {
    x: capLeft,
    y: capTop,
    width: Math.max(280, capRight - capLeft),
    height: Math.max(80, capBottom - capTop),
  };

  // Place character feet cleanly at bottom of character band (guaranteed above captionBand.y)
  const characterGroundY = charBottom;
  // Medium full-body framing: ~42%–55% of frame height (fits inside characterBand without clipping top)
  const recommendedCharHeightPx = isLandscape
    ? Math.round(h * 0.56)
    : Math.round(h * 0.44);

  const slotX: Record<'left' | 'center' | 'right', number> = isLandscape
    ? {
        left: Math.round(w * 0.28),
        center: Math.round(w * 0.5),
        right: Math.round(w * 0.72),
      }
    : {
        left: Math.round(w * 0.278), // ~300px at 1080w
        center: Math.round(w * 0.5), // 540px at 1080w
        right: Math.round(w * 0.722), // ~780px at 1080w
      };

  return {
    aspectMode,
    stageWidth: w,
    stageHeight: h,
    isLandscape,
    bands,
    safeTop,
    safeBottom,
    characterBand,
    captionBand,
    characterGroundY,
    recommendedCharHeightPx,
    slotX,
  };
}

/** Check strict axis-aligned bounding-box intersection (zero-area touching edges do not overlap). */
export function rectsOverlap(a: SafeRect, b: SafeRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/** Verify an element bounding box lies completely inside the viewport with optional edge margin. */
export function isBoxInsideViewport(
  box: SafeRect,
  viewportWidth: number,
  viewportHeight: number,
  marginPx = 0,
): boolean {
  return (
    box.x >= marginPx &&
    box.y >= marginPx &&
    box.x + box.width <= viewportWidth - marginPx &&
    box.y + box.height <= viewportHeight - marginPx
  );
}

/**
 * Compute CSS bottom/left/right percentages for React/Remotion caption overlay
 * so Preview and PixiJS Export render captions in the exact same band.
 */
export function getRemotionCaptionBoxStyle(
  stageWidth: number,
  stageHeight: number,
  options?: SafeZoneOptions,
): {
  leftPct: string;
  rightPct: string;
  bottomPct: string;
  maxHeightPx: number;
} {
  const layout = getSafeZoneLayout(stageWidth, stageHeight, options);
  const bottomRatio = 1 - layout.bands.captionBottomRatio;
  return {
    leftPct: `${(layout.bands.captionLeftRatio * 100).toFixed(1)}%`,
    rightPct: `${(layout.bands.captionRightRatio * 100).toFixed(1)}%`,
    bottomPct: `${(bottomRatio * 100).toFixed(1)}%`,
    maxHeightPx: layout.captionBand.height,
  };
}
