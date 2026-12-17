import { Container, Graphics, Sprite, Text, TextStyle, type Texture } from 'pixi.js';
import { createStickerOutlineFilter } from '../character/stickerFilter';
import { PROP_IDS } from '../shared/assets';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { CustomObject, CustomObjectPart } from '../shared/schemas';

const OUTLINE = 0x1e293b;
const CUSTOM_PROP_COLORS = [0x38bdf8, 0x22c55e, 0xf59e0b, 0xa855f7, 0xf43f5e, 0x14b8a6] as const;

export interface PropViewOptions {
  label?: string;
  color?: string;
  customObject?: CustomObject;
  timeSec?: number;
  isMovingFast?: boolean;
  speed?: number;
  glow?: boolean;
  glowColor?: string;
  /** Semantic prop state (off/idle/closed vs on/active/powered/open/held/etc.) */
  state?: string;
  stickerOutline?: boolean;
  /** Map texture ảnh tải lên theo đường dẫn imagePath (dùng cho vật thể PNG/WEBP tùy biến) */
  assetTexturesByPath?: ReadonlyMap<string, Texture>;
}

function parseHexColor(color?: string, fallback = 0x38bdf8): number {
  if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return fallback;
  return parseInt(color.slice(1), 16);
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Vẽ bánh xe có nan hoa tự xoay theo góc angleRad */
function drawSpinningWheel(g: Graphics, cx: number, cy: number, radius: number, angleRad: number): void {
  g.circle(cx, cy, radius).fill({ color: 0x1e293b }).stroke({ width: 4.5, color: OUTLINE });
  g.circle(cx, cy, radius * 0.52).fill({ color: 0xe2e8f0 }).stroke({ width: 3, color: OUTLINE });
  for (let i = 0; i < 4; i += 1) {
    const a = angleRad + (i * Math.PI) / 2;
    g.moveTo(cx - Math.cos(a) * radius * 0.48, cy - Math.sin(a) * radius * 0.48)
      .lineTo(cx + Math.cos(a) * radius * 0.48, cy + Math.sin(a) * radius * 0.48)
      .stroke({ width: 3, color: 0x475569, cap: 'round' });
  }
  g.circle(cx, cy, radius * 0.18).fill({ color: 0x38bdf8 });
}

/** Vẽ hành tinh có lục địa/dải mây trượt ngang mô phỏng tự quay quanh trục (tất định 100%) */
function drawAnimatedPlanet(
  container: Container,
  params: {
    radius: number;
    oceanColor: number;
    landColor: number;
    accentColor: number;
    hasRings?: boolean;
    hasClouds?: boolean;
    timeSec: number;
    speed: number;
    seedStr: string;
  },
): void {
  const { radius, oceanColor, landColor, accentColor, hasRings, hasClouds, timeSec, speed, seedStr } = params;
  const rng = createPrng(hashStringToSeed(seedStr));
  const spinPhase = (timeSec * 0.42 * speed) % 1;

  // Vòng sau của vành đai hành tinh (nếu có)
  if (hasRings) {
    const backRing = new Graphics();
    backRing
      .ellipse(0, 0, radius * 1.9, radius * 0.42)
      .stroke({ width: 14, color: accentColor, alpha: 0.72 });
    backRing.rotation = -0.24;
    container.addChild(backRing);
  }

  // Hào quang khí quyển
  const halo = new Graphics();
  halo.circle(0, 0, radius * 1.18).fill({ color: oceanColor, alpha: 0.18 });
  halo.circle(0, 0, radius).fill({ color: oceanColor });
  container.addChild(halo);

  // Lớp lục địa & mây được cắt toán học gọn trong bán kính hành tinh (không dùng stencil mask WebGL để tránh lỗi mất ngữ cảnh)
  const clipR = Math.max(8, radius - 2.5);
  const surface = new Graphics();
  const wrapWidth = radius * 3.2;

  const drawClippedEllipse = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: number,
    alpha: number,
    segments = 18,
  ) => {
    const pts: number[] = [];
    let anyInside = false;
    for (let s = 0; s < segments; s += 1) {
      const a = (s / segments) * Math.PI * 2;
      let px = cx + Math.cos(a) * rx;
      let py = cy + Math.sin(a) * ry;
      const dist = Math.hypot(px, py);
      if (dist < clipR - 0.5) {
        anyInside = true;
      } else if (dist > clipR) {
        const k = clipR / dist;
        px *= k;
        py *= k;
      }
      pts.push(px, py);
    }
    if (anyInside && pts.length >= 6) {
      surface.poly(pts, true).fill({ color, alpha });
    }
  };

  const landBlobs = [
    { ox: -0.9, oy: -0.35, rx: 0.42, ry: 0.28 },
    { ox: -0.1, oy: 0.15, rx: 0.36, ry: 0.34 },
    { ox: 0.72, oy: -0.22, rx: 0.45, ry: 0.26 },
    { ox: 1.45, oy: 0.25, rx: 0.32, ry: 0.22 },
  ];
  for (const blob of landBlobs) {
    const rawX = ((blob.ox * radius + spinPhase * wrapWidth + wrapWidth) % wrapWidth) - wrapWidth / 2;
    const jitterY = rng.range(-0.08, 0.08) * radius;
    const nx = rawX / radius;
    if (Math.abs(nx) >= 0.98) continue;
    const foreshorten = Math.sqrt(Math.max(0.18, 1 - nx * nx * 0.72));
    drawClippedEllipse(
      rawX,
      blob.oy * radius + jitterY,
      blob.rx * radius * foreshorten,
      blob.ry * radius,
      landColor,
      0.92,
    );
  }

  if (hasClouds) {
    const cloudPhase = (timeSec * 0.62 * speed) % 1;
    for (let i = 0; i < 3; i += 1) {
      const cx = (((i * 1.1 - 0.8) * radius + cloudPhase * wrapWidth + wrapWidth) % wrapWidth) - wrapWidth / 2;
      const cy = (-0.52 + i * 0.46) * radius;
      const nx = cx / radius;
      if (Math.abs(nx) >= 0.96) continue;
      const foreshorten = Math.sqrt(Math.max(0.22, 1 - nx * nx * 0.65));
      drawClippedEllipse(cx, cy, 24 * foreshorten, 7, 0xffffff, 0.56, 14);
    }
  }

  // Điểm sáng phía trái + bóng đêm bán cầu phía phải cắt gọn hoàn toàn trong bán kính clipR
  drawClippedEllipse(-radius * 0.32, -radius * 0.3, radius * 0.28, radius * 0.28, 0xffffff, 0.18, 16);
  const shadowPts: number[] = [];
  const shadowSteps = 20;
  for (let i = 0; i <= shadowSteps; i += 1) {
    const a = -Math.PI * 0.46 + (i / shadowSteps) * Math.PI * 0.92;
    shadowPts.push(Math.cos(a) * clipR, Math.sin(a) * clipR);
  }
  for (let i = shadowSteps; i >= 0; i -= 1) {
    const a = -Math.PI * 0.46 + (i / shadowSteps) * Math.PI * 0.92;
    const innerX = Math.cos(a) * clipR * 0.28 + clipR * 0.18;
    const innerY = Math.sin(a) * clipR * 0.96;
    const d = Math.hypot(innerX, innerY);
    if (d > clipR) {
      shadowPts.push((innerX / d) * clipR, (innerY / d) * clipR);
    } else {
      shadowPts.push(innerX, innerY);
    }
  }
  surface.poly(shadowPts, true).fill({ color: 0x0f172a, alpha: 0.24 });

  container.addChild(surface);

  // Viền sắc nét ngoài hành tinh
  const rim = new Graphics();
  rim.circle(0, 0, radius).stroke({ width: 5, color: OUTLINE });
  container.addChild(rim);

  // Phần trước của vành đai hành tinh (che phía trước bán cầu dưới)
  if (hasRings) {
    const frontRing = new Graphics();
    frontRing
      .arc(0, 0, radius * 1.9, 0.08, Math.PI - 0.08)
      .stroke({ width: 11, color: accentColor, alpha: 0.92 });
    frontRing.scale.set(1, 0.24);
    frontRing.rotation = -0.24;
    container.addChild(frontRing);
  }
}

