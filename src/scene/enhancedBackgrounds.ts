import { Container, Graphics, RenderTexture, Sprite, Text, TextStyle, type Renderer } from 'pixi.js';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { CameraAngle, CustomBackground, TimeOfDay } from '../shared/schemas';
import type { StyleResourceCache } from '../styles/cache';
import { STAGE_H_REF, STAGE_W_REF } from './cameraModel';
import { detectNatureTheme } from './natureThemes';
import { getSceneLightingProfile, getSceneReference } from './refs';
import type { LightingProfile, SceneReference } from './refs/types';

const W = STAGE_W_REF;
const H = STAGE_H_REF;
const PAD = 160;

export interface EnhancedBackgroundOptions {
  backgroundId: string;
  customBackground?: CustomBackground;
  timeOfDay?: TimeOfDay;
  cameraAngle?: CameraAngle;
  horizonY: number;
  timeMs: number;
  seed: number;
  renderer?: Renderer;
  styleCache?: StyleResourceCache;
  viewportWidth?: number;
}

export interface EnhancedBackgroundLayers {
  skyLayer: Container;
  farLayer: Container;
  midLayer: Container;
  nearGroundLayer: Container;
  dynamicLayer: Container;
  fgOverlayLayer: Container;
  horizonY: number;
  groundTopY: number;
  lighting: LightingProfile;
  timeOfDay: TimeOfDay;
  sceneRef: SceneReference;
}

function hexToNum(hex: string, fallback = 0x1e293b): number {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return Number.isNaN(n) ? fallback : n;
}

function lerpColor(aHex: string, bHex: string, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const a = hexToNum(aHex);
  const b = hexToNum(bHex);
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

function mixNumColor(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  return (
    (Math.round(ar + (br - ar) * k) << 16) |
    (Math.round(ag + (bg - ag) * k) << 8) |
    Math.round(ab + (bb - ab) * k)
  );
}

/** Vẽ dải gradient dọc mượt 24 băng (không phụ thuộc WebGL shader, chạy được ở mọi renderer) */
function drawVerticalGradient(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  topHex: string,
  midHex: string,
  botHex: string,
  bands = 24,
  alpha = 1,
): void {
  if (h <= 0) return;
  const stepH = h / bands;
  for (let i = 0; i < bands; i += 1) {
    const t = i / Math.max(1, bands - 1);
    const col = t < 0.5 ? lerpColor(topHex, midHex, t * 2) : lerpColor(midHex, botHex, (t - 0.5) * 2);
    g.rect(x, y + i * stepH, w, stepH + 1.5).fill({ color: col, alpha });
  }
}

/** Vẽ bầu trời hoàn chỉnh theo thời điểm (day / sunset / night) với Mặt Trời/Trăng, sao và quầng sáng */
function drawSkyBackdrop(
  g: Graphics,
  lighting: LightingProfile,
  timeOfDay: TimeOfDay,
  skyBottomY: number,
  seedKey: string,
): void {
  const topY = -PAD;
  const totalH = Math.max(240, skyBottomY - topY + 60);
  drawVerticalGradient(g, -PAD, topY, W + PAD * 2, totalH, lighting.skyTop, lighting.skyMid, lighting.skyHorizon, 26);

  const rng = createPrng(hashStringToSeed(`${seedKey}:sky:${timeOfDay}`));

  if (timeOfDay === 'night') {
    // Sao trời đa kích thước & sắc độ lạnh/ấm nhẹ
    for (let i = 0; i < 64; i += 1) {
      const sx = rng.range(-PAD * 0.5, W + PAD * 0.5);
      const sy = rng.range(20, Math.max(180, skyBottomY - 80));
      const r = rng.range(1.1, 3.0);
      const starCol = i % 5 === 0 ? 0xfef08a : i % 3 === 0 ? 0xbae6fd : 0xf8fafc;
      g.circle(sx, sy, r).fill({ color: starCol, alpha: rng.range(0.35, 0.92) });
    }
    // Mặt Trăng sáng dịu kèm 3 quầng hào quang
    const mx = W * 0.78;
    const my = Math.max(180, Math.min(420, skyBottomY * 0.32));
    g.circle(mx, my, 128).fill({ color: 0x93c5fd, alpha: 0.08 });
    g.circle(mx, my, 84).fill({ color: 0xe0f2fe, alpha: 0.14 });
    g.circle(mx, my, 46).fill({ color: 0xfef9c3, alpha: 0.96 });
    g.circle(mx - 14, my - 8, 9).fill({ color: 0xe2e8f0, alpha: 0.35 });
    g.circle(mx + 12, my + 12, 6).fill({ color: 0xe2e8f0, alpha: 0.3 });
  } else if (timeOfDay === 'sunset') {
    // Mặt Trời lặn thấp gần đường chân trời + dải sáng cam rực
    const sx = W * 0.72;
    const sy = Math.max(240, skyBottomY - 95);
    g.ellipse(sx, skyBottomY - 10, 560, 170).fill({ color: 0xfb923c, alpha: 0.22 });
    g.circle(sx, sy, 180).fill({ color: 0xfdba74, alpha: 0.16 });
    g.circle(sx, sy, 110).fill({ color: 0xfef08a, alpha: 0.28 });
    g.circle(sx, sy, 58).fill({ color: 0xfffbeb, alpha: 0.95 });
    // Dải mây hoàng hôn kéo ngang ánh hồng cam
    for (let i = 0; i < 6; i += 1) {
      const cx = rng.range(60, W - 60);
      const cy = rng.range(160, Math.max(280, skyBottomY - 120));
      const cw = rng.range(160, 340);
      g.ellipse(cx, cy + 8, cw * 0.55, 18).fill({ color: 0x9a3412, alpha: 0.18 });
      g.ellipse(cx, cy, cw * 0.5, 16).fill({ color: 0xfed7aa, alpha: 0.55 });
    }
  } else {
    // Ban ngày: mặt trời lệch góc + mây tầng mềm có bóng đáy
    const sx = W * 0.22;
    const sy = Math.max(170, Math.min(340, skyBottomY * 0.28));
    g.circle(sx, sy, 155).fill({ color: 0xfef08a, alpha: 0.12 });
    g.circle(sx, sy, 92).fill({ color: 0xfef9c3, alpha: 0.22 });
    g.circle(sx, sy, 44).fill({ color: 0xfffbeb, alpha: 0.92 });
  }
}

/** Vẽ các đám mây tĩnh/động nhiều cụm có đáy xám xanh mềm */
function drawSoftCloud(g: Graphics, cx: number, cy: number, scale: number, tint: number, shadow: number, alpha: number): void {
  g.ellipse(cx, cy + 14 * scale, 78 * scale, 22 * scale).fill({ color: shadow, alpha: alpha * 0.55 });
  g.circle(cx - 42 * scale, cy + 2 * scale, 28 * scale).fill({ color: tint, alpha });
  g.circle(cx - 10 * scale, cy - 12 * scale, 38 * scale).fill({ color: tint, alpha });
  g.circle(cx + 28 * scale, cy - 4 * scale, 32 * scale).fill({ color: tint, alpha });
  g.circle(cx + 54 * scale, cy + 8 * scale, 22 * scale).fill({ color: tint, alpha });
  g.ellipse(cx + 6 * scale, cy + 10 * scale, 70 * scale, 20 * scale).fill({ color: tint, alpha });
}

/** Vẽ dải sương chiều sâu khí quyển tại đường chân trời */
function drawAtmosphericHaze(g: Graphics, horizonY: number, hazeHex: string, strength: number): void {
  const hazeCol = hexToNum(hazeHex);
  const bands = 8;
  for (let i = 0; i < bands; i += 1) {
    const t = i / (bands - 1);
    const y = horizonY - 190 + t * 220;
    const a = Math.sin(t * Math.PI) * strength * 0.42;
    g.rect(-PAD, y, W + PAD * 2, 34).fill({ color: hazeCol, alpha: a });
  }
}

/** Vẽ dãy đường chân trời đô thị xa (farLayer) có tách sắc độ khí quyển */
function drawFarCitySkyline(
  g: Graphics,
  horizonY: number,
  lighting: LightingProfile,
  timeOfDay: TimeOfDay,
  seedKey: string,
  density = 13,
): void {
  const rng = createPrng(hashStringToSeed(`${seedKey}:far-city`));
  const baseCol =
    timeOfDay === 'night'
      ? 0x1e293b
      : timeOfDay === 'sunset'
        ? 0x7c2d12
        : mixNumColor(0x64748b, hexToNum(lighting.hazeColor), 0.48);

  const farCol = mixNumColor(baseCol, hexToNum(lighting.hazeColor), 0.35);

  // Lớp tòa nhà siêu xa
  let x = -PAD;
  for (let i = 0; i < density + 4; i += 1) {
    const bw = rng.range(68, 130);
    const bh = rng.range(160, 410);
    g.rect(x, horizonY - bh, bw, bh + 90).fill({ color: farCol, alpha: 0.72 });
    x += bw - 10;
  }

  // Lớp tòa nhà xa thứ 2 rõ nét hơn + chấm cửa sổ sáng ban đêm
  x = -PAD + 20;
  for (let i = 0; i < density; i += 1) {
    const bw = rng.range(76, 148);
    const bh = rng.range(130, 340);
    const topY = horizonY - bh;
    g.rect(x, topY, bw, bh + 80).fill({ color: baseCol, alpha: 0.88 });
    // Mái kỹ thuật / ăng-ten
    if (i % 3 === 0) {
      g.rect(x + bw * 0.25, topY - 18, bw * 0.5, 18).fill({ color: baseCol, alpha: 0.9 });
      g.rect(x + bw * 0.5 - 2, topY - 52, 4, 34).fill({ color: baseCol, alpha: 0.85 });
      if (timeOfDay === 'night') {
        g.circle(x + bw * 0.5, topY - 54, 4).fill({ color: 0xef4444, alpha: 0.9 });
      }
    }
    if (timeOfDay === 'night' || timeOfDay === 'sunset') {
      const winCol = timeOfDay === 'night' ? 0xfef08a : 0xfed7aa;
      const cols = Math.max(2, Math.floor((bw - 18) / 22));
      const rows = Math.max(3, Math.floor((bh - 30) / 28));
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (rng.next() < (timeOfDay === 'night' ? 0.34 : 0.16)) {
            g.rect(x + 10 + c * 20, topY + 16 + r * 26, 10, 12).fill({ color: winCol, alpha: 0.65 });
          }
        }
      }
    }
    x += bw + rng.range(-12, 18);
  }
  drawAtmosphericHaze(g, horizonY, lighting.hazeColor, lighting.hazeAlpha);
}

