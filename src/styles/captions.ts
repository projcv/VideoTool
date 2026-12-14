import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { CaptionStyle, TimelineWord } from '../shared/schemas';

export interface KaraokeCaptionParams {
  text: string;
  words: readonly TimelineWord[];
  timeMs: number;
  stylePreset: CaptionStyle;
  stageWidth: number;
  safeBottom: number;
}

interface MeasuredWord {
  word: TimelineWord;
  width: number;
  height: number;
  isActive: boolean;
  isSpoken: boolean;
}

/**
 * Dựng phụ đề Karaoke tiếng Việt đồng bộ từng từ nằm chắc chắn bên trên vùng an toàn 20% đáy.
 * Hiển thị theo cửa sổ tối đa 2 dòng ngắn (<= 7 từ/cửa sổ) để luôn rõ nét trên Shorts/TikTok/Reels.
 */
export function buildKaraokeCaptionContainer(
  params: KaraokeCaptionParams,
): { container: Container; overflow: boolean } {
  const container = new Container();
  const maxBoxW = 900;
  const maxTextW = maxBoxW - 64;
  const centerX = params.stageWidth / 2;

  const words = params.words;
  const activeIdx = Math.max(
    0,
    words.findIndex((w) => params.timeMs >= w.startMs && params.timeMs < w.endMs),
  );
  const effectiveActiveIdx =
    words.length > 0 && params.timeMs >= (words[words.length - 1]?.endMs ?? 0)
      ? words.length - 1
      : activeIdx;

  // Chia câu dài thành các cụm 6-8 từ để đọc cực nhanh & không bao giờ tràn chiều cao an toàn
  const pageSize = 7;
  const pageIdx = Math.floor(effectiveActiveIdx / pageSize);
  const pageStart = pageIdx * pageSize;
  const visibleWords = words.slice(pageStart, Math.min(words.length, pageStart + pageSize));

  let fontSize = 46;
  let overflow = false;
  let laidOutRows: MeasuredWord[][] = [];
  let rowHeight = 58;
  const spaceW = 14;

  while (fontSize >= 30) {
    const measureStyle = new TextStyle({
      fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
      fontSize,
      fontWeight: '800',
      fill: 0xffffff,
      stroke: { color: 0x0b0e14, width: 9, join: 'round' },
    });

    const hasDom = typeof document !== 'undefined';
    const measured: MeasuredWord[] = visibleWords.map((w, localIdx) => {
      const globalIdx = pageStart + localIdx;
      let width = Math.max(fontSize * 0.65, w.text.length * fontSize * 0.56);
      let height = Math.round(fontSize * 1.25);
      if (hasDom) {
        const probe = new Text({ text: w.text, style: measureStyle });
        width = probe.width;
        height = probe.height;
        probe.destroy();
      }
      return {
        word: w,
        width,
        height,
        isActive: globalIdx === effectiveActiveIdx,
        isSpoken: globalIdx < effectiveActiveIdx,
      };
    });

    const rows: MeasuredWord[][] = [];
    let currentRow: MeasuredWord[] = [];
    let currentW = 0;

    for (const item of measured) {
      const addW = currentRow.length === 0 ? item.width : spaceW + item.width;
      if (currentRow.length > 0 && currentW + addW > maxTextW) {
        rows.push(currentRow);
        currentRow = [item];
        currentW = item.width;
      } else {
        currentRow.push(item);
        currentW += addW;
      }
    }
    if (currentRow.length > 0) rows.push(currentRow);

    rowHeight = Math.round(fontSize * 1.34);
    const totalH = rows.length * rowHeight;
    if (totalH <= 160 || fontSize === 30) {
      laidOutRows = rows;
      if (totalH > 160) overflow = true;
      break;
    }
    fontSize -= 2;
  }

  const maxRowW = laidOutRows.reduce((best, row) => {
    const rowW =
      row.reduce((sum, item) => sum + item.width, 0) + Math.max(0, row.length - 1) * spaceW;
    return Math.max(best, rowW);
  }, 240);

  const boxW = Math.min(maxBoxW, maxRowW + 64);
  const boxH = laidOutRows.length * rowHeight + 34;
  const boxY = params.safeBottom - boxH - 18;

  // Khung nền bán trong suốt giữ tương phản cao trên mọi nền sáng/tối
  const bg = new Graphics();
  bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, 22)
    .fill({ color: 0x0b0e14, alpha: 0.72 })
    .stroke({ width: 2, color: 0x334155, alpha: 0.65 });
  container.addChild(bg);

  laidOutRows.forEach((row, rIdx) => {
    const rowW =
      row.reduce((sum, item) => sum + item.width, 0) + Math.max(0, row.length - 1) * spaceW;
    let cursorX = centerX - rowW / 2;
    const rowY = boxY + 17 + rIdx * rowHeight;

    for (const item of row) {
      const fillColor = item.isActive
        ? 0xfde047
        : item.word.emphasis
          ? 0x38bdf8
          : item.isSpoken
            ? 0xffffff
            : 0xcbd5e1;

      if (item.isActive) {
        const hl = new Graphics();
        hl.roundRect(cursorX - 8, rowY - 3, item.width + 16, rowHeight - 4, 12).fill({
          color: 0x2563eb,
          alpha: 0.55,
        });
        container.addChild(hl);
      }

      const wordText = new Text({
        text: item.word.text,
        style: new TextStyle({
          fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
          fontSize,
          fontWeight: '800',
          fill: fillColor,
          stroke: { color: 0x0b0e14, width: item.isActive ? 10 : 8, join: 'round' },
        }),
      });
      wordText.anchor.set(0.5, 0.5);
      wordText.x = cursorX + item.width / 2;
      wordText.y = rowY + (rowHeight - 6) / 2;
      if (item.isActive) {
        wordText.scale.set(1.07);
      }
      container.addChild(wordText);
      cursorX += item.width + spaceW;
    }
  });

  return { container, overflow };
}