/** Vẽ động vật 4 chân hoạt hình có 4 chân chạy nhịp nhàng & đuôi vẫy theo thời gian */
function drawQuadrupedAnimal(
  container: Container,
  params: {
    bodyColor: number;
    bellyColor: number;
    accentColor: number;
    earStyle: 'pointy' | 'floppy' | 'long';
    tailStyle: 'curled' | 'wag' | 'puff';
    timeSec: number;
    strideRate: number;
    strideAmp: number;
  },
): void {
  const { bodyColor, bellyColor, accentColor, earStyle, tailStyle, timeSec, strideRate, strideAmp } = params;
  const legAngleA = Math.sin(timeSec * strideRate) * strideAmp;
  const legAngleB = Math.sin(timeSec * strideRate + Math.PI) * strideAmp;
  const tailWag = Math.sin(timeSec * (strideRate * 0.8 + 4.5)) * 0.38;

  // Đuôi gắn sau thân
  const tail = new Graphics();
  if (tailStyle === 'curled') {
    tail.moveTo(0, 0).quadraticCurveTo(-28, -14, -22, -44).stroke({ width: 10, color: bodyColor, cap: 'round' });
    tail.moveTo(0, 0).quadraticCurveTo(-28, -14, -22, -44).stroke({ width: 3.5, color: OUTLINE, cap: 'round' });
  } else if (tailStyle === 'puff') {
    tail.circle(-8, -4, 15).fill({ color: bellyColor }).stroke({ width: 4, color: OUTLINE });
  } else {
    tail.moveTo(0, 0).lineTo(-24, -28).stroke({ width: 11, color: bodyColor, cap: 'round' });
  }
  tail.position.set(-46, 2);
  tail.rotation = tailWag;
  container.addChild(tail);

  // 2 chân phía sau (lớp chìm)
  const drawLeg = (x: number, y: number, angle: number, tint: number) => {
    const leg = new Graphics();
    leg.roundRect(-8, 0, 16, 36, 7).fill({ color: tint }).stroke({ width: 4, color: OUTLINE });
    leg.position.set(x, y);
    leg.rotation = angle;
    container.addChild(leg);
  };

  drawLeg(-28, 22, legAngleB, accentColor);
  drawLeg(22, 22, legAngleA, accentColor);

  // Thân chính + bụng sáng
  const body = new Graphics();
  body.ellipse(0, 8, 52, 32).fill({ color: bodyColor }).stroke({ width: 5, color: OUTLINE });
  body.ellipse(4, 18, 32, 16).fill({ color: bellyColor, alpha: 0.9 });
  container.addChild(body);

  // 2 chân phía trước (lớp nổi)
  drawLeg(-18, 24, legAngleA, bodyColor);
  drawLeg(30, 24, legAngleB, bodyColor);

  // Đầu + tai + mắt + mũi
  const head = new Graphics();
  if (earStyle === 'pointy') {
    head.poly([26, -34, 34, -64, 52, -38]).fill({ color: bodyColor }).stroke({ width: 4.5, color: OUTLINE });
    head.poly([52, -38, 66, -64, 72, -32]).fill({ color: bodyColor }).stroke({ width: 4.5, color: OUTLINE });
  } else if (earStyle === 'long') {
    head.ellipse(38, -62, 10, 28).fill({ color: bodyColor }).stroke({ width: 4.5, color: OUTLINE });
    head.ellipse(58, -60, 10, 28).fill({ color: bodyColor }).stroke({ width: 4.5, color: OUTLINE });
    head.ellipse(38, -60, 5, 18).fill({ color: 0xf9a8d4 });
    head.ellipse(58, -58, 5, 18).fill({ color: 0xf9a8d4 });
  }

  head.circle(50, -18, 29).fill({ color: bodyColor }).stroke({ width: 5, color: OUTLINE });

  if (earStyle === 'floppy') {
    head.ellipse(26, -12, 11, 22).fill({ color: accentColor }).stroke({ width: 4.5, color: OUTLINE });
  }

  // Mắt, mũi và ria
  head.circle(60, -24, 5.5).fill({ color: OUTLINE });
  head.circle(61.5, -25.5, 2).fill({ color: 0xffffff });
  head.circle(74, -15, 5).fill({ color: earStyle === 'long' ? 0xf472b6 : 0x0f172a });
  head.moveTo(64, -9).quadraticCurveTo(70, -4, 76, -9).stroke({ width: 3, color: OUTLINE, cap: 'round' });
  container.addChild(head);
}