/** Vẽ dãy núi và rừng cây xa cho bối cảnh nông thôn / thiên nhiên */
function drawFarMountains(
  g: Graphics,
  horizonY: number,
  lighting: LightingProfile,
  timeOfDay: TimeOfDay,
  seedKey: string,
): void {
  const rng = createPrng(hashStringToSeed(`${seedKey}:far-mtn`));
  const haze = hexToNum(lighting.hazeColor);
  const farMtnCol =
    timeOfDay === 'night'
      ? 0x1e293b
      : timeOfDay === 'sunset'
        ? 0x9a3412
        : mixNumColor(0x475569, haze, 0.55);
  const nearMtnCol =
    timeOfDay === 'night'
      ? 0x14532d
      : timeOfDay === 'sunset'
        ? 0x713f12
        : mixNumColor(0x3f6212, haze, 0.42);

  // Dãy núi xa uốn lượn mềm mại bằng đường cong bậc hai thay vì đỉnh tam giác nhọn cứng
  const farPeaks: Array<[number, number]> = [];
  for (let x = -PAD; x <= W + PAD + 140; x += 180) {
    farPeaks.push([x, horizonY - rng.range(115, 275)]);
  }
  g.moveTo(-PAD, horizonY + 50);
  g.lineTo(farPeaks[0]![0], farPeaks[0]![1]);
  for (let i = 0; i < farPeaks.length - 1; i += 1) {
    const [x1, y1] = farPeaks[i]!;
    const [x2, y2] = farPeaks[i + 1]!;
    g.quadraticCurveTo(x1, y1, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
  }
  g.lineTo(W + PAD, horizonY + 50);
  g.closePath().fill({ color: farMtnCol, alpha: 0.78 });

  // Dãy đồi cây xanh gần hơn mềm mại
  const nearPeaks: Array<[number, number]> = [];
  for (let x = -PAD; x <= W + PAD + 140; x += 155) {
    nearPeaks.push([x, horizonY - rng.range(45, 130)]);
  }
  g.moveTo(-PAD, horizonY + 70);
  g.lineTo(nearPeaks[0]![0], nearPeaks[0]![1]);
  for (let i = 0; i < nearPeaks.length - 1; i += 1) {
    const [x1, y1] = nearPeaks[i]!;
    const [x2, y2] = nearPeaks[i + 1]!;
    g.quadraticCurveTo(x1, y1, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
  }
  g.lineTo(W + PAD, horizonY + 70);
  g.closePath().fill({ color: nearMtnCol, alpha: 0.92 });

  drawAtmosphericHaze(g, horizonY, lighting.hazeColor, lighting.hazeAlpha * 0.9);
}

/** Vẽ các dải gió uốn lượn bán trong suốt bay ngang khung hình (nhìn là cảm nhận rõ gió thổi) */
function drawWindRibbons2D(
  g: Graphics,
  tSec: number,
  topY: number,
  botY: number,
  timeOfDay: TimeOfDay,
  count = 5,
): void {
  const col = timeOfDay === 'night' ? 0xbae6fd : timeOfDay === 'sunset' ? 0xffedd5 : 0xffffff;
  const maxAlpha = timeOfDay === 'night' ? 0.24 : 0.42;
  for (let i = 0; i < count; i += 1) {
    const speed = 175 + (i % 3) * 58;
    const span = W + 520;
    const x0 = ((tSec * speed + i * 260) % span) - 280;
    const y0 = topY + ((i + 0.5) / count) * (botY - topY) + Math.sin(tSec * 2.1 + i * 1.4) * 18;
    const len = 180 + (i % 2) * 75;
    const wave = Math.sin(tSec * 3.0 + i) * 16;
    const fade = Math.sin(Math.max(0, Math.min(1, (x0 + 280) / span)) * Math.PI);
    const alpha = maxAlpha * fade;
    if (alpha <= 0.03) continue;

    g.moveTo(x0, y0)
      .bezierCurveTo(x0 + len * 0.35, y0 - 22 + wave, x0 + len * 0.68, y0 + 20 - wave, x0 + len, y0 - 6)
      .stroke({ width: 4.5, color: col, alpha, cap: 'round' });
    // Đầu gió xoáy nhẹ
    g.arc(x0 + len - 6, y0 - 18, 12, Math.PI * 0.35, Math.PI * 1.65)
      .stroke({ width: 3.5, color: col, alpha: alpha * 0.85, cap: 'round' });
  }
}

/** Vẽ cây dừa biển 2.5D thân cong có đốt thân, chùm dừa và tàu lá đung đưa theo gió biển */
function drawPalmTree2D(
  g: Graphics,
  x: number,
  groundY: number,
  heightPx: number,
  leanDir: number,
  timeOfDay: TimeOfDay,
  tSec: number,
): void {
  const isNight = timeOfDay === 'night';
  const sway = Math.sin(tSec * 2.1 + x * 0.01) * 14;
  const topX = x + leanDir * heightPx * 0.24 + sway;
  const topY = groundY - heightPx;
  const ctrlX = x + leanDir * heightPx * 0.07 + sway * 0.35;
  const ctrlY = groundY - heightPx * 0.52;

  // Bóng gốc dừa trên cát
  g.ellipse(x + leanDir * 24, groundY + 6, heightPx * 0.22, heightPx * 0.048).fill({ color: 0x0f172a, alpha: 0.2 });

  // Thân dừa uốn cong hai lớp đậm-nhạt
  const trunkDark = isNight ? 0x3b2616 : 0x784924;
  const trunkLight = isNight ? 0x573b24 : 0xa16a3c;
  g.moveTo(x, groundY)
    .quadraticCurveTo(ctrlX, ctrlY, topX, topY)
    .stroke({ width: Math.max(20, heightPx * 0.068), color: trunkDark, cap: 'round' });
  g.moveTo(x - 3, groundY)
    .quadraticCurveTo(ctrlX - 3, ctrlY, topX - 2, topY)
    .stroke({ width: Math.max(10, heightPx * 0.032), color: trunkLight, cap: 'round' });

  // Quả dừa ở ngọn
  const cocoCol = isNight ? 0x3f2410 : 0x713f12;
  g.circle(topX - 10, topY + 14, 11).fill({ color: cocoCol });
  g.circle(topX + 10, topY + 16, 11).fill({ color: cocoCol });
  g.circle(topX, topY + 22, 10).fill({ color: cocoCol });

  // 7 tàu lá dừa vươn cong rủ mềm mại
  const leafDark = isNight ? 0x114526 : 0x15803d;
  const leafBright = isNight ? 0x166534 : 0x22c55e;
  const frondAngles = [-2.55, -2.05, -1.5, -0.95, -0.45, 0.08, 0.58];
  for (let i = 0; i < frondAngles.length; i += 1) {
    const baseAng = frondAngles[i]!;
    const ang = baseAng + Math.sin(tSec * 2.6 + i * 0.8) * 0.07;
    const len = heightPx * (i % 2 === 0 ? 0.42 : 0.35);
    const ex = topX + Math.cos(ang) * len;
    const ey = topY + Math.sin(ang) * len + len * 0.36;
    const mx = topX + Math.cos(ang) * len * 0.56;
    const my = topY + Math.sin(ang) * len * 0.56 - len * 0.14;

    // Phiến lá dày bản tạo bóng & nét sáng
    g.moveTo(topX, topY)
      .quadraticCurveTo(mx, my - 18, ex, ey)
      .quadraticCurveTo(mx, my + 24, topX, topY)
      .fill({ color: i % 2 === 0 ? leafDark : leafBright });
    g.moveTo(topX, topY)
      .quadraticCurveTo(mx, my, ex, ey)
      .stroke({ width: 3.5, color: isNight ? 0x064e3b : 0x4ade80, alpha: 0.75 });
  }
}

/** Vẽ cây xanh hữu cơ nhiều tán ánh sáng/bóng đổ, có rễ bạnh, cành Y và vân vỏ tự nhiên */
function drawLayeredTree(
  g: Graphics,
  x: number,
  groundY: number,
  heightPx: number,
  timeOfDay: TimeOfDay,
  foliageBase = 0x22c55e,
  windSwayPx = 0,
): void {
  const trunkH = heightPx * 0.44;
  const trunkW = Math.max(15, heightPx * 0.088);
  const darkTint = timeOfDay === 'night' ? 0x0f172a : timeOfDay === 'sunset' ? 0x451a03 : 0x14532d;
  const hiTint = timeOfDay === 'night' ? 0x1e3a5f : timeOfDay === 'sunset' ? 0xfb923c : 0xbbf7d0;

  const trunkCol = mixNumColor(0x6b4423, darkTint, timeOfDay === 'night' ? 0.55 : 0.18);
  const trunkHi = mixNumColor(0x9a6539, darkTint, timeOfDay === 'night' ? 0.55 : 0.1);
  const leafDeep = mixNumColor(foliageBase, darkTint, 0.55);
  const leafShadow = mixNumColor(foliageBase, darkTint, 0.36);
  const leafMid = mixNumColor(foliageBase, darkTint, timeOfDay === 'night' ? 0.46 : 0.1);
  const leafHi = mixNumColor(foliageBase, hiTint, timeOfDay === 'night' ? 0.22 : 0.44);

  // Bóng gốc cây trên đất
  g.ellipse(x + 16, groundY + 5, heightPx * 0.36, heightPx * 0.085).fill({ color: 0x0f172a, alpha: 0.24 });

  // Thân cây có rễ bạnh + uốn nhẹ theo gió + vệt sáng vỏ cây
  const topX = x + windSwayPx * 0.35;
  const topY = groundY - trunkH;
  g.poly([
    x - trunkW * 0.92,
    groundY + 2,
    x - trunkW * 0.48,
    groundY - trunkH * 0.35,
    topX - trunkW * 0.32,
    topY,
    topX + trunkW * 0.34,
    topY,
    x + trunkW * 0.48,
    groundY - trunkH * 0.35,
    x + trunkW * 0.95,
    groundY + 2,
  ]).fill({ color: trunkCol });
  g.moveTo(x - trunkW * 0.22, groundY - 8)
    .lineTo(topX - trunkW * 0.14, topY + 10)
    .stroke({ width: Math.max(4, trunkW * 0.24), color: trunkHi, alpha: 0.55, cap: 'round' });

  // Chạc cành chữ Y vươn vào tán lá
  g.moveTo(topX, topY + 18)
    .lineTo(topX - heightPx * 0.14, topY - heightPx * 0.12)
    .stroke({ width: Math.max(7, trunkW * 0.44), color: trunkCol, cap: 'round' });
  g.moveTo(topX, topY + 14)
    .lineTo(topX + heightPx * 0.15, topY - heightPx * 0.1)
    .stroke({ width: Math.max(7, trunkW * 0.42), color: trunkCol, cap: 'round' });

  const cx = x + windSwayPx;
  const crownY = groundY - trunkH - heightPx * 0.2;
  const r = heightPx * 0.31;

  // Tán bóng sâu phía dưới
  g.ellipse(cx - r * 0.58, crownY + r * 0.24, r * 0.72, r * 0.56).fill({ color: leafDeep });
  g.ellipse(cx + r * 0.58, crownY + r * 0.26, r * 0.74, r * 0.56).fill({ color: leafDeep });
  g.ellipse(cx, crownY + r * 0.16, r * 0.94, r * 0.68).fill({ color: leafShadow });

  // Tán giữa đầy đặn dạng cụm lá bất đối xứng
  g.ellipse(cx - r * 0.52, crownY - r * 0.04, r * 0.68, r * 0.56).fill({ color: leafMid });
  g.ellipse(cx + r * 0.46, crownY + r * 0.02, r * 0.66, r * 0.54).fill({ color: leafMid });
  g.ellipse(cx - r * 0.08, crownY - r * 0.28, r * 0.82, r * 0.64).fill({ color: leafMid });
  g.ellipse(cx + r * 0.28, crownY - r * 0.24, r * 0.58, r * 0.48).fill({ color: leafMid });

  // Cụm lá đón ánh nắng lấp lánh phía trên-trái
  g.ellipse(cx - r * 0.32, crownY - r * 0.4, r * 0.48, r * 0.34).fill({ color: leafHi, alpha: 0.84 });
  g.ellipse(cx + r * 0.12, crownY - r * 0.48, r * 0.4, r * 0.28).fill({ color: leafHi, alpha: 0.72 });
  g.ellipse(cx - r * 0.58, crownY - r * 0.16, r * 0.3, r * 0.22).fill({ color: leafHi, alpha: 0.62 });
}

/** Vẽ mặt đất/sàn có lưới phối cảnh hội tụ về đường chân trời + dải ambient occlusion */
function drawPerspectiveGround(
  g: Graphics,
  groundTopY: number,
  horizonY: number,
  topCol: number,
  botCol: number,
  lineCol: number,
  lineAlpha: number,
  cols = 10,
): void {
  const groundH = H + PAD - groundTopY;
  if (groundH <= 0) return;

  // Gradient mặt đất
  const bands = 14;
  const stepH = groundH / bands;
  for (let i = 0; i < bands; i += 1) {
    const t = i / (bands - 1);
    const col = mixNumColor(topCol, botCol, t);
    g.rect(-PAD, groundTopY + i * stepH, W + PAD * 2, stepH + 1.5).fill({ color: col });
  }

  // Điểm tụ trên đường chân trời
  const vx = W * 0.5;
  const vy = Math.min(groundTopY - 20, horizonY);

  // Các tia phối cảnh hội tụ
  for (let i = -cols; i <= cols; i += 1) {
    const bx = vx + i * 240;
    const tStart = (groundTopY - vy) / Math.max(1, H + PAD - vy);
    const sx = vx + (bx - vx) * tStart;
    g.moveTo(sx, groundTopY).lineTo(bx, H + PAD).stroke({ width: 2, color: lineCol, alpha: lineAlpha });
  }

  // Các đường ngang dãn dần theo luật phối cảnh 1/z
  const rowFracs = [0.05, 0.12, 0.22, 0.35, 0.52, 0.72, 0.94];
  for (const f of rowFracs) {
    const y = groundTopY + groundH * f;
    g.moveTo(-PAD, y).lineTo(W + PAD, y).stroke({ width: 1.5 + f * 1.4, color: lineCol, alpha: lineAlpha * (0.65 + f * 0.6) });
  }

  // Dải Ambient Occlusion chân tường / mép đường
  g.rect(-PAD, groundTopY, W + PAD * 2, 26).fill({ color: 0x0f172a, alpha: 0.22 });
  g.rect(-PAD, groundTopY, W + PAD * 2, 8).fill({ color: 0x0f172a, alpha: 0.28 });
}

/** Vẽ đèn đường / đèn thả tỏa quầng sáng mềm vào hoàng hôn & ban đêm */
function drawLampGlow(g: Graphics, x: number, y: number, radius: number, color: number, intensity: number): void {
  if (intensity <= 0.02) return;
  g.circle(x, y, radius * 2.2).fill({ color, alpha: 0.09 * intensity });
  g.circle(x, y, radius * 1.35).fill({ color, alpha: 0.17 * intensity });
  g.circle(x, y, radius * 0.55).fill({ color: 0xfffbeb, alpha: 0.75 * intensity });
}

/** Xây dựng toàn bộ 5+ lớp tĩnh & động cho từng bối cảnh chuẩn */
function populateSceneLayers(
  bgId: string,
  customBg: CustomBackground | undefined,
  sceneRef: SceneReference,
  lighting: LightingProfile,
  timeOfDay: TimeOfDay,
  cameraAngle: CameraAngle,
  horizonY: number,
  timeMs: number,
  seed: number,
  layers: {
    sky: Graphics;
    far: Graphics;
    mid: Graphics;
    midContainer: Container;
    nearGround: Graphics;
    dynamic: Graphics;
    fgOverlay: Graphics;
  },
): { groundTopY: number } {
  const { sky, far, mid, midContainer, nearGround, dynamic, fgOverlay } = layers;
  const seedKey = `${seed}:${bgId}`;
  const rng = createPrng(hashStringToSeed(seedKey));
  const tSec = timeMs / 1000;
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';
  const lampPower = isNight ? 1.0 : isSunset ? 0.55 : 0.0;

  // Chế độ top-down (nhìn thẳng từ trên xuống): mặt sàn/đường phủ toàn màn hình!
  if (cameraAngle === 'top-down') {
    const floorCol = customBg
      ? hexToNum(customBg.floor)
      : sceneRef.category === 'indoor'
        ? 0x8b6f56
        : bgId === 'canh-dong-lua'
          ? 0xd97706
          : 0x475569;
    const darker = mixNumColor(floorCol, 0x0f172a, isNight ? 0.48 : 0.16);
    sky.rect(-PAD, -PAD, W + PAD * 2, H + PAD * 2).fill({ color: darker });
    // Lưới gạch/đường từ trên xuống
    for (let x = -PAD; x <= W + PAD; x += 120) {
      nearGround.moveTo(x, -PAD).lineTo(x, H + PAD).stroke({ width: 2, color: 0xffffff, alpha: 0.1 });
    }
    for (let y = -PAD; y <= H + PAD; y += 120) {
      nearGround.moveTo(-PAD, y).lineTo(W + PAD, y).stroke({ width: 2, color: 0xffffff, alpha: 0.1 });
    }
    if (sceneRef.category === 'outdoor') {
      // Vạch kẻ đường & lề vỉa hè nhìn từ trên xuống
      nearGround.rect(-PAD, 260, W + PAD * 2, 160).fill({ color: 0x94a3b8, alpha: 0.45 });
      nearGround.rect(-PAD, 1480, W + PAD * 2, 240).fill({ color: 0x94a3b8, alpha: 0.45 });
      for (let rx = 40; rx < W; rx += 170) {
        nearGround.roundRect(rx, 895, 95, 16, 4).fill({ color: 0xfef08a, alpha: 0.78 });
      }
      // Tán cây nhìn từ trên xuống ở góc
      for (const [tx, ty, tr] of [
        [120, 290, 96],
        [950, 320, 88],
        [960, 1590, 102],
      ] as const) {
        fgOverlay.circle(tx + 16, ty + 18, tr).fill({ color: 0x0f172a, alpha: 0.28 });
        fgOverlay.circle(tx, ty, tr).fill({ color: isNight ? 0x14532d : 0x15803d });
        fgOverlay.circle(tx - 14, ty - 14, tr * 0.62).fill({ color: isNight ? 0x166534 : 0x22c55e, alpha: 0.85 });
      }
    } else if (sceneRef.category === 'indoor') {
      // Thảm trung tâm nhìn từ trên xuống
      nearGround
        .roundRect(170, 560, 740, 820, 28)
        .fill({ color: 0xfef3c7, alpha: isNight ? 0.35 : 0.72 })
        .stroke({ width: 6, color: 0xb45309, alpha: 0.5 });
    }
    return { groundTopY: 0 };
  }

  // Tính đường bắt đầu mặt đất/sàn dựa trên horizonY (đồng bộ cho mọi góc máy eye/low/high)
  const clampedHorizon = Math.max(460, Math.min(1360, horizonY));
  const groundTopY =
    sceneRef.category === 'indoor'
      ? Math.round(Math.max(960, Math.min(1430, clampedHorizon + 285)))
      : Math.round(Math.max(820, Math.min(1440, clampedHorizon + 215)));

  // Nếu là Custom Background (7 phong cách tự tạo)
  if (customBg) {
    return populateCustomBackground(customBg, lighting, timeOfDay, clampedHorizon, groundTopY, tSec, seedKey, {
      sky,
      far,
      mid,
      midContainer,
      nearGround,
      dynamic,
      fgOverlay,
    });
  }

  // Các đám mây trôi chậm cho toàn bộ cảnh ngoài trời
  const addDriftingClouds = (count: number, maxY: number) => {
    const cloudTint = isNight ? 0x334155 : isSunset ? 0xfed7aa : 0xffffff;
    const cloudShadow = isNight ? 0x1e293b : isSunset ? 0xc2410c : 0xcbd5e1;
    const cloudAlpha = isNight ? 0.34 : isSunset ? 0.62 : 0.84;
    for (let i = 0; i < count; i += 1) {
      const baseX = rng.range(0, W + 300);
      const cy = rng.range(130, Math.max(240, maxY));
      const sc = rng.range(0.75, 1.35);
      const speed = rng.range(8, 18);
      const cx = ((baseX + tSec * speed) % (W + 380)) - 190;
      drawSoftCloud(dynamic, cx, cy, sc, cloudTint, cloudShadow, cloudAlpha);
    }
  };

  switch (bgId) {
    case 'apartment': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 60, seedKey);
      drawFarCitySkyline(far, clampedHorizon + 35, lighting, timeOfDay, seedKey, 12);
      addDriftingClouds(4, clampedHorizon - 140);

      // Mid: 3 tòa chung cư Việt Nam có tỷ lệ cao vượt trội nhân vật (~7–12 tầng), ban công, cục nóng điều hòa, mái kỹ thuật
      const towers = [
        { x: -30, w: 330, h: 980, wall: isNight ? 0x334155 : isSunset ? 0xf5d0a9 : 0xe2e8f0, side: isNight ? 0x1e293b : isSunset ? 0xd99b66 : 0xcbd5e1, accent: 0x0284c7 },
        { x: 350, w: 380, h: 1120, wall: isNight ? 0x3b485c : isSunset ? 0xfde0be : 0xf1f5f9, side: isNight ? 0x243044 : isSunset ? 0xdba06b : 0xdbeafe, accent: 0x0ea5e9 },
        { x: 760, w: 355, h: 1020, wall: isNight ? 0x2f3c4e : isSunset ? 0xf3c89c : 0xe2e8f0, side: isNight ? 0x1a2433 : isSunset ? 0xc88a55 : 0xcbd5e1, accent: 0x0369a1 },
      ];
      for (let ti = 0; ti < towers.length; ti += 1) {
        const tw = towers[ti]!;
        const topY = groundTopY - tw.h;
        // Thân chính + mặt cạnh tối tạo khối 3D
        mid.rect(tw.x, topY, tw.w, tw.h + 40).fill({ color: tw.wall });
        mid.rect(tw.x + tw.w - 44, topY, 44, tw.h + 40).fill({ color: tw.side });
        // Dải kiến trúc dọc
        mid.rect(tw.x + 18, topY, 18, tw.h).fill({ color: tw.accent, alpha: isNight ? 0.55 : 0.8 });
        // Khối tum tầng thượng + bồn nước inox
        mid.rect(tw.x + tw.w * 0.22, topY - 46, tw.w * 0.52, 46).fill({ color: tw.side });
        mid.roundRect(tw.x + tw.w * 0.62, topY - 82, 38, 36, 8).fill({ color: isNight ? 0x475569 : 0xcbd5e1 });

        // Hệ lưới cửa sổ & ban công từng tầng (có đèn bật/tắt tự nhiên)
        const floors = Math.floor((tw.h - 140) / 86);
        const cols = Math.max(2, Math.floor((tw.w - 86) / 84));
        for (let f = 0; f < floors; f += 1) {
          const fy = topY + 46 + f * 86;
          for (let c = 0; c < cols; c += 1) {
            const wx = tw.x + 48 + c * 84;
            const isLit = isNight ? rng.next() < 0.58 : isSunset ? rng.next() < 0.28 : false;
            const winCol = isLit ? (rng.next() < 0.7 ? 0xfef08a : 0xfde68a) : isNight ? 0x0f172a : isSunset ? 0x7c2d12 : 0x38bdf8;
            // Khung cửa kính
            mid.roundRect(wx, fy, 56, 48, 4).fill({ color: winCol, alpha: isLit ? 0.92 : 0.72 }).stroke({ width: 2, color: 0x334155, alpha: 0.65 });
            // Phản chiếu chéo trên kính ban ngày
            if (!isLit && !isNight) {
              mid.poly([wx + 6, fy + 4, wx + 24, fy + 4, wx + 8, fy + 44, wx + 2, fy + 44]).fill({ color: 0xffffff, alpha: 0.3 });
            }
            // Lan can ban công & cục nóng điều hòa nhỏ
            mid.rect(wx - 4, fy + 38, 64, 16).fill({ color: 0x475569, alpha: 0.78 });
            mid.rect(wx - 4, fy + 52, 64, 6).fill({ color: 0x94a3b8 });
            if ((f + c) % 3 === 0) {
              mid.rect(wx + 42, fy + 26, 16, 12).fill({ color: 0xe2e8f0, alpha: 0.85 }).stroke({ width: 1.5, color: 0x64748b });
            }
          }
        }
        // Sảnh trệt mái hiên kính
        mid.rect(tw.x + 28, groundTopY - 122, tw.w - 82, 122).fill({ color: isNight ? 0x1e293b : 0x64748b });
        mid.rect(tw.x + 46, groundTopY - 102, tw.w - 118, 102).fill({ color: isNight ? 0xfef08a : 0xbae6fd, alpha: isNight ? 0.65 : 0.75 });
        mid.rect(tw.x + 16, groundTopY - 130, tw.w - 58, 16).fill({ color: tw.accent });
      }

      // Hàng cây xanh công viên chân chung cư (cao ~3.6m -> ~460px ở mid-depth)
      drawLayeredTree(mid, 95, groundTopY + 12, 340, timeOfDay, 0x16a34a);
      drawLayeredTree(mid, 985, groundTopY + 14, 360, timeOfDay, 0x15803d);

      // Cột đèn công viên
      for (const lx of [280, 800]) {
        mid.rect(lx - 5, groundTopY - 260, 10, 265).fill({ color: 0x334155 });
        mid.circle(lx, groundTopY - 264, 14).fill({ color: isNight || isSunset ? 0xfef08a : 0xf1f5f9 });
        drawLampGlow(dynamic, lx, groundTopY - 264, 48, 0xfde68a, lampPower);
      }

      // Near ground: Sân lát đá phối cảnh + bồn cỏ + ghế đá công viên
      const pTop = isNight ? 0x334155 : isSunset ? 0x9ca3af : 0xcbd5e1;
      const pBot = isNight ? 0x1e293b : isSunset ? 0x64748b : 0x94a3b8;
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, pTop, pBot, 0x475569, 0.26, 9);
      // Viền bó vỉa bồn hoa
      nearGround.rect(-PAD, groundTopY - 10, W + PAD * 2, 18).fill({ color: isNight ? 0x1e293b : 0x64748b });
      nearGround.rect(-PAD, groundTopY + 140, W + PAD * 2, 14).fill({ color: isNight ? 0x0f172a : 0x475569, alpha: 0.45 });
      break;
    }

    case 'street': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 50, seedKey);
      drawFarCitySkyline(far, clampedHorizon + 30, lighting, timeOfDay, seedKey, 10);
      addDriftingClouds(4, clampedHorizon - 140);

      // Mid: Dãy nhà ống / nhà phố Sài Gòn đủ màu, mái tôn/mái hiên, biển hiệu, dây điện
      const shops = [
        { x: -40, w: 255, h: 660, wall: 0xfef3c7, sign: 0xdc2626, signText: 'PHỞ BÒ' },
        { x: 215, w: 230, h: 740, wall: 0xe0f2fe, sign: 0x0284c7, signText: 'TIỆM THUỐC' },
        { x: 445, w: 245, h: 620, wall: 0xfed7aa, sign: 0x16a34a, signText: 'TẠP HÓA' },
        { x: 690, w: 225, h: 780, wall: 0xfce7f3, sign: 0xea580c, signText: 'CÀ PHÊ' },
        { x: 915, w: 230, h: 670, wall: 0xe2e8f0, sign: 0x7c3aed, signText: 'BÁNH MÌ' },
      ];
      for (const sh of shops) {
        const topY = groundTopY - sh.h;
        const wCol = mixNumColor(sh.wall, isNight ? 0x0f172a : isSunset ? 0x9a3412 : sh.wall, isNight ? 0.62 : isSunset ? 0.25 : 0);
        mid.rect(sh.x, topY, sh.w - 4, sh.h + 10).fill({ color: wCol }).stroke({ width: 2, color: 0x334155, alpha: 0.35 });
        // Ban công tầng 2 & 3
        for (let fl = 1; fl <= 2; fl += 1) {
          const fy = groundTopY - 210 - fl * 175;
          if (fy < topY + 24) continue;
          const lit = isNight && rng.next() < 0.55;
          mid.rect(sh.x + 26, fy, sh.w - 56, 86).fill({ color: lit ? 0xfef08a : isNight ? 0x1e293b : 0x475569, alpha: 0.85 });
          mid.rect(sh.x + 14, fy + 64, sh.w - 32, 34).fill({ color: 0x334155, alpha: 0.72 });
        }
        // Biển hiệu cửa hàng + mái hiên sọc
        const signY = groundTopY - 220;
        mid.roundRect(sh.x + 10, signY, sh.w - 24, 52, 6).fill({ color: sh.sign, alpha: isNight ? 0.92 : 0.88 }).stroke({ width: 3, color: 0xfef08a, alpha: isNight ? 0.9 : 0.4 });
        if (isNight) {
          drawLampGlow(dynamic, sh.x + sh.w * 0.5, signY + 26, 56, sh.sign, 0.55);
        }
        // Mái bạt nghiêng che nắng
        mid.poly([sh.x + 6, signY + 52, sh.x + sh.w - 10, signY + 52, sh.x + sh.w + 4, signY + 94, sh.x - 6, signY + 94]).fill({ color: mixNumColor(sh.sign, 0xffffff, 0.25) });
        // Cửa cuốn/cửa kính tầng trệt
        mid.rect(sh.x + 20, groundTopY - 126, sh.w - 44, 126).fill({ color: isNight ? 0xfde68a : 0x334155, alpha: isNight ? 0.48 : 0.78 });
      }

      // Cột điện & dây điện võng đặc trưng phố phường Việt Nam
      for (const px of [150, 930]) {
        mid.rect(px - 7, groundTopY - 560, 14, 565).fill({ color: 0x475569 });
        mid.rect(px - 28, groundTopY - 520, 56, 8).fill({ color: 0x334155 });
        // Đèn đường vươn ra
        const armDir = px < W / 2 ? 1 : -1;
        mid.moveTo(px, groundTopY - 490).lineTo(px + armDir * 72, groundTopY - 512).stroke({ width: 6, color: 0x334155 });
        mid.ellipse(px + armDir * 74, groundTopY - 510, 16, 7).fill({ color: isNight || isSunset ? 0xfef08a : 0xe2e8f0 });
        drawLampGlow(dynamic, px + armDir * 74, groundTopY - 506, 70, 0xfde68a, lampPower);
      }
      for (let wi = 0; wi < 3; wi += 1) {
        const wy = groundTopY - 515 + wi * 14;
        mid.moveTo(-PAD, wy + 18).quadraticCurveTo(150, wy, 540, wy + 36).quadraticCurveTo(930, wy, W + PAD, wy + 22).stroke({ width: 2.2, color: 0x0f172a, alpha: 0.65 });
      }
      drawLayeredTree(mid, 60, groundTopY + 6, 320, timeOfDay, 0x15803d);

      // Near ground: Vỉa hè gạch con sâu + bó vỉa đỏ-trắng + lòng đường nhựa + vạch kẻ vàng
      const sidewalkH = 195;
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x475569 : 0xcbd5e1, isNight ? 0x334155 : 0x94a3b8, 0x475569, 0.28, 10);
      // Bó vỉa đỏ-trắng Sài Gòn
      const curbY = groundTopY + sidewalkH;
      for (let cx = -PAD; cx < W + PAD; cx += 90) {
        const isRed = Math.floor((cx + PAD) / 90) % 2 === 0;
        nearGround.rect(cx, curbY, 90, 22).fill({ color: isRed ? (isNight ? 0x991b1b : 0xdc2626) : isNight ? 0x94a3b8 : 0xf8fafc });
      }
      // Lòng đường nhựa tối hơn
      const roadTop = curbY + 22;
      nearGround.rect(-PAD, roadTop, W + PAD * 2, H + PAD - roadTop).fill({ color: isNight ? 0x1e293b : 0x334155 });
      nearGround.rect(-PAD, roadTop, W + PAD * 2, 12).fill({ color: 0x0f172a, alpha: 0.35 });
      // Vạch kẻ đường đứt khúc vàng
      const laneY = roadTop + 145;
      for (let rx = -60; rx < W + 120; rx += 180) {
        nearGround.roundRect(rx, laneY, 108, 16, 4).fill({ color: 0xfacc15, alpha: isNight ? 0.72 : 0.92 });
      }
      break;
    }

    case 'living-room': {
      // Bầu trời nhìn qua cửa kính ban công lớn bên trái/giữa
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 40, seedKey);
      drawFarCitySkyline(far, clampedHorizon + 30, lighting, timeOfDay, seedKey, 6);

      const wallTop = isNight ? '#334155' : isSunset ? '#FDE68A' : '#FAF3E7';
      const wallBot = isNight ? '#1E293B' : isSunset ? '#F5D0A9' : '#EADCC9';
      drawVerticalGradient(mid, -PAD, -PAD, W + PAD * 2, groundTopY + PAD, wallTop, wallBot, wallBot, 16);

      // Cửa kính ban công khoét thủng bằng cách vẽ bầu trời+skyline vào cửa sổ trên mid? Không, khoét thực bằng 2 mảng tường trái/phải + dầm trên để bầu trời ở sky/far ló ra với parallax thật!
      mid.clear();
      const winL = 290;
      const winR = 790;
      const winT = Math.max(150, groundTopY - 760);
      const winB = groundTopY - 120;
      // Tường trái, phải, trên, dưới cửa sổ
      drawVerticalGradient(mid, -PAD, -PAD, winL + PAD, groundTopY + PAD, wallTop, wallBot, wallBot, 14);
      drawVerticalGradient(mid, winR, -PAD, W + PAD - winR, groundTopY + PAD, wallTop, wallBot, wallBot, 14);
      drawVerticalGradient(mid, winL, -PAD, winR - winL, winT + PAD, wallTop, wallTop, wallBot, 6);
      drawVerticalGradient(mid, winL, winB, winR - winL, groundTopY - winB, wallBot, wallBot, wallBot, 4);

      // Phào chân tường (wainscoting) + nẹp gỗ
      const wainCol = isNight ? 0x1e293b : isSunset ? 0xd9a97c : 0xd6c3ad;
      mid.rect(-PAD, groundTopY - 110, W + PAD * 2, 110).fill({ color: wainCol });
      mid.rect(-PAD, groundTopY - 114, W + PAD * 2, 10).fill({ color: isNight ? 0x475569 : 0xf8fafc, alpha: 0.85 });

      // Khung cửa kính ban công + rèm vải mềm 2 bên
      mid.rect(winL, winT, winR - winL, winB - winT).stroke({ width: 12, color: isNight ? 0x334155 : 0x785a46 });
      mid.moveTo((winL + winR) / 2, winT).lineTo((winL + winR) / 2, winB).stroke({ width: 8, color: isNight ? 0x334155 : 0x785a46 });
      // Thanh treo rèm + 2 dải rèm vải
      mid.rect(winL - 44, winT - 24, winR - winL + 88, 10).fill({ color: 0x475569 });
      const curtainCol = isNight ? 0x475569 : isSunset ? 0xfb923c : 0xe2d5c4;
      mid.roundRect(winL - 36, winT - 18, 92, winB - winT + 46, 10).fill({ color: curtainCol, alpha: 0.94 });
      mid.roundRect(winR - 56, winT - 18, 92, winB - winT + 46, 10).fill({ color: curtainCol, alpha: 0.94 });

      // Máy lạnh treo tường góc trái + tranh treo + kệ sách
      mid.roundRect(36, winT + 10, 210, 62, 12).fill({ color: isNight ? 0x94a3b8 : 0xf8fafc }).stroke({ width: 3, color: 0x64748b });
      mid.rect(52, winT + 52, 178, 8).fill({ color: 0x334155 });
      // Tranh nghệ thuật treo tường trái
      mid.roundRect(56, winT + 140, 176, 210, 8).fill({ color: 0x78350f }).stroke({ width: 4, color: 0x451a03 });
      mid.rect(70, winT + 154, 148, 182).fill({ color: 0xfef3c7 });
      mid.circle(130, winT + 220, 34).fill({ color: 0xea580c, alpha: 0.8 });
      mid.poly([70, winT + 336, 125, winT + 260, 175, winT + 310, 218, winT + 275, 218, winT + 336]).fill({ color: 0x0f766e, alpha: 0.85 });

      // Kệ sách + chậu cây bên phải
      mid.roundRect(834, winT + 180, 198, 22, 6).fill({ color: 0x785a46 });
      const bookCols = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6];
      for (let b = 0; b < 5; b += 1) {
        mid.rect(848 + b * 24, winT + 118 + (b % 2) * 10, 20, 62 - (b % 2) * 10).fill({ color: bookCols[b]! });
      }
      // Đèn cây đứng tỏa ánh sáng ấm buổi tối
      mid.rect(920, groundTopY - 360, 10, 360).fill({ color: 0x475569 });
      mid.ellipse(925, groundTopY - 4, 42, 12).fill({ color: 0x334155 });
      mid.poly([884, groundTopY - 350, 966, groundTopY - 350, 950, groundTopY - 418, 900, groundTopY - 418]).fill({ color: isNight ? 0xfef08a : 0xfde68a });
      drawLampGlow(dynamic, 925, groundTopY - 365, 95, 0xf59e0b, isNight ? 1.0 : isSunset ? 0.65 : 0.2);

      // Ghế sofa thấp dựa tường sau nhân vật
      const sofaCol = isNight ? 0x334155 : 0x64748b;
      mid.roundRect(245, groundTopY - 190, 590, 165, 26).fill({ color: sofaCol }).stroke({ width: 3, color: 0x1e293b, alpha: 0.45 });
      mid.roundRect(225, groundTopY - 132, 64, 128, 16).fill({ color: mixNumColor(sofaCol, 0x0f172a, 0.16) });
      mid.roundRect(791, groundTopY - 132, 64, 128, 16).fill({ color: mixNumColor(sofaCol, 0x0f172a, 0.16) });
      mid.roundRect(305, groundTopY - 155, 110, 82, 16).fill({ color: 0xf59e0b, alpha: isNight ? 0.72 : 0.92 });
      mid.roundRect(665, groundTopY - 155, 110, 82, 16).fill({ color: 0x38bdf8, alpha: isNight ? 0.72 : 0.92 });

      // Near ground: Sàn gỗ công nghiệp phối cảnh + thảm ấm giữa phòng
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x5c4636 : 0xc8a27c, isNight ? 0x3d2e24 : 0xa47b54, 0x5c3d24, 0.28, 8);
      nearGround
        .poly([220, groundTopY + 75, 860, groundTopY + 75, 970, groundTopY + 340, 110, groundTopY + 340])
        .fill({ color: isNight ? 0x334155 : 0xfef3c7, alpha: 0.68 })
        .stroke({ width: 4, color: 0xd97706, alpha: 0.45 });
      break;
    }

    case 'office': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 40, seedKey);
      drawFarCitySkyline(far, clampedHorizon + 35, lighting, timeOfDay, seedKey, 10);

      // Tường văn phòng với dải cửa kính toàn cảnh phía trên
      const winT = Math.max(120, groundTopY - 780);
      const winB = groundTopY - 220;
      const wallCol = isNight ? 0x1e293b : isSunset ? 0xd6d3d1 : 0xe2e8f0;
      mid.rect(-PAD, -PAD, W + PAD * 2, winT + PAD).fill({ color: wallCol });
      mid.rect(-PAD, winB, W + PAD * 2, groundTopY - winB).fill({ color: mixNumColor(wallCol, 0x0f172a, 0.12) });
      // Cột khung nhôm kính
      for (const mx of [60, 360, 720, 1020]) {
        mid.rect(mx - 10, winT, 20, winB - winT).fill({ color: 0x475569 });
      }
      mid.rect(-PAD, winB - 14, W + PAD * 2, 18).fill({ color: 0x64748b });

      // Bảng trắng kính & giấy note bên phải
      mid.roundRect(745, winT + 60, 285, 340, 10).fill({ color: isNight ? 0xcbd5e1 : 0xffffff, alpha: 0.94 }).stroke({ width: 5, color: 0x475569 });
      for (let i = 0; i < 4; i += 1) {
        mid.rect(770 + i * 58, winT + 96, 46, 46).fill({ color: [0xfef08a, 0xbae6fd, 0xfbcfe8, 0xbbf7d0][i]! });
      }
      mid.moveTo(776, winT + 290).lineTo(845, winT + 245).lineTo(915, winT + 265).lineTo(995, winT + 195).stroke({ width: 5, color: 0x2563eb });

      // Bàn làm việc & màn hình máy tính phía sau
      mid.rect(110, groundTopY - 190, 560, 24).fill({ color: isNight ? 0x64748b : 0xf8fafc }).stroke({ width: 2, color: 0x94a3b8 });
      mid.rect(145, groundTopY - 166, 18, 166).fill({ color: 0x475569 });
      mid.rect(615, groundTopY - 166, 18, 166).fill({ color: 0x475569 });
      // Màn hình kép
      for (const mx of [210, 420]) {
        mid.roundRect(mx, groundTopY - 310, 155, 96, 8).fill({ color: 0x0f172a }).stroke({ width: 4, color: 0x334155 });
        mid.rect(mx + 8, groundTopY - 302, 139, 80).fill({ color: isNight ? 0x1d4ed8 : 0x38bdf8, alpha: 0.72 });
        mid.rect(mx + 68, groundTopY - 214, 18, 24).fill({ color: 0x475569 });
      }
      // Đèn trần văn phòng LED
      for (const lx of [260, 540, 820]) {
        mid.roundRect(lx - 78, Math.max(40, winT - 54), 156, 18, 6).fill({ color: 0xf8fafc, alpha: 0.92 });
        drawLampGlow(dynamic, lx, Math.max(50, winT - 34), 85, 0xe0f2fe, isNight ? 0.8 : 0.3);
      }

      // Near ground: Sàn thảm/gạch văn phòng phối cảnh
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x334155 : 0xcbd5e1, isNight ? 0x1e293b : 0x94a3b8, 0x475569, 0.24, 9);
      break;
    }

    case 'bank': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon, seedKey);
      const wallTop = isNight ? '#1E293B' : '#ECFDF5';
      const wallBot = isNight ? '#0F172A' : '#D1FAE5';
      drawVerticalGradient(mid, -PAD, -PAD, W + PAD * 2, groundTopY + PAD, wallTop, wallBot, wallBot, 14);

      // Cột đá marble hai bên
      for (const cx of [30, 940]) {
        mid.rect(cx, -PAD, 110, groundTopY + PAD).fill({ color: isNight ? 0x334155 : 0xf1f5f9 }).stroke({ width: 3, color: 0x94a3b8, alpha: 0.5 });
      }
      // Bảng hiệu xanh ngọc ngân hàng
      const headerY = Math.max(160, groundTopY - 640);
      mid.roundRect(170, headerY, 740, 98, 12).fill({ color: 0x059669 }).stroke({ width: 4, color: 0xfbbf24 });
      const bankTitle = new Text({
        text: 'QUẦY GIAO DỊCH · NGÂN HÀNG',
        style: new TextStyle({
          fontFamily: 'Be Vietnam Pro, sans-serif',
          fontSize: 34,
          fontWeight: '800',
          fill: 0xffffff,
          letterSpacing: 2,
        }),
      });
      bankTitle.anchor.set(0.5);
      bankTitle.position.set(540, headerY + 49);
      midContainer.addChild(bankTitle);

      // 3 ô quầy giao dịch kính & bảng số thứ tự LED
      const counterY = groundTopY - 240;
      mid.rect(140, counterY, 800, 240).fill({ color: isNight ? 0x1e293b : 0xf8fafc }).stroke({ width: 4, color: 0x059669 });
      mid.rect(140, counterY, 800, 26).fill({ color: 0x047857 });
      for (const gx of [240, 540, 840]) {
        mid.roundRect(gx - 110, counterY - 190, 220, 190, 8).fill({ color: 0xbae6fd, alpha: 0.26 }).stroke({ width: 3, color: 0x94a3b8 });
        // Bảng LED gọi số
        mid.roundRect(gx - 58, counterY - 248, 116, 42, 6).fill({ color: 0x0f172a });
        mid.rect(gx - 38, counterY - 234, 76, 14).fill({ color: 0xef4444, alpha: 0.9 });
      }
      // Sàn đá hoa cương bóng phối cảnh
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x334155 : 0xe2e8f0, isNight ? 0x1e293b : 0xcbd5e1, 0x64748b, 0.25, 8);
      break;
    }

    case 'cafe': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 40, seedKey);
      drawFarCitySkyline(far, clampedHorizon + 30, lighting, timeOfDay, seedKey, 6);

      // Tường gạch nâu ấm + ốp gỗ chân tường, chừa khung cửa kính vòm nhìn ra phố
      const brickTop = isNight ? '#3B2318' : isSunset ? '#9A3412' : '#B45309';
      const brickBot = isNight ? '#271710' : isSunset ? '#7C2D12' : '#92400E';
      const winL = 120;
      const winR = 500;
      const winT = Math.max(180, groundTopY - 680);
      const winB = groundTopY - 180;
      drawVerticalGradient(mid, -PAD, -PAD, winL + PAD, groundTopY + PAD, brickTop, brickBot, brickBot, 10);
      drawVerticalGradient(mid, winR, -PAD, W + PAD - winR, groundTopY + PAD, brickTop, brickBot, brickBot, 10);
      drawVerticalGradient(mid, winL, -PAD, winR - winL, winT + PAD, brickTop, brickTop, brickBot, 6);
      drawVerticalGradient(mid, winL, winB, winR - winL, groundTopY - winB, brickBot, brickBot, brickBot, 4);

      // Đường mạch gạch nhẹ trên mảng tường phải
      for (let by = winT; by < groundTopY - 120; by += 34) {
        mid.moveTo(winR, by).lineTo(W + PAD, by).stroke({ width: 1.5, color: 0x451a03, alpha: 0.35 });
      }
      // Ốp gỗ chân tường
      mid.rect(-PAD, groundTopY - 135, W + PAD * 2, 135).fill({ color: isNight ? 0x29170d : 0x5c341d });
      // Khung cửa kính sắt đen
      mid.rect(winL, winT, winR - winL, winB - winT).stroke({ width: 10, color: 0x1e293b });
      mid.moveTo((winL + winR) / 2, winT).lineTo((winL + winR) / 2, winB).stroke({ width: 5, color: 0x1e293b });
      mid.moveTo(winL, (winT + winB) / 2).lineTo(winR, (winT + winB) / 2).stroke({ width: 5, color: 0x1e293b });

      // Bảng menu phấn đen & kệ pha chế bên phải
      mid.roundRect(560, winT + 20, 440, 260, 12).fill({ color: 0x1e293b }).stroke({ width: 8, color: 0x78350f });
      const menuTitle = new Text({
        text: 'CÀ PHÊ SỮA ĐÁ · TRÀ ĐÀO',
        style: new TextStyle({ fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 24, fontWeight: '700', fill: 0xfef08a }),
      });
      menuTitle.position.set(608, winT + 56);
      midContainer.addChild(menuTitle);
      for (let l = 0; l < 4; l += 1) {
        mid.roundRect(606, winT + 108 + l * 36, 220 + (l % 2) * 70, 8, 4).fill({ color: 0xe2e8f0, alpha: 0.5 });
      }
      // Quầy gỗ pha chế
      mid.rect(550, groundTopY - 210, 480, 210).fill({ color: 0x451a03 }).stroke({ width: 3, color: 0x78350f });
      mid.rect(540, groundTopY - 222, 500, 22).fill({ color: 0xb45309 });

      // 3 đèn thả Edison vàng ấm tỏa sáng mềm (đung đưa cực nhẹ trong dynamicLayer)
      for (let i = 0; i < 3; i += 1) {
        const lx = 240 + i * 300;
        const sway = Math.sin(tSec * 1.4 + i * 1.3) * 5;
        const ly = winT + 80 + (i % 2) * 34;
        dynamic.moveTo(lx, -20).lineTo(lx + sway, ly).stroke({ width: 3, color: 0x0f172a });
        dynamic.poly([lx + sway - 28, ly + 18, lx + sway + 28, ly + 18, lx + sway + 12, ly - 10, lx + sway - 12, ly - 10]).fill({ color: 0x1e293b });
        dynamic.circle(lx + sway, ly + 22, 10).fill({ color: 0xfef08a });
        drawLampGlow(dynamic, lx + sway, ly + 28, 74, 0xf59e0b, isNight ? 1.0 : isSunset ? 0.72 : 0.35);
      }

      // Near ground: Sàn gạch bông/gỗ quán cà phê phối cảnh
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x452c1e : 0x78553d, isNight ? 0x2b1b12 : 0x5c3e2b, 0x3b2314, 0.32, 9);
      break;
    }

    case 'bedroom':
    case 'phong-tro': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon, seedKey);
      const isStudentRoom = bgId === 'phong-tro';
      const wTop = isNight ? '#283044' : isSunset ? '#E7C8A9' : isStudentRoom ? '#DBEAFE' : '#E2E8F0';
      const wBot = isNight ? '#1E2538' : isSunset ? '#D6B18F' : isStudentRoom ? '#BFDBFE' : '#CBD5E1';

      const winL = 620;
      const winR = 940;
      const winT = Math.max(190, groundTopY - 640);
      const winB = groundTopY - 310;
      drawVerticalGradient(mid, -PAD, -PAD, winL + PAD, groundTopY + PAD, wTop, wBot, wBot, 10);
      drawVerticalGradient(mid, winR, -PAD, W + PAD - winR, groundTopY + PAD, wTop, wBot, wBot, 10);
      drawVerticalGradient(mid, winL, -PAD, winR - winL, winT + PAD, wTop, wTop, wBot, 6);
      drawVerticalGradient(mid, winL, winB, winR - winL, groundTopY - winB, wBot, wBot, wBot, 6);

      // Ốp gạch men chân tường đặc trưng phòng trọ Việt Nam
      mid.rect(-PAD, groundTopY - 210, W + PAD * 2, 210).fill({ color: isNight ? 0x334155 : 0xf1f5f9, alpha: 0.78 });
      for (let gx = -PAD; gx < W + PAD; gx += 72) {
        mid.moveTo(gx, groundTopY - 210).lineTo(gx, groundTopY).stroke({ width: 1.5, color: 0x94a3b8, alpha: 0.35 });
      }
      // Khung cửa sổ có song sắt chống trộm
      mid.rect(winL, winT, winR - winL, winB - winT).stroke({ width: 10, color: 0x475569 });
      for (let bx = winL + 52; bx < winR; bx += 52) {
        mid.moveTo(bx, winT).lineTo(bx, winB).stroke({ width: 4, color: 0x64748b });
      }
      // Gác lửng / thang sắt cho phong-tro hoặc tủ quần áo cho bedroom
      if (isStudentRoom) {
        mid.rect(-PAD, Math.max(60, winT - 130), 540, 26).fill({ color: 0x785a46 });
        mid.rect(470, Math.max(86, winT - 104), 10, groundTopY - Math.max(86, winT - 104)).fill({ color: 0x475569 });
        mid.rect(520, Math.max(86, winT - 104), 10, groundTopY - Math.max(86, winT - 104)).fill({ color: 0x475569 });
        for (let ry = Math.max(130, winT - 60); ry < groundTopY - 40; ry += 64) {
          mid.rect(470, ry, 56, 8).fill({ color: 0x64748b });
        }
      } else {
        // Kệ sách + lịch treo tường
        mid.roundRect(110, winT + 20, 320, 22, 6).fill({ color: 0x785a46 });
        mid.roundRect(475, winT + 10, 96, 128, 6).fill({ color: 0xf8fafc }).stroke({ width: 2, color: 0x64748b });
        mid.rect(475, winT + 10, 96, 30).fill({ color: 0xef4444 });
      }

      // Bàn học & đèn bàn ấm góc phải
      mid.rect(610, groundTopY - 195, 360, 20).fill({ color: 0x92400e });
      mid.rect(630, groundTopY - 175, 16, 175).fill({ color: 0x78350f });
      mid.rect(934, groundTopY - 175, 16, 175).fill({ color: 0x78350f });
      // Đèn bàn
      mid.moveTo(890, groundTopY - 195).lineTo(870, groundTopY - 295).lineTo(825, groundTopY - 280).stroke({ width: 6, color: 0x475569 });
      mid.circle(820, groundTopY - 275, 18).fill({ color: 0xf59e0b });
      drawLampGlow(dynamic, 810, groundTopY - 255, 92, 0xf59e0b, isNight ? 1.0 : isSunset ? 0.6 : 0.15);

      // Giường đơn góc trái
      mid.roundRect(40, groundTopY - 165, 390, 140, 16).fill({ color: isNight ? 0x3b4d71 : 0x60a5fa });
      mid.roundRect(62, groundTopY - 205, 118, 48, 18).fill({ color: 0xf8fafc, alpha: 0.92 });
      mid.rect(32, groundTopY - 245, 22, 245).fill({ color: 0x785a46 });

      // Near ground: Sàn gạch men hoa văn phòng trọ
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x3f4756 : 0xcbd5e1, isNight ? 0x262d3a : 0x94a3b8, 0x64748b, 0.28, 8);
      break;
    }

    case 'market':
    case 'cho-que': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 45, seedKey);
      if (bgId === 'cho-que') {
        drawFarMountains(far, clampedHorizon + 35, lighting, timeOfDay, seedKey);
      } else {
        drawFarCitySkyline(far, clampedHorizon + 35, lighting, timeOfDay, seedKey, 8);
      }
      addDriftingClouds(4, clampedHorizon - 130);

      // Mái bạt sọc xanh/đỏ/cam giăng ngang chợ Việt Nam
      const canopyY = Math.max(220, groundTopY - 520);
      const stripes = bgId === 'cho-que' ? [0x16a34a, 0xf59e0b, 0xea580c, 0x0284c7] : [0xdc2626, 0x2563eb, 0xea580c, 0x16a34a];
      for (let i = 0; i < 4; i += 1) {
        const sx = -40 + i * 290;
        const cCol = mixNumColor(stripes[i]!, isNight ? 0x0f172a : stripes[i]!, isNight ? 0.45 : 0);
        mid.poly([sx, canopyY, sx + 295, canopyY + 12, sx + 280, canopyY + 110, sx - 15, canopyY + 95]).fill({ color: cCol, alpha: 0.92 });
        // Cột chống tre / sắt
        mid.rect(sx + 20, canopyY + 95, 12, groundTopY - canopyY - 85).fill({ color: bgId === 'cho-que' ? 0xa16207 : 0x475569 });
      }
      // Sạp hàng rau củ & trái cây
      for (let s = 0; s < 3; s += 1) {
        const bx = 55 + s * 340;
        mid.roundRect(bx, groundTopY - 190, 290, 190, 10).fill({ color: isNight ? 0x451a03 : 0x92400e });
        // Khay rau củ/trái cây nhiều màu
        const prodCols = [0x22c55e, 0xf97316, 0xef4444, 0xfacc15];
        for (let k = 0; k < 4; k += 1) {
          mid.ellipse(bx + 48 + k * 64, groundTopY - 195, 34, 22).fill({ color: prodCols[(s + k) % 4]! });
        }
        // Bóng đèn vàng treo sạp chợ
        dynamic.moveTo(bx + 145, canopyY + 95).lineTo(bx + 145, groundTopY - 315).stroke({ width: 2.5, color: 0x0f172a });
        dynamic.circle(bx + 145, groundTopY - 310, 10).fill({ color: 0xfef08a });
        drawLampGlow(dynamic, bx + 145, groundTopY - 305, 62, 0xf59e0b, isNight ? 1.0 : isSunset ? 0.65 : 0.22);
      }

      drawPerspectiveGround(
        nearGround,
        groundTopY,
        clampedHorizon,
        bgId === 'cho-que' ? (isNight ? 0x44403c : 0xa8a29e) : isNight ? 0x334155 : 0x78716c,
        isNight ? 0x1c1917 : 0x57534e,
        0x292524,
        0.26,
        9,
      );
      break;
    }

    case 'nha-cap-4': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 45, seedKey);
      drawFarMountains(far, clampedHorizon + 30, lighting, timeOfDay, seedKey);
      addDriftingClouds(4, clampedHorizon - 140);

      // Lũy tre / cây chuối hai bên
      drawLayeredTree(mid, 85, groundTopY + 4, 420, timeOfDay, 0x16a34a);
      drawLayeredTree(mid, 995, groundTopY + 8, 440, timeOfDay, 0x15803d);

      // Ngôi nhà cấp 4 mái ngói đỏ chuẩn tỷ lệ lớn hơn người (~4.8m -> ~740px ở mid-depth)
      const houseW = 790;
      const houseX = 145;
      const wallH = 380;
      const roofH = 220;
      const wallTopY = groundTopY - wallH;
      const wallCol = isNight ? 0x6b6048 : isSunset ? 0xfcd9a8 : 0xfef3c7;
      const roofCol = isNight ? 0x7f1d1d : isSunset ? 0xb91c1c : 0xdc2626;

      // Thân tường vàng vôi & hàng hiên
      mid.rect(houseX, wallTopY, houseW, wallH).fill({ color: wallCol }).stroke({ width: 3, color: 0x78350f, alpha: 0.45 });
      mid.rect(houseX, groundTopY - 38, houseW, 38).fill({ color: isNight ? 0x475569 : 0x9ca3af });

      // Mái ngói đỏ dốc có sống ngói & viền ngói
      mid.poly([houseX - 56, wallTopY + 18, houseX + 74, wallTopY - roofH, houseX + houseW - 74, wallTopY - roofH, houseX + houseW + 56, wallTopY + 18]).fill({ color: roofCol }).stroke({ width: 4, color: 0x7f1d1d });
      for (let ry = wallTopY - roofH + 28; ry < wallTopY + 10; ry += 28) {
        mid.moveTo(houseX - 18, ry).lineTo(houseX + houseW + 18, ry).stroke({ width: 2, color: 0x991b1b, alpha: 0.55 });
      }
      // Cửa gỗ chính 2 cánh + 2 cửa sổ lá sách xanh đặc trưng Việt Nam
      mid.rect(houseX + 315, groundTopY - 290, 160, 252).fill({ color: 0x78350f }).stroke({ width: 4, color: 0x451a03 });
      mid.rect(houseX + 330, groundTopY - 275, 58, 224).fill({ color: isNight ? 0xfde68a : 0x92400e, alpha: isNight ? 0.72 : 0.9 });
      mid.rect(houseX + 402, groundTopY - 275, 58, 224).fill({ color: isNight ? 0xfde68a : 0x92400e, alpha: isNight ? 0.72 : 0.9 });
      for (const wx of [houseX + 86, houseX + 586]) {
        mid.rect(wx, groundTopY - 265, 118, 128).fill({ color: isNight ? 0xfef08a : 0x15803d, alpha: isNight ? 0.8 : 0.92 }).stroke({ width: 4, color: 0x14532d });
        for (let sl = 16; sl < 120; sl += 18) {
          mid.moveTo(wx + 6, groundTopY - 265 + sl).lineTo(wx + 112, groundTopY - 265 + sl).stroke({ width: 2, color: 0x052e16, alpha: 0.45 });
        }
      }
      // Đèn hiên ấm buổi tối
      drawLampGlow(dynamic, houseX + 395, wallTopY + 34, 82, 0xf59e0b, lampPower);

      // Sân gạch tàu / sân xi măng nông thôn
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x57483e : 0xc29373, isNight ? 0x3b312a : 0x9c6e50, 0x5c3d24, 0.28, 8);
      break;
    }

    case 'tra-da-via-he': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 45, seedKey);
      drawFarCitySkyline(far, clampedHorizon + 30, lighting, timeOfDay, seedKey, 7);
      addDriftingClouds(3, clampedHorizon - 140);

      // Bức tường vàng rêu phố cũ phía sau quán trà đá + cửa sắt xếp
      const wallCol = isNight ? 0x574d35 : isSunset ? 0xf5c87a : 0xfde68a;
      mid.rect(-PAD, groundTopY - 620, W + PAD * 2, 625).fill({ color: wallCol });
      // Mảng loang rêu & poster nhỏ
      mid.rect(580, groundTopY - 420, 320, 420).fill({ color: isNight ? 0x1e293b : 0x475569 });
      mid.roundRect(140, groundTopY - 460, 260, 82, 8).fill({ color: 0x0284c7 }).stroke({ width: 4, color: 0xfef08a });
      const sign = new Text({
        text: 'TRÀ ĐÁ · HƯỚNG DƯƠNG',
        style: new TextStyle({ fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 20, fontWeight: '800', fill: 0xffffff }),
      });
      sign.position.set(154, groundTopY - 432);
      midContainer.addChild(sign);

      // Tán cây xà cừ lớn che bóng góc trái
      drawLayeredTree(mid, 65, groundTopY + 12, 620, timeOfDay, 0x15803d);

      // Bộ ghế nhựa đỏ/xanh thấp vỉa hè đặc trưng
      for (const [gx, col] of [
        [280, 0xdc2626],
        [440, 0x2563eb],
        [760, 0xdc2626],
      ] as const) {
        mid.roundRect(gx - 28, groundTopY - 54, 56, 16, 4).fill({ color: col });
        mid.rect(gx - 22, groundTopY - 38, 10, 40).fill({ color: col });
        mid.rect(gx + 12, groundTopY - 38, 10, 40).fill({ color: col });
      }
      drawLampGlow(dynamic, 520, groundTopY - 460, 86, 0xfde68a, lampPower);

      // Vỉa hè gạch lục giác phối cảnh
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x475569 : 0xb0b8c4, isNight ? 0x283241 : 0x8590a0, 0x475569, 0.3, 10);
      break;
    }

    case 'cong-truong': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 45, seedKey);
      drawFarCitySkyline(far, clampedHorizon + 30, lighting, timeOfDay, seedKey, 6);
      addDriftingClouds(4, clampedHorizon - 140);

      // Tòa nhà lớp học vàng mái ngói đỏ phía trong sân trường
      mid.rect(120, groundTopY - 520, 840, 520).fill({ color: isNight ? 0x6b6040 : 0xfef08a });
      mid.poly([90, groundTopY - 520, 170, groundTopY - 640, 910, groundTopY - 640, 990, groundTopY - 520]).fill({ color: isNight ? 0x7f1d1d : 0xdc2626 });
      for (let i = 0; i < 4; i += 1) {
        mid.rect(180 + i * 195, groundTopY - 460, 120, 110).fill({ color: isNight ? 0x1e293b : 0x0f766e, alpha: 0.85 });
      }

      // Cây phượng vĩ đỏ rực góc phải & hàng rào cổng trường
      drawLayeredTree(mid, 960, groundTopY + 10, 540, timeOfDay, 0x15803d);
      // Hoa phượng đỏ trên tán
      for (let fi = 0; fi < 14; fi += 1) {
        mid.circle(860 + rng.range(0, 210), groundTopY - 470 + rng.range(0, 150), rng.range(14, 28)).fill({ color: isNight ? 0x991b1b : 0xef4444, alpha: 0.88 });
      }

      // Trụ cổng trường & biển đỏ chữ vàng
      for (const px of [110, 890]) {
        mid.rect(px, groundTopY - 460, 76, 460).fill({ color: isNight ? 0x78716c : 0xfef9c3 }).stroke({ width: 3, color: 0xa16207 });
      }
      mid.roundRect(110, groundTopY - 510, 856, 74, 8).fill({ color: 0xdc2626 }).stroke({ width: 4, color: 0xfef08a });
      const schoolTitle = new Text({
        text: 'TRƯỜNG HỌC VIỆT NAM',
        style: new TextStyle({ fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 34, fontWeight: '800', fill: 0xfef08a, letterSpacing: 3 }),
      });
      schoolTitle.anchor.set(0.5);
      schoolTitle.position.set(538, groundTopY - 473);
      midContainer.addChild(schoolTitle);

      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x475569 : 0xcbd5e1, isNight ? 0x263142 : 0x94a3b8, 0x64748b, 0.26, 9);
      break;
    }

    case 'canh-dong-lua': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 40, seedKey);
      drawFarMountains(far, clampedHorizon + 20, lighting, timeOfDay, seedKey);
      addDriftingClouds(5, clampedHorizon - 140);

      // Lũy tre làng xa phía đường chân trời
      drawLayeredTree(mid, 140, clampedHorizon + 60, 210, timeOfDay, 0x15803d);
      drawLayeredTree(mid, 920, clampedHorizon + 55, 230, timeOfDay, 0x166534);

      // Ruộng lúa chín vàng trải dài từ đường chân trời xuống gần mặt đất
      const riceTop = isNight ? '#422006' : isSunset ? '#EA580C' : '#EAB308';
      const riceMid = isNight ? '#713F12' : isSunset ? '#D97706' : '#FACC15';
      const riceBot = isNight ? '#365314' : isSunset ? '#A16207' : '#CA8A04';
      drawVerticalGradient(mid, -PAD, clampedHorizon + 15, W + PAD * 2, groundTopY - clampedHorizon + 30, riceTop, riceMid, riceBot, 16);

      // Đường bờ ruộng hội tụ về điểm tụ
      for (let i = -4; i <= 4; i += 1) {
        const bx = W * 0.5 + i * 310;
        mid.moveTo(W * 0.5 + i * 24, clampedHorizon + 15).lineTo(bx, groundTopY + 10).stroke({ width: 5, color: isNight ? 0x14532d : 0x4d7c0f, alpha: 0.72 });
      }
      // Sóng lúa lay động theo gió + luồng gió mềm trong dynamicLayer
      for (let i = 0; i < 42; i += 1) {
        const rx = rng.range(10, W - 10);
        const ry = rng.range(clampedHorizon + 45, groundTopY - 10);
        const sway = Math.sin(tSec * 2.6 + rx * 0.018 + ry * 0.012) * 14;
        dynamic.moveTo(rx, ry).quadraticCurveTo(rx + sway * 0.5, ry - 16, rx + sway, ry - 30).stroke({
          width: 3.2,
          color: isNight ? 0xa16207 : 0xfef08a,
          alpha: 0.72,
          cap: 'round',
        });
      }
      drawWindRibbons2D(dynamic, tSec, clampedHorizon - 140, groundTopY - 40, timeOfDay, 4);
      // Đàn chim nhỏ bay ngang trời
      for (let bi = 0; bi < 4; bi += 1) {
        const bx = ((120 + bi * 74 + tSec * 34) % (W + 240)) - 120;
        const by = clampedHorizon - 180 + Math.sin(tSec * 2 + bi) * 16 + bi * 14;
        const wing = Math.sin(tSec * 8 + bi * 1.4) * 8;
        dynamic.moveTo(bx - 12, by + wing).lineTo(bx, by).lineTo(bx + 12, by + wing).stroke({ width: 3, color: isNight ? 0x94a3b8 : 0x1e293b, alpha: 0.75 });
      }

      // Con đường đất bờ đê ở tiền cảnh để nhân vật đứng chắc chắn
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x44403c : 0xb58d63, isNight ? 0x292524 : 0x8f6b47, 0x5c3d24, 0.25, 7);
      // Cỏ xanh ven bờ đê
      nearGround.rect(-PAD, groundTopY - 10, W + PAD * 2, 22).fill({ color: isNight ? 0x14532d : 0x65a30d });
      break;
    }

    case 'pho-co': {
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 40, seedKey);
      drawFarCitySkyline(far, clampedHorizon + 25, lighting, timeOfDay, seedKey, 6);
      addDriftingClouds(3, clampedHorizon - 140);

      // Dãy nhà phố cổ Hội An / Hà Nội tường vàng nghệ & mái ngói rêu âm dương
      const oldHouses = [
        { x: -30, w: 330, h: 610, wall: 0xfde047 },
        { x: 300, w: 340, h: 540, wall: 0xfacc15 },
        { x: 640, w: 480, h: 650, wall: 0xfef08a },
      ];
      for (const hObj of oldHouses) {
        const topY = groundTopY - hObj.h;
        const wCol = mixNumColor(hObj.wall, isNight ? 0x422006 : isSunset ? 0xb45309 : hObj.wall, isNight ? 0.56 : isSunset ? 0.25 : 0);
        mid.rect(hObj.x, topY, hObj.w - 4, hObj.h).fill({ color: wCol }).stroke({ width: 2, color: 0x713f12, alpha: 0.4 });
        // Mái ngói nâu rêu
        mid.poly([hObj.x - 16, topY + 26, hObj.x + 28, topY - 76, hObj.x + hObj.w - 28, topY - 76, hObj.x + hObj.w + 16, topY + 26]).fill({ color: isNight ? 0x451a03 : 0x78350f });
        // Cửa gỗ cổ & cửa chớp nâu
        mid.rect(hObj.x + 48, topY + 110, 96, 130).fill({ color: 0x451a03 }).stroke({ width: 3, color: 0x29170d });
        mid.rect(hObj.x + hObj.w - 148, topY + 110, 96, 130).fill({ color: 0x451a03 }).stroke({ width: 3, color: 0x29170d });
        mid.rect(hObj.x + 56, groundTopY - 220, hObj.w - 112, 220).fill({ color: isNight ? 0xf59e0b : 0x5c341d, alpha: isNight ? 0.45 : 0.92 });
      }

      // Dây đèn lồng lụa Hội An treo ngang phố đung đưa & phát sáng
      const wireY = groundTopY - 470;
      dynamic.moveTo(-40, wireY - 20).quadraticCurveTo(540, wireY + 55, W + 40, wireY - 15).stroke({ width: 3, color: 0x1e293b });
      const lanternCols = [0xef4444, 0xf59e0b, 0xec4899, 0xef4444, 0xfacc15];
      for (let i = 0; i < 5; i += 1) {
        const lx = 150 + i * 195;
        const ly = wireY + 24 + Math.sin((i / 4) * Math.PI) * 28;
        const sway = Math.sin(tSec * 2.1 + i * 1.1) * 6;
        dynamic.ellipse(lx + sway, ly + 22, 22, 28).fill({ color: lanternCols[i]! }).stroke({ width: 2, color: 0x78350f });
        drawLampGlow(dynamic, lx + sway, ly + 22, 68, lanternCols[i]!, isNight ? 1.0 : isSunset ? 0.72 : 0.18);
      }

      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x3f3a36 : 0x8c8279, isNight ? 0x24201d : 0x6b625a, 0x292524, 0.34, 10);
      break;
    }

    case 'palace-hall': {
      // Đại sảnh cung điện 2.5D: tường đỏ hoàng gia sâu, cột kiến trúc, tranh sơn dầu mạ vàng, đèn nến lung linh, sàn ca-rô + thảm đỏ viền vàng
      const wallTop = isNight ? '#450A0A' : isSunset ? '#7F1D1D' : '#88131B';
      const wallMid = isNight ? '#7F1D1D' : '#9B111E';
      const wallBot = isNight ? '#4C0519' : '#6F0E18';
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, groundTopY + PAD + 40, wallTop, wallMid, wallBot, 22);

      // Các khung panel phào chỉ âm tường & rèm xanh hoàng gia bên phải
      for (const px of [240, 620]) {
        far.roundRect(px, 140, 290, groundTopY - 300, 8).stroke({ width: 5, color: 0xfacc15, alpha: 0.22 });
      }
      // 2 cột lớn đối xứng + chân tường kem
      mid.rect(86, -PAD, 84, groundTopY + PAD - 110).fill({ color: isNight ? 0x451a03 : 0x713f12 }).stroke({ width: 4, color: 0x422006 });
      mid.rect(910, -PAD, 84, groundTopY + PAD - 110).fill({ color: isNight ? 0x451a03 : 0x713f12 }).stroke({ width: 4, color: 0x422006 });
      mid.rect(86, groundTopY - 120, 84, 120).fill({ color: 0xa16207 });
      mid.rect(910, groundTopY - 120, 84, 120).fill({ color: 0xa16207 });
      mid.rect(-PAD, groundTopY - 126, W + PAD * 2, 126).fill({ color: isNight ? 0x78634f : 0xd6bfa2 }).stroke({ width: 4, color: 0x574333 });
      // Màn rèm xanh cung điện ở góc phải
      mid.rect(815, 160, 120, groundTopY - 290).fill({ color: 0x1d4ed8, alpha: isNight ? 0.65 : 0.88 }).stroke({ width: 4, color: 0x1e3a8a });

      // Khung tranh cổ điển mạ vàng chính giữa tường
      const frameY = Math.max(120, groundTopY - 880);
      mid.roundRect(274, frameY, 510, 320, 8).fill({ color: 0x854d0e }).stroke({ width: 14, color: 0xca8a04 });
      mid.rect(298, frameY + 24, 462, 272).fill({ color: 0x4d7c0f });
      mid.poly([298, frameY + 296, 465, frameY + 135, 610, frameY + 215, 760, frameY + 110, 760, frameY + 296]).fill({ color: 0x1a2e05, alpha: 0.72 });

      // Đèn nến gắn cột tỏa hào quang chập chờn tất định
      for (let i = 0; i < 2; i += 1) {
        const lx = i === 0 ? 128 : 952;
        const ly = frameY + 120;
        const flicker = 0.85 + 0.15 * Math.sin(tSec * 7.2 + i * 2.1);
        dynamic.roundRect(lx - 18, ly, 12, 46, 3).fill({ color: 0xfef9c3 });
        dynamic.roundRect(lx + 6, ly, 12, 46, 3).fill({ color: 0xfef9c3 });
        dynamic.circle(lx - 12, ly - 8, 8 * flicker).fill({ color: 0xfde047 });
        dynamic.circle(lx + 12, ly - 8, 8 * flicker).fill({ color: 0xfde047 });
        drawLampGlow(dynamic, lx, ly - 6, 130 * flicker, 0xfef08a, isNight ? 0.88 : 0.52);
      }

      // Sàn ca-rô vàng nâu phối cảnh + Thảm đỏ viền vàng hoàng gia
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x713f12 : 0xa16207, isNight ? 0x422006 : 0x78350f, 0x451a03, 0.35, 10);
      const carpetTopL = 170;
      const carpetTopR = 910;
      nearGround
        .poly([carpetTopL, groundTopY + 14, carpetTopR, groundTopY + 14, W + 110, H + PAD, -110, H + PAD])
        .fill({ color: isNight ? 0x991b1b : 0xdc2626 });
      // Viền chỉ vàng dọc hai bên mép thảm đỏ
      nearGround
        .moveTo(carpetTopL + 18, groundTopY + 14)
        .lineTo(-76, H + PAD)
        .stroke({ width: 10, color: 0xfacc15, alpha: 0.92 });
      nearGround
        .moveTo(carpetTopR - 18, groundTopY + 14)
        .lineTo(W + 76, H + PAD)
        .stroke({ width: 10, color: 0xfacc15, alpha: 0.92 });
      break;
    }

    case 'inventor-workshop': {
      // Phòng thí nghiệm nhà phát minh 2.5D: tường sọc rêu cổ điển, cửa sổ rèm xanh, đồng hồ, bóng đèn Edison ấm & sàn gỗ
      const wallTop = isNight ? '#2B3222' : isSunset ? '#49422B' : '#4A553B';
      const wallMid = isNight ? '#3A432E' : '#5B6748';
      const wallBot = isNight ? '#23291B' : '#3C4530';
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, groundTopY + PAD + 30, wallTop, wallMid, wallBot, 20);

      // Hoa văn sọc dọc cổ điển trên giấy dán tường
      for (let sx = -PAD; sx < W + PAD; sx += 52) {
        far.rect(sx, -PAD, 24, groundTopY + PAD).fill({ color: 0x1a2014, alpha: 0.28 });
      }
      // Cửa sổ kính nhìn ra trời theo timeOfDay + rèm xanh đậm
      const winY = Math.max(150, groundTopY - 820);
      const winSkyCol = isNight ? 0x0f172a : isSunset ? 0xfb923c : 0x7dd3fc;
      mid.roundRect(610, winY, 380, 430, 8).fill({ color: winSkyCol }).stroke({ width: 12, color: 0x451a03 });
      if (isNight) {
        mid.circle(880, winY + 95, 32).fill({ color: 0xfef9c3, alpha: 0.9 });
      }
      mid.moveTo(800, winY).lineTo(800, winY + 430).stroke({ width: 9, color: 0x451a03 });
      mid.moveTo(610, winY + 215).lineTo(990, winY + 215).stroke({ width: 9, color: 0x451a03 });
      // Rèm xanh hai bên cửa sổ
      mid.poly([588, winY - 18, 706, winY - 18, 672, winY + 475, 578, winY + 475]).fill({ color: 0x1d4ed8 }).stroke({ width: 4, color: 0x1e3a8a });
      mid.poly([902, winY - 18, 1020, winY - 18, 1030, winY + 475, 936, winY + 475]).fill({ color: 0x1d4ed8 }).stroke({ width: 4, color: 0x1e3a8a });

      // Kệ gỗ thí nghiệm & bình hóa chất bên trái
      mid.roundRect(68, winY + 340, 390, 26, 6).fill({ color: 0x5c3a21 }).stroke({ width: 4, color: 0x29170d });
      mid.roundRect(110, winY + 266, 42, 74, 10).fill({ color: 0x38bdf8, alpha: 0.72 }).stroke({ width: 3.5, color: 0x1e293b });
      mid.roundRect(172, winY + 286, 54, 54, 14).fill({ color: 0xf59e0b, alpha: 0.75 }).stroke({ width: 3.5, color: 0x1e293b });
      mid.roundRect(246, winY + 258, 36, 82, 8).fill({ color: 0x4ade80, alpha: 0.7 }).stroke({ width: 3.5, color: 0x1e293b });

      // Đồng hồ tròn cổ điển có kim chạy tất định theo tSec
      const clkX = 230;
      const clkY = winY + 125;
      mid.circle(clkX, clkY, 86).fill({ color: 0xfef9c3 }).stroke({ width: 12, color: 0x451a03 });
      const minAng = tSec * 0.4 - Math.PI / 2;
      const hrAng = tSec * 0.05 + 0.5;
      dynamic.moveTo(clkX, clkY).lineTo(clkX + Math.cos(minAng) * 56, clkY + Math.sin(minAng) * 56).stroke({ width: 5, color: 0x111827, cap: 'round' });
      dynamic.moveTo(clkX, clkY).lineTo(clkX + Math.cos(hrAng) * 38, clkY + Math.sin(hrAng) * 38).stroke({ width: 7, color: 0x111827, cap: 'round' });
      dynamic.circle(clkX, clkY, 6).fill({ color: 0xb91c1c });

      // Bóng đèn Edison treo giữa phòng tỏa hào quang ấm áp
      const bulbX = 485;
      const bulbY = winY + 55;
      const bulbPulse = 0.9 + 0.1 * Math.sin(tSec * 4.5);
      dynamic.moveTo(bulbX, -PAD).lineTo(bulbX, bulbY - 26).stroke({ width: 5, color: 0x1e293b });
      dynamic.roundRect(bulbX - 16, bulbY - 30, 32, 18, 4).fill({ color: 0x78350f });
      dynamic.circle(bulbX, bulbY + 8, 28).fill({ color: 0xfef08a }).stroke({ width: 4, color: 0x78350f });
      drawLampGlow(dynamic, bulbX, bulbY + 8, 240 * bulbPulse, 0xfde047, isNight ? 0.72 : 0.36);

      // Sàn gỗ xưởng cổ điển phối cảnh
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x4a2f1b : 0x6b4423, isNight ? 0x2b190d : 0x452711, 0x1c1008, 0.34, 9);
      break;
    }

    case 'lake-shore': {
      // Bờ hồ yên bình 2.5D: núi mờ sương, mặt hồ xanh ngọc gợn sóng, cầu tàu gỗ, bãi đá cuội & lau sậy đung đưa
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 40, seedKey);
      drawFarMountains(far, clampedHorizon + 15, lighting, timeOfDay, seedKey);

      // Rừng cây ven bờ đối diện
      const shoreTreeCol = isNight ? 0x0f2922 : isSunset ? 0x3b302a : 0x1f6e43;
      for (let tx = -40; tx <= W + 60; tx += 74) {
        const tr = 28 + rng.range(0, 26);
        far.circle(tx, clampedHorizon + 8, tr).fill({ color: shoreTreeCol, alpha: 0.84 });
      }

      // Mặt hồ rộng chuyển sắc xanh ngọc mượt
      const lakeTop = isNight ? '#071E38' : isSunset ? '#312E81' : '#0284C7';
      const lakeMid = isNight ? '#0C3559' : isSunset ? '#9A3412' : '#0EA5E9';
      const lakeNear = isNight ? '#164E63' : isSunset ? '#F59E0B' : '#38BDF8';
      const lakeH = Math.max(220, groundTopY - clampedHorizon + 30);
      drawVerticalGradient(mid, -PAD, clampedHorizon, W + PAD * 2, lakeH, lakeTop, lakeMid, lakeNear, 18);

      // Phản chiếu nắng / trăng lấp lánh trên mặt hồ động theo thời gian
      const glintCol = isNight ? 0xfef08a : isSunset ? 0xfde047 : 0xe0f2fe;
      for (let gi = 0; gi < 11; gi += 1) {
        const frac = gi / 10;
        const gy = clampedHorizon + 24 + frac * (lakeH - 60);
        const gw = 44 + frac * 120 + Math.sin(tSec * 2.2 + gi * 0.9) * 16;
        dynamic.roundRect(740 - gw * 0.5, gy, gw, 5 + frac * 4, 4).fill({ color: glintCol, alpha: 0.44 - frac * 0.16 });
      }

      // Gợn sóng nhẹ ngang mặt hồ
      for (let wi = 0; wi < 7; wi += 1) {
        const wy = clampedHorizon + 34 + wi * ((lakeH - 55) / 7);
        const shift = Math.sin(tSec * 1.6 + wi * 1.2) * 24;
        dynamic.moveTo(-PAD, wy);
        for (let wx = -PAD; wx <= W + PAD; wx += 150) {
          dynamic.quadraticCurveTo(wx + 75, wy - 6 + Math.sin(tSec * 2 + wx * 0.012 + wi) * 4, wx + 150, wy + shift * 0.06);
        }
        dynamic.stroke({ width: 2.5 + wi * 0.25, color: isNight ? 0x7dd3fc : 0xf0f9ff, alpha: 0.26 + wi * 0.04 });
      }

      // Cầu tàu gỗ bên trái vươn ra mặt hồ
      const pierY = groundTopY - 125;
      mid.poly([-PAD, pierY + 26, 260, pierY, 275, pierY + 34, -PAD, pierY + 72]).fill({ color: isNight ? 0x451a03 : 0x92400e }).stroke({ width: 4, color: 0x29150b });
      for (const px of [48, 146, 242]) {
        mid.rect(px, pierY + 18, 18, 120).fill({ color: isNight ? 0x2e1406 : 0x78350f }).stroke({ width: 3, color: 0x1c1008 });
      }

      // Cây liễu / cây xanh ven bờ bên phải đung đưa nhẹ
      drawLayeredTree(dynamic, 975, groundTopY + 16, 440, timeOfDay, isNight ? 0x064e3b : 0x15803d, Math.sin(tSec * 1.5) * 9);

      // Bờ cỏ xanh & dải đá cuội tự nhiên ven mép nước
      const bankTop = isNight ? '#143321' : isSunset ? '#5D7023' : '#4D9E3A';
      const bankBot = isNight ? '#0B1F14' : isSunset ? '#2E3A12' : '#2D6A27';
      drawVerticalGradient(nearGround, -PAD, groundTopY, W + PAD * 2, H + PAD - groundTopY, bankTop, bankTop, bankBot, 14);
      // Mép nước sóng vỗ nhẹ vào bãi đá cuội
      nearGround.roundRect(-PAD, groundTopY - 14, W + PAD * 2, 30, 12).fill({ color: isNight ? 0x334155 : 0x94a3b8, alpha: 0.72 });
      for (let pi = 0; pi < 16; pi += 1) {
        const px = 40 + pi * 68 + rng.range(-14, 14);
        const py = groundTopY + rng.range(6, 56);
        const rw = rng.range(16, 32);
        nearGround.ellipse(px, py, rw, rw * 0.48).fill({ color: pi % 2 === 0 ? 0x94a3b8 : 0x64748b }).stroke({ width: 2, color: 0x334155, alpha: 0.7 });
      }

      // Khóm lau sậy đung đưa ven bờ hai bên
      for (const rx of [68, 92, 118, 945, 972, 1002]) {
        const sway = Math.sin(tSec * 2.1 + rx * 0.05) * 14;
        dynamic.moveTo(rx, groundTopY + 28).quadraticCurveTo(rx + sway * 0.5, groundTopY - 70, rx + sway, groundTopY - 145).stroke({ width: 5, color: isNight ? 0x14532d : 0x3f6212, cap: 'round' });
        dynamic.ellipse(rx + sway, groundTopY - 148, 7, 18).fill({ color: isNight ? 0x451a03 : 0x92400e });
      }
      drawWindRibbons2D(dynamic, tSec, clampedHorizon - 140, groundTopY - 30, timeOfDay, 3);
      break;
    }

    case 'beach-coast': {
      // Bãi biển nhiệt đới 2.5D: trời biển, đảo xa, sóng trắng nhiều tầng, thuyền buồm, hải âu & hàng dừa đung đưa
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 35, seedKey);
      const islandCol = isNight ? 0x0f2544 : isSunset ? 0x7c3a4c : 0x3b8299;
      far.ellipse(160, clampedHorizon + 12, 240, 72).fill({ color: islandCol, alpha: 0.78 });
      far.ellipse(940, clampedHorizon + 16, 260, 86).fill({ color: islandCol, alpha: 0.72 });

      const seaTop = isNight ? '#071B34' : isSunset ? '#1D3557' : '#0369A1';
      const seaMid = isNight ? '#0C3559' : isSunset ? '#1D6A8A' : '#0284C7';
      const seaNear = isNight ? '#154B70' : isSunset ? '#2B93A8' : '#22D3EE';
      const seaH = Math.max(190, groundTopY - clampedHorizon + 40);
      drawVerticalGradient(mid, -PAD, clampedHorizon, W + PAD * 2, seaH, seaTop, seaMid, seaNear, 18);

      const sunCol = isNight ? 0xe0f2fe : isSunset ? 0xfde047 : 0xfef9c3;
      for (let si = 0; si < 9; si += 1) {
        const frac = si / 8;
        const sy = clampedHorizon + 20 + frac * (seaH - 70);
        const sw = 46 + frac * 115 + Math.sin(tSec * 2.4 + si) * 14;
        dynamic.roundRect(760 - sw * 0.5, sy, sw, 6 + frac * 5, 4).fill({ color: sunCol, alpha: 0.42 - frac * 0.18 });
      }
      for (let wi = 0; wi < 6; wi += 1) {
        const wy = clampedHorizon + 38 + wi * ((seaH - 65) / 6);
        const shift = Math.sin(tSec * 2.1 + wi * 1.1) * 28;
        dynamic.moveTo(-PAD, wy);
        for (let wx = -PAD; wx <= W + PAD; wx += 140) {
          dynamic.quadraticCurveTo(wx + 70, wy - 10 + Math.sin(tSec * 2.4 + wx * 0.01 + wi) * 6, wx + 140, wy + shift * 0.08);
        }
        dynamic.stroke({ width: 3.2 + wi * 0.4, color: isNight ? 0xbae6fd : 0xf0f9ff, alpha: 0.34 + wi * 0.06 });
      }
      const boatX = 270 + Math.sin(tSec * 0.45) * 34;
      const boatY = clampedHorizon + seaH * 0.34 + Math.sin(tSec * 2.1) * 7;
      dynamic.poly([boatX - 46, boatY, boatX + 46, boatY, boatX + 32, boatY + 20, boatX - 32, boatY + 20]).fill({ color: isNight ? 0x451a03 : 0x92400e });
      dynamic.poly([boatX, boatY - 76, boatX + 44, boatY - 8, boatX, boatY - 8]).fill({ color: isNight ? 0xcbd5e1 : 0xfffbeb });
      for (let bi = 0; bi < 4; bi += 1) {
        const bx = ((140 + bi * 110 + tSec * 46) % (W + 260)) - 130;
        const by = clampedHorizon - 170 + Math.sin(tSec * 2.2 + bi) * 18 + bi * 22;
        const wing = Math.sin(tSec * 7.5 + bi * 1.3) * 9;
        dynamic.moveTo(bx - 16, by + wing).quadraticCurveTo(bx - 6, by - 6, bx, by).quadraticCurveTo(bx + 6, by - 6, bx + 16, by + wing).stroke({ width: 3.4, color: isNight ? 0xcbd5e1 : 0xffffff, alpha: 0.85 });
      }

      const sandTop = isNight ? '#4A433A' : isSunset ? '#D99B58' : '#F3D69C';
      const sandBot = isNight ? '#2B2722' : isSunset ? '#9A5B2C' : '#CFA86E';
      drawVerticalGradient(nearGround, -PAD, groundTopY, W + PAD * 2, H + PAD - groundTopY, sandTop, sandTop, sandBot, 12);
      const foamOffset = Math.sin(tSec * 2.2) * 14;
      dynamic.moveTo(-PAD, groundTopY + foamOffset);
      for (let fx = -PAD; fx <= W + PAD; fx += 150) {
        dynamic.quadraticCurveTo(fx + 75, groundTopY - 14 + foamOffset, fx + 150, groundTopY + 4 + foamOffset);
      }
      dynamic.stroke({ width: 12, color: isNight ? 0xbae6fd : 0xffffff, alpha: 0.78, cap: 'round' });
      drawPalmTree2D(dynamic, 95, groundTopY + 46, 510, 1, timeOfDay, tSec);
      drawPalmTree2D(dynamic, 985, groundTopY + 52, 540, -1, timeOfDay, tSec + 1.2);
      drawWindRibbons2D(dynamic, tSec, clampedHorizon - 180, groundTopY - 30, timeOfDay, 5);
      break;
    }

    case 'forest-camp': {
      // Rừng thông & khu cắm trại 2.5D: núi xa, thông nhiều tầng, lều phát sáng ấm & đống lửa trại lập lòe
      drawSkyBackdrop(sky, lighting, timeOfDay, clampedHorizon + 50, seedKey);
      drawFarMountains(far, clampedHorizon + 20, lighting, timeOfDay, seedKey);

      // Rừng thông nhiều lớp
      const pineDark = isNight ? 0x052e16 : isSunset ? 0x14532d : 0x166534;
      const pineMid = isNight ? 0x064e3b : isSunset ? 0x15803d : 0x22c55e;
      const pinePositions = [75, 195, 315, 765, 890, 1010];
      for (let i = 0; i < pinePositions.length; i += 1) {
        const px = pinePositions[i]!;
        const ph = 330 + (i % 2) * 95;
        const baseY = groundTopY + 14;
        mid.rect(px - 14, baseY - 90, 28, 95).fill({ color: 0x451a03 });
        for (let tier = 0; tier < 3; tier += 1) {
          const ty = baseY - 70 - tier * (ph * 0.25);
          const tw = 96 - tier * 20;
          mid.poly([px, ty - ph * 0.34, px + tw, ty, px - tw, ty]).fill({ color: tier % 2 === 0 ? pineDark : pineMid });
        }
      }

      // Lều cắm trại chữ A màu cam ấm (phát sáng bên trong lúc hoàng hôn / đêm)
      const tentX = 760;
      const tentY = groundTopY + 12;
      mid.poly([tentX - 150, tentY, tentX, tentY - 220, tentX + 150, tentY]).fill({ color: isNight ? 0xb45309 : 0xf59e0b }).stroke({ width: 5, color: 0x451a03, join: 'round' });
      mid.poly([tentX - 58, tentY, tentX, tentY - 142, tentX + 58, tentY]).fill({ color: isNight || isSunset ? 0xfef08a : 0x451a03, alpha: 0.9 });
      if (isNight || isSunset) {
        drawLampGlow(dynamic, tentX, tentY - 60, 160, 0xfbbf24, 0.35);
      }

      // Mặt đất cỏ rừng + vệt sáng lửa trại
      const forestTop = isNight ? '#0B1F14' : isSunset ? '#3F4F19' : '#3F6212';
      const forestBot = isNight ? '#05120A' : isSunset ? '#20290C' : '#1A2E05';
      drawVerticalGradient(nearGround, -PAD, groundTopY, W + PAD * 2, H + PAD - groundTopY, forestTop, forestTop, forestBot, 14);

      // Đống lửa trại xếp đá + ngọn lửa lập lòe + tàn lửa bay lên
      const fireX = 330;
      const fireY = groundTopY + 58;
      for (const ox of [-46, -24, 0, 24, 46]) {
        nearGround.ellipse(fireX + ox, fireY + 12, 18, 11).fill({ color: 0x64748b }).stroke({ width: 2, color: 0x1e293b });
      }
      const flicker = Math.sin(tSec * 9.5) * 9 + Math.cos(tSec * 14) * 5;
      drawLampGlow(dynamic, fireX, fireY - 26, 220 + flicker * 3, 0xf97316, isNight ? 0.65 : 0.42);
      dynamic.poly([fireX - 36, fireY + 4, fireX - 12, fireY - 82 - flicker, fireX + 8, fireY - 46, fireX + 20, fireY - 94 + flicker * 0.6, fireX + 38, fireY + 4]).fill({ color: 0xf97316 });
      dynamic.poly([fireX - 20, fireY + 4, fireX, fireY - 58 - flicker * 0.7, fireX + 20, fireY + 4]).fill({ color: 0xfef08a });
      for (let ei = 0; ei < 6; ei += 1) {
        const prog = (tSec * 0.55 + ei * 0.17) % 1;
        const ex = fireX + Math.sin(tSec * 3.5 + ei * 2) * 32;
        const ey = fireY - 30 - prog * 180;
        dynamic.circle(ex, ey, 3.2 * (1 - prog * 0.5)).fill({ color: 0xfde047, alpha: (1 - prog) * 0.85 });
      }
      break;
    }

    case 'classroom': {
      // Lớp học hiện đại 2.5D: tường kem sáng, bảng xanh lớn, cửa sổ tràn nắng, đồng hồ chạy kim & dãy bàn gỗ
      const wallTop = isNight ? '#1E293B' : isSunset ? '#FDE68A' : '#FEFCE8';
      const wallBot = isNight ? '#0F172A' : isSunset ? '#FDBA74' : '#FEF3C7';
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, groundTopY + PAD, wallTop, wallTop, wallBot, 16);
      // Phào chân tường xanh lá dịu
      mid.rect(-PAD, groundTopY - 190, W + PAD * 2, 190).fill({ color: isNight ? 0x1e3a3a : 0xd1fae5, alpha: 0.75 });
      mid.rect(-PAD, groundTopY - 196, W + PAD * 2, 10).fill({ color: 0x059669, alpha: 0.6 });

      // Bảng xanh lớp học ở trung tâm hậu cảnh
      const boardY = Math.max(250, groundTopY - 720);
      mid.roundRect(140, boardY, 800, 390, 10).fill({ color: 0x14532d }).stroke({ width: 14, color: 0x92400e });
      mid.rect(168, boardY + 382, 744, 16).fill({ color: 0xb45309 });
      // Nét phấn minh họa gọn trên bảng
      mid.moveTo(210, boardY + 92).lineTo(540, boardY + 92).stroke({ width: 4, color: 0xf8fafc, alpha: 0.55, cap: 'round' });
      mid.moveTo(210, boardY + 148).lineTo(480, boardY + 148).stroke({ width: 3.5, color: 0xfef08a, alpha: 0.5, cap: 'round' });
      mid.moveTo(210, boardY + 204).lineTo(620, boardY + 204).stroke({ width: 3.5, color: 0xf8fafc, alpha: 0.42, cap: 'round' });
      mid.circle(770, boardY + 180, 68).stroke({ width: 3.5, color: 0xbae6fd, alpha: 0.52 });
      mid.moveTo(770, boardY + 180).lineTo(838, boardY + 180).stroke({ width: 3, color: 0xfef08a, alpha: 0.6 });

      // Đồng hồ lớp học chạy kim tất định
      const clkX = 540;
      const clkY = boardY - 82;
      mid.circle(clkX, clkY, 54).fill({ color: 0xffffff }).stroke({ width: 8, color: 0x1e293b });
      dynamic.moveTo(clkX, clkY).lineTo(clkX + Math.cos(tSec * 0.5 - 1.5) * 34, clkY + Math.sin(tSec * 0.5 - 1.5) * 34).stroke({ width: 4, color: 0x1e293b, cap: 'round' });
      dynamic.moveTo(clkX, clkY).lineTo(clkX + 20, clkY - 12).stroke({ width: 5, color: 0x0f172a, cap: 'round' });

      // Vệt nắng ấm chiếu chéo từ cửa sổ lớp học (ban ngày / hoàng hôn)
      if (!isNight) {
        dynamic.poly([0, boardY + 120, 220, boardY + 40, 440, groundTopY + 140, 0, groundTopY + 140]).fill({ color: isSunset ? 0xfdba74 : 0xfef9c3, alpha: 0.14 });
      }
      // Sàn gỗ lớp học phối cảnh
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x452c1a : 0xb4845c, isNight ? 0x29180d : 0x855c3c, 0x451a03, 0.28, 9);
      break;
    }

    case 'hospital-clinic': {
      // Phòng khám & Y tế 2.5D: tường sạch trắng-xanh, biểu tượng chữ thập, tủ thuốc kính & màn hình ECG động
      const wallTop = isNight ? '#0F172A' : '#F8FAFC';
      const wallBot = isNight ? '#1E293B' : '#E0F2FE';
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, groundTopY + PAD, wallTop, wallTop, wallBot, 16);
      mid.rect(-PAD, groundTopY - 220, W + PAD * 2, 220).fill({ color: isNight ? 0x1e3a5f : 0xbae6fd, alpha: 0.55 });

      // Huy hiệu chữ thập y tế + biển phòng khám gọn
      const topY = Math.max(240, groundTopY - 740);
      mid.roundRect(458, topY, 164, 164, 28).fill({ color: 0xffffff, alpha: isNight ? 0.9 : 1 }).stroke({ width: 6, color: 0x0284c7 });
      mid.rect(520, topY + 34, 40, 96).fill({ color: 0x0284c7 });
      mid.rect(492, topY + 62, 96, 40).fill({ color: 0x0284c7 });

      // Tủ thuốc kính y tế bên trái
      mid.roundRect(70, topY + 140, 240, 480, 12).fill({ color: isNight ? 0x1e293b : 0xffffff }).stroke({ width: 6, color: 0x64748b });
      for (let sy = 1; sy <= 3; sy += 1) {
        const y = topY + 140 + sy * 115;
        mid.moveTo(82, y).lineTo(298, y).stroke({ width: 4, color: 0x94a3b8 });
        mid.roundRect(102, y - 48, 36, 44, 6).fill({ color: 0x38bdf8 });
        mid.roundRect(156, y - 56, 42, 52, 6).fill({ color: 0x10b981 });
        mid.roundRect(216, y - 42, 46, 38, 6).fill({ color: 0xf43f5e, alpha: 0.85 });
      }

      // Màn hình theo dõi nhịp tim ECG bên phải với sóng nhịp tim chạy tất định
      const monX = 720;
      const monY = topY + 210;
      const monW = 280;
      const monH = 195;
      mid.roundRect(monX, monY, monW, monH, 14).fill({ color: 0x0f172a }).stroke({ width: 7, color: 0x475569 });
      dynamic.moveTo(monX + 18, monY + 102);
      for (let px = 0; px <= monW - 36; px += 8) {
        const phase = ((px / 55) - tSec * 1.8) % 1;
        const p = phase < 0 ? phase + 1 : phase;
        let dy = 0;
        if (p > 0.36 && p < 0.44) dy = -48 * Math.sin(((p - 0.36) / 0.08) * Math.PI);
        else if (p >= 0.44 && p < 0.5) dy = 34 * Math.sin(((p - 0.44) / 0.06) * Math.PI);
        dynamic.lineTo(monX + 18 + px, monY + 102 + dy);
      }
      dynamic.stroke({ width: 4, color: 0x22c55e, cap: 'round', join: 'round' });

      // Sàn vinyl y tế sáng bóng phối cảnh
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x1e293b : 0xdbeafe, isNight ? 0x0f172a : 0xbfdbfe, 0x64748b, 0.22, 8);
      break;
    }

    case 'science-lab': {
      // Phòng thí nghiệm công nghệ cao 2.5D: trụ kính mẫu vật phát sáng, vòng hologram xoay động & bình hóa chất sủi bọt
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, groundTopY + PAD, '#040814', '#0F172A', '#1E293B', 18);
      // Lưới kỹ thuật tinh tế trên vách phòng lab
      for (let gx = 0; gx <= W; gx += 108) {
        far.moveTo(gx, 0).lineTo(gx, groundTopY).stroke({ width: 1.2, color: 0x06b6d4, alpha: 0.14 });
      }
      // Hai trụ mẫu sinh học phát sáng hai bên
      const cylTop = Math.max(260, groundTopY - 720);
      for (const [cx, col] of [[155, 0x06b6d4], [925, 0xa855f7]] as const) {
        mid.roundRect(cx - 72, cylTop, 144, 520, 24).fill({ color: col, alpha: 0.16 }).stroke({ width: 5, color: col });
        mid.roundRect(cx - 86, cylTop - 22, 172, 34, 8).fill({ color: 0x334155 });
        mid.roundRect(cx - 86, cylTop + 508, 172, 34, 8).fill({ color: 0x334155 });
        // Bọt khí nổi lên trong trụ kính
        for (let bi = 0; bi < 6; bi += 1) {
          const prog = (tSec * 0.4 + bi * 0.17) % 1;
          const by = cylTop + 490 - prog * 460;
          const bx = cx + Math.sin(tSec * 2 + bi * 1.9) * 32;
          dynamic.circle(bx, by, 5 + (bi % 3) * 3).fill({ color: col, alpha: 0.65 * (1 - prog * 0.4) });
        }
      }
      // Vòng holographic trung tâm quay mượt
      const holoY = cylTop + 230;
      drawLampGlow(dynamic, W / 2, holoY, 210, 0x22d3ee, 0.25);
      dynamic.circle(W / 2, holoY, 136).stroke({ width: 4, color: 0x22d3ee, alpha: 0.55 });
      const ang = tSec * 1.2;
      dynamic.arc(W / 2, holoY, 102, ang, ang + Math.PI * 1.3).stroke({ width: 6, color: 0x38bdf8, alpha: 0.8 });
      dynamic.arc(W / 2, holoY, 72, -ang * 1.4, -ang * 1.4 + Math.PI * 1.1).stroke({ width: 5, color: 0xa855f7, alpha: 0.78 });

      // Sàn phòng lab phản quang cyan
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, 0x111827, 0x020617, 0x06b6d4, 0.26, 9);
      break;
    }

    case 'space-station': {
      // Trạm vũ trụ ngoài không gian 2.5D: cửa kính toàn cảnh nhìn ra Trái Đất xanh, dải sao lấp lánh & boong hợp kim
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, groundTopY + PAD, '#01030A', '#020617', '#0B132B', 18);
      for (let si = 0; si < 95; si += 1) {
        const sx = rng.range(0, W);
        const sy = rng.range(0, groundTopY - 40);
        const sr = rng.range(1.2, 3.4);
        const pulse = 0.45 + 0.55 * Math.sin(tSec * rng.range(1.4, 3.8) + si);
        dynamic.circle(sx, sy, sr).fill({ color: si % 5 === 0 ? 0x7dd3fc : 0xf8fafc, alpha: 0.35 + pulse * 0.65 });
      }

      // Trái Đất cong phía dưới cửa sổ quan sát với quầng khí quyển xanh sáng
      const earthY = groundTopY + 340;
      far.circle(W * 0.5, earthY, 640).fill({ color: 0x38bdf8, alpha: 0.22 });
      far.circle(W * 0.5, earthY, 608).fill({ color: 0x1d4ed8 });
      far.ellipse(390, groundTopY - 120, 175, 85).fill({ color: 0x22c55e, alpha: 0.65 });
      far.ellipse(735, groundTopY - 80, 155, 70).fill({ color: 0x16a34a, alpha: 0.62 });
      // Vệt mây trắng trôi chậm quanh Trái Đất
      const cloudShift = Math.sin(tSec * 0.25) * 35;
      dynamic.ellipse(520 + cloudShift, groundTopY - 170, 210, 28).fill({ color: 0xffffff, alpha: 0.35 });

      // Khung sườn khoang quan sát hợp kim hai bên & trên cùng
      mid.poly([-PAD, -PAD, 145, -PAD, 95, groundTopY, -PAD, groundTopY]).fill({ color: 0x1e293b }).stroke({ width: 6, color: 0x475569 });
      mid.poly([W + PAD, -PAD, W - 145, -PAD, W - 95, groundTopY, W + PAD, groundTopY]).fill({ color: 0x1e293b }).stroke({ width: 6, color: 0x475569 });
      mid.rect(-PAD, -PAD, W + PAD * 2, 165).fill({ color: 0x0f172a }).stroke({ width: 5, color: 0x334155 });
      // Đèn viền xanh lam trạng thái khoang tàu
      dynamic.moveTo(118, 175).lineTo(88, groundTopY - 20).stroke({ width: 5, color: 0x38bdf8, alpha: 0.7 + Math.sin(tSec * 3) * 0.2 });
      dynamic.moveTo(W - 118, 175).lineTo(W - 88, groundTopY - 20).stroke({ width: 5, color: 0x38bdf8, alpha: 0.7 + Math.sin(tSec * 3) * 0.2 });

      // Sàn boong trạm vũ trụ phối cảnh
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, 0x1e293b, 0x090d16, 0x38bdf8, 0.28, 9);
      break;
    }

    case 'ancient-library': {
      // Thư viện cổ điển 2.5D: kệ sách gỗ nhiều tầng, vòm cổ điển, đèn chụp xanh tỏa ánh vàng ấm & sàn gỗ bóng
      const wallTop = isNight ? '#1C110A' : '#3B2314';
      const wallBot = isNight ? '#2B190E' : '#5C3A21';
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, groundTopY + PAD, wallTop, wallTop, wallBot, 16);

      // Kệ sách gỗ cao tầng lấp đầy gáy sách đa sắc trầm
      const bookColors = [0x991b1b, 0x1e3a8a, 0x166534, 0x92400e, 0x581c87, 0x854d0e];
      const topShelfY = Math.max(220, groundTopY - 820);
      for (let row = 0; row < 5; row += 1) {
        const sy = topShelfY + row * 150;
        if (sy > groundTopY - 40) break;
        mid.rect(50, sy, W - 100, 18).fill({ color: 0x78350f }).stroke({ width: 3, color: 0x29150b });
        for (let bx = 74; bx < W - 100; bx += 34) {
          const bh = 84 + Math.floor(rng.range(0, 38));
          const col = bookColors[Math.floor(rng.range(0, bookColors.length))]!;
          mid.rect(bx, sy - bh, 27, bh).fill({ color: col }).stroke({ width: 2, color: 0x1c1008 });
          mid.rect(bx + 4, sy - bh + 16, 19, 5).fill({ color: 0xfacc15, alpha: 0.55 });
        }
      }
      // Hai cột gỗ vòm cổ điển tạo chiều sâu khung hình
      mid.rect(-PAD, -PAD, 108, groundTopY + PAD).fill({ color: 0x451a03 }).stroke({ width: 5, color: 0x1c1008 });
      mid.rect(W - 108 + PAD, -PAD, 108, groundTopY + PAD).fill({ color: 0x451a03 }).stroke({ width: 5, color: 0x1c1008 });

      // Đèn bàn chụp xanh lá cổ điển tỏa hào quang vàng ấm động
      const lampPulse = 0.92 + 0.08 * Math.sin(tSec * 3.8);
      for (const lx of [220, 860]) {
        const ly = groundTopY - 120;
        drawLampGlow(dynamic, lx, ly + 15, 190 * lampPulse, 0xfbbf24, isNight ? 0.65 : 0.42);
        mid.rect(lx - 8, ly + 12, 16, 108).fill({ color: 0xca8a04 });
        mid.poly([lx - 48, ly + 20, lx - 28, ly - 24, lx + 28, ly - 24, lx + 48, ly + 20]).fill({ color: 0x059669 }).stroke({ width: 4, color: 0x064e3b });
      }

      // Sàn gỗ thư viện phối cảnh + thảm đỏ cổ điển
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, isNight ? 0x3b2314 : 0x6b4423, isNight ? 0x1c1008 : 0x452711, 0x29150b, 0.34, 9);
      nearGround.poly([250, groundTopY + 12, W - 250, groundTopY + 12, W - 110, H + PAD, 110, H + PAD]).fill({ color: 0x7f1d1d, alpha: 0.72 }).stroke({ width: 6, color: 0xca8a04 });
      break;
    }

    case 'studio-board': {
      // Sân khấu bảng giải thích chuyên nghiệp có chiều sâu gradient + lưới kỹ thuật phối cảnh (chỉ khi chọn tường minh)
      const topHex = isNight ? '#060A14' : isSunset ? '#1E1B4B' : '#0F172A';
      const midHex = isNight ? '#0F172A' : isSunset ? '#312E81' : '#1E293B';
      const botHex = isNight ? '#0B1120' : isSunset ? '#1E1B4B' : '#111827';
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, H + PAD * 2, topHex, midHex, botHex, 24);
      // Hào quang trung tâm tỏa mềm nhiều lớp (không tạo vòng đĩa cắt cạnh)
      for (let step = 7; step >= 1; step -= 1) {
        const frac = step / 7;
        far.circle(W * 0.5, clampedHorizon * 0.78, 100 + frac * 400).fill({
          color: 0x38bdf8,
          alpha: Math.pow(1 - frac * 0.88, 1.7) * 0.045,
        });
      }
      // Lưới kỹ thuật mảnh trên nền
      for (let gx = 0; gx <= W; gx += 90) {
        mid.moveTo(gx, 0).lineTo(gx, groundTopY).stroke({ width: 1, color: 0x38bdf8, alpha: 0.09 });
      }
      for (let gy = 0; gy <= groundTopY; gy += 90) {
        mid.moveTo(0, gy).lineTo(W, gy).stroke({ width: 1, color: 0x38bdf8, alpha: 0.09 });
      }
      drawPerspectiveGround(nearGround, groundTopY, clampedHorizon, 0x111827, 0x060a14, 0x38bdf8, 0.18, 8);
      break;
    }

    default: {
      // Fallback phòng nội thất ấm áp trung tính (không lưới kỹ thuật hay bối cảnh phòng thí nghiệm)
      const topHex = isNight ? '#1E293B' : isSunset ? '#9A5B3C' : '#F3EDE2';
      const midHex = isNight ? '#283548' : isSunset ? '#C68B64' : '#EAE1D2';
      const botHex = isNight ? '#1B2536' : isSunset ? '#A56A46' : '#DFD4C2';
      drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, H + PAD * 2, topHex, midHex, botHex, 18);
      // Len tường ấm nhẹ phân tách tường và sàn
      mid
        .rect(-PAD, groundTopY - 26, W + PAD * 2, 26)
        .fill({ color: isNight ? 0x3b2a1e : 0x8b6240, alpha: 0.85 });
      drawPerspectiveGround(
        nearGround,
        groundTopY,
        clampedHorizon,
        isNight ? 0x3d2b1f : 0xc0956a,
        isNight ? 0x241810 : 0x8d633c,
        0x5a3b22,
        0.22,
        8,
      );
      break;
    }
  }

  // Lớp tiền cảnh mờ nhẹ ở mép dưới/góc (parallax 1.26) — luôn nằm ngoài vùng an toàn nhân vật
  if (sceneRef.category === 'outdoor') {
    const cornerAlpha = isNight ? 0.35 : 0.24;
    fgOverlay.circle(-40, 140, 120).fill({ color: isNight ? 0x064e3b : 0x15803d, alpha: cornerAlpha });
    fgOverlay.circle(W + 50, 170, 110).fill({ color: isNight ? 0x064e3b : 0x166534, alpha: cornerAlpha });
  }

  return { groundTopY };
}

