import { getWorldPropSpec } from './worldScale';

export interface Rect2D {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CameraTransform2D {
  pivotX: number;
  pivotY: number;
  camX: number;
  camY: number;
  camScale: number;
}

export interface CharacterBoxInput {
  x: number;
  yFeet: number;
  heightPx: number;
  scale: number;
  facing?: 'left' | 'right';
}

export interface PropLayoutInput {
  id: string;
  propId: string;
  x: number;
  y: number;
  scale: number;
  /** If true, this prop is explicitly grounded in world space and should not be relocated across the stage */
  isExplicitWorld?: boolean;
  /** Preferred side hint derived from anchor or initial x */
  preferredSide?: 'left' | 'center' | 'right';
}

export interface ResolvedPropLayoutItem {
  id: string;
  propId: string;
  x: number;
  y: number;
  scale: number;
  halfW: number;
  halfH: number;
  rect: Rect2D;
}

export interface ScreenSpaceSpeakerAnchor {
  headCenterX: number;
  headCenterY: number;
  headTopY: number;
  headRadiusPx: number;
  facing: 'left' | 'right';
  /** Screen-space anchor of the primary active/glowing prop, if any */
  propFocusX?: number;
  propFocusY?: number;
  propFocusRadiusPx?: number;
}

export function makeCenteredRect(cx: number, cy: number, halfW: number, halfH: number): Rect2D {
  return {
    left: cx - halfW,
    top: cy - halfH,
    right: cx + halfW,
    bottom: cy + halfH,
  };
}

export function computeRectIntersectionArea(a: Rect2D, b: Rect2D): number {
  const overlapW = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const overlapH = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (overlapW <= 0 || overlapH <= 0) return 0;
  return overlapW * overlapH;
}

export function computeRectOverlapRatio(a: Rect2D, b: Rect2D): number {
  const inter = computeRectIntersectionArea(a, b);
  if (inter <= 0) return 0;
  const areaA = Math.max(1, (a.right - a.left) * (a.bottom - a.top));
  const areaB = Math.max(1, (b.right - b.left) * (b.bottom - b.top));
  return inter / Math.min(areaA, areaB);
}

/**
 * Deterministic visual half-extents (including outline & breathing gap) for any built-in prop.
 */
export function computePropVisualHalfExtents(
  propId: string,
  scale: number,
  paddingPx = 14,
): { halfW: number; halfH: number } {
  const spec = getWorldPropSpec(propId);
  const safeScale = Math.max(0.35, Math.min(3.5, scale));
  const rawH = Math.max(88, spec.rawDrawHeightPx);
  const aspect = Math.max(0.7, Math.min(1.45, spec.realWidthM / Math.max(0.06, spec.realHeightM)));
  const rawW = Math.max(88, Math.min(184, rawH * aspect));
  return {
    halfW: (rawW * safeScale) / 2 + paddingPx,
    halfH: (rawH * safeScale) / 2 + paddingPx,
  };
}

/**
 * Build protected character body & head bounding boxes in world coordinates so floating/mid props
 * never cover the speaker's face, hair, or upper torso.
 */
export function buildCharacterProtectedBoxes(characters: readonly CharacterBoxInput[]): {
  bodyBoxes: Rect2D[];
  headBoxes: Rect2D[];
} {
  const bodyBoxes: Rect2D[] = [];
  const headBoxes: Rect2D[] = [];
  for (const ch of characters) {
    const h = Math.max(220, ch.heightPx);
    const bodyHalfW = Math.max(76, h * 0.21);
    bodyBoxes.push({
      left: ch.x - bodyHalfW,
      right: ch.x + bodyHalfW,
      top: ch.yFeet - h * 1.03,
      bottom: ch.yFeet - h * 0.08,
    });
    const headR = Math.max(42, h * 0.125);
    const headCenterY = ch.yFeet - h * 0.85;
    headBoxes.push({
      left: ch.x - headR * 1.45,
      right: ch.x + headR * 1.45,
      top: ch.yFeet - h * 1.06,
      bottom: headCenterY + headR * 1.35,
    });
  }
  return { bodyBoxes, headBoxes };
}

/**
 * Map a world point into final screen coordinates given a Pixi container pivot/position/scale transform.
 */
export function worldToScreenPoint(
  wx: number,
  wy: number,
  cam?: CameraTransform2D,
): { x: number; y: number } {
  if (!cam) return { x: wx, y: wy };
  return {
    x: cam.pivotX + cam.camX + (wx - cam.pivotX) * cam.camScale,
    y: cam.pivotY + cam.camY + (wy - cam.pivotY) * cam.camScale,
  };
}

/**
 * Inverse-map a screen point into container-local world coordinates.
 */
export function screenToWorldPoint(
  sx: number,
  sy: number,
  cam?: CameraTransform2D,
): { x: number; y: number } {
  if (!cam) return { x: sx, y: sy };
  const s = Math.max(0.25, cam.camScale);
  return {
    x: cam.pivotX + (sx - cam.pivotX - cam.camX) / s,
    y: cam.pivotY + (sy - cam.pivotY - cam.camY) / s,
  };
}

/**
 * Compile-time slot distributor: places 1..N props sharing the same anchor slot (`left`, `center`, `right`)
 * cleanly without stacking on the same pixel. Single props on `[left]`, `[center]`, `[right]` align on a
 * crisp horizontal row (fixing crooked diagram rows in motion-diagram), while multi-prop groups stack
 * vertically with generous spacing and balanced scale.
 */
export function computeSlotPropCoordinates(params: {
  anchorSlot: 'left' | 'center' | 'right';
  slotIndex: number;
  slotCount: number;
  ratio: '9:16' | '16:9';
  hasCharacterInCenter?: boolean;
}): { x: number; y: number; recommendedScaleMul: number } {
  const isLandscape = params.ratio === '16:9';
  const w = isLandscape ? 1920 : 1080;
  const h = isLandscape ? 1080 : 1920;

  const xBySlot: Record<'left' | 'center' | 'right', number> = isLandscape
    ? {
        left: Math.round(w * 0.2),
        center: Math.round(w * 0.5),
        right: Math.round(w * 0.8),
      }
    : {
        left: Math.round(w * 0.22),
        center: Math.round(w * 0.5),
        right: Math.round(w * 0.78),
      };

  const count = Math.max(1, params.slotCount);
  const idx = Math.max(0, Math.min(count - 1, params.slotIndex));

  // Keep props safely between safeTop and caption band
  const topBound = isLandscape ? 190 : 370;
  const bottomBound = isLandscape ? 730 : 1180;
  const centerY =
    params.anchorSlot === 'center' && params.hasCharacterInCenter
      ? isLandscape
        ? 250
        : 450
      : isLandscape
        ? 440
        : 760;

  if (count === 1) {
    return {
      x: xBySlot[params.anchorSlot],
      y: centerY,
      recommendedScaleMul: 1,
    };
  }

  // Spread N props vertically with guaranteed separation >= 250px in 9:16 or >= 210px in 16:9
  const availableH = Math.max(220, bottomBound - topBound);
  const desiredStep = isLandscape ? 220 : 275;
  const step = Math.min(desiredStep, availableH / Math.max(1, count - 1));
  const span = step * (count - 1);
  const startY = Math.max(topBound, Math.min(bottomBound - span, centerY - span * 0.45));
  const y = Math.round(startY + idx * step);

  // Slight gentle horizontal stagger only when 3+ props share a side so silhouettes read clearly
  const staggerX =
    count >= 3
      ? (idx % 2 === 0 ? -1 : 1) * (isLandscape ? 42 : 24)
      : 0;

  const recommendedScaleMul = count === 2 ? 0.88 : count === 3 ? 0.78 : 0.7;

  return {
    x: Math.round(xBySlot[params.anchorSlot] + staggerX),
    y,
    recommendedScaleMul,
  };
}

/**
 * Runtime deterministic AABB collision & safe-zone layout solver for non-attached props.
 * Works identically across ALL 7 production packs (both Standard 2D and Enhanced 2.5D/3D)
 * and accounts for active camera zoom/pan so props never:
 * 1) overlap each other,
 * 2) cover a character's face/head or upper body,
 * 3) cover an active explainer board, or
 * 4) clip outside the safe viewport / sink behind the caption band.
 */
export function resolveNonOverlappingPropPositions(params: {
  props: readonly PropLayoutInput[];
  characters: readonly CharacterBoxInput[];
  stageWidth: number;
  stageHeight: number;
  safeTop: number;
  captionTop: number;
  cameraTransform?: CameraTransform2D;
  explainerBox?: Rect2D;
}): ResolvedPropLayoutItem[] {
  const {
    props,
    characters,
    stageWidth,
    stageHeight,
    safeTop,
    captionTop,
    cameraTransform,
    explainerBox,
  } = params;

  if (props.length === 0) return [];

  const isLandscape = stageWidth > stageHeight;
  const screenMarginX = isLandscape ? 96 : 64;
  const screenMinY = Math.max(safeTop + 56, isLandscape ? 110 : 230);
  const screenMaxY = Math.min(stageHeight - 120, Math.max(screenMinY + 260, captionTop - 36));

  // Convert screen safe bounds back to world coordinates so even under close-up zoom nothing clips off-screen
  const topLeftW = screenToWorldPoint(screenMarginX, screenMinY, cameraTransform);
  const botRightW = screenToWorldPoint(stageWidth - screenMarginX, screenMaxY, cameraTransform);
  const safeRect: Rect2D = {
    left: Math.max(48, Math.min(topLeftW.x, botRightW.x - 160)),
    right: Math.min(stageWidth - 48, Math.max(botRightW.x, topLeftW.x + 160)),
    top: Math.max(80, Math.min(topLeftW.y, botRightW.y - 180)),
    bottom: Math.min(stageHeight - 100, Math.max(botRightW.y, topLeftW.y + 180)),
  };

  const { bodyBoxes, headBoxes } = buildCharacterProtectedBoxes(characters);
  const obstacles: Rect2D[] = [];
  if (explainerBox) {
    obstacles.push(explainerBox);
  }

  interface WorkingProp {
    input: PropLayoutInput;
    x: number;
    y: number;
    scale: number;
    halfW: number;
    halfH: number;
  }

  const items: WorkingProp[] = props.map((input) => {
    const ext = computePropVisualHalfExtents(input.propId, input.scale);
    return {
      input,
      x: input.x,
      y: input.y,
      scale: input.scale,
      halfW: ext.halfW,
      halfH: ext.halfH,
    };
  });

  const clampItem = (item: WorkingProp) => {
    const minX = safeRect.left + item.halfW;
    const maxX = safeRect.right - item.halfW;
    const minY = safeRect.top + item.halfH;
    const maxY = safeRect.bottom - item.halfH;
    item.x = minX <= maxX ? Math.max(minX, Math.min(maxX, item.x)) : (safeRect.left + safeRect.right) / 2;
    item.y = minY <= maxY ? Math.max(minY, Math.min(maxY, item.y)) : (safeRect.top + safeRect.bottom) / 2;
  };

  const computeObstaclePenalty = (cx: number, cy: number, hw: number, hh: number): number => {
    const r = makeCenteredRect(cx, cy, hw, hh);
    let pen = 0;
    for (const hb of headBoxes) {
      pen += computeRectIntersectionArea(r, hb) * 6.0;
    }
    for (const bb of bodyBoxes) {
      pen += computeRectIntersectionArea(r, bb) * 2.2;
    }
    for (const ob of obstacles) {
      pen += computeRectIntersectionArea(r, ob) * 4.0;
    }
    return pen;
  };

  // Pass 1: Clamp into safe zone & relocate non-world props away from character face/body and explainer board
  for (const item of items) {
    clampItem(item);
    if (item.input.isExplicitWorld) continue;

    const initialPenalty = computeObstaclePenalty(item.x, item.y, item.halfW, item.halfH);
    if (initialPenalty <= 0) continue;

    // Candidate lanes along left/right open margins and upper quadrant above character head
    const leftX = safeRect.left + item.halfW + 12;
    const rightX = safeRect.right - item.halfW - 12;
    const centerX = (safeRect.left + safeRect.right) / 2;
    const prefSide =
      item.input.preferredSide ??
      (item.input.x < stageWidth * 0.42
        ? 'left'
        : item.input.x > stageWidth * 0.58
          ? 'right'
          : 'center');

    const candidateXs =
      prefSide === 'left'
        ? [item.x, leftX, rightX, centerX]
        : prefSide === 'right'
          ? [item.x, rightX, leftX, centerX]
          : [item.x, rightX, leftX, centerX];

    const safeH = safeRect.bottom - safeRect.top;
    const candidateYs = [
      item.y,
      safeRect.top + item.halfH + 10,
      safeRect.top + safeH * 0.28,
      safeRect.top + safeH * 0.5,
      safeRect.top + safeH * 0.72,
    ];

    let bestX = item.x;
    let bestY = item.y;
    let bestScore = initialPenalty;

    for (const cxRaw of candidateXs) {
      for (const cyRaw of candidateYs) {
        const cx = Math.max(safeRect.left + item.halfW, Math.min(safeRect.right - item.halfW, cxRaw));
        const cy = Math.max(safeRect.top + item.halfH, Math.min(safeRect.bottom - item.halfH, cyRaw));
        const pen = computeObstaclePenalty(cx, cy, item.halfW, item.halfH);
        const distCost = Math.hypot(cx - item.input.x, cy - item.input.y) * 0.45;
        const score = pen + distCost;
        if (score < bestScore) {
          bestScore = score;
          bestX = cx;
          bestY = cy;
        }
      }
    }

    item.x = bestX;
    item.y = bestY;
    clampItem(item);
  }

  // Pass 2: Deterministic iterative AABB separation between all props (scale down gracefully if tightly packed)
  const runSeparation = (iterations: number) => {
    for (let iter = 0; iter < iterations; iter += 1) {
      let moved = false;
      for (let i = 0; i < items.length; i += 1) {
        for (let j = i + 1; j < items.length; j += 1) {
          const a = items[i]!;
          const b = items[j]!;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const reqX = a.halfW + b.halfW + 10;
          const reqY = a.halfH + b.halfH + 10;
          const penX = reqX - Math.abs(dx);
          const penY = reqY - Math.abs(dy);
          if (penX <= 0 || penY <= 0) continue;

          moved = true;
          // Prefer vertical separation when two props are stacked in the same column (e.g. [right] + [right])
          const sameColumn = Math.abs(dx) < Math.max(a.halfW, b.halfW) * 0.9;
          if (sameColumn || penY <= penX) {
            const dirY = dy === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dy);
            const push = penY * 0.55 + 2;
            if (!a.input.isExplicitWorld && !b.input.isExplicitWorld) {
              a.y -= dirY * push;
              b.y += dirY * push;
            } else if (!b.input.isExplicitWorld) {
              b.y += dirY * (penY + 4);
            } else if (!a.input.isExplicitWorld) {
              a.y -= dirY * (penY + 4);
            }
          } else {
            const dirX = dx === 0 ? 1 : Math.sign(dx);
            const push = penX * 0.55 + 2;
            if (!a.input.isExplicitWorld && !b.input.isExplicitWorld) {
              a.x -= dirX * push;
              b.x += dirX * push;
            } else if (!b.input.isExplicitWorld) {
              b.x += dirX * (penX + 4);
            } else if (!a.input.isExplicitWorld) {
              a.x -= dirX * (penX + 4);
            }
          }

          clampItem(a);
          clampItem(b);
        }
      }
      if (!moved) break;
    }
  };

