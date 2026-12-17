import { Container, Graphics } from 'pixi.js';
import type { BeatOverlayType } from '../shared/schemas';
import type { ScreenSpaceSpeakerAnchor } from './layoutSolver';

export interface BeatOverlayParams {
  overlays: readonly BeatOverlayType[];
  anchorX: number;
  anchorY: number;
  /** Accurate screen-space speaker & prop geometry (when provided, overrides legacy raw anchorX/anchorY) */
  speakerAnchor?: ScreenSpaceSpeakerAnchor;
  stageWidth: number;
  stageHeight: number;
  safeTop?: number;
  shotLocalTimeMs: number;
  accentColorHex?: number;
  /** Optional look hint so contrast adapts cleanly for light-paper packs (riso, paper-cut) vs dark scenes */
  isLightCanvas?: boolean;
}

export interface SweatDropFrameState {
  x: number;
  y: number;
  foreheadStartY: number;
  headTopY: number;
  alpha: number;
  scale: number;
  cycleProgress: number;
}

/**
 * Pure deterministic gravity physics for the worried/nervous `sweat-drop` beat overlay.
 * - Starts strictly ON the character's forehead/temple (`headTopY + headRadius * 0.46`, NEVER above the crown).
 * - Slides STRICTLY DOWNWARD along gravity (`u^1.55`) down toward the cheek.
 * - Fades in cleanly on the forehead (`u: 0..0.14`) and fades out at the bottom (`u: 0.78..1.0`)
 *   so it NEVER snaps or flies upward on loop reset.
 */
export function computeSweatDropFrameState(params: {
  headCenterX: number;
  headTopY: number;
  headRadiusPx: number;
  facing: 'left' | 'right';
  stageWidth: number;
  stageHeight: number;
  shotLocalTimeMs: number;
}): SweatDropFrameState {
  const tSec = Math.max(0, params.shotLocalTimeMs / 1000);
  const cycleSec = 1.45;
  const u = (tSec % cycleSec) / cycleSec;

  const r = Math.max(28, Math.min(130, params.headRadiusPx));
  // Place on the outer temple side clear of eyes/nose
  const sideDir = params.facing === 'right' ? -1 : 1;
  const rawX = params.headCenterX + sideDir * r * 0.82;
  const x = Math.max(44, Math.min(params.stageWidth - 44, rawX));

  // Anchor strictly on the forehead/temple (below the crown `headTopY`)
  const foreheadStartY = Math.max(
    params.headTopY + r * 0.46,
    Math.min(params.stageHeight - 240, params.headTopY + r * 0.46),
  );
  const travelPx = Math.max(28, r * 0.96);
  const gravityFall = Math.pow(u, 1.55) * travelPx;
  const y = Math.min(params.stageHeight - 180, foreheadStartY + gravityFall);

  let alpha = 0.94;
  let scale = Math.max(0.65, Math.min(1.25, r / 54));
  if (u < 0.14) {
    const f = u / 0.14;
    alpha = 0.94 * f;
    scale *= 0.65 + 0.35 * f;
  } else if (u > 0.78) {
    const f = (u - 0.78) / 0.22;
    alpha = 0.94 * Math.max(0, 1 - f);
    scale *= 1 - 0.32 * f;
  }

  return {
    x,
    y,
    foreheadStartY,
    headTopY: params.headTopY,
    alpha,
    scale,
    cycleProgress: u,
  };
}

/**
 * Deterministic lightweight 2D beat overlays for snappy storytelling punctuation:
 * spark-burst, shock-lines, pulse-rings, wave-line, sweat-drop, exclamation.
 * Uses pure procedural PixiJS Graphics driven by shotLocalTimeMs (zero random jitter).
 */