/** Dựng bối cảnh tùy biến (`customBackground`) theo 7 phong cách trong cấu trúc 5+ lớp chuẩn */
function populateCustomBackground(
  customBg: CustomBackground,
  lighting: LightingProfile,
  timeOfDay: TimeOfDay,
  horizonY: number,
  groundTopY: number,
  tSec: number,
  seedKey: string,
  layers: {
    sky: Graphics;
    far: Graphics;
    mid: Graphics;
    midContainer: Container;
    nearGround: Graphics;
    dynamic: Graphics;
    fgOverlay: Graphics;
  },
): { groundTopY: number } {
  const { sky, far, mid, midContainer, nearGround, dynamic } = layers;
  const rng = createPrng(hashStringToSeed(`${seedKey}:custom:${customBg.style}`));
  const wallCol = hexToNum(customBg.wall);
  const floorCol = hexToNum(customBg.floor);
  const accentCol = hexToNum(customBg.accent);

  drawVerticalGradient(sky, -PAD, -PAD, W + PAD * 2, H + PAD * 2, customBg.skyTop, customBg.skyBottom, customBg.floor, 24);

  if (customBg.style === 'space') {
    for (let step = 8; step >= 1; step -= 1) {
      const frac = step / 8;
      const a1 = Math.pow(1 - frac * 0.9, 1.8) * 0.055;
      const a2 = Math.pow(1 - frac * 0.9, 1.8) * 0.065;
      far.ellipse(260, 460, 90 + frac * 340, 60 + frac * 200).fill({ color: accentCol, alpha: a1 });
      far.ellipse(820, 780, 90 + frac * 300, 60 + frac * 190).fill({ color: wallCol, alpha: a2 });
    }
    for (let i = 0; i < 90; i += 1) {
      const sx = rng.range(0, W);
      const sy = rng.range(0, H);
      const r = rng.range(1.2, 3.6);
      const pulse = 0.5 + 0.5 * Math.sin(tSec * rng.range(1.2, 3.6) + i);
      dynamic.circle(sx, sy, r).fill({ color: i % 4 === 0 ? accentCol : 0xf8fafc, alpha: 0.35 + pulse * 0.6 });
    }
  } else if (customBg.style === 'nature' || customBg.style === 'outdoor') {
    const natureTheme = detectNatureTheme(customBg.id ?? '', customBg);
    const isNight = timeOfDay === 'night';
    const isSunset = timeOfDay === 'sunset';

    if (natureTheme.kind === 'ocean') {
      // Bầu trời biển trong trẻo + mặt trời/trăng tỏa quầng ấm
      drawSkyBackdrop(sky, lighting, timeOfDay, horizonY + 35, seedKey);

      // Đảo xa mờ sương ven đường chân trời
      const islandCol = isNight ? 0x0f2544 : isSunset ? 0x7c3a4c : 0x3b8299;
      far.ellipse(160, horizonY + 12, 240, 72).fill({ color: islandCol, alpha: 0.78 });
      far.ellipse(940, horizonY + 16, 260, 86).fill({ color: islandCol, alpha: 0.72 });

      // Mặt biển chuyển sắc nhiều tầng từ xanh thẫm ngoài khơi đến xanh ngọc gần bờ
      const seaTop = isNight ? '#071B34' : isSunset ? '#1D3557' : '#0369A1';
      const seaMid = isNight ? '#0C3559' : isSunset ? '#1D6A8A' : '#0284C7';
      const seaNear = isNight ? '#154B70' : isSunset ? '#2B93A8' : '#22D3EE';
      const seaH = Math.max(180, groundTopY - horizonY + 40);
      drawVerticalGradient(mid, -PAD, horizonY, W + PAD * 2, seaH, seaTop, seaMid, seaNear, 18);

      // Vệt nắng lấp lánh trên mặt nước
      const sunCol = isNight ? 0xe0f2fe : isSunset ? 0xfde047 : 0xfef9c3;
      for (let si = 0; si < 9; si += 1) {
        const frac = si / 8;
        const sy = horizonY + 20 + frac * (seaH - 70);
        const sw = 46 + frac * 115 + Math.sin(tSec * 2.4 + si) * 14;
        dynamic.roundRect(760 - sw * 0.5, sy, sw, 6 + frac * 5, 4).fill({ color: sunCol, alpha: 0.42 - frac * 0.18 });
      }

      // Các đợt sóng uốn lượn & bọt sóng trắng vỗ lên bờ cát vàng
      for (let wi = 0; wi < 6; wi += 1) {
        const wy = horizonY + 38 + wi * ((seaH - 65) / 6);
        const shift = Math.sin(tSec * 2.1 + wi * 1.1) * 28;
        dynamic.moveTo(-PAD, wy);
        for (let wx = -PAD; wx <= W + PAD; wx += 140) {
          dynamic.quadraticCurveTo(wx + 70, wy - 10 + Math.sin(tSec * 2.4 + wx * 0.01 + wi) * 6, wx + 140, wy + shift * 0.08);
        }
        dynamic.stroke({ width: 3.2 + wi * 0.4, color: isNight ? 0xbae6fd : 0xf0f9ff, alpha: 0.34 + wi * 0.06 });
      }

      // Thuyền buồm bồng bềnh ngoài khơi
      const boatX = 270 + Math.sin(tSec * 0.45) * 34;
      const boatY = horizonY + seaH * 0.34 + Math.sin(tSec * 2.1) * 7;
      dynamic.poly([boatX - 46, boatY, boatX + 46, boatY, boatX + 32, boatY + 20, boatX - 32, boatY + 20]).fill({ color: isNight ? 0x451a03 : 0x92400e });
      dynamic.poly([boatX, boatY - 76, boatX + 44, boatY - 8, boatX, boatY - 8]).fill({ color: isNight ? 0xcbd5e1 : 0xfffbeb });
      dynamic.poly([boatX - 6, boatY - 62, boatX - 36, boatY - 10, boatX - 6, boatY - 10]).fill({ color: 0xfef3c7, alpha: 0.9 });

      // Đàn hải âu bay lượn trên trời biển
      for (let bi = 0; bi < 4; bi += 1) {
        const bx = ((140 + bi * 110 + tSec * 46) % (W + 260)) - 130;
        const by = horizonY - 170 + Math.sin(tSec * 2.2 + bi) * 18 + bi * 22;
        const wing = Math.sin(tSec * 7.5 + bi * 1.3) * 9;
        dynamic.moveTo(bx - 16, by + wing).quadraticCurveTo(bx - 6, by - 6, bx, by).quadraticCurveTo(bx + 6, by - 6, bx + 16, by + wing).stroke({
          width: 3.4,
          color: isNight ? 0xcbd5e1 : 0xffffff,
          alpha: 0.85,
        });
      }

      // Bờ cát vàng mịn + mép bọt sóng trắng động
      const sandTop = isNight ? '#4A433A' : isSunset ? '#D99B58' : '#F3D69C';
      const sandBot = isNight ? '#2B2722' : isSunset ? '#9A5B2C' : '#CFA86E';
      drawVerticalGradient(nearGround, -PAD, groundTopY, W + PAD * 2, H + PAD - groundTopY, sandTop, sandTop, sandBot, 12);
      const foamOffset = Math.sin(tSec * 2.2) * 14;
      dynamic.moveTo(-PAD, groundTopY + foamOffset);
      for (let fx = -PAD; fx <= W + PAD; fx += 150) {
        dynamic.quadraticCurveTo(fx + 75, groundTopY - 14 + foamOffset, fx + 150, groundTopY + 4 + foamOffset);
      }
      dynamic.stroke({ width: 12, color: isNight ? 0xbae6fd : 0xffffff, alpha: 0.78, cap: 'round' });

      // Hai hàng dừa biển đung đưa hai bên mép khung hình + luồng gió biển
      drawPalmTree2D(dynamic, 95, groundTopY + 46, 510, 1, timeOfDay, tSec);
      drawPalmTree2D(dynamic, 985, groundTopY + 52, 540, -1, timeOfDay, tSec + 1.2);
      drawWindRibbons2D(dynamic, tSec, horizonY - 180, groundTopY - 30, timeOfDay, 5);
    } else if (customBg.style === 'nature') {
      drawSkyBackdrop(sky, lighting, timeOfDay, horizonY + 40, seedKey);
      drawFarMountains(far, horizonY + 20, lighting, timeOfDay, seedKey);

      // Đồng cỏ xanh mượt chuyển sắc không kẻ lưới ô vuông cứng nhắc
      const grassTop = isNight ? '#143321' : isSunset ? '#658024' : '#4D9E3A';
      const grassBot = isNight ? '#0B1F14' : isSunset ? '#364A15' : '#2D6A27';
      drawVerticalGradient(nearGround, -PAD, groundTopY, W + PAD * 2, H + PAD - groundTopY, grassTop, grassTop, grassBot, 14);

      // Đường mòn uốn lượn tự nhiên giữa đồng cỏ
      nearGround.poly([W * 0.44, groundTopY, W * 0.56, groundTopY, W * 0.72, H + PAD, W * 0.28, H + PAD]).fill({
        color: isNight ? 0x3f372e : 0xc6a377,
        alpha: 0.58,
      });

      // Cây xanh đung đưa sống động + luồng gió + ngọn cỏ lay
      const swayL = Math.sin(tSec * 1.9) * 10;
      const swayR = Math.sin(tSec * 1.7 + 1.2) * 11;
      drawLayeredTree(dynamic, 130, groundTopY + 12, 410, timeOfDay, accentCol, swayL);
      drawLayeredTree(dynamic, 950, groundTopY + 16, 430, timeOfDay, accentCol, swayR);
      drawWindRibbons2D(dynamic, tSec, horizonY - 140, groundTopY - 20, timeOfDay, 4);
    } else {
      drawFarCitySkyline(far, horizonY + 25, lighting, timeOfDay, seedKey, 8);
      mid.rect(-PAD, groundTopY - 420, W + PAD * 2, 420).fill({ color: wallCol, alpha: 0.45 });
      drawPerspectiveGround(nearGround, groundTopY, horizonY, floorCol, mixNumColor(floorCol, 0x0f172a, 0.25), accentCol, 0.24, 9);
    }
  } else if (customBg.style === 'tech' || customBg.style === 'studio') {
    for (let step = 7; step >= 1; step -= 1) {
      const frac = step / 7;
      far.circle(W * 0.5, horizonY * 0.85, 100 + frac * 380).fill({
        color: accentCol,
        alpha: Math.pow(1 - frac * 0.88, 1.7) * 0.055,
      });
    }
    for (let gx = 0; gx <= W; gx += 90) {
      mid.moveTo(gx, 0).lineTo(gx, groundTopY).stroke({ width: 1.5, color: accentCol, alpha: 0.14 });
    }
    for (let gy = 0; gy <= groundTopY; gy += 90) {
      mid.moveTo(0, gy).lineTo(W, gy).stroke({ width: 1.5, color: accentCol, alpha: 0.14 });
    }
    drawPerspectiveGround(nearGround, groundTopY, horizonY, floorCol, mixNumColor(floorCol, 0x020617, 0.35), accentCol, 0.24, 9);
  } else if (customBg.style === 'minimal') {
    for (let step = 7; step >= 1; step -= 1) {
      const frac = step / 7;
      far.circle(W * 0.5, horizonY * 0.72, 100 + frac * 360).fill({
        color: accentCol,
        alpha: Math.pow(1 - frac * 0.88, 1.7) * 0.06,
      });
    }
    drawPerspectiveGround(nearGround, groundTopY, horizonY, floorCol, mixNumColor(floorCol, 0x0f172a, 0.2), accentCol, 0.14, 6);
  } else {
    // 'room'
    mid.rect(-PAD, -PAD, W + PAD * 2, groundTopY + PAD).fill({ color: wallCol });
    mid.rect(240, Math.max(180, groundTopY - 620), 600, 360).fill({ color: hexToNum(customBg.skyTop), alpha: 0.85 }).stroke({ width: 10, color: accentCol });
    drawPerspectiveGround(nearGround, groundTopY, horizonY, floorCol, mixNumColor(floorCol, 0x0f172a, 0.22), accentCol, 0.22, 8);
  }

  if (customBg.subtitle?.trim()) {
    const badgeW = Math.min(820, customBg.subtitle.trim().length * 22 + 80);
    mid.roundRect((W - badgeW) / 2, 260, badgeW, 64, 14).fill({ color: 0x0f172a, alpha: 0.72 }).stroke({ width: 3, color: accentCol });
    const title = new Text({
      text: customBg.subtitle.trim(),
      style: new TextStyle({ fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 28, fontWeight: '800', fill: 0xf8fafc }),
    });
    title.anchor.set(0.5);
    title.position.set(W / 2, 292);
    midContainer.addChild(title);
  }

  return { groundTopY };
}