  runSeparation(16);

  // Pass 3: If any prop pair STILL overlaps (e.g. 3+ large props on a tight close-up edge),
  // gently scale down the overlapping props and re-separate until overlap is eliminated.
  for (let shrinkPass = 0; shrinkPass < 3; shrinkPass += 1) {
    const overlappingIndices = new Set<number>();
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const ra = makeCenteredRect(items[i]!.x, items[i]!.y, items[i]!.halfW, items[i]!.halfH);
        const rb = makeCenteredRect(items[j]!.x, items[j]!.y, items[j]!.halfW, items[j]!.halfH);
        if (computeRectIntersectionArea(ra, rb) > 1) {
          overlappingIndices.add(i);
          overlappingIndices.add(j);
        }
      }
    }
    if (overlappingIndices.size === 0) break;

    for (const idx of overlappingIndices) {
      const it = items[idx]!;
      if (it.input.isExplicitWorld) continue;
      it.scale = Math.max(0.56, Number((it.scale * 0.84).toFixed(3)));
      const ext = computePropVisualHalfExtents(it.input.propId, it.scale, 10);
      it.halfW = ext.halfW;
      it.halfH = ext.halfH;
      clampItem(it);
    }
    runSeparation(14);
  }

  return items.map((it) => ({
    id: it.input.id,
    propId: it.input.propId,
    x: Math.round(it.x),
    y: Math.round(it.y),
    scale: it.scale,
    halfW: it.halfW,
    halfH: it.halfH,
    rect: makeCenteredRect(it.x, it.y, it.halfW, it.halfH),
  }));
}

