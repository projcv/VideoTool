import { Container, Graphics } from 'pixi.js';
import type { BeatOverlayType } from '../shared/schemas';

export interface BeatOverlayParams {
  overlays: readonly BeatOverlayType[];
  anchorX: number;
  anchorY: number;
  stageWidth: number;
  stageHeight: number;
  shotLocalTimeMs: number;
  accentColorHex?: number;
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
  const pop = Math.min(1, Math.sin(Math.min(1, tSec / 0.22) * Math.PI * 0.5) * 1.08);
  const accent = params.accentColorHex ?? 0xfacc15;
  const ax = Math.max(120, Math.min(params.stageWidth - 120, params.anchorX));
  const ay = Math.max(240, Math.min(params.stageHeight - 460, params.anchorY));

  for (const kind of params.overlays) {
    switch (kind) {
      case 'spark-burst': {
        const rays = 10;
        const cycle = (tSec * 2.2) % 1;
        const innerR = (42 + cycle * 28) * pop;
        const outerR = (84 + cycle * 44) * pop;
        const alpha = Math.max(0.25, 1 - cycle * 0.72);
        for (let i = 0; i < rays; i += 1) {
          const ang = (i / rays) * Math.PI * 2 + 0.18;
          const x1 = ax + Math.cos(ang) * innerR;
          const y1 = ay + Math.sin(ang) * innerR;
          const x2 = ax + Math.cos(ang) * outerR;
          const y2 = ay + Math.sin(ang) * outerR;
          g.moveTo(x1, y1).lineTo(x2, y2).stroke({
            width: i % 2 === 0 ? 7 : 4.5,
            color: i % 2 === 0 ? accent : 0xffffff,
            alpha,
            cap: 'round',
          });
        }
        break;
      }

      case 'shock-lines': {
        const cx = params.stageWidth / 2;
        const cy = params.stageHeight * 0.44;
        const count = 20;
        const jitterPhase = Math.floor(tSec * 12) % 2 === 0 ? 0 : 0.06;
        for (let i = 0; i < count; i += 1) {
          const ang = (i / count) * Math.PI * 2 + jitterPhase;
          const rStart = Math.min(params.stageWidth, params.stageHeight) * (i % 2 === 0 ? 0.42 : 0.46);
          const rEnd = Math.max(params.stageWidth, params.stageHeight) * 0.72;
          g.moveTo(cx + Math.cos(ang) * rStart, cy + Math.sin(ang) * rStart)
            .lineTo(cx + Math.cos(ang) * rEnd, cy + Math.sin(ang) * rEnd)
            .stroke({
              width: i % 3 === 0 ? 6 : 3.5,
              color: 0xffffff,
              alpha: 0.42,
              cap: 'round',
            });
        }
        break;
      }

      case 'pulse-rings': {
        for (let ring = 0; ring < 3; ring += 1) {
          const phase = (tSec * 1.15 + ring * 0.33) % 1;
          const radius = 36 + phase * 135;
          const alpha = (1 - phase) * 0.75;
          g.circle(ax, ay, radius).stroke({
            width: 5 * (1 - phase * 0.5),
            color: ring % 2 === 0 ? accent : 0x38bdf8,
            alpha,
          });
        }
        break;
      }

      case 'wave-line': {
        const spanW = 240;
        const startX = ax - spanW / 2;
        const baseY = ay - 96;
        const steps = 24;
        for (let s = 0; s <= steps; s += 1) {
          const u = s / steps;
          const wx = startX + u * spanW;
          const wy = baseY + Math.sin(u * Math.PI * 4 - tSec * 7.5) * 14 * Math.sin(u * Math.PI);
          if (s === 0) g.moveTo(wx, wy);
          else g.lineTo(wx, wy);
        }
        g.stroke({ width: 6, color: 0x38bdf8, alpha: 0.88, cap: 'round', join: 'round' });
        break;
      }

      case 'sweat-drop': {
        const dropX = ax + 78;
        const slide = Math.sin(Math.min(1, (tSec % 1.4) / 0.85) * Math.PI * 0.5) * 26;
        const dropY = ay - 62 + slide;
        g.moveTo(dropX, dropY - 22)
          .bezierCurveTo(dropX + 16, dropY, dropX + 16, dropY + 18, dropX, dropY + 20)
          .bezierCurveTo(dropX - 16, dropY + 18, dropX - 16, dropY, dropX, dropY - 22)
          .closePath()
          .fill({ color: 0x38bdf8, alpha: 0.94 })
          .stroke({ width: 4, color: 0xffffff, join: 'round' });
        g.circle(dropX - 4, dropY + 4, 3.5).fill({ color: 0xffffff, alpha: 0.85 });
        break;
      }

      case 'exclamation': {
        const ex = ax + 82;
        const ey = ay - 88;
        const bounce = Math.sin(Math.min(1, tSec / 0.25) * Math.PI) * 12;
        const yTop = ey - 58 - bounce;
        // Crisp white die-cut backing
        g.roundRect(ex - 13, yTop - 6, 26, 62, 13).fill({ color: 0xffffff });
        g.circle(ex, ey + 18 - bounce, 14).fill({ color: 0xffffff });
        // Bold crimson/gold exclamation mark
        g.roundRect(ex - 8, yTop, 16, 48, 8).fill({ color: 0xef4444 });
        g.circle(ex, ey + 18 - bounce, 9).fill({ color: 0xef4444 });
        break;
      }
    }
  }

  container.addChild(g);
  return container;
}