/**
 * Bake một Container tĩnh thành Sprite dùng RenderTexture được quản lý LRU trong StyleResourceCache.
 * Trả về Container gốc nếu không có WebGL renderer (headless test) hoặc nếu bake gặp lỗi.
 */
function maybeBakeStaticLayer(
  layer: Container,
  cacheKey: string,
  renderer: Renderer | undefined,
  styleCache: StyleResourceCache | undefined,
  viewportWidth: number | undefined,
): Container {
  if (!renderer || !styleCache || typeof renderer.render !== 'function') {
    return layer;
  }
  try {
    const resolution = Math.max(0.45, Math.min(1, (viewportWidth ?? W) / W));
    const tex = styleCache.getOrCreateTexture(cacheKey, () => {
      const rt = RenderTexture.create({
        width: W + PAD * 2,
        height: H + PAD * 2,
        resolution,
      });
      const wrapper = new Container();
      layer.position.set(PAD, PAD);
      wrapper.addChild(layer);
      renderer.render({ container: wrapper, target: rt, clear: true });
      wrapper.removeChildren();
      layer.position.set(0, 0);
      wrapper.destroy();
      return rt;
    });
    // Đã có texture trong cache -> dọn layer tạm (nếu chưa dùng) và trả Sprite nhẹ
    layer.destroy({ children: true });
    const out = new Container();
    const sprite = new Sprite(tex);
    sprite.position.set(-PAD, -PAD);
    out.addChild(sprite);
    return out;
  } catch {
    return layer;
  }
}

