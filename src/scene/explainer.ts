import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { ExplainerBlock } from '../shared/schemas';
import type { ExplainerStyleTheme } from '../styles/types';

const DEFAULT_COLORS = [0x38bdf8, 0x22c55e, 0xf59e0b, 0xec4899, 0xa855f7];
const FONT_UI = 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif';
const FONT_MONO = 'JetBrains Mono, monospace';

function parseColor(
  hex: string | undefined,
  fallbackIdx: number,
  seriesPalette: readonly number[],
  preferThemePalette: boolean,
): number {
  if (preferThemePalette && seriesPalette.length > 0) {
    return seriesPalette[fallbackIdx % seriesPalette.length]!;
  }
  if (!hex) return (seriesPalette[fallbackIdx % seriesPalette.length] ?? DEFAULT_COLORS[fallbackIdx % DEFAULT_COLORS.length])!;
  return parseInt(hex.replace('#', ''), 16);
}

function easeOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - k, 3);
}

function formatNumberVi(value: number): string {
  const isInt = Math.abs(value - Math.round(value)) < 0.05;
  return isInt ? Math.round(value).toLocaleString('vi-VN') : value.toFixed(1).replace('.', ',');
}

/**
 * Returns true only when an ExplainerBlock carries intentional, non-empty authored content
 * (a non-empty title or at least one data item). Prevents blank/placeholder explainer cards.
 */
export function hasRenderableExplainerContent(block?: ExplainerBlock | null): block is ExplainerBlock {
  if (!block) return false;
  const hasTitle = typeof block.title === 'string' && block.title.trim().length > 0;
  const hasItems = Array.isArray(block.items) && block.items.length > 0;
  return hasTitle || hasItems;
}

/**
 * Single authoritative gate deciding whether an explainer board may render.
 */
export function canRenderExplainerBoard(
  block: ExplainerBlock | null | undefined,
  allowExplainerBoard = true,
): block is ExplainerBlock {
  return Boolean(allowExplainerBoard && hasRenderableExplainerContent(block));
}

/**
 * Dựng khối đồ họa giải thích nguyên lý chuyển động hoàn toàn tất định bằng PixiJS v8
 * (counter, bar-chart, flow-steps, compare) — chỉ phụ thuộc vào shotLocalTimeMs và shotDurationMs.
 * Khi theme === undefined (look classic), giữ nguyên 100% màu sắc & hình học gốc.
 * Nếu `allowExplainerBoard === false` hoặc `block` rỗng, trả về Container rỗng (0 phần tử).
 */
