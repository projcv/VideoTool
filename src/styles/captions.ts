import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { getSafeZoneLayout } from '../layout/safeZones';
import type { CaptionStyle, TimelineWord } from '../shared/schemas';

export interface KaraokeCaptionParams {
  text: string;
  words: readonly TimelineWord[];
  timeMs: number;
  stylePreset: CaptionStyle;
  stageWidth: number;
  stageHeight?: number;
  safeBottom: number;
  /** Tâm dọc mục tiêu cho phụ đề hiển thị ở chính giữa khung hình */
  centerY?: number;
  safeTop?: number;
  /** Số từ tối đa mỗi beat theo pack.captions.maxWordsPerBeat (mặc định 7) */
  maxWordsPerBeat?: number;
  /** Viết hoa toàn bộ phụ đề theo pack.captions.uppercase */
  uppercase?: boolean;
  /** Vùng an toàn đáy theo phần trăm chiều cao (pack.captions.safeZoneBottomPct) */
  safeZoneBottomPct?: number;
}

export interface KaraokePageSlice {
  startIdx: number;
  endIdx: number; // exclusive
}

interface MeasuredWord {
  word: TimelineWord;
  displayText: string;
  width: number;
  height: number;
  isActive: boolean;
  isSpoken: boolean;
}

const VI_TRAILING_CONNECTORS = new Set([
  'và',
  'của',
  'là',
  'với',
  'nhưng',
  'để',
  'tại',
  'trong',
  'hoặc',
  'thì',
  'mà',
  'về',
  'khi',
  'nếu',
  'cho',
  'từ',
  'đến',
  'bằng',
  'vì',
  'như',
  'rằng',
  'còn',
]);

