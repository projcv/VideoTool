import React from 'react';
import { spring, useVideoConfig } from 'remotion';
import { getRemotionCaptionBoxStyle } from '../layout/safeZones';
import type { PackCaptionPreset } from '../packs/types';
import type { CaptionStyle, TimelineLine } from '../shared/schemas';
import { partitionKaraokePages } from '../styles/captions';

export interface RemotionCaptionOverlayProps {
  activeLine: TimelineLine | null;
  timeMs: number;
  stylePreset: CaptionStyle;
  hasExplainer: boolean;
  stageWidth?: number;
  stageHeight?: number;
  /** Optional pack-driven caption configuration (maxWordsPerBeat, uppercase, safeZoneBottomPct, presetId) */
  packCaption?: Partial<PackCaptionPreset>;
}

function formatCaptionText(raw: string, uppercase: boolean): string {
  const nfc = raw.normalize('NFC');
  return uppercase ? nfc.toLocaleUpperCase('vi-VN') : nfc;
}

/**
 * Phụ đề đặt trong dải Safe Zone thống nhất (`src/layout/safeZones.ts`):
 * - 9:16: đọc `safeZoneBottomPct` từ `pack.captions` (~22%–26% cách đáy), tránh hẳn đạo cụ tiền cảnh & dải UI Shorts/TikTok.
 * - 16:9: 78%–92% chiều cao khung hình, tránh che nhân vật & thanh tiến độ YouTube.
 */