export function buildExplainerGraphic(params: {
  block: ExplainerBlock;
  shotLocalTimeMs: number;
  shotDurationMs: number;
  hasCharacters: boolean;
  theme?: ExplainerStyleTheme;
  allowExplainerBoard?: boolean;
}): Container {
  const { block, shotLocalTimeMs, shotDurationMs, hasCharacters, theme, allowExplainerBoard = true } = params;
  const container = new Container();
  if (!canRenderExplainerBoard(block, allowExplainerBoard)) {
    return container;
  }

  const cardFill = theme?.cardFill ?? 0x0f172a;
  const cardAlpha = theme?.cardAlpha ?? 0.94;
  const cardBorder = theme?.cardBorder ?? 0x38bdf8;
  const cardBorderAlpha = theme?.cardBorderAlpha ?? 0.55;
  const cardRadius = theme?.cardRadius ?? 28;
  const shadowColor = theme?.shadowColor ?? 0x020617;
  const shadowAlpha = theme?.shadowAlpha ?? 0.32;
  const titleColor = theme?.titleColor ?? 0xf8fafc;
  const labelColor = theme?.labelColor ?? 0xe2e8f0;
  const subLabelColor = theme ? theme.labelColor : 0xcbd5e1;
  const trackFill = theme?.trackFill ?? 0x1e293b;
  const seriesPalette = theme?.seriesColors ?? DEFAULT_COLORS;
  const fontUi = theme?.fontUi ?? FONT_UI;
  const fontMono = theme?.fontMono ?? FONT_MONO;
  const isLightCard = cardFill > 0x999999;
  const stepBoxFill = isLightCard ? 0xf3ead3 : trackFill;
  const stepBorderIdle = isLightCard ? 0x94a3b8 : 0x334155;
  const stepNumFill = isLightCard ? 0xffffff : 0x0f172a;

  const cardW = 920;
  const cardH = hasCharacters ? 380 : 590;
  const cardX = (1080 - cardW) / 2;
  // Đặt cân giữa khi cảnh không có nhân vật, hoặc nằm gọn giữa bong bóng thoại và đầu nhân vật khi có người
  const cardY = hasCharacters ? 550 : 620;

  const entryT = easeOutCubic(Math.min(1, shotLocalTimeMs / 320));
  const progress = Math.max(0, Math.min(1, shotLocalTimeMs / Math.max(1200, shotDurationMs * 0.72)));

  // Khung bảng thuyết trình (classic giữ nguyên hoàn toàn tham số gốc)
  const bg = new Graphics();
  bg.roundRect(cardX + 8, cardY + 12, cardW, cardH, cardRadius).fill({ color: shadowColor, alpha: shadowAlpha });
  bg.roundRect(cardX, cardY, cardW, cardH, cardRadius)
    .fill({ color: cardFill, alpha: cardAlpha })
    .stroke({ width: 4, color: cardBorder, alpha: cardBorderAlpha });

  // Lưới tọa độ bên trong bảng cho phong cách diagram-math
  if (theme?.showGrid) {
    const gridColor = theme.gridColor ?? 0x29abca;
    const step = 46;
    for (let gx = cardX + step; gx < cardX + cardW - 12; gx += step) {
      bg.moveTo(gx, cardY + 12)
        .lineTo(gx, cardY + cardH - 12)
        .stroke({ width: 1, color: gridColor, alpha: 0.14 });
    }
    for (let gy = cardY + step; gy < cardY + cardH - 12; gy += step) {
      bg.moveTo(cardX + 12, gy)
        .lineTo(cardX + cardW - 12, gy)
        .stroke({ width: 1, color: gridColor, alpha: 0.14 });
    }
  }
  container.addChild(bg);

  // Tiêu đề khối nguyên lý
  const titleText = new Text({
    text: block.title.normalize('NFC'),
    style: new TextStyle({
      fontFamily: fontUi,
      fontSize: 34,
      fontWeight: '700',
      fill: titleColor,
      wordWrap: true,
      wordWrapWidth: cardW - 72,
    }),
  });
  titleText.x = cardX + 36;
  titleText.y = cardY + 28;
  container.addChild(titleText);

  const bodyTop = cardY + 34 + Math.max(46, titleText.height) + 18;
  const bodyH = cardY + cardH - bodyTop - 32;
  const bodyX = cardX + 36;
  const bodyW = cardW - 72;

  const g = new Graphics();
  container.addChild(g);

  if (block.type === 'counter') {
    const item = block.items[0]!;
    const color = parseColor(item.color, 0, seriesPalette, Boolean(theme));
    const animT = easeOutCubic(progress);
    const currentVal = item.value * animT;
    const suffix = block.unit ? ` ${block.unit}` : '';

    const bigNum = new Text({
      text: `${formatNumberVi(currentVal)}${suffix}`,
      style: new TextStyle({
        fontFamily: fontMono,
        fontSize: hasCharacters ? 78 : 96,
        fontWeight: '700',
        fill: color,
      }),
    });
    bigNum.anchor.set(0.5, 0.5);
    bigNum.x = cardX + cardW / 2;
    bigNum.y = bodyTop + bodyH * 0.38;
    container.addChild(bigNum);

    const subLabel = new Text({
      text: item.label.normalize('NFC'),
      style: new TextStyle({
        fontFamily: fontUi,
        fontSize: 30,
        fontWeight: '600',
        fill: subLabelColor,
      }),
    });
    subLabel.anchor.set(0.5, 0);
    subLabel.x = cardX + cardW / 2;
    subLabel.y = bodyTop + bodyH * 0.62;
    container.addChild(subLabel);

    // Thanh tiến trình chạy theo số liệu
    const barY = bodyTop + bodyH - 26;
    g.roundRect(bodyX + 40, barY, bodyW - 80, 22, 11).fill({ color: trackFill });
    g.roundRect(bodyX + 40, barY, Math.max(22, (bodyW - 80) * animT), 22, 11).fill({ color });
  } else if (block.type === 'bar-chart') {
    const maxVal = Math.max(1, ...block.items.map((i) => Math.abs(i.value)));
    const rowCount = block.items.length;
    const rowH = Math.min(96, Math.floor(bodyH / Math.max(1, rowCount)));
    const barMaxW = bodyW - 24;

    block.items.forEach((item, idx) => {
      const color = parseColor(item.color, idx, seriesPalette, Boolean(theme));
      const localDelay = idx * 0.14;
      const localT = easeOutCubic((progress - localDelay) / Math.max(0.25, 1 - localDelay));
      const ratio = Math.min(1, Math.abs(item.value) / maxVal) * localT;
      const y = bodyTop + idx * rowH;

      const labelNode = new Text({
        text: item.label.normalize('NFC'),
        style: new TextStyle({
          fontFamily: fontUi,
          fontSize: 26,
          fontWeight: '600',
          fill: labelColor,
        }),
      });
      labelNode.x = bodyX;
      labelNode.y = y;
      container.addChild(labelNode);

      const valText = new Text({
        text: `${formatNumberVi(item.value * localT)}${block.unit ? ` ${block.unit}` : ''}`,
        style: new TextStyle({
          fontFamily: fontMono,
          fontSize: 26,
          fontWeight: '700',
          fill: color,
        }),
      });
      valText.anchor.set(1, 0);
      valText.x = bodyX + barMaxW;
      valText.y = y;
      container.addChild(valText);

      const trackY = y + 38;
      g.roundRect(bodyX, trackY, barMaxW, 24, 12).fill({ color: trackFill });
      if (ratio > 0.01) {
        g.roundRect(bodyX, trackY, Math.max(20, barMaxW * ratio), 24, 12).fill({ color });
      }
    });
  } else if (block.type === 'flow-steps') {
    const count = block.items.length;
    const gap = 24;
    const stepH = Math.min(118, Math.floor((bodyH - gap * (count - 1)) / Math.max(1, count)));

    block.items.forEach((item, idx) => {
      const color = parseColor(item.color, idx, seriesPalette, Boolean(theme));
      const stepThreshold = idx / Math.max(1, count);
      const stepT = easeOutCubic((progress - stepThreshold * 0.7) / 0.32);
      const isLit = stepT > 0.15;
      const y = bodyTop + idx * (stepH + gap);

      if (idx > 0) {
        const arrowTop = y - gap + 2;
        const arrowBot = y - 4;
        const cx = bodyX + 46;
        g.moveTo(cx, arrowTop)
          .lineTo(cx, arrowBot)
          .stroke({ width: 5, color: isLit ? color : stepBorderIdle, alpha: isLit ? 1 : 0.5 });
        g.poly([cx - 10, arrowBot - 8, cx + 10, arrowBot - 8, cx, arrowBot + 2]).fill({
          color: isLit ? color : stepBorderIdle,
        });
      }

      const slideX = (1 - stepT) * 44;
      const boxAlpha = 0.28 + 0.72 * stepT;

      g.roundRect(bodyX + slideX, y, bodyW, stepH, Math.min(18, cardRadius))
        .fill({ color: stepBoxFill, alpha: boxAlpha })
        .stroke({ width: 3.5, color: isLit ? color : stepBorderIdle, alpha: boxAlpha });

      g.circle(bodyX + slideX + 46, y + stepH / 2, 26).fill({ color, alpha: boxAlpha });

      const numTxt = new Text({
        text: `0${idx + 1}`,
        style: new TextStyle({
          fontFamily: fontMono,
          fontSize: 24,
          fontWeight: '700',
          fill: stepNumFill,
        }),
      });
      numTxt.anchor.set(0.5);
      numTxt.x = bodyX + slideX + 46;
      numTxt.y = y + stepH / 2;
      numTxt.alpha = boxAlpha;
      container.addChild(numTxt);

      const stepTxt = new Text({
        text: item.label.normalize('NFC'),
        style: new TextStyle({
          fontFamily: fontUi,
          fontSize: 29,
          fontWeight: '600',
          fill: titleColor,
          wordWrap: true,
          wordWrapWidth: bodyW - 120,
        }),
      });
      stepTxt.anchor.set(0, 0.5);
      stepTxt.x = bodyX + slideX + 92;
      stepTxt.y = y + stepH / 2;
      stepTxt.alpha = boxAlpha;
      container.addChild(stepTxt);
    });
  } else if (block.type === 'compare') {
    const pair = block.items.slice(0, 2);
    const colGap = 28;
    const colW = (bodyW - colGap) / 2;
    const maxVal = Math.max(1, ...pair.map((p) => Math.abs(p.value)));

    pair.forEach((item, idx) => {
      const color = parseColor(item.color, idx, seriesPalette, Boolean(theme));
      const localT = easeOutCubic((progress - idx * 0.2) / 0.65);
      const x = bodyX + idx * (colW + colGap);

      g.roundRect(x, bodyTop, colW, bodyH, Math.min(20, cardRadius))
        .fill({ color: stepBoxFill, alpha: 0.85 })
        .stroke({ width: 3.5, color, alpha: 0.4 + 0.6 * localT });

      const meterH = Math.max(24, (bodyH - 170) * (Math.abs(item.value) / maxVal) * localT);
      const meterBottom = bodyTop + bodyH - 86;
      g.roundRect(x + colW / 2 - 42, meterBottom - meterH, 84, meterH, 14).fill({ color, alpha: 0.9 });

      const valNode = new Text({
        text: `${formatNumberVi(item.value * localT)}${block.unit ? ` ${block.unit}` : ''}`,
        style: new TextStyle({
          fontFamily: fontMono,
          fontSize: 44,
          fontWeight: '700',
          fill: color,
        }),
      });
      valNode.anchor.set(0.5, 1);
      valNode.x = x + colW / 2;
      valNode.y = meterBottom - meterH - 12;
      container.addChild(valNode);

      const lblNode = new Text({
        text: item.label.normalize('NFC'),
        style: new TextStyle({
          fontFamily: fontUi,
          fontSize: 24,
          fontWeight: '600',
          fill: labelColor,
          align: 'center',
          wordWrap: true,
          wordWrapWidth: colW - 32,
        }),
      });
      lblNode.anchor.set(0.5, 0);
      lblNode.x = x + colW / 2;
      lblNode.y = bodyTop + bodyH - 72;
      container.addChild(lblNode);
    });
  }

  container.pivot.set(1080 / 2, cardY + cardH / 2);
  container.position.set(1080 / 2, cardY + cardH / 2);
  container.scale.set(0.92 + 0.08 * entryT);
  container.alpha = entryT;

  return container;
}
