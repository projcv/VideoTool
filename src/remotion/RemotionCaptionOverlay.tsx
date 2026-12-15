import React from 'react';
import { spring, useVideoConfig } from 'remotion';
import type { CaptionStyle, TimelineLine } from '../shared/schemas';
import { partitionKaraokePages } from '../styles/captions';

export interface RemotionCaptionOverlayProps {
  activeLine: TimelineLine | null;
  timeMs: number;
  stylePreset: CaptionStyle;
  hasExplainer: boolean;
  stageWidth?: number;
  stageHeight?: number;
}

/**
 * Phụ đề đặt ở phần dưới vùng an toàn YouTube Shorts / TikTok (ngay trên dải UI 20% đáy màn hình)
 * dựng bằng React/CSS + vật lý lò xo Remotion `spring()`.
 * - Không che khuất nhân vật và bối cảnh chính ở giữa khung hình 9:16.
 * - Căn đối xứng 16% hai bên để không đụng dải nút Like/Comment/Share bên phải của Shorts/TikTok/Reels.
 */
export const RemotionCaptionOverlay: React.FC<RemotionCaptionOverlayProps> = ({
  activeLine,
  timeMs,
  stylePreset,
  hasExplainer: _hasExplainer,
  stageWidth = 1080,
  stageHeight = 1920,
}) => {
  const { fps } = useVideoConfig();
  const isLandscape = stageWidth > stageHeight;

  if (!activeLine || !activeLine.text.trim()) {
    return null;
  }

  const lineElapsedFrames = Math.max(0, ((timeMs - activeLine.startMs) / 1000) * fps);
  const enterSpring = spring({
    frame: lineElapsedFrames,
    fps,
    durationInFrames: Math.max(4, Math.round(fps * 0.22)),
    config: { damping: 16, stiffness: 230, mass: 0.65 },
  });

  const translateYOffset = (1 - enterSpring) * 16;
  const containerOpacity = Math.min(1, enterSpring * 1.4);

  const isKaraoke = stylePreset === 'karaoke' && activeLine.words.length > 0;
  const isPaperTag = stylePreset === 'paper-tag';
  const isMathPlate = stylePreset === 'math-plate';
  const isBoldOutline = stylePreset === 'bold-outline';
  const isMinimalBar = stylePreset === 'minimal-bar';

  // Neo đáy ở 21.5% từ mép dưới (y ≈ 1507px trên khung 1920px): vừa thoáng hẳn giữa hình,
  // vừa nằm trọn phía trên thanh tiêu đề/mô tả 20% của YouTube Shorts & TikTok.
  const wrapperStyle: React.CSSProperties = {
    position: 'absolute',
    left: isLandscape ? '14%' : '16%',
    right: isLandscape ? '14%' : '16%',
    bottom: isLandscape ? '8%' : '21.5%',
    transform: `translateY(${translateYOffset.toFixed(2)}px) scale(${(0.96 + 0.04 * enterSpring).toFixed(4)})`,
    transformOrigin: 'center bottom',
    opacity: containerOpacity,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-end',
    pointerEvents: 'none',
    zIndex: 30,
  };

  if (isKaraoke) {
    const words = activeLine.words;
    const foundIdx = words.findIndex((w) => timeMs >= w.startMs && timeMs < w.endMs);
    const activeIdx =
      foundIdx >= 0
        ? foundIdx
        : words.length > 0 && timeMs >= (words[words.length - 1]?.endMs ?? 0)
          ? words.length - 1
          : 0;
    const pages = partitionKaraokePages(words, 7);
    const currentPage =
      pages.find((p) => activeIdx >= p.startIdx && activeIdx < p.endIdx) ??
      pages[0] ?? { startIdx: 0, endIdx: words.length };
    const visibleWords = words.slice(currentPage.startIdx, currentPage.endIdx);

    return (
      <div style={wrapperStyle}>
        <div
          style={{
            background: 'rgba(11, 14, 20, 0.74)',
            border: '2px solid rgba(51, 65, 85, 0.75)',
            borderRadius: 22,
            padding: '14px 24px',
            boxShadow: '0 14px 36px rgba(2, 6, 23, 0.42)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            columnGap: 10,
            rowGap: 8,
            maxWidth: '100%',
            fontFamily: "'Be Vietnam Pro', 'Plus Jakarta Sans', sans-serif",
            fontSize: 38,
            fontWeight: 800,
            lineHeight: 1.26,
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
                  durationInFrames: Math.max(4, Math.round(fps * 0.18)),
                  config: { damping: 12, stiffness: 260, mass: 0.55 },
                })
              : 0;

            const scale = isActive ? 1 + wordPop * 0.09 : 1;
            const color = isActive
              ? '#fde047'
              : word.emphasis
                ? '#38bdf8'
                : isSpoken
                  ? '#ffffff'
                  : '#cbd5e1';

            return (
              <span
                key={`${globalIdx}-${word.text}`}
                style={{
                  display: 'inline-block',
                  padding: isActive ? '2px 12px' : '2px 4px',
                  borderRadius: 12,
                  backgroundColor: isActive ? 'rgba(37, 99, 235, 0.65)' : 'transparent',
                  color,
                  transform: `scale(${scale.toFixed(4)})`,
                  textShadow:
                    '0 3px 0 #0b0e14, -2px -2px 0 #0b0e14, 2px -2px 0 #0b0e14, -2px 2px 0 #0b0e14, 2px 2px 0 #0b0e14',
                }}
              >
                {word.text.normalize('NFC')}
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
          lineHeight: 1.3,
          textAlign: 'center',
          wordBreak: 'break-word',
        }}
      >
        {activeLine.text.normalize('NFC')}
      </div>
    </div>
  );
};