export const RemotionCaptionOverlay: React.FC<RemotionCaptionOverlayProps> = ({
  activeLine,
  timeMs,
  stylePreset,
  hasExplainer: _hasExplainer,
  stageWidth = 1080,
  stageHeight = 1920,
  packCaption,
}) => {
  const { fps } = useVideoConfig();

  if (!activeLine || !activeLine.text.trim()) {
    return null;
  }

  const effectivePreset: CaptionStyle = packCaption?.presetId ?? stylePreset;
  const maxWordsPerBeat = packCaption?.maxWordsPerBeat ?? 7;
  const uppercase = Boolean(packCaption?.uppercase);
  const safeZoneBottomPct = packCaption?.safeZoneBottomPct;

  const lineElapsedFrames = Math.max(0, ((timeMs - activeLine.startMs) / 1000) * fps);
  const enterSpring = spring({
    frame: lineElapsedFrames,
    fps,
    durationInFrames: Math.max(4, Math.round(fps * 0.22)),
    config: { damping: 16, stiffness: 230, mass: 0.65 },
  });

  const translateYOffset = (1 - enterSpring) * 16;
  const containerOpacity = Math.min(1, enterSpring * 1.4);

  const isKaraoke = effectivePreset === 'karaoke' && activeLine.words.length > 0;
  const isPaperTag = effectivePreset === 'paper-tag';
  const isMathPlate = effectivePreset === 'math-plate';
  const isBoldOutline = effectivePreset === 'bold-outline';
  const isMinimalBar = effectivePreset === 'minimal-bar';

  const safeCaptionStyle = getRemotionCaptionBoxStyle(stageWidth, stageHeight, {
    safeZoneBottomPct,
  });

  const wrapperStyle: React.CSSProperties = {
    position: 'absolute',
    left: safeCaptionStyle.leftPct,
    right: safeCaptionStyle.rightPct,
    bottom: safeCaptionStyle.bottomPct,
    maxHeight: safeCaptionStyle.maxHeightPx,
    transform: `translateY(${translateYOffset.toFixed(2)}px) scale(${(0.96 + 0.04 * enterSpring).toFixed(4)})`,
    transformOrigin: 'center bottom',
    opacity: containerOpacity,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-end',
    pointerEvents: 'none',
    zIndex: 30,
  };

  // Word-chunked beat display for karaoke OR short punchy uppercase packs (maxWordsPerBeat <= 4)
  if (isKaraoke || (activeLine.words.length > 0 && maxWordsPerBeat <= 4)) {
    const words = activeLine.words;
    const foundIdx = words.findIndex((w) => timeMs >= w.startMs && timeMs < w.endMs);
    const activeIdx =
      foundIdx >= 0
        ? foundIdx
        : words.length > 0 && timeMs >= (words[words.length - 1]?.endMs ?? 0)
          ? words.length - 1
          : 0;
    const pages = partitionKaraokePages(words, maxWordsPerBeat);
    const currentPage =
      pages.find((p) => activeIdx >= p.startIdx && activeIdx < p.endIdx) ??
      pages[0] ?? { startIdx: 0, endIdx: words.length };
    const visibleWords = words.slice(currentPage.startIdx, currentPage.endIdx);

    return (
      <div style={wrapperStyle}>
        <div
          style={{
            background: isBoldOutline
              ? 'rgba(11, 14, 20, 0.56)'
              : isPaperTag
                ? 'rgba(250, 243, 224, 0.96)'
                : isMathPlate
                  ? 'rgba(14, 14, 16, 0.92)'
                  : 'rgba(11, 14, 20, 0.74)',
            border: isPaperTag
              ? '4px solid #334155'
              : isMathPlate
                ? '3px solid rgba(41, 171, 202, 0.92)'
                : isBoldOutline
                  ? '2px solid rgba(254, 240, 138, 0.35)'
                  : '2px solid rgba(51, 65, 85, 0.75)',
            borderRadius: isPaperTag || isMathPlate ? 14 : 22,
            padding: maxWordsPerBeat <= 3 ? '14px 28px' : '14px 24px',
            boxShadow: isPaperTag
              ? '6px 8px 0 rgba(15, 23, 42, 0.3)'
              : '0 14px 36px rgba(2, 6, 23, 0.42)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            columnGap: 10,
            rowGap: 8,
            maxWidth: '100%',
            fontFamily: "'Be Vietnam Pro', 'Plus Jakarta Sans', sans-serif",
            fontSize: maxWordsPerBeat <= 3 ? 44 : 38,
            fontWeight: 800,
            letterSpacing: uppercase ? '0.02em' : undefined,
            lineHeight: 1.24,
            textAlign: 'center',
          }}
        >
          {visibleWords.map((word, localIdx) => {
            const globalIdx = currentPage.startIdx + localIdx;
            const isActive = globalIdx === activeIdx;
            const isSpoken = globalIdx < activeIdx;

            const wordElapsedFrames = isActive
              ? Math.max(0, ((timeMs - word.startMs) / 1000) * fps)
              : 0;
            const wordPop = isActive
              ? spring({
                  frame: wordElapsedFrames,
                  fps,
                  durationInFrames: Math.max(4, Math.round(fps * 0.16)),
                  config: { damping: 12, stiffness: 280, mass: 0.5 },
                })
              : 0;

            const scale = isActive ? 1 + wordPop * 0.1 : 1;
            const color = isPaperTag
              ? isActive
                ? '#b45309'
                : '#1e293b'
              : isActive
                ? '#fde047'
                : word.emphasis
                  ? '#38bdf8'
                  : isSpoken
                    ? '#ffffff'
                    : '#e2e8f0';

            return (
              <span
                key={`${globalIdx}-${word.text}`}
                style={{
                  display: 'inline-block',
                  padding: isActive && isKaraoke ? '2px 12px' : '2px 4px',
                  borderRadius: 12,
                  backgroundColor: isActive && isKaraoke ? 'rgba(37, 99, 235, 0.65)' : 'transparent',
                  color,
                  transform: `scale(${scale.toFixed(4)})`,
                  textShadow: isPaperTag
                    ? 'none'
                    : '0 3px 0 #0b0e14, -2px -2px 0 #0b0e14, 2px -2px 0 #0b0e14, -2px 2px 0 #0b0e14, 2px 2px 0 #0b0e14',
                }}
              >
                {formatCaptionText(word.text, uppercase)}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  let boxStyle: React.CSSProperties = {
    background: 'rgba(11, 14, 20, 0.84)',
    color: '#ffffff',
    borderRadius: 20,
    padding: '18px 28px',
    boxShadow: '0 12px 32px rgba(2, 6, 23, 0.4)',
  };

  if (isMinimalBar) {
    boxStyle = {
      background: 'rgba(11, 14, 20, 0.72)',
      color: '#f8fafc',
      borderRadius: 10,
      padding: '14px 24px',
      borderLeft: '6px solid #38bdf8',
    };
  } else if (isBoldOutline) {
    boxStyle = {
      background: 'rgba(11, 14, 20, 0.46)',
      color: '#fef08a',
      borderRadius: 20,
      padding: '16px 26px',
      textShadow:
        '0 4px 0 #0f172a, -3px -3px 0 #0f172a, 3px -3px 0 #0f172a, -3px 3px 0 #0f172a, 3px 3px 0 #0f172a',
    };
  } else if (isPaperTag) {
    boxStyle = {
      background: 'rgba(250, 243, 224, 0.96)',
      color: '#1e293b',
      borderRadius: 12,
      padding: '16px 26px',
      border: '4px solid #334155',
      boxShadow: '6px 8px 0 rgba(15, 23, 42, 0.3)',
    };
  } else if (isMathPlate) {
    boxStyle = {
      background: 'rgba(14, 14, 16, 0.92)',
      color: '#f8fafc',
      borderRadius: 12,
      padding: '16px 26px',
      border: '3px solid rgba(41, 171, 202, 0.92)',
      boxShadow: '0 10px 28px rgba(2, 6, 23, 0.45)',
    };
  }

  return (
    <div style={wrapperStyle}>
      <div
        style={{
          ...boxStyle,
          maxWidth: '100%',
          fontFamily: "'Be Vietnam Pro', 'Plus Jakarta Sans', sans-serif",
          fontSize: 40,
          fontWeight: 800,
          letterSpacing: uppercase ? '0.02em' : undefined,
          lineHeight: 1.3,
          textAlign: 'center',
          wordBreak: 'break-word',
        }}
      >
        {formatCaptionText(activeLine.text, uppercase)}
      </div>
    </div>
  );
};