export function buildBeatOverlaysLayer(params: BeatOverlayParams): Container | null {
  if (!params.overlays || params.overlays.length === 0) return null;

  const container = new Container();
  const g = new Graphics();
  const tSec = Math.max(0, params.shotLocalTimeMs / 1000);
  const pop = Math.min(1, Math.sin(Math.min(1, tSec / 0.22) * Math.PI * 0.5) * 1.06);
  const accent = params.accentColorHex ?? 0xfacc15;
  const safeTop = params.safeTop ?? (params.stageWidth > params.stageHeight ? 54 : 110);

  const sa = params.speakerAnchor;
  const headCenterX = sa
    ? sa.headCenterX
    : Math.max(120, Math.min(params.stageWidth - 120, params.anchorX));
  const headTopY = sa
    ? sa.headTopY
    : Math.max(140, Math.min(params.stageHeight - 460, params.anchorY));
  const headRadiusPx = sa ? sa.headRadiusPx : 52;
  const headCenterY = sa ? sa.headCenterY : headTopY + headRadiusPx;
  const facing = sa?.facing ?? 'right';
  const facingDir = facing === 'right' ? 1 : -1;
  const outerTempleDir = -facingDir;

  // Prop-anchored FX target (falls back to character gesture zone clear of the face)
  const fxTargetX =
    sa?.propFocusX !== undefined
      ? Math.max(96, Math.min(params.stageWidth - 96, sa.propFocusX))
      : Math.max(110, Math.min(params.stageWidth - 110, headCenterX + facingDir * headRadiusPx * 1.75));
  const fxTargetY =
    sa?.propFocusY !== undefined
      ? Math.max(safeTop + 96, Math.min(params.stageHeight - 280, sa.propFocusY))
      : Math.max(safeTop + 120, Math.min(params.stageHeight - 360, headCenterY + headRadiusPx * 0.9));
  const fxTargetR = Math.max(44, Math.min(110, sa?.propFocusRadiusPx ?? 64));

  // Cap simultaneous overlays at 2 to prevent cluttered visual noise
  const activeOverlays = params.overlays.slice(0, 2);

  for (const kind of activeOverlays) {
    switch (kind) {
      case 'spark-burst': {
        const rays = 10;
        const cycle = (tSec * 2.1) % 1;
        const innerR = (fxTargetR * 0.72 + cycle * 22) * pop;
        const outerR = (fxTargetR * 1.18 + cycle * 38) * pop;
        const alpha = Math.max(0.22, 1 - cycle * 0.72);
        for (let i = 0; i < rays; i += 1) {
          const ang = (i / rays) * Math.PI * 2 + 0.18;
          const x1 = fxTargetX + Math.cos(ang) * innerR;
          const y1 = fxTargetY + Math.sin(ang) * innerR;
          const x2 = fxTargetX + Math.cos(ang) * outerR;
          const y2 = fxTargetY + Math.sin(ang) * outerR;
          g.moveTo(x1, y1).lineTo(x2, y2).stroke({
            width: i % 2 === 0 ? 6.5 : 4,
            color: i % 2 === 0 ? accent : params.isLightCanvas ? 0x1e293b : 0xffffff,
            alpha,
            cap: 'round',
          });
        }
        break;
      }

      case 'shock-lines': {
        const cx = Math.max(params.stageWidth * 0.32, Math.min(params.stageWidth * 0.68, headCenterX));
        const cy = Math.max(params.stageHeight * 0.28, Math.min(params.stageHeight * 0.56, headCenterY));
        const count = 18;
        const jitterPhase = Math.floor(tSec * 10) % 2 === 0 ? 0 : 0.05;
        const strokeCol = params.isLightCanvas ? 0x1e293b : 0xffffff;
        for (let i = 0; i < count; i += 1) {
          const ang = (i / count) * Math.PI * 2 + jitterPhase;
          // Generous clear zone around character's face & torso
          const rStart = Math.min(params.stageWidth, params.stageHeight) * (i % 2 === 0 ? 0.46 : 0.5);
          const rEnd = Math.max(params.stageWidth, params.stageHeight) * 0.74;
          g.moveTo(cx + Math.cos(ang) * rStart, cy + Math.sin(ang) * rStart)
            .lineTo(cx + Math.cos(ang) * rEnd, cy + Math.sin(ang) * rEnd)
            .stroke({
              width: i % 3 === 0 ? 5.5 : 3.2,
              color: strokeCol,
              alpha: params.isLightCanvas ? 0.24 : 0.36,
              cap: 'round',
            });
        }
        break;
      }

      case 'pulse-rings': {
        for (let ring = 0; ring < 3; ring += 1) {
          const phase = (tSec * 1.1 + ring * 0.33) % 1;
          const radius = fxTargetR * 0.65 + phase * (fxTargetR * 1.55);
          const alpha = (1 - phase) * 0.72;
          g.circle(fxTargetX, fxTargetY, radius).stroke({
            width: Math.max(2, 5 * (1 - phase * 0.55)),
            color: ring % 2 === 0 ? accent : 0x38bdf8,
            alpha,
          });
        }
        break;
      }

      case 'wave-line': {
        const spanW = Math.min(280, Math.max(180, fxTargetR * 3.1));
        const startX = Math.max(
          48,
          Math.min(params.stageWidth - spanW - 48, fxTargetX - spanW / 2),
        );
        const baseY = Math.min(params.stageHeight - 280, fxTargetY + fxTargetR * 0.92);
        const steps = 24;
        for (let ribbon = 0; ribbon < 2; ribbon += 1) {
          const yOff = ribbon * 16;
          for (let s = 0; s <= steps; s += 1) {
            const u = s / steps;
            const wx = startX + u * spanW;
            const wy =
              baseY +
              yOff +
              Math.sin(u * Math.PI * 4 - tSec * 7.2 + ribbon * 1.2) *
                (12 - ribbon * 3) *
                Math.sin(u * Math.PI);
            if (s === 0) g.moveTo(wx, wy);
            else g.lineTo(wx, wy);
          }
          g.stroke({
            width: ribbon === 0 ? 6 : 3.5,
            color: ribbon === 0 ? 0x38bdf8 : 0xbae6fd,
            alpha: ribbon === 0 ? 0.88 : 0.58,
            cap: 'round',
            join: 'round',
          });
        }
        break;
      }

      case 'sweat-drop': {
        const drop = computeSweatDropFrameState({
          headCenterX,
          headTopY,
          headRadiusPx,
          facing,
          stageWidth: params.stageWidth,
          stageHeight: params.stageHeight,
          shotLocalTimeMs: params.shotLocalTimeMs,
        });
        if (drop.alpha > 0.02) {
          const s = drop.scale;
          const dx = drop.x;
          const dy = drop.y;
          // Teardrop silhouette anchored directly on temple/forehead, sliding downward with gravity
          g.moveTo(dx, dy - 18 * s)
            .bezierCurveTo(dx + 12.5 * s, dy - 1 * s, dx + 12.5 * s, dy + 14 * s, dx, dy + 16 * s)
            .bezierCurveTo(dx - 12.5 * s, dy + 14 * s, dx - 12.5 * s, dy - 1 * s, dx, dy - 18 * s)
            .closePath()
            .fill({ color: 0x38bdf8, alpha: drop.alpha })
            .stroke({ width: 3.2 * s, color: 0xffffff, alpha: drop.alpha, join: 'round' });
          // Glossy highlight dot on the upper-left curve of the drop
          g.circle(dx - 3.5 * s, dy + 3 * s, 2.8 * s).fill({
            color: 0xffffff,
            alpha: drop.alpha * 0.88,
          });
        }
        break;
      }

      case 'exclamation': {
        const ex = Math.max(
          64,
          Math.min(params.stageWidth - 64, headCenterX + outerTempleDir * headRadiusPx * 1.05),
        );
        const dampedBounce =
          tSec < 0.3
            ? Math.sin((tSec / 0.3) * Math.PI) * 10 * (1 - tSec / 0.35)
            : 0;
        const ey = Math.max(
          safeTop + 76,
          Math.min(params.stageHeight - 360, headTopY - headRadiusPx * 0.22),
        );
        const s = Math.max(0.75, Math.min(1.15, headRadiusPx / 52));
        const yTop = ey - 52 * s - dampedBounce;
        // Crisp die-cut white backing for contrast across light & dark scenes
        g.roundRect(ex - 12 * s, yTop - 5 * s, 24 * s, 56 * s, 12 * s).fill({ color: 0xffffff });
        g.circle(ex, ey + 15 * s - dampedBounce, 13 * s).fill({ color: 0xffffff });
        // Bold crimson exclamation glyph
        g.roundRect(ex - 7.5 * s, yTop, 15 * s, 44 * s, 7.5 * s).fill({ color: 0xef4444 });
        g.circle(ex, ey + 15 * s - dampedBounce, 8.5 * s).fill({ color: 0xef4444 });
        break;
      }
    }
  }

  container.addChild(g);
  return container;
}