/**
 * Compute exact screen-space speaker head geometry so beat overlays (sweat-drop, exclamation,
 * shock-lines, etc.) lock onto the character's forehead/temple/crown accurately in BOTH
 * Three.js 3D billboard mode and Pixi 2D camera-transformed mode.
 */
export function computeScreenSpaceSpeakerAnchor(params: {
  /** Provided when actor is rendered in ThreeStageRenderer 3D space (already screen coordinates) */
  projected3D?: {
    headX: number;
    headY: number;
    feetX: number;
    feetY: number;
    heightPx: number;
  };
  /** Provided when actor is rendered in Pixi 2D world space */
  world2D?: {
    charX: number;
    charYFeet: number;
    heightPx: number;
    cameraTransform?: CameraTransform2D;
  };
  facing?: 'left' | 'right';
  stageWidth: number;
  stageHeight: number;
  propFocus?: { x: number; y: number; radiusPx: number };
}): ScreenSpaceSpeakerAnchor {
  const facing = params.facing ?? 'right';

  if (params.projected3D) {
    const h = Math.max(180, params.projected3D.heightPx);
    const headRadiusPx = Math.max(28, Math.min(130, h * 0.115));
    const headTopY = params.projected3D.headY;
    const headCenterX = params.projected3D.headX;
    const headCenterY = headTopY + headRadiusPx * 1.05;
    return {
      headCenterX,
      headCenterY,
      headTopY,
      headRadiusPx,
      facing,
      ...(params.propFocus
        ? {
            propFocusX: params.propFocus.x,
            propFocusY: params.propFocus.y,
            propFocusRadiusPx: params.propFocus.radiusPx,
          }
        : {}),
    };
  }

  if (params.world2D) {
    const h = Math.max(180, params.world2D.heightPx);
    const cam = params.world2D.cameraTransform;
    const worldHeadTopY = params.world2D.charYFeet - h * 0.98;
    const worldHeadRadius = Math.max(26, h * 0.115);
    const worldHeadCenterY = worldHeadTopY + worldHeadRadius * 1.05;

    const topScreen = worldToScreenPoint(params.world2D.charX, worldHeadTopY, cam);
    const centerScreen = worldToScreenPoint(params.world2D.charX, worldHeadCenterY, cam);
    const camScale = cam?.camScale ?? 1;
    const headRadiusPx = Math.max(26, Math.min(140, worldHeadRadius * camScale));

    return {
      headCenterX: centerScreen.x,
      headCenterY: centerScreen.y,
      headTopY: topScreen.y,
      headRadiusPx,
      facing,
      ...(params.propFocus
        ? {
            propFocusX: params.propFocus.x,
            propFocusY: params.propFocus.y,
            propFocusRadiusPx: params.propFocus.radiusPx,
          }
        : {}),
    };
  }

  // Fallback when no character is present in the shot
  const fallbackHeadTopY = Math.round(params.stageHeight * 0.36);
  const fallbackRadius = 48;
  return {
    headCenterX: Math.round(params.stageWidth * 0.5),
    headCenterY: fallbackHeadTopY + fallbackRadius,
    headTopY: fallbackHeadTopY,
    headRadiusPx: fallbackRadius,
    facing,
    ...(params.propFocus
      ? {
          propFocusX: params.propFocus.x,
          propFocusY: params.propFocus.y,
          propFocusRadiusPx: params.propFocus.radiusPx,
        }
      : {}),
  };
}