/**
 * Bộ dựng bối cảnh đa lớp nâng cao (R4 + R6):
 * - 6 lớp tách biệt hỗ trợ parallax thật: sky (0.08), far (0.24), mid (0.54), nearGround (1.0), dynamic (0.54), fgOverlay (1.26)
 * - Thích nghi đầy đủ theo `timeOfDay` (day/sunset/night) & `horizonY` (eye-level/low-angle/high-angle/top-down)
 * - Bake các lớp tĩnh sang RenderTexture có quản lý LRU (tối đa 16 texture trong StyleResourceCache) để đạt ≥24fps trên GTX 1650 4GB
 */
export function buildEnhancedBackgroundLayers(options: EnhancedBackgroundOptions): EnhancedBackgroundLayers {
  const sceneRef = getSceneReference(options.backgroundId, options.customBackground);
  const timeOfDay: TimeOfDay = options.timeOfDay ?? options.customBackground?.timeOfDay ?? sceneRef.defaultTimeOfDay;
  const cameraAngle: CameraAngle = options.cameraAngle ?? 'eye-level';
  const { profile: lighting } = getSceneLightingProfile(sceneRef, timeOfDay);
  const horizonBucket = Math.round(options.horizonY / 4) * 4;
  const resBucket = Math.round(Math.max(0.45, Math.min(1, (options.viewportWidth ?? W) / W)) * 20);
  const customSig = options.customBackground
    ? `${options.customBackground.style}:${options.customBackground.skyTop}:${options.customBackground.wall}:${options.customBackground.floor}:${options.customBackground.accent}:${options.customBackground.subtitle ?? ''}`
    : 'builtin';

  const baseKey = `ebg:${options.backgroundId}:${customSig}:${timeOfDay}:${cameraAngle}:h${horizonBucket}:s${options.seed}:r${resBucket}`;

  // Nếu cả 4 lớp tĩnh đều đã có sẵn trong RenderTexture cache -> bỏ qua bước dựng Graphics nặng!
  const canUseFastCache =
    Boolean(options.renderer) &&
    Boolean(options.styleCache) &&
    options.styleCache!.has(`${baseKey}:sky`) &&
    options.styleCache!.has(`${baseKey}:far`) &&
    options.styleCache!.has(`${baseKey}:mid`) &&
    options.styleCache!.has(`${baseKey}:ground`);

  const skyContainer = new Container();
  const farContainer = new Container();
  const midContainer = new Container();
  const nearGroundContainer = new Container();
  const dynamicContainer = new Container();
  const fgOverlayContainer = new Container();

  const skyG = new Graphics();
  const farG = new Graphics();
  const midG = new Graphics();
  const nearGroundG = new Graphics();
  const dynamicG = new Graphics();
  const fgOverlayG = new Graphics();

  skyContainer.addChild(skyG);
  farContainer.addChild(farG);
  midContainer.addChild(midG);
  nearGroundContainer.addChild(nearGroundG);
  dynamicContainer.addChild(dynamicG);
  fgOverlayContainer.addChild(fgOverlayG);

  const scratchSky = canUseFastCache ? new Graphics() : skyG;
  const scratchFar = canUseFastCache ? new Graphics() : farG;
  const scratchMid = canUseFastCache ? new Graphics() : midG;
  const scratchMidC = canUseFastCache ? new Container() : midContainer;
  const scratchGround = canUseFastCache ? new Graphics() : nearGroundG;

  const { groundTopY } = populateSceneLayers(
    options.backgroundId,
    options.customBackground,
    sceneRef,
    lighting,
    timeOfDay,
    cameraAngle,
    options.horizonY,
    options.timeMs,
    options.seed,
    {
      sky: scratchSky,
      far: scratchFar,
      mid: scratchMid,
      midContainer: scratchMidC,
      nearGround: scratchGround,
      dynamic: dynamicG,
      fgOverlay: fgOverlayG,
    },
  );

  if (canUseFastCache) {
    scratchSky.destroy();
    scratchFar.destroy();
    scratchMid.destroy();
    scratchMidC.destroy({ children: true });
    scratchGround.destroy();
  }

  const skyLayer = maybeBakeStaticLayer(skyContainer, `${baseKey}:sky`, options.renderer, options.styleCache, options.viewportWidth);
  const farLayer = maybeBakeStaticLayer(farContainer, `${baseKey}:far`, options.renderer, options.styleCache, options.viewportWidth);
  const midLayer = maybeBakeStaticLayer(midContainer, `${baseKey}:mid`, options.renderer, options.styleCache, options.viewportWidth);
  const nearGroundLayer = maybeBakeStaticLayer(nearGroundContainer, `${baseKey}:ground`, options.renderer, options.styleCache, options.viewportWidth);

  return {
    skyLayer,
    farLayer,
    midLayer,
    nearGroundLayer,
    dynamicLayer: dynamicContainer,
    fgOverlayLayer: fgOverlayContainer,
    horizonY: options.horizonY,
    groundTopY,
    lighting,
    timeOfDay,
    sceneRef,
  };
}
