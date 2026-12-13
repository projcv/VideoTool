import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { ExplainerBlock } from '../shared/schemas';

const DEFAULT_COLORS = [0x38bdf8, 0x22c55e, 0xf59e0b, 0xec4899, 0xa855f7];
const FONT_UI = 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif';
const FONT_MONO = 'JetBrains Mono, monospace';

function parseColor(hex: string | undefined, fallbackIdx: number): number {
  if (!hex) return DEFAULT_COLORS[fallbackIdx % DEFAULT_COLORS.length]!;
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
 * Dựng khối đồ họa giải thích nguyên lý chuyển động hoàn toàn tất định bằng PixiJS v8
 * (counter, bar-chart, flow-steps, compare) — chỉ phụ thuộc vào shotLocalTimeMs và shotDurationMs.
 */
export function buildExplainerGraphic(params: {
  block: ExplainerBlock;
  shotLocalTimeMs: number;
  shotDurationMs: number;
  hasCharacters: boolean;
}): Container {
  const { block, shotLocalTimeMs, shotDurationMs, hasCharacters } = params;
  const container = new Container();

  const cardW = 920;
  const cardH = hasCharacters ? 380 : 590;
  const cardX = (1080 - cardW) / 2;
  // Đặt cân giữa khi cảnh không có nhân vật, hoặc nằm gọn giữa bong bóng thoại và đầu nhân vật khi có người
  const cardY = hasCharacters ? 550 : 620;

  const entryT = easeOutCubic(Math.min(1, shotLocalTimeMs / 320));
  const progress = Math.max(0, Math.min(1, shotLocalTimeMs / Math.max(1200, shotDurationMs * 0.72)));

  // Khung bảng thuyết trình tối sắc nét nổi bật số liệu
  const bg = new Graphics();
  bg.roundRect(cardX + 8, cardY + 12, cardW, cardH, 28).fill({ color: 0x020617, alpha: 0.32 });
  bg.roundRect(cardX, cardY, cardW, cardH, 28)
    .fill({ color: 0x0f172a, alpha: 0.94 })
    .stroke({ width: 4, color: 0x38bdf8, alpha: 0.55 });
  container.addChild(bg);

  // Tiêu đề khối nguyên lý
  const titleText = new Text({
    text: block.title,
    style: new TextStyle({
      fontFamily: FONT_UI,
      fontSize: 34,
      fontWeight: '700',
      fill: 0xf8fafc,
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
    const color = parseColor(item.color, 0);
    const animT = easeOutCubic(progress);
    const currentVal = item.value * animT;
    const suffix = block.unit ? ` ${block.unit}` : '';

    const bigNum = new Text({
      text: `${formatNumberVi(currentVal)}${suffix}`,
      style: new TextStyle({
        fontFamily: FONT_MONO,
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
      text: item.label,
      style: new TextStyle({
        fontFamily: FONT_UI,
        fontSize: 30,
        fontWeight: '600',
        fill: 0xcbd5e1,
      }),
    });
    subLabel.anchor.set(0.5, 0);
    subLabel.x = cardX + cardW / 2;
    subLabel.y = bodyTop + bodyH * 0.62;
    container.addChild(subLabel);

    // Thanh tiến trình chạy theo số liệu
    const barY = bodyTop + bodyH - 26;
    g.roundRect(bodyX + 40, barY, bodyW - 80, 22, 11).fill({ color: 0x1e293b });
    g.roundRect(bodyX + 40, barY, Math.max(22, (bodyW - 80) * animT), 22, 11).fill({ color });
  } else if (block.type === 'bar-chart') {
    const maxVal = Math.max(1, ...block.items.map((i) => Math.abs(i.value)));
    const rowCount = block.items.length;
    const rowH = Math.min(96, Math.floor(bodyH / Math.max(1, rowCount)));
    const barMaxW = bodyW - 24;

    block.items.forEach((item, idx) => {
      const color = parseColor(item.color, idx);
      // Các cột chạy nối tiếp nhau mượt mà theo thời gian
      const localDelay = idx * 0.14;
      const localT = easeOutCubic((progress - localDelay) / Math.max(0.25, 1 - localDelay));
      const ratio = Math.min(1, Math.abs(item.value) / maxVal) * localT;
      const y = bodyTop + idx * rowH;

      const labelNode = new Text({
        text: item.label,
        style: new TextStyle({
          fontFamily: FONT_UI,
          fontSize: 26,
          fontWeight: '600',
          fill: 0xe2e8f0,
        }),
      });
      labelNode.x = bodyX;
      labelNode.y = y;
      container.addChild(labelNode);

      const valText = new Text({
        text: `${formatNumberVi(item.value * localT)}${block.unit ? ` ${block.unit}` : ''}`,
        style: new TextStyle({
          fontFamily: FONT_MONO,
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
      g.roundRect(bodyX, trackY, barMaxW, 24, 12).fill({ color: 0x1e293b });
      if (ratio > 0.01) {
        g.roundRect(bodyX, trackY, Math.max(20, barMaxW * ratio), 24, 12).fill({ color });
      }
    });
  } else if (block.type === 'flow-steps') {
    const count = block.items.length;
    const gap = 24;
    const stepH = Math.min(118, Math.floor((bodyH - gap * (count - 1)) / Math.max(1, count)));

    block.items.forEach((item, idx) => {
      const color = parseColor(item.color, idx);
      const stepThreshold = idx / Math.max(1, count);
      const stepT = easeOutCubic((progress - stepThreshold * 0.7) / 0.32);
      const isLit = stepT > 0.15;
      const y = bodyTop + idx * (stepH + gap);

      // Mũi tên nối từ bước trước xuống bước sau
      if (idx > 0) {
        const arrowTop = y - gap + 2;
        const arrowBot = y - 4;
        const cx = bodyX + 46;
        g.moveTo(cx, arrowTop)
          .lineTo(cx, arrowBot)
          .stroke({ width: 5, color: isLit ? color : 0x334155, alpha: isLit ? 1 : 0.5 });
        g.poly([cx - 10, arrowBot - 8, cx + 10, arrowBot - 8, cx, arrowBot + 2]).fill({
          color: isLit ? color : 0x334155,
        });
      }

      // Thẻ bước quy trình trượt nhẹ từ trái vào khi tới lượt
      const slideX = (1 - stepT) * 44;
      const boxAlpha = 0.28 + 0.72 * stepT;

      g.roundRect(bodyX + slideX, y, bodyW, stepH, 18)
        .fill({ color: 0x1e293b, alpha: boxAlpha })
        .stroke({ width: 3.5, color: isLit ? color : 0x334155, alpha: boxAlpha });

      // Vòng tròn số thứ tự bước
      g.circle(bodyX + slideX + 46, y + stepH / 2, 26).fill({ color, alpha: boxAlpha });

      const numTxt = new Text({
        text: `0${idx + 1}`,
        style: new TextStyle({
          fontFamily: FONT_MONO,
          fontSize: 24,
          fontWeight: '700',
          fill: 0x0f172a,
        }),
      });
      numTxt.anchor.set(0.5);
      numTxt.x = bodyX + slideX + 46;
      numTxt.y = y + stepH / 2;
      numTxt.alpha = boxAlpha;
      container.addChild(numTxt);

      const stepTxt = new Text({
        text: item.label,
        style: new TextStyle({
          fontFamily: FONT_UI,
          fontSize: 29,
          fontWeight: '600',
          fill: 0xf8fafc,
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
      const color = parseColor(item.color, idx);
      const localT = easeOutCubic((progress - idx * 0.2) / 0.65);
      const x = bodyX + idx * (colW + colGap);

      g.roundRect(x, bodyTop, colW, bodyH, 20)
        .fill({ color: 0x1e293b, alpha: 0.85 })
        .stroke({ width: 3.5, color, alpha: 0.4 + 0.6 * localT });

      // Cột trực quan bên trong mỗi vế so sánh
      const meterH = Math.max(24, (bodyH - 170) * (Math.abs(item.value) / maxVal) * localT);
      const meterBottom = bodyTop + bodyH - 86;
      g.roundRect(x + colW / 2 - 42, meterBottom - meterH, 84, meterH, 14).fill({ color, alpha: 0.9 });

      const valNode = new Text({
        text: `${formatNumberVi(item.value * localT)}${block.unit ? ` ${block.unit}` : ''}`,
        style: new TextStyle({
          fontFamily: FONT_MONO,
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
        text: item.label,
        style: new TextStyle({
          fontFamily: FONT_UI,
          fontSize: 24,
          fontWeight: '600',
          fill: 0xe2e8f0,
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