/** Vẽ từng bộ phận vector trong CustomObject kèm chuyển động riêng từng bộ phận (partMotion) */
function buildCustomPartNode(part: CustomObjectPart, timeSec: number, isMovingFast: boolean): Container {
  const node = new Container();
  const g = new Graphics();
  const fill = parseHexColor(part.fill, 0x38bdf8);
  const alpha = part.alpha ?? 1;
  const hasStroke = Boolean(part.stroke) || (part.strokeWidth ?? 0) > 0;
  const strokeColor = parseHexColor(part.stroke, OUTLINE);
  const strokeWidth = part.strokeWidth ?? (part.stroke ? 4 : 0);

  switch (part.shape) {
    case 'circle': {
      const r = part.radius ?? 32;
      g.circle(0, 0, r).fill({ color: fill, alpha });
      if (hasStroke && strokeWidth > 0) g.stroke({ width: strokeWidth, color: strokeColor });
      break;
    }
    case 'ellipse': {
      const rx = part.radiusX ?? (part.width ? part.width / 2 : 42);
      const ry = part.radiusY ?? (part.height ? part.height / 2 : 26);
      g.ellipse(0, 0, rx, ry).fill({ color: fill, alpha });
      if (hasStroke && strokeWidth > 0) g.stroke({ width: strokeWidth, color: strokeColor });
      break;
    }
    case 'rect': {
      const w = part.width ?? 64;
      const h = part.height ?? 44;
      g.rect(-w / 2, -h / 2, w, h).fill({ color: fill, alpha });
      if (hasStroke && strokeWidth > 0) g.stroke({ width: strokeWidth, color: strokeColor });
      break;
    }
    case 'roundRect': {
      const w = part.width ?? 72;
      const h = part.height ?? 48;
      const cr = part.cornerRadius ?? 12;
      g.roundRect(-w / 2, -h / 2, w, h, cr).fill({ color: fill, alpha });
      if (hasStroke && strokeWidth > 0) g.stroke({ width: strokeWidth, color: strokeColor });
      break;
    }
    case 'polygon': {
      const pts = part.points && part.points.length >= 6 ? part.points : [0, -36, 36, 28, -36, 28];
      g.poly(pts).fill({ color: fill, alpha });
      if (hasStroke && strokeWidth > 0) g.stroke({ width: strokeWidth, color: strokeColor });
      break;
    }
    case 'line': {
      const pts = part.points && part.points.length >= 4 ? part.points : [-40, 0, 40, 0];
      g.moveTo(pts[0]!, pts[1]!);
      for (let i = 2; i + 1 < pts.length; i += 2) {
        g.lineTo(pts[i]!, pts[i + 1]!);
      }
      g.stroke({ width: Math.max(2, strokeWidth || 5), color: part.stroke ? strokeColor : fill, cap: 'round' });
      break;
    }
    case 'star': {
      const spikes = part.starPoints ?? 5;
      const outerR = part.radius ?? 42;
      const innerR = part.innerRadius ?? outerR * 0.45;
      const pts: number[] = [];
      for (let i = 0; i < spikes * 2; i += 1) {
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        pts.push(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.poly(pts).fill({ color: fill, alpha });
      if (hasStroke && strokeWidth > 0) g.stroke({ width: strokeWidth, color: strokeColor });
      break;
    }
    case 'ring': {
      const rx = part.radiusX ?? part.radius ?? 56;
      const ry = part.radiusY ?? part.radius ?? 56;
      g.ellipse(0, 0, rx, ry).stroke({
        width: Math.max(3, strokeWidth || 8),
        color: part.stroke ? strokeColor : fill,
        alpha,
      });
      break;
    }
    case 'text': {
      const labelNode = new Text({
        text: (part.text ?? '').slice(0, 40),
        style: new TextStyle({
          fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
          fontSize: part.fontSize ?? 24,
          fontWeight: '700',
          fill,
        }),
      });
      labelNode.anchor.set(0.5, 0.5);
      node.addChild(labelNode);
      break;
    }
  }

  node.addChild(g);
  node.position.set(part.x ?? 0, part.y ?? 0);

  const baseRot = degToRad(part.rotationDeg ?? 0);
  const spd = part.motionSpeed ?? 1;
  let rotOffset = 0;
  let scaleFactor = 1;
  let alphaFactor = 1;

  switch (part.partMotion) {
    case 'spin':
      rotOffset = timeSec * 2.8 * spd;
      break;
    case 'spin-ccw':
      rotOffset = -timeSec * 2.8 * spd;
      break;
    case 'wag':
      rotOffset = Math.sin(timeSec * 7.5 * spd) * 0.42;
      break;
    case 'flap-left':
      rotOffset = Math.sin(timeSec * 12 * spd) * 0.65;
      break;
    case 'flap-right':
      rotOffset = -Math.sin(timeSec * 12 * spd) * 0.65;
      break;
    case 'leg-left':
      rotOffset = Math.sin(timeSec * (isMovingFast ? 14 : 6) * spd) * (isMovingFast ? 0.65 : 0.25);
      break;
    case 'leg-right':
      rotOffset = Math.sin(timeSec * (isMovingFast ? 14 : 6) * spd + Math.PI) * (isMovingFast ? 0.65 : 0.25);
      break;
    case 'pulse':
      scaleFactor = 1 + Math.sin(timeSec * 5 * spd) * 0.14;
      break;
    case 'blink':
      alphaFactor = Math.sin(timeSec * 6 * spd) > -0.35 ? 1 : 0.18;
      break;
    case 'none':
    default:
      break;
  }

  node.rotation = baseRot + rotOffset;
  node.scale.set(scaleFactor);
  node.alpha = alphaFactor;
  return node;
}

/** Dựng vật thể tùy biến trọn vẹn từ CustomObjectSchema (ảnh tải lên / biến thể vật thể gốc / planet / animal / vehicle / composite / badge) */
function buildCustomObjectView(obj: CustomObject, propId: string, options: PropViewOptions): Container {
  const container = new Container();
  const timeSec = options.timeSec ?? 0;
  const speed = options.speed ?? 1;
  const isMovingFast = Boolean(options.isMovingFast);
  const rng = createPrng(hashStringToSeed(obj.id ?? propId));

  const primary = parseHexColor(obj.primaryColor ?? options.color, rng.pick(CUSTOM_PROP_COLORS));
  const secondary = parseHexColor(obj.secondaryColor, 0x22c55e);
  const accent = parseHexColor(obj.accentColor, 0xfbbf24);

  const effectiveGlow = options.glow ?? obj.glow ?? false;
  const effectiveSticker = options.stickerOutline ?? obj.stickerOutline ?? false;

  if (effectiveGlow) {
    const glowG = new Graphics();
    const glowCol = parseHexColor(options.glowColor ?? obj.primaryColor ?? options.color, primary);
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.6 * speed);
    glowG.circle(0, 0, 96 + pulse * 14).fill({ color: glowCol, alpha: 0.14 + pulse * 0.08 });
    glowG.circle(0, 0, 66 + pulse * 8).fill({ color: glowCol, alpha: 0.22 + pulse * 0.12 });
    glowG.circle(0, 0, 40 + pulse * 4).fill({ color: 0xffffff, alpha: 0.16 + pulse * 0.1 });
    container.addChild(glowG);
  }

  const body = new Container();
  const uploadedTex = obj.imagePath ? options.assetTexturesByPath?.get(obj.imagePath) : undefined;

  if (uploadedTex) {
    const spr = new Sprite(uploadedTex);
    spr.anchor.set(0.5, 0.5);
    const maxDim = Math.max(1, uploadedTex.width, uploadedTex.height);
    const fitScale = 156 / maxDim;
    spr.scale.set(fitScale);
    body.addChild(spr);
  } else if (obj.basePropId && PROP_IDS.includes(obj.basePropId)) {
    const baseView = buildPropView(obj.basePropId, {
      color: obj.primaryColor ?? options.color,
      timeSec,
      isMovingFast,
      speed,
      glow: false,
      stickerOutline: false,
    });
    body.addChild(baseView);
  } else if (obj.kind === 'planet') {
    drawAnimatedPlanet(body, {
      radius: 62,
      oceanColor: primary,
      landColor: secondary,
      accentColor: accent,
      hasRings: obj.hasRings,
      hasClouds: true,
      timeSec,
      speed,
      seedStr: obj.id ?? propId,
    });
  } else if (obj.kind === 'animal') {
    drawQuadrupedAnimal(body, {
      bodyColor: primary,
      bellyColor: secondary,
      accentColor: accent,
      earStyle: 'pointy',
      tailStyle: 'curled',
      timeSec,
      strideRate: isMovingFast ? 15 * speed : 4.5 * speed,
      strideAmp: isMovingFast ? 0.68 : 0.14,
    });
  } else if (obj.kind === 'vehicle') {
    const g = new Graphics();
    g.roundRect(-78, -16, 156, 46, 18).fill({ color: primary }).stroke({ width: 5, color: OUTLINE });
    g.roundRect(-42, -48, 84, 36, 14).fill({ color: primary }).stroke({ width: 5, color: OUTLINE });
    g.roundRect(-30, -40, 28, 22, 5).fill({ color: secondary, alpha: 0.9 }).stroke({ width: 3, color: OUTLINE });
    g.roundRect(6, -40, 26, 22, 5).fill({ color: secondary, alpha: 0.9 }).stroke({ width: 3, color: OUTLINE });
    g.circle(72, 2, 8).fill({ color: accent });
    const wheelAngle = timeSec * (isMovingFast ? 12 : 4.5) * speed;
    drawSpinningWheel(g, -44, 34, 22, wheelAngle);
    drawSpinningWheel(g, 44, 34, 22, wheelAngle);
    body.addChild(g);
  } else if (obj.kind === 'badge' || obj.parts.length === 0) {
    const g = new Graphics();
    g.roundRect(-84, -56, 168, 112, 22).fill({ color: 0x0f172a, alpha: 0.94 }).stroke({ width: 5, color: primary });
    g.circle(0, -14, 24).fill({ color: primary, alpha: 0.24 }).stroke({ width: 3.5, color: primary });
    g.circle(0, -14, 9).fill({ color: accent });
    body.addChild(g);
  }

  // Vẽ toàn bộ các phần tử vector tùy biến (hỗ trợ xếp chồng thêm lên template, vật thể gốc hoặc tự tạo từ con số 0)
  for (const part of obj.parts) {
    body.addChild(buildCustomPartNode(part, timeSec, isMovingFast));
  }

  if (effectiveSticker) {
    const stickerFilter = createStickerOutlineFilter(5.5, 0xffffff);
    if (stickerFilter) {
      body.filters = [stickerFilter];
    }
  }
  container.addChild(body);

  const labelStr = (options.label ?? obj.label ?? '').trim();
  if (labelStr) {
    attachBottomLabel(container, labelStr, primary);
  }
  return container;
}

function attachBottomLabel(container: Container, rawLabel: string, borderColor: number): void {
  const badge = new Graphics();
  const clipped = rawLabel.slice(0, 26);
  const labelText = new Text({
    text: clipped,
    style: new TextStyle({
      fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
      fontSize: 19,
      fontWeight: '700',
      fill: 0xf8fafc,
    }),
  });
  const measuredW = typeof document === 'undefined' ? clipped.length * 11.5 : labelText.width;
  const bw = Math.max(96, measuredW + 26);
  badge
    .roundRect(-bw / 2, 74, bw, 34, 10)
    .fill({ color: 0x0b0e14, alpha: 0.86 })
    .stroke({ width: 2, color: borderColor });
  labelText.anchor.set(0.5, 0.5);
  labelText.x = 0;
  labelText.y = 91;
  container.addChild(badge, labelText);
}

/** Vẽ 44 đạo cụ/động vật/hành tinh/phương tiện sẵn có hoặc vật thể đa hình khối tùy biến từ JSON */
export function buildPropView(propId: string, options: PropViewOptions = {}): Container {
  if (options.customObject) {
    return buildCustomObjectView(options.customObject, propId, options);
  }

  const timeSec = options.timeSec ?? 0;
  const speed = options.speed ?? 1;
  const isMovingFast = Boolean(options.isMovingFast);
  const propState = options.state;
  const isPropOff = propState === 'off' || propState === 'closed';
  const isPropActive =
    !isPropOff &&
    (propState === 'active' ||
      propState === 'on' ||
      propState === 'powered' ||
      Boolean(options.glow));
  const container = new Container();

  if (!PROP_IDS.includes(propId)) {
    const rng = createPrng(hashStringToSeed(propId));
    const accent = parseHexColor(options.color, rng.pick(CUSTOM_PROP_COLORS));
    const displayLabel = (options.label?.trim() || propId.replace(/-/g, ' ')).slice(0, 26);
    const g = new Graphics();
    g.roundRect(-84, -56, 168, 112, 22).fill({ color: 0x0f172a, alpha: 0.94 }).stroke({ width: 5, color: accent });
    g.circle(0, -14, 24).fill({ color: accent, alpha: 0.22 }).stroke({ width: 3.5, color: accent });
    g.circle(0, -14, 9).fill({ color: accent });
    container.addChild(g);

    const textNode = new Text({
      text: displayLabel,
      style: new TextStyle({
        fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
        fontSize: 20,
        fontWeight: '700',
        fill: 0xf8fafc,
        align: 'center',
      }),
    });
    textNode.anchor.set(0.5, 0.5);
    textNode.x = 0;
    textNode.y = 30;
    container.addChild(textNode);
    return container;
  }

  const g = new Graphics();

  switch (propId) {
    // ===== VŨ TRỤ, HÀNH TINH & THIÊN NHIÊN =====
    case 'earth': {
      drawAnimatedPlanet(container, {
        radius: 64,
        oceanColor: parseHexColor(options.color, 0x0284c7),
        landColor: 0x22c55e,
        accentColor: 0x38bdf8,
        hasClouds: true,
        timeSec,
        speed,
        seedStr: 'earth-planet',
      });
      if (options.label?.trim()) attachBottomLabel(container, options.label.trim(), 0x38bdf8);
      return container;
    }

    case 'sun': {
      // Quầng sáng tỏa mềm nhiều vòng đồng tâm thay cho 1 vòng tròn cứng
      for (let step = 5; step >= 1; step -= 1) {
        const frac = step / 5;
        g.circle(0, 0, 58 + frac * 38).fill({
          color: 0xfde047,
          alpha: Math.pow(1 - frac * 0.85, 1.6) * 0.16,
        });
      }
      const rays = new Graphics();
      const rayCount = 12;
      for (let i = 0; i < rayCount; i += 1) {
        const a = (i / rayCount) * Math.PI * 2;
        rays
          .moveTo(Math.cos(a) * 62, Math.sin(a) * 62)
          .lineTo(Math.cos(a) * 82, Math.sin(a) * 82)
          .stroke({ width: 6.5, color: 0xfbbf24, alpha: 0.9, cap: 'round' });
      }
      rays.rotation = timeSec * 0.45 * speed;
      container.addChild(rays);
      g.circle(0, 0, 56).fill({ color: parseHexColor(options.color, 0xf59e0b) }).stroke({ width: 5, color: OUTLINE });
      g.circle(-16, -16, 18).fill({ color: 0xfef08a, alpha: 0.7 });
      break;
    }

    case 'moon': {
      const base = parseHexColor(options.color, 0xe2e8f0);
      for (let step = 4; step >= 1; step -= 1) {
        const frac = step / 4;
        g.circle(0, 0, 46 + frac * 22).fill({
          color: 0xe2e8f0,
          alpha: Math.pow(1 - frac * 0.85, 1.6) * 0.1,
        });
      }
      g.circle(0, 0, 44).fill({ color: base }).stroke({ width: 4.5, color: OUTLINE });
      g.circle(-14, -12, 9).fill({ color: 0x94a3b8, alpha: 0.75 });
      g.circle(14, 10, 12).fill({ color: 0x94a3b8, alpha: 0.65 });
      g.circle(-6, 18, 6).fill({ color: 0x94a3b8, alpha: 0.7 });
      break;
    }

    case 'saturn': {
      drawAnimatedPlanet(container, {
        radius: 50,
        oceanColor: parseHexColor(options.color, 0xf59e0b),
        landColor: 0xfde68a,
        accentColor: 0xfbbf24,
        hasRings: true,
        hasClouds: false,
        timeSec,
        speed,
        seedStr: 'saturn-planet',
      });
      if (options.label?.trim()) attachBottomLabel(container, options.label.trim(), 0xfbbf24);
      return container;
    }

    case 'rocket': {
      const flameLen = 30 + Math.sin(timeSec * 22 * speed) * 10;
      g.poly([-14, 46, 0, 46 + flameLen, 14, 46]).fill({ color: 0xf97316 });
      g.poly([-8, 46, 0, 46 + flameLen * 0.65, 8, 46]).fill({ color: 0xfef08a });
      // Cánh đuôi
      g.poly([-24, 18, -46, 48, -20, 44]).fill({ color: 0xef4444 }).stroke({ width: 4.5, color: OUTLINE });
      g.poly([24, 18, 46, 48, 20, 44]).fill({ color: 0xef4444 }).stroke({ width: 4.5, color: OUTLINE });
      // Thân tên lửa
      g.poly([0, -72, 26, -24, 24, 46, -24, 46, -26, -24])
        .fill({ color: parseHexColor(options.color, 0xf8fafc) })
        .stroke({ width: 5, color: OUTLINE });
      g.poly([0, -72, 18, -36, -18, -36]).fill({ color: 0xef4444 }).stroke({ width: 4.5, color: OUTLINE });
      g.circle(0, -8, 13).fill({ color: 0x38bdf8 }).stroke({ width: 4, color: OUTLINE });
      break;
    }

    case 'cloud': {
      const c = parseHexColor(options.color, 0xf8fafc);
      const drift = Math.sin(timeSec * 1.8 * speed) * 4;
      // Bóng bụng mây xanh nhạt tạo độ phồng 3D + luồng gió nhỏ phía sau
      g.ellipse(drift, 24, 62, 18).fill({ color: 0xcbd5e1, alpha: 0.85 });
      g.circle(-36 + drift, 8, 28).fill({ color: c }).stroke({ width: 4, color: OUTLINE });
      g.circle(36 + drift, 10, 26).fill({ color: c }).stroke({ width: 4, color: OUTLINE });
      g.circle(drift, -12, 38).fill({ color: c }).stroke({ width: 4, color: OUTLINE });
      g.roundRect(-42 + drift, 6, 84, 28, 12).fill({ color: c });
      // Ánh sáng nắng viền trên mây
      g.ellipse(-10 + drift, -24, 22, 10).fill({ color: 0xffffff, alpha: 0.88 });
      // 2 vệt gió uốn lượn bên cạnh đám mây
      g.moveTo(-78, 4).quadraticCurveTo(-60, -8, -46, 2).stroke({ width: 3.2, color: 0xbae6fd, alpha: 0.72, cap: 'round' });
      g.moveTo(-72, 18).quadraticCurveTo(-56, 12, -44, 18).stroke({ width: 2.6, color: 0xbae6fd, alpha: 0.55, cap: 'round' });
      break;
    }

    case 'tree': {
      const sway = Math.sin(timeSec * 2.1 * speed) * 5.5;
      const leaf = parseHexColor(options.color, 0x22c55e);
      // Bóng gốc trên mặt đất
      g.ellipse(4, 72, 42, 11).fill({ color: 0x0f172a, alpha: 0.22 });
      // Thân cây có rễ bạnh, vệt vỏ sáng và chạc cành chữ Y
      g.poly([-20, 70, -11, 22, -8 + sway * 0.3, 4, 9 + sway * 0.3, 4, 12, 22, 22, 70])
        .fill({ color: 0x6b4423 })
        .stroke({ width: 4, color: OUTLINE });
      g.moveTo(-4, 62).lineTo(-2 + sway * 0.25, 16).stroke({ width: 4, color: 0x9a6539, alpha: 0.6, cap: 'round' });
      g.moveTo(sway * 0.25, 14).lineTo(-18 + sway * 0.6, -4).stroke({ width: 6, color: 0x6b4423, cap: 'round' });
      g.moveTo(sway * 0.25, 14).lineTo(18 + sway * 0.6, -2).stroke({ width: 6, color: 0x6b4423, cap: 'round' });

      // Tán lá nhiều lớp đậm – trung – sáng đung đưa nhẹ theo gió
      g.ellipse(-28 + sway, -6, 33, 28).fill({ color: 0x15803d }).stroke({ width: 4, color: OUTLINE });
      g.ellipse(28 + sway, -4, 32, 27).fill({ color: 0x15803d }).stroke({ width: 4, color: OUTLINE });
      g.ellipse(sway, -28, 42, 36).fill({ color: leaf }).stroke({ width: 4.2, color: OUTLINE });
      g.ellipse(-18 + sway, -24, 24, 18).fill({ color: leaf });
      g.ellipse(18 + sway, -20, 22, 17).fill({ color: leaf });
      // Cụm lá đón nắng sáng phía trên-trái
      g.ellipse(-14 + sway, -42, 20, 12).fill({ color: 0x86efac, alpha: 0.78 });
      g.ellipse(10 + sway, -46, 14, 9).fill({ color: 0xbbf7d0, alpha: 0.62 });
      break;
    }

    case 'water-drop': {
      const pulse = (timeSec * 1.6 * speed) % 1;
      const dropCol = parseHexColor(options.color, 0x38bdf8);
      // Vòng sóng nước gợn phía dưới giọt nước
      g.ellipse(0, 62, 18 + pulse * 34, 6 + pulse * 10).stroke({
        width: 3,
        color: 0xbae6fd,
        alpha: (1 - pulse) * 0.72,
      });
      g.moveTo(0, -64)
        .bezierCurveTo(32, -18, 44, 14, 34, 38)
        .bezierCurveTo(22, 58, -22, 58, -34, 38)
        .bezierCurveTo(-44, 14, -32, -18, 0, -64)
        .fill({ color: dropCol })
        .stroke({ width: 4.5, color: OUTLINE });
      g.ellipse(4, 28, 22, 14).fill({ color: 0x0284c7, alpha: 0.35 });
      g.ellipse(-13, 8, 8, 19).fill({ color: 0xffffff, alpha: 0.62 });
      g.circle(-14, -14, 4.5).fill({ color: 0xffffff, alpha: 0.85 });
      break;
    }

    // ===== ĐỘNG VẬT HOẠT HÌNH (CHẠY / VỖ CÁNH / BƠI / NHẢY) =====
    case 'cat': {
      drawQuadrupedAnimal(container, {
        bodyColor: parseHexColor(options.color, 0xf59e0b),
        bellyColor: 0xfef3c7,
        accentColor: 0xd97706,
        earStyle: 'pointy',
        tailStyle: 'curled',
        timeSec,
        strideRate: isMovingFast ? 15 * speed : 4 * speed,
        strideAmp: isMovingFast ? 0.68 : 0.12,
      });
      if (options.label?.trim()) attachBottomLabel(container, options.label.trim(), 0xf59e0b);
      return container;
    }

    case 'dog': {
      drawQuadrupedAnimal(container, {
        bodyColor: parseHexColor(options.color, 0xb45309),
        bellyColor: 0xfde68a,
        accentColor: 0x78350f,
        earStyle: 'floppy',
        tailStyle: 'wag',
        timeSec,
        strideRate: isMovingFast ? 16 * speed : 5 * speed,
        strideAmp: isMovingFast ? 0.72 : 0.14,
      });
      if (options.label?.trim()) attachBottomLabel(container, options.label.trim(), 0xb45309);
      return container;
    }

    case 'rabbit': {
      drawQuadrupedAnimal(container, {
        bodyColor: parseHexColor(options.color, 0xf8fafc),
        bellyColor: 0xfce7f3,
        accentColor: 0xe2e8f0,
        earStyle: 'long',
        tailStyle: 'puff',
        timeSec,
        strideRate: isMovingFast ? 14 * speed : 4 * speed,
        strideAmp: isMovingFast ? 0.62 : 0.12,
      });
      if (options.label?.trim()) attachBottomLabel(container, options.label.trim(), 0xf472b6);
      return container;
    }

    case 'bird': {
      const birdColor = parseHexColor(options.color, 0x38bdf8);
      const flap = Math.sin(timeSec * (isMovingFast ? 16 : 9) * speed) * 0.75;
      // Cánh sau
      const wingBack = new Graphics();
      wingBack.poly([0, 0, -28, -42, 16, -24]).fill({ color: 0x0284c7 }).stroke({ width: 4, color: OUTLINE });
      wingBack.position.set(-4, -8);
      wingBack.rotation = flap;
      container.addChild(wingBack);
      // Thân & mỏ
      g.ellipse(0, 0, 44, 28).fill({ color: birdColor }).stroke({ width: 5, color: OUTLINE });
      g.poly([-40, 0, -68, -14, -64, 14]).fill({ color: 0x0284c7 }).stroke({ width: 4.5, color: OUTLINE });
      g.poly([40, -8, 66, 0, 40, 10]).fill({ color: 0xf59e0b }).stroke({ width: 4, color: OUTLINE });
      g.circle(20, -8, 5.5).fill({ color: OUTLINE });
      g.circle(21.5, -9.5, 2).fill({ color: 0xffffff });
      container.addChild(g);
      // Cánh trước vỗ nhịp
      const wingFront = new Graphics();
      wingFront.poly([0, 0, -24, -44, 22, -20]).fill({ color: 0x7dd3fc }).stroke({ width: 4.5, color: OUTLINE });
      wingFront.position.set(2, -2);
      wingFront.rotation = -flap;
      container.addChild(wingFront);
      if (options.label?.trim()) attachBottomLabel(container, options.label.trim(), birdColor);
      return container;
    }

    case 'fish': {
      const fishColor = parseHexColor(options.color, 0xf97316);
      const tailWave = Math.sin(timeSec * (isMovingFast ? 14 : 7) * speed) * 0.42;
      const tail = new Graphics();
      tail.poly([0, 0, -34, -26, -34, 26]).fill({ color: 0xfb923c }).stroke({ width: 4.5, color: OUTLINE });
      tail.position.set(-40, 0);
      tail.rotation = tailWave;
      container.addChild(tail);
      g.ellipse(0, 0, 48, 30).fill({ color: fishColor }).stroke({ width: 5, color: OUTLINE });
      g.poly([-6, -28, 12, -46, 22, -24]).fill({ color: 0xfef08a }).stroke({ width: 4, color: OUTLINE });
      g.circle(24, -6, 6).fill({ color: 0xffffff }).stroke({ width: 3, color: OUTLINE });
      g.circle(26, -6, 3).fill({ color: OUTLINE });
      // Bong bóng nước trôi nhẹ
      const bY = -28 - ((timeSec * 36) % 34);
      g.circle(54, bY, 6).stroke({ width: 2.5, color: 0x7dd3fc });
      break;
    }

    case 'butterfly': {
      const wingColor = parseHexColor(options.color, 0xa855f7);
      const flapScaleX = 0.42 + 0.58 * Math.abs(Math.cos(timeSec * (isMovingFast ? 13 : 8) * speed));
      const leftW = new Graphics();
      leftW.ellipse(-28, -16, 30, 22).fill({ color: wingColor }).stroke({ width: 4, color: OUTLINE });
      leftW.ellipse(-22, 16, 22, 16).fill({ color: 0xf472b6 }).stroke({ width: 4, color: OUTLINE });
      leftW.scale.set(flapScaleX, 1);
      const rightW = new Graphics();
      rightW.ellipse(28, -16, 30, 22).fill({ color: wingColor }).stroke({ width: 4, color: OUTLINE });
      rightW.ellipse(22, 16, 22, 16).fill({ color: 0xf472b6 }).stroke({ width: 4, color: OUTLINE });
      rightW.scale.set(flapScaleX, 1);
      container.addChild(leftW, rightW);
      g.roundRect(-6, -30, 12, 60, 6).fill({ color: 0x1e293b });
      g.moveTo(-2, -28).quadraticCurveTo(-16, -48, -22, -46).stroke({ width: 3, color: OUTLINE });
      g.moveTo(2, -28).quadraticCurveTo(16, -48, 22, -46).stroke({ width: 3, color: OUTLINE });
      break;
    }

    // ===== PHƯƠNG TIỆN, MÁY MÓC & KHOA HỌC =====
    case 'car': {
      const carColor = parseHexColor(options.color, 0xef4444);
      g.roundRect(-80, -14, 160, 44, 16).fill({ color: carColor }).stroke({ width: 5, color: OUTLINE });
      g.poly([-48, -14, -30, -48, 30, -48, 52, -14]).fill({ color: carColor }).stroke({ width: 5, color: OUTLINE });
      g.poly([-38, -18, -24, -40, -2, -40, -2, -18]).fill({ color: 0xbae6fd }).stroke({ width: 3, color: OUTLINE });
      g.poly([4, -18, 4, -40, 24, -40, 40, -18]).fill({ color: 0xbae6fd }).stroke({ width: 3, color: OUTLINE });
      g.circle(74, 2, 7).fill({ color: 0xfef08a });
      const wheelAngle = timeSec * (isMovingFast ? 14 : 5) * speed;
      drawSpinningWheel(g, -44, 34, 22, wheelAngle);
      drawSpinningWheel(g, 44, 34, 22, wheelAngle);
      break;
    }

    case 'airplane': {
      const planeColor = parseHexColor(options.color, 0xf8fafc);
      g.poly([-12, -10, -34, -56, 4, -56, 20, -10]).fill({ color: 0x38bdf8 }).stroke({ width: 4.5, color: OUTLINE });
      g.poly([-12, 10, -34, 56, 4, 56, 20, 10]).fill({ color: 0x38bdf8 }).stroke({ width: 4.5, color: OUTLINE });
      g.ellipse(0, 0, 74, 20).fill({ color: planeColor }).stroke({ width: 5, color: OUTLINE });
      g.poly([-68, -6, -84, -34, -56, -34, -44, -6]).fill({ color: 0xef4444 }).stroke({ width: 4, color: OUTLINE });
      g.ellipse(46, -4, 14, 7).fill({ color: 0x0284c7 });
      break;
    }

    case 'bicycle': {
      const wheelAngle = timeSec * (isMovingFast ? 14 : 5) * speed;
      drawSpinningWheel(g, -46, 24, 28, wheelAngle);
      drawSpinningWheel(g, 46, 24, 28, wheelAngle);
      const frame = parseHexColor(options.color, 0x22c55e);
      g.moveTo(-46, 24).lineTo(-8, -16).lineTo(36, -16).lineTo(46, 24).stroke({ width: 6, color: frame, cap: 'round' });
      g.moveTo(-46, 24).lineTo(4, 24).lineTo(36, -16).stroke({ width: 6, color: frame, cap: 'round' });
      g.moveTo(-8, -16).lineTo(-14, -34).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      g.roundRect(-26, -40, 24, 8, 4).fill({ color: 0x1e293b });
      g.moveTo(36, -16).lineTo(30, -36).lineTo(46, -36).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      break;
    }

    case 'robot': {
      const botColor = parseHexColor(options.color, 0x64748b);
      const blink = Math.sin(timeSec * 5 * speed) > -0.75;
      g.moveTo(0, -56).lineTo(0, -76).stroke({ width: 5, color: OUTLINE });
      g.circle(0, -80, 9).fill({ color: blink ? 0x38bdf8 : 0x0284c7 }).stroke({ width: 3.5, color: OUTLINE });
      g.roundRect(-36, -56, 72, 48, 12).fill({ color: botColor }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-24, -44, 48, 22, 6).fill({ color: 0x0f172a });
      g.circle(-10, -33, 5).fill({ color: blink ? 0x22d3ee : 0x1e293b });
      g.circle(10, -33, 5).fill({ color: blink ? 0x22d3ee : 0x1e293b });
      g.roundRect(-40, -4, 80, 56, 12).fill({ color: botColor }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-20, 10, 40, 26, 6).fill({ color: 0x38bdf8, alpha: 0.7 }).stroke({ width: 3, color: OUTLINE });
      g.roundRect(-26, 52, 18, 22, 5).fill({ color: 0x334155 }).stroke({ width: 4, color: OUTLINE });
      g.roundRect(8, 52, 18, 22, 5).fill({ color: 0x334155 }).stroke({ width: 4, color: OUTLINE });
      break;
    }

    case 'magnet': {
      g.arc(0, 8, 44, 0, Math.PI).stroke({ width: 24, color: 0xef4444 });
      g.rect(-56, -42, 24, 52).fill({ color: 0xef4444 }).stroke({ width: 4, color: OUTLINE });
      g.rect(32, -42, 24, 52).fill({ color: 0x2563eb }).stroke({ width: 4, color: OUTLINE });
      g.rect(-56, -42, 24, 18).fill({ color: 0xe2e8f0 }).stroke({ width: 4, color: OUTLINE });
      g.rect(32, -42, 24, 18).fill({ color: 0xe2e8f0 }).stroke({ width: 4, color: OUTLINE });
      // Tia từ trường nhấp nháy
      const magAlpha = 0.45 + 0.45 * Math.abs(Math.sin(timeSec * 5 * speed));
      g.arc(0, -48, 30, Math.PI, 0).stroke({ width: 3.5, color: 0xfacc15, alpha: magAlpha });
      break;
    }

    case 'dna': {
      const steps = 9;
      for (let i = 0; i < steps; i += 1) {
        const y = -64 + i * 16;
        const phase = i * 0.72 + timeSec * 3.2 * speed;
        const x1 = Math.sin(phase) * 38;
        const x2 = -x1;
        g.moveTo(x1, y).lineTo(x2, y).stroke({ width: 4, color: i % 2 === 0 ? 0xfbbf24 : 0x22c55e });
        g.circle(x1, y, 7.5).fill({ color: 0x38bdf8 }).stroke({ width: 2.5, color: OUTLINE });
        g.circle(x2, y, 7.5).fill({ color: 0xa855f7 }).stroke({ width: 2.5, color: OUTLINE });
      }
      break;
    }

    // ===== 24 ĐẠO CỤ ĐỜI SỐNG & GIẢI THÍCH CƠ BẢN =====
    case 'piggy-bank':
      g.ellipse(0, 0, 74, 54).fill({ color: 0xfb7185 }).stroke({ width: 5, color: OUTLINE });
      g.ellipse(66, -4, 18, 22).fill({ color: 0xfda4af }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-24, -56, 48, 12, 5).fill({ color: 0xf59e0b }).stroke({ width: 3.5, color: OUTLINE });
      g.circle(32, -16, 6).fill({ color: OUTLINE });
      g.roundRect(-42, 42, 20, 24, 6).fill({ color: 0xfb7185 }).stroke({ width: 4, color: OUTLINE });
      g.roundRect(18, 42, 20, 24, 6).fill({ color: 0xfb7185 }).stroke({ width: 4, color: OUTLINE });
      break;

    case 'house-model': {
      const winColor = isPropOff ? 0x334155 : isPropActive ? 0xfef08a : 0x38bdf8;
      g.rect(-62, -10, 124, 86).fill({ color: 0xfef3c7 }).stroke({ width: 5, color: OUTLINE });
      g.poly([-80, -8, 0, -76, 80, -8]).fill({ color: 0xef4444 }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-18, 22, 36, 54, 6).fill({ color: 0x92400e }).stroke({ width: 4, color: OUTLINE });
      if (isPropActive) {
        g.circle(-36, 20, 22).fill({ color: 0xfde047, alpha: 0.25 });
        g.circle(36, 20, 22).fill({ color: 0xfde047, alpha: 0.25 });
      }
      g.rect(-48, 8, 24, 24).fill({ color: winColor }).stroke({ width: 3.5, color: OUTLINE });
      g.rect(24, 8, 24, 24).fill({ color: winColor }).stroke({ width: 3.5, color: OUTLINE });
      break;
    }

    case 'coffee-cup':
      g.poly([-34, -46, 34, -46, 26, 48, -26, 48]).fill({ color: 0x78350f }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-38, -56, 76, 16, 6).fill({ color: 0xf8fafc }).stroke({ width: 4, color: OUTLINE });
      g.rect(8, -88, 9, 44).fill({ color: 0x22c55e }).stroke({ width: 3, color: OUTLINE });
      break;

    case 'laptop':
      g.roundRect(-64, -52, 128, 82, 10).fill({ color: 0x334155 }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-54, -42, 108, 62, 5).fill({ color: 0x38bdf8 });
      g.poly([-80, 30, 80, 30, 92, 48, -92, 48]).fill({ color: 0x94a3b8 }).stroke({ width: 5, color: OUTLINE });
      break;

    case 'wallet':
      g.roundRect(-62, -38, 124, 76, 14).fill({ color: 0x92400e }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(14, -14, 52, 28, 8).fill({ color: 0xb45309 }).stroke({ width: 4, color: OUTLINE });
      g.circle(32, 0, 6).fill({ color: 0xfde047 });
      break;

    case 'bank-card':
      g.roundRect(-68, -42, 136, 84, 12).fill({ color: 0x2563eb }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-48, -14, 26, 20, 4).fill({ color: 0xfbbf24 }).stroke({ width: 3, color: OUTLINE });
      g.rect(-48, 18, 90, 8).fill({ color: 0xffffff, alpha: 0.7 });
      break;

    case 'gold-bar':
      g.poly([-58, 28, -40, -28, 40, -28, 58, 28]).fill({ color: 0xfacc15 }).stroke({ width: 5, color: OUTLINE });
      g.poly([-40, -28, 40, -28, 30, -8, -30, -8]).fill({ color: 0xfef08a });
      break;

    case 'motorbike': {
      const wheelAngle = timeSec * (isMovingFast ? 14 : 4) * speed;
      drawSpinningWheel(g, -54, 34, 26, wheelAngle);
      drawSpinningWheel(g, 54, 34, 26, wheelAngle);
      g.roundRect(-64, -14, 118, 38, 16).fill({ color: 0xef4444 }).stroke({ width: 5, color: OUTLINE });
      g.moveTo(30, -14).lineTo(48, -56).lineTo(66, -56).stroke({ width: 7, color: OUTLINE, cap: 'round' });
      break;
    }

    case 'calendar':
      g.roundRect(-56, -60, 112, 118, 12).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-56, -60, 112, 34, 10).fill({ color: 0xef4444 }).stroke({ width: 5, color: OUTLINE });
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          g.rect(-40 + c * 22, -12 + r * 20, 14, 12).fill({ color: 0xcbd5e1 });
        }
      }
      break;

    case 'chart-up':
      g.roundRect(-72, -58, 144, 116, 12).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.rect(-48, 12, 22, 32).fill({ color: 0x60a5fa });
      g.rect(-14, -6, 22, 50).fill({ color: 0x3b82f6 });
      g.rect(20, -32, 22, 76).fill({ color: 0x16a34a });
      g.moveTo(-52, 8).lineTo(-6, -16).lineTo(46, -42).stroke({ width: 6, color: 0xef4444, cap: 'round' });
      break;

    case 'chart-down':
      g.roundRect(-72, -58, 144, 116, 12).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.rect(-48, -28, 22, 72).fill({ color: 0x94a3b8 });
      g.rect(-14, -4, 22, 48).fill({ color: 0xf97316 });
      g.rect(20, 18, 22, 26).fill({ color: 0xdc2626 });
      g.moveTo(-50, -34).lineTo(0, -10).lineTo(48, 24).stroke({ width: 6, color: 0xdc2626, cap: 'round' });
      break;

    case 'smartphone': {
      g.roundRect(-34, -62, 68, 124, 14).fill({ color: 0x0f172a }).stroke({ width: 5, color: OUTLINE });
      if (isPropOff) {
        // Powered-off dark glass screen with subtle reflection + low-power slash
        g.roundRect(-26, -48, 52, 92, 6).fill({ color: 0x1e293b });
        g.moveTo(-18, -32).lineTo(14, -42).stroke({ width: 3, color: 0x475569, alpha: 0.55, cap: 'round' });
        g.roundRect(-12, -8, 24, 14, 3).stroke({ width: 2.5, color: 0xef4444, alpha: 0.85 });
        g.rect(12, -4, 3, 6).fill({ color: 0xef4444, alpha: 0.85 });
      } else {
        g.roundRect(-26, -48, 52, 92, 6).fill({ color: 0x38bdf8 });
        g.roundRect(-18, -34, 36, 12, 4).fill({ color: 0xe0f2fe, alpha: 0.72 });
      }
      g.circle(0, 52, 4).fill({ color: 0x94a3b8 });
      break;
    }

    case 'document':
      g.roundRect(-48, -62, 96, 124, 8).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      for (let i = 0; i < 4; i += 1) {
        g.rect(-32, -36 + i * 22, 64, 8).fill({ color: 0x94a3b8 });
      }
      g.circle(22, 36, 12).fill({ color: 0xef4444, alpha: 0.75 });
      break;

    case 'keys':
      g.circle(-24, -18, 26).fill({ color: 0xfacc15 }).stroke({ width: 5, color: OUTLINE });
      g.circle(-24, -18, 9).fill({ color: 0xffffff }).stroke({ width: 3.5, color: OUTLINE });
      g.roundRect(0, -24, 62, 14, 5).fill({ color: 0xfacc15 }).stroke({ width: 4, color: OUTLINE });
      g.rect(36, -10, 10, 16).fill({ color: 0xfacc15 }).stroke({ width: 3.5, color: OUTLINE });
      g.rect(50, -10, 10, 12).fill({ color: 0xfacc15 }).stroke({ width: 3.5, color: OUTLINE });
      break;

    case 'clock':
      g.circle(0, 0, 56).fill({ color: 0xffffff }).stroke({ width: 6, color: OUTLINE });
      g.moveTo(0, 0)
        .lineTo(Math.sin(timeSec * 0.5) * 28, -Math.cos(timeSec * 0.5) * 28)
        .stroke({ width: 5, color: OUTLINE, cap: 'round' });
      g.moveTo(0, 0)
        .lineTo(Math.sin(timeSec * 2.5) * 34, -Math.cos(timeSec * 2.5) * 34)
        .stroke({ width: 4, color: 0xef4444, cap: 'round' });
      g.circle(0, 0, 5).fill({ color: OUTLINE });
      break;

    case 'shopping-bag':
      g.roundRect(-46, -24, 92, 84, 12).fill({ color: 0xf97316 }).stroke({ width: 5, color: OUTLINE });
      g.arc(0, -24, 24, Math.PI, 0).stroke({ width: 6, color: OUTLINE });
      break;

    case 'bowl-pho':
      g.arc(0, 0, 62, 0, Math.PI).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.ellipse(0, 0, 62, 16).fill({ color: 0xfde68a }).stroke({ width: 5, color: OUTLINE });
      g.circle(-18, 0, 8).fill({ color: 0x16a34a });
      g.circle(16, -2, 8).fill({ color: 0xef4444 });
      g.moveTo(-36, -12).lineTo(44, -46).stroke({ width: 5, color: 0x78350f, cap: 'round' });
      g.moveTo(-28, -4).lineTo(52, -32).stroke({ width: 5, color: 0x78350f, cap: 'round' });
      break;

    case 'calculator':
      g.roundRect(-44, -60, 88, 120, 12).fill({ color: 0x334155 }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-32, -48, 64, 26, 5).fill({ color: 0x86efac }).stroke({ width: 3, color: OUTLINE });
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          g.roundRect(-30 + c * 22, -10 + r * 20, 16, 14, 3).fill({ color: 0xe2e8f0 });
        }
      }
      break;

    case 'gear': {
      const teeth = 8;
      const outerR = 62;
      const innerR = 46;
      const spinAngle = isPropActive || isMovingFast ? timeSec * 2.4 * speed : 0;
      const pts: number[] = [];
      for (let i = 0; i < teeth * 4; i += 1) {
        const angle = spinAngle + (i / (teeth * 4)) * Math.PI * 2;
        const r = i % 4 === 1 || i % 4 === 2 ? outerR : innerR;
        pts.push(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      g.poly(pts).fill({ color: parseHexColor(options.color, 0x64748b) }).stroke({ width: 5, color: OUTLINE });
      g.circle(0, 0, 22).fill({ color: 0x0f172a }).stroke({ width: 5, color: OUTLINE });
      g.circle(0, 0, 10).fill({ color: isPropOff ? 0x475569 : 0x38bdf8 });
      break;
    }

    case 'lightbulb': {
      if (isPropOff) {
        // Unlit glass bulb: cool slate tint, dark tungsten filament, zero rays/halo
        g.circle(0, -14, 42).fill({ color: 0xcbd5e1, alpha: 0.92 }).stroke({ width: 5, color: OUTLINE });
        g.ellipse(-14, -26, 9, 15).fill({ color: 0xf8fafc, alpha: 0.45 });
        g.roundRect(-20, 22, 40, 22, 6).fill({ color: 0x94a3b8 }).stroke({ width: 4.5, color: OUTLINE });
        g.roundRect(-14, 44, 28, 12, 5).fill({ color: 0x475569 }).stroke({ width: 4, color: OUTLINE });
        g.moveTo(-10, -4).lineTo(-4, -18).lineTo(4, -6).lineTo(10, -18).stroke({ width: 3.5, color: 0x475569, cap: 'round' });
      } else {
        const glowPulse = 0.85 + 0.15 * Math.sin(timeSec * 5 * speed);
        g.circle(0, -14, 58 * glowPulse).fill({ color: 0xfde047, alpha: 0.24 });
        for (let i = 0; i < 6; i += 1) {
          const a = -Math.PI + (i / 5) * Math.PI;
          g.moveTo(Math.cos(a) * 52, -14 + Math.sin(a) * 52)
            .lineTo(Math.cos(a) * 68, -14 + Math.sin(a) * 68)
            .stroke({ width: 5, color: 0xfacc15, cap: 'round' });
        }
        g.circle(0, -14, 42).fill({ color: 0xfef08a }).stroke({ width: 5, color: OUTLINE });
        g.roundRect(-20, 22, 40, 22, 6).fill({ color: 0x94a3b8 }).stroke({ width: 4.5, color: OUTLINE });
        g.roundRect(-14, 44, 28, 12, 5).fill({ color: 0x475569 }).stroke({ width: 4, color: OUTLINE });
        g.moveTo(-10, -4).lineTo(-4, -18).lineTo(4, -6).lineTo(10, -18).stroke({ width: 4, color: 0xd97706, cap: 'round' });
      }
      break;
    }

    case 'arrow-right':
      g.poly([-64, -18, 12, -18, 12, -40, 66, 0, 12, 40, 12, 18, -64, 18])
        .fill({ color: parseHexColor(options.color, 0x38bdf8) })
        .stroke({ width: 5, color: OUTLINE });
      break;

    case 'coin-stack':
      for (let i = 0; i < 4; i += 1) {
        const cy = 34 - i * 20;
        g.ellipse(0, cy, 48, 18).fill({ color: 0xeab308 }).stroke({ width: 4.5, color: OUTLINE });
      }
      g.ellipse(0, -26, 48, 18).fill({ color: 0xfef08a }).stroke({ width: 4.5, color: OUTLINE });
      g.ellipse(0, -26, 30, 10).stroke({ width: 3, color: 0xca8a04 });
      break;

    case 'atom': {
      g.ellipse(0, 0, 62, 24).stroke({ width: 4.5, color: 0x38bdf8 });
      for (const deg of [60, -60]) {
        const rad = (deg * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const orbitPts: number[] = [];
        for (let s = 0; s < 28; s += 1) {
          const t = (s / 28) * Math.PI * 2;
          const ox = Math.cos(t) * 62;
          const oy = Math.sin(t) * 24;
          orbitPts.push(ox * cosA - oy * sinA, ox * sinA + oy * cosA);
        }
        g.poly(orbitPts, true).stroke({ width: 4.5, color: 0x818cf8 });
      }
      g.circle(0, 0, 16).fill({ color: 0x22d3ee }).stroke({ width: 4, color: OUTLINE });
      const eA = timeSec * 3.5 * speed;
      g.circle(Math.cos(eA) * 62, Math.sin(eA) * 24, 7).fill({ color: 0xfacc15 }).stroke({ width: 2.5, color: OUTLINE });
      g.circle(-Math.cos(eA * 1.2) * 32, Math.sin(eA * 1.2) * 52, 7).fill({ color: 0xf472b6 }).stroke({ width: 2.5, color: OUTLINE });
      break;
    }

    case 'battery':
      g.roundRect(-42, -52, 84, 114, 14).fill({ color: 0x1e293b }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-18, -68, 36, 16, 5).fill({ color: 0x94a3b8 }).stroke({ width: 4.5, color: OUTLINE });
      g.roundRect(-28, 22, 56, 24, 6).fill({ color: 0x22c55e });
      g.roundRect(-28, -8, 56, 24, 6).fill({ color: 0x4ade80 });
      g.roundRect(-28, -38, 56, 24, 6).fill({ color: 0x86efac });
      break;

    case 'amber-spark': {
      // Khối hổ phách cổ đại phát tia tĩnh điện nhẹ (câu chuyện Thales & lông mèo)
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.2 * speed);
      g.circle(0, 0, 56 + pulse * 8).fill({ color: 0xf59e0b, alpha: 0.16 + pulse * 0.12 });
      g.poly([-42, -14, -22, -48, 24, -44, 46, -8, 34, 42, -18, 46, -46, 20])
        .fill({ color: parseHexColor(options.color, 0xd97706) })
        .stroke({ width: 5, color: OUTLINE, join: 'round' });
      g.poly([-24, -24, 12, -30, 26, -4, -10, 8])
        .fill({ color: 0xfef08a, alpha: 0.42 });
      // Tia tĩnh điện nhỏ nhảy quanh viên hổ phách
      for (let i = 0; i < 4; i += 1) {
        const a = timeSec * 1.4 * speed + (i * Math.PI) / 2;
        const sx = Math.cos(a) * 52;
        const sy = Math.sin(a) * 48;
        g.moveTo(sx, sy)
          .lineTo(sx + Math.cos(a + 0.4) * 14, sy + Math.sin(a + 0.4) * 14)
          .lineTo(sx + Math.cos(a - 0.25) * 24, sy + Math.sin(a - 0.25) * 24)
          .stroke({ width: 3.5, color: 0x38bdf8, alpha: 0.55 + pulse * 0.4, cap: 'round' });
      }
      break;
    }

    case 'leyden-jar': {
      // Bình tích điện Leyden cổ điển phát hào quang xanh-trắng + tia sét điện
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6.5 * speed);
      g.circle(0, -4, 72 + pulse * 10).fill({ color: 0x38bdf8, alpha: 0.18 + pulse * 0.14 });
      g.circle(0, -4, 52 + pulse * 6).fill({ color: 0xbae6fd, alpha: 0.22 + pulse * 0.12 });
      // Thân bình thủy tinh xanh nhạt
      g.roundRect(-36, -34, 72, 92, 16).fill({ color: 0xbae6fd, alpha: 0.92 }).stroke({ width: 5, color: OUTLINE });
      // Lớp lá thiếc / đồng bọc nửa dưới bình
      g.roundRect(-34, 8, 68, 48, 12).fill({ color: 0x94a3b8 }).stroke({ width: 4, color: OUTLINE });
      // Cổ bình & nút gỗ bần
      g.roundRect(-22, -52, 44, 20, 6).fill({ color: 0xd97706 }).stroke({ width: 4.5, color: OUTLINE });
      // Thanh đồng & quả cầu kim loại trên đỉnh
      g.rect(-4, -84, 8, 34).fill({ color: 0xfacc15 }).stroke({ width: 3, color: OUTLINE });
      g.circle(0, -86, 13).fill({ color: 0xfde047 }).stroke({ width: 4, color: OUTLINE });
      // Tia điện xanh trắng lóe từ đỉnh bình
      const zig = Math.sin(timeSec * 14 * speed) * 8;
      g.moveTo(0, -96)
        .lineTo(14 + zig, -108)
        .lineTo(6, -114)
        .lineTo(24 - zig * 0.6, -128)
        .stroke({ width: 4, color: 0xe0f2fe, cap: 'round', join: 'round' });
      g.moveTo(-10, -88)
        .lineTo(-24 - zig * 0.5, -100)
        .lineTo(-16, -108)
        .stroke({ width: 3.5, color: 0x38bdf8, cap: 'round' });
      break;
    }

    case 'volta-pile': {
      // Pin cột Volta: các đĩa đồng (cam vàng) & kẽm (bạc) xếp chồng liên tiếp
      g.roundRect(-48, 48, 96, 16, 6).fill({ color: 0x78350f }).stroke({ width: 4.5, color: OUTLINE });
      // 2 trụ gỗ giữ cột
      g.rect(-40, -64, 8, 114).fill({ color: 0x92400e }).stroke({ width: 3, color: OUTLINE });
      g.rect(32, -64, 8, 114).fill({ color: 0x92400e }).stroke({ width: 3, color: OUTLINE });
      for (let i = 0; i < 6; i += 1) {
        const y = 34 - i * 16;
        const isCopper = i % 2 === 0;
        g.roundRect(-30, y, 60, 14, 5)
          .fill({ color: isCopper ? 0xd97706 : 0xcbd5e1 })
          .stroke({ width: 3.5, color: OUTLINE });
      }
      // Dây dẫn vòng có hạt điện chạy tất định
      g.moveTo(0, -54)
        .bezierCurveTo(56, -86, 74, 18, 36, 48)
        .stroke({ width: 4.5, color: 0xf59e0b, cap: 'round' });
      const sparkT = (timeSec * 1.6 * speed) % 1;
      const sx = 32 + Math.sin(sparkT * Math.PI) * 32;
      const sy = -54 + sparkT * 102;
      g.circle(sx, sy, 6).fill({ color: 0x38bdf8 }).stroke({ width: 2, color: 0xffffff });
      break;
    }

    case 'coil-generator': {
      // Cuộn dây đồng Faraday + thanh nam châm chuyển động qua lại tạo dòng điện
      const slide = isPropOff ? 0 : Math.sin(timeSec * 4.2 * speed) * 26;
      // Cuộn dây đồng dày bên phải
      g.roundRect(-6, -42, 66, 84, 12).fill({ color: 0x78350f }).stroke({ width: 5, color: OUTLINE });
      for (let cx = 4; cx <= 50; cx += 11) {
        g.roundRect(cx, -44, 8, 88, 4).fill({ color: 0xd97706 }).stroke({ width: 2.5, color: OUTLINE });
      }
      // Thanh nam châm đỏ-xanh trượt qua lại bên trái
      g.roundRect(-78 + slide, -16, 38, 32, 6).fill({ color: 0xef4444 }).stroke({ width: 4.5, color: OUTLINE });
      g.roundRect(-40 + slide, -16, 38, 32, 6).fill({ color: 0x2563eb }).stroke({ width: 4.5, color: OUTLINE });
      // Tia điện cảm ứng chỉ bật khi đang hoạt động
      if (!isPropOff) {
        const sparkAlpha = 0.45 + 0.55 * Math.abs(Math.cos(timeSec * 4.2 * speed));
        g.moveTo(26, -46)
          .lineTo(18, -64)
          .lineTo(32, -68)
          .lineTo(24, -86)
          .stroke({ width: 4.5, color: 0xfef08a, alpha: sparkAlpha, cap: 'round', join: 'round' });
      }
      break;
    }

    case 'steam-engine': {
      // Đầu máy hơi nước cổ điển thời Cách mạng Công nghiệp (bánh quay + khói hơi nước)
      const wheelAngle = timeSec * 5 * speed;
      const puffPhase = (timeSec * 1.4 * speed) % 1;
      // Khói hơi nước bay lên từ ống khói
      g.circle(-46, -68 - puffPhase * 34, 12 + puffPhase * 8).fill({ color: 0xf8fafc, alpha: (1 - puffPhase) * 0.72 });
      g.circle(-36, -82 - ((puffPhase + 0.5) % 1) * 32, 10 + ((puffPhase + 0.5) % 1) * 8).fill({ color: 0xe2e8f0, alpha: (1 - ((puffPhase + 0.5) % 1)) * 0.65 });
      // Ống khói & nồi hơi
      g.roundRect(-56, -64, 22, 42, 5).fill({ color: 0x1e293b }).stroke({ width: 4.5, color: OUTLINE });
      g.roundRect(-64, -26, 90, 56, 14).fill({ color: parseHexColor(options.color, 0x334155) }).stroke({ width: 5, color: OUTLINE });
      // Cabin lái phía sau
      g.roundRect(14, -56, 52, 86, 8).fill({ color: 0xb91c1c }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(24, -44, 32, 28, 5).fill({ color: 0xfef08a }).stroke({ width: 3.5, color: OUTLINE });
      // Bánh xe quay
      drawSpinningWheel(g, -38, 42, 22, wheelAngle);
      drawSpinningWheel(g, 10, 42, 22, wheelAngle);
      drawSpinningWheel(g, 46, 44, 18, wheelAngle);
      break;
    }

    case 'transformer-box': {
      // Trạm/máy biến áp lưới điện hiện đại với sứ cách điện cao áp
      g.roundRect(-48, -32, 96, 94, 10).fill({ color: parseHexColor(options.color, 0x64748b) }).stroke({ width: 5, color: OUTLINE });
      // Các khe tản nhiệt dọc
      for (let rx = -34; rx <= 34; rx += 14) {
        g.moveTo(rx, -18).lineTo(rx, 48).stroke({ width: 3.5, color: 0x334155 });
      }
      // 3 sứ cách điện gốm trên nóc
      for (const ix of [-26, 0, 26]) {
        g.roundRect(ix - 7, -64, 14, 34, 4).fill({ color: 0x92400e }).stroke({ width: 3.5, color: OUTLINE });
        g.roundRect(ix - 11, -56, 22, 6, 3).fill({ color: 0xb45309 });
        g.roundRect(ix - 11, -44, 22, 6, 3).fill({ color: 0xb45309 });
      }
      if (isPropActive) {
        const arcPulse = 0.45 + 0.55 * Math.abs(Math.sin(timeSec * 8 * speed));
        g.moveTo(-26, -66)
          .lineTo(-12, -76)
          .lineTo(0, -66)
          .lineTo(13, -76)
          .lineTo(26, -66)
          .stroke({ width: 3.5, color: 0x38bdf8, alpha: arcPulse, cap: 'round', join: 'round' });
      }
      // Biển cảnh báo tia sét màu vàng
      g.poly([0, -6, 22, 32, -22, 32]).fill({ color: 0xfacc15 }).stroke({ width: 3.5, color: OUTLINE, join: 'round' });
      g.poly([2, 4, -6, 18, 2, 18, -3, 28, 10, 14, 2, 14]).fill({ color: 0x111827 });
      break;
    }

    case 'palace-pedestal': {
      // Bục trưng bày cổ điển bằng gỗ/đá trong đại sảnh cung điện
      g.poly([-28, -56, 28, -56, 46, 62, -46, 62])
        .fill({ color: parseHexColor(options.color, 0x854d0e) })
        .stroke({ width: 5, color: OUTLINE, join: 'round' });
      g.ellipse(0, -56, 48, 14).fill({ color: 0xca8a04 }).stroke({ width: 4.5, color: OUTLINE });
      g.ellipse(0, 62, 50, 12).fill({ color: 0x713f12 }).stroke({ width: 4.5, color: OUTLINE });
      break;
    }

    // ===== 6 ĐẠO CỤ TƯƠNG TÁC CẦM TAY & NGOÀI TRỜI =====
    case 'skipping-stone': {
      // Viên đá cuội dẹt ven hồ (tạo khối 2 tầng sáng-tối + vệt ánh nước nhẹ)
      const baseCol = parseHexColor(options.color, 0x64748b);
      g.ellipse(0, 4, 34, 15).fill({ color: 0x334155 }).stroke({ width: 4, color: OUTLINE });
      g.ellipse(0, -2, 32, 13).fill({ color: baseCol }).stroke({ width: 4, color: OUTLINE });
      g.ellipse(-8, -5, 14, 5).fill({ color: 0xcbd5e1, alpha: 0.65 });
      g.circle(12, -1, 3).fill({ color: 0x1e293b, alpha: 0.45 });
      break;
    }

    case 'open-book': {
      const cover = parseHexColor(options.color, 0x991b1b);
      // Bìa sách cứng mở ra 2 phía
      g.poly([-58, -26, 0, -14, 58, -26, 54, 34, 0, 44, -54, 34])
        .fill({ color: cover })
        .stroke({ width: 4.5, color: OUTLINE, join: 'round' });
      // Trang trái & trang phải hơi cong mềm
      g.poly([-50, -32, -2, -20, -2, 34, -48, 26])
        .fill({ color: 0xfefce8 })
        .stroke({ width: 3.5, color: OUTLINE, join: 'round' });
      g.poly([2, -20, 50, -32, 48, 26, 2, 34])
        .fill({ color: 0xfef9c3 })
        .stroke({ width: 3.5, color: OUTLINE, join: 'round' });
      // Các dòng chữ trên trang sách
      for (let i = 0; i < 4; i += 1) {
        const ly = -16 + i * 11;
        g.moveTo(-40, ly - 3).lineTo(-10, ly + 2).stroke({ width: 2.5, color: 0x64748b, alpha: 0.65, cap: 'round' });
        g.moveTo(10, ly + 2).lineTo(40, ly - 3).stroke({ width: 2.5, color: 0x64748b, alpha: 0.65, cap: 'round' });
      }
      // Dải ruy-băng đánh dấu trang
      g.poly([-2, 34, 6, 34, 6, 52, 2, 46, -2, 52]).fill({ color: 0xef4444 }).stroke({ width: 2.5, color: OUTLINE });
      break;
    }

    case 'fishing-rod': {
      const rodCol = parseHexColor(options.color, 0xb45309);
      // Tay cầm bần & máy quay cước
      g.moveTo(-36, 48).lineTo(-10, 22).stroke({ width: 12, color: 0x78350f, cap: 'round' });
      g.moveTo(-36, 48).lineTo(-10, 22).stroke({ width: 7, color: 0xd97706, cap: 'round' });
      g.circle(-14, 34, 11).fill({ color: 0x94a3b8 }).stroke({ width: 3.5, color: OUTLINE });
      g.circle(-14, 34, 4).fill({ color: 0xfacc15 });
      // Thân cần câu uốn cong mềm dẻo vươn ra trước
      const flex = Math.sin(timeSec * 3.2 * speed) * 6;
      g.moveTo(-12, 24)
        .quadraticCurveTo(26, -34, 72, -68 + flex)
        .stroke({ width: 6.5, color: OUTLINE, cap: 'round' });
      g.moveTo(-12, 24)
        .quadraticCurveTo(26, -34, 72, -68 + flex)
        .stroke({ width: 3.5, color: rodCol, cap: 'round' });
      // Khoen dây nhỏ
      g.circle(26, -24, 3.5).stroke({ width: 2, color: 0xe2e8f0 });
      g.circle(54, -52 + flex * 0.6, 3).stroke({ width: 2, color: 0xe2e8f0 });
      // Đầu dây cước rủ nhẹ
      g.moveTo(72, -68 + flex)
        .lineTo(74, -18 + flex * 0.5)
        .stroke({ width: 2, color: 0xe2e8f0, alpha: 0.85 });
      break;
    }

    case 'magnifying-glass': {
      const frameCol = parseHexColor(options.color, 0xd97706);
      // Tay cầm gỗ chắc chắn
      g.moveTo(18, 18).lineTo(52, 52).stroke({ width: 16, color: OUTLINE, cap: 'round' });
      g.moveTo(18, 18).lineTo(52, 52).stroke({ width: 9, color: 0x78350f, cap: 'round' });
      // Khung đồng tròn + tròng kính xanh sáng
      g.circle(-8, -8, 36).fill({ color: 0xbae6fd, alpha: 0.58 }).stroke({ width: 8, color: frameCol });
      g.circle(-8, -8, 40).stroke({ width: 3.5, color: OUTLINE });
      // Vệt phản quang trên mặt kính
      g.moveTo(-24, -22).quadraticCurveTo(-14, -30, 0, -24).stroke({ width: 5, color: 0xffffff, alpha: 0.82, cap: 'round' });
      g.circle(-24, -12, 3.5).fill({ color: 0xffffff, alpha: 0.78 });
      break;
    }

    case 'lantern': {
      const bodyCol = parseHexColor(options.color, 0x334155);
      const flicker = 0.78 + 0.22 * Math.sin(timeSec * 11 * speed);
      if (!isPropOff) {
        // Quầng sáng ấm tỏa quanh đèn
        g.circle(0, 6, 62 * flicker).fill({ color: 0xfbbf24, alpha: 0.16 });
        g.circle(0, 6, 38 * flicker).fill({ color: 0xfef08a, alpha: 0.24 });
      }
      // Quai xách trên đỉnh
      g.arc(0, -48, 18, Math.PI, 0).stroke({ width: 4.5, color: OUTLINE });
      // Nắp chóp & đáy đèn
      g.poly([-28, -32, 0, -52, 28, -32]).fill({ color: bodyCol }).stroke({ width: 4, color: OUTLINE, join: 'round' });
      g.roundRect(-26, 36, 52, 16, 6).fill({ color: bodyCol }).stroke({ width: 4, color: OUTLINE });
      // Lồng kính phát sáng + ngọn lửa nhỏ bên trong (hoặc tắt tối khi state=off)
      g.roundRect(-22, -32, 44, 68, 10)
        .fill({ color: isPropOff ? 0x64748b : 0xfef3c7, alpha: isPropOff ? 0.65 : 0.92 })
        .stroke({ width: 4, color: OUTLINE });
      if (!isPropOff) {
        g.poly([0, -14 - flicker * 4, 10, 12, 0, 22, -10, 12]).fill({ color: 0xf97316 });
        g.poly([0, -6 - flicker * 2, 5, 10, 0, 16, -5, 10]).fill({ color: 0xfef08a });
      }
      // Thanh khung bảo vệ kính
      g.moveTo(-10, -32).lineTo(-10, 36).stroke({ width: 3, color: OUTLINE });
      g.moveTo(10, -32).lineTo(10, 36).stroke({ width: 3, color: OUTLINE });
      break;
    }

    case 'soccer-ball': {
      const patchCol = parseHexColor(options.color, 0x1e293b);
      g.circle(0, 0, 42).fill({ color: 0xf8fafc }).stroke({ width: 4.5, color: OUTLINE });
      // Ngũ giác chính giữa
      const pent: number[] = [];
      for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        pent.push(Math.cos(a) * 14, Math.sin(a) * 14);
      }
      g.poly(pent).fill({ color: patchCol });
      // 5 mảng ngũ giác quanh viền + đường chỉ nối
      for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const ax = Math.cos(a) * 14;
        const ay = Math.sin(a) * 14;
        const bx = Math.cos(a) * 34;
        const by = Math.sin(a) * 34;
        g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 2.5, color: OUTLINE });
        g.circle(Math.cos(a) * 36, Math.sin(a) * 36, 9).fill({ color: patchCol });
      }
      // Đổ bóng khối cầu nhẹ
      g.arc(0, 0, 38, 0.25, Math.PI * 0.92).stroke({ width: 6, color: 0x0f172a, alpha: 0.14 });
      break;
    }
  }

  // Hiệu ứng hào quang phát sáng tất định phía sau vật thể (glow: true)
  if (options.glow) {
    const glowG = new Graphics();
    const glowCol = parseHexColor(options.glowColor ?? options.color, 0x38bdf8);
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.6 * speed);
    glowG.circle(0, 0, 96 + pulse * 14).fill({ color: glowCol, alpha: 0.14 + pulse * 0.08 });
    glowG.circle(0, 0, 66 + pulse * 8).fill({ color: glowCol, alpha: 0.22 + pulse * 0.12 });
    glowG.circle(0, 0, 40 + pulse * 4).fill({ color: 0xffffff, alpha: 0.16 + pulse * 0.1 });
    // 6 tia sáng lấp lánh xoay chậm quanh vật thể phát sáng
    for (let i = 0; i < 6; i += 1) {
      const a = timeSec * 1.1 * speed + (i * Math.PI) / 3;
      const r1 = 56 + pulse * 8;
      const r2 = 84 + pulse * 14;
      glowG
        .moveTo(Math.cos(a) * r1, Math.sin(a) * r1)
        .lineTo(Math.cos(a) * r2, Math.sin(a) * r2)
        .stroke({ width: 4, color: 0xfef08a, alpha: 0.45 + pulse * 0.35, cap: 'round' });
    }
    container.addChild(glowG);
  }

  if (options.stickerOutline) {
    const stickerWrap = new Container();
    const stickerFilter = createStickerOutlineFilter(5.5, 0xffffff);
    if (stickerFilter) {
      stickerWrap.filters = [stickerFilter];
    }
    stickerWrap.addChild(g);
    container.addChild(stickerWrap);
  } else {
    container.addChild(g);
  }

  if (options.label?.trim()) {
    attachBottomLabel(container, options.label.trim(), parseHexColor(options.color, 0x38bdf8));
  }

  return container;
}