function normalizeViToken(token: string): string {
  return token
    .trim()
    .toLowerCase()
    .replace(/^[.,!?;:…"'()[\]]+|[.,!?;:…"'()[\]]+$/g, '');
}

/**
 * Chia danh sách từ tiếng Việt thành các cụm theo `targetSize` (1–3 từ cho nhịp Sticker/Shorts hoặc 5–7 từ cho kể chuyện),
 * tránh ngắt dòng/cụm ngay sau từ nối phổ biến ("và", "của", "là", "với", "nhưng", "để", "tại", "trong"...).
 */
export function partitionKaraokePages(
  words: readonly TimelineWord[],
  targetSize = 7,
): KaraokePageSlice[] {
  if (words.length === 0) return [];
  const safeTarget = Math.max(1, Math.round(targetSize));
  const pages: KaraokePageSlice[] = [];
  let cursor = 0;

  while (cursor < words.length) {
    const remaining = words.length - cursor;
    if (remaining <= safeTarget) {
      pages.push({ startIdx: cursor, endIdx: words.length });
      break;
    }

    let end = cursor + safeTarget;
    if (safeTarget >= 4) {
      // Ưu tiên ngắt sớm tại dấu câu mạnh (, ; . ! ?) trong phạm vi 4..safeTarget từ
      let punctuatedEnd = -1;
      for (let i = Math.min(words.length - 1, cursor + safeTarget - 1); i >= cursor + 3; i -= 1) {
        if (/[,;:.!?…]$/.test(words[i]?.text ?? '')) {
          punctuatedEnd = i + 1;
          break;
        }
      }
      if (punctuatedEnd > cursor + 3 && words.length - punctuatedEnd >= 2) {
        end = punctuatedEnd;
      } else {
        // Nếu từ cuối của cụm là từ nối tiếng Việt -> lùi lại để tránh từ mồ côi
        let lastNorm = normalizeViToken(words[end - 1]?.text ?? '');
        while (end - cursor > 4 && VI_TRAILING_CONNECTORS.has(lastNorm)) {
          end -= 1;
          lastNorm = normalizeViToken(words[end - 1]?.text ?? '');
        }
        // Tránh để lại đúng 1 từ lẻ loi ở trang cuối
        if (words.length - end === 1 && end - cursor >= 5) {
          end -= 1;
        }
      }
    } else if (safeTarget >= 2) {
      // Nhịp ngắn 2–3 từ: tôn trọng dấu câu mạnh trong phạm vi hiện tại
      for (let i = cursor; i < end - 1; i += 1) {
        if (/[.!?…]$/.test(words[i]?.text ?? '')) {
          end = i + 1;
          break;
        }
      }
    }

    pages.push({ startIdx: cursor, endIdx: end });
    cursor = end;
  }

  return pages;
}

/**
 * Tính vùng ngang an toàn cho phụ đề (9:16 lề 16% hai bên tránh nút Shorts/TikTok; 16:9 lề 12%).
 */
export function getCaptionSafeHorizontalBounds(
  stageWidth: number,
  stageHeight = 1920,
  safeZoneBottomPct?: number,
): {
  leftX: number;
  rightX: number;
  maxBoxW: number;
  centerX: number;
} {
  const layout = getSafeZoneLayout(stageWidth, stageHeight, { safeZoneBottomPct });
  const leftX = layout.captionBand.x;
  const rightX = layout.captionBand.x + layout.captionBand.width;
  const maxBoxW = Math.max(320, rightX - leftX);
  const centerX = Math.round((leftX + rightX) / 2);
  return { leftX, rightX, maxBoxW, centerX };
}

/**
 * Dựng phụ đề Karaoke tiếng Việt đồng bộ từng từ nằm chắc chắn bên trên vùng an toàn đáy
 * (20–26% theo pack) và tránh dải icon 16% cạnh phải của YouTube Shorts / TikTok / Reels.
 */
export function buildKaraokeCaptionContainer(
  params: KaraokeCaptionParams,
): { container: Container; overflow: boolean } {
  const container = new Container();
  const safeHoriz = getCaptionSafeHorizontalBounds(
    params.stageWidth,
    params.stageHeight ?? 1920,
    params.safeZoneBottomPct,
  );
  const maxBoxW = safeHoriz.maxBoxW;
  const maxTextW = maxBoxW - 60;
  const centerX = safeHoriz.centerX;

  const words = params.words;
  const foundIdx = words.findIndex((w) => params.timeMs >= w.startMs && params.timeMs < w.endMs);
  const effectiveActiveIdx =
    foundIdx >= 0
      ? foundIdx
      : words.length > 0 && params.timeMs >= (words[words.length - 1]?.endMs ?? 0)
        ? words.length - 1
        : 0;

  const maxWordsPerBeat = params.maxWordsPerBeat ?? 7;
  const pages = partitionKaraokePages(words, maxWordsPerBeat);
  const currentPage =
    pages.find((p) => effectiveActiveIdx >= p.startIdx && effectiveActiveIdx < p.endIdx) ??
    pages[0] ?? { startIdx: 0, endIdx: words.length };
  const pageStart = currentPage.startIdx;
  const visibleWords = words.slice(currentPage.startIdx, currentPage.endIdx);

  let fontSize = maxWordsPerBeat <= 3 ? 48 : 44;
  let overflow = false;
  let laidOutRows: MeasuredWord[][] = [];
  let rowHeight = 56;
  const spaceW = 13;

  while (fontSize >= 28) {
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
      const nfcWord = w.text.normalize('NFC');
      const displayText = params.uppercase ? nfcWord.toLocaleUpperCase('vi-VN') : nfcWord;
      let width = Math.max(fontSize * 0.65, displayText.length * fontSize * 0.56);
      let height = Math.round(fontSize * 1.25);
      if (hasDom) {
        const probe = new Text({ text: displayText, style: measureStyle });
        width = probe.width;
        height = probe.height;
        probe.destroy();
      }
      return {
        word: w,
        displayText,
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
    if (totalH <= 160 || fontSize === 28) {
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

  const safeLayout = getSafeZoneLayout(params.stageWidth, params.stageHeight ?? 1920, {
    safeZoneBottomPct: params.safeZoneBottomPct,
  });
  const boxW = Math.min(maxBoxW, maxRowW + 60);
  const boxH = laidOutRows.length * rowHeight + 32;
  const minBoxY = Math.max((params.safeTop ?? safeLayout.safeTop) + 20, safeLayout.captionBand.y);
  const maxBoxY = Math.min(params.safeBottom, safeLayout.captionBand.y + safeLayout.captionBand.height) - boxH - 12;
  const clampedMaxBoxY = Math.max(minBoxY, maxBoxY);
  const boxY =
    typeof params.centerY === 'number'
      ? Math.max(minBoxY, Math.min(clampedMaxBoxY, Math.round(params.centerY - boxH / 2)))
      : clampedMaxBoxY;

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
    const rowY = boxY + 16 + rIdx * rowHeight;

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
        text: item.displayText,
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
        // Nhịp pop-in 5 khung (~167ms) mượt & hoàn toàn tất định theo timeMs
        const elapsedMs = Math.max(0, params.timeMs - item.word.startMs);
        const popT = Math.min(1, elapsedMs / 167);
        const popScale = 1.0 + 0.08 * Math.sin(popT * Math.PI * 0.65);
        wordText.scale.set(popScale);
      }
      container.addChild(wordText);
      cursorX += item.width + spaceW;
    }
  });

  return { container, overflow };
}
