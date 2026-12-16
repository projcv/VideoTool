import React from 'react';
import { interpolate, spring, useVideoConfig } from 'remotion';
import { canRenderExplainerBoard } from '../scene/explainer';
import type { ExplainerBlock } from '../shared/schemas';
import type { ExplainerStyleTheme } from '../styles/types';
import { colorNumToCss } from './motionPhysics';

export interface RemotionExplainerOverlayProps {
  block: ExplainerBlock;
  shotLocalTimeMs: number;
  hasCharacters: boolean;
  theme?: ExplainerStyleTheme;
  stageWidth?: number;
  stageHeight?: number;
  allowExplainerBoard?: boolean;
}

const DEFAULT_BAR_COLORS = ['#38bdf8', '#22c55e', '#f59e0b', '#ec4899', '#a855f7'];

function formatNumberVi(value: number): string {
  const isInt = Math.abs(value - Math.round(value)) < 0.05;
  return isInt ? Math.round(value).toLocaleString('vi-VN') : value.toFixed(1).replace('.', ',');
}

/**
 * Thẻ đồ họa giải thích nguyên lý (`bar-chart`, `compare`, `flow-steps`, `counter`) dựng bằng React/SVG + Remotion `spring()`.
 * Đồng bộ hoàn toàn token `ExplainerStyleTheme` từ Look Pack (kể cả lưới tọa độ `diagram-math`), sắc nét ở 1080×1920.
 * Trả về `null` nếu `allowExplainerBoard === false` hoặc `block` không có nội dung.
 */
export const RemotionExplainerOverlay: React.FC<RemotionExplainerOverlayProps> = ({
  block,
  shotLocalTimeMs,
  hasCharacters,
  theme,
  stageWidth = 1080,
  stageHeight = 1920,
  allowExplainerBoard = true,
}) => {
  const { fps } = useVideoConfig();
  if (!canRenderExplainerBoard(block, allowExplainerBoard)) {
    return null;
  }
  const isLandscape = stageWidth > stageHeight;
  const localFrame = Math.max(0, (shotLocalTimeMs / 1000) * fps);

  const cardSpring = spring({
    frame: localFrame,
    fps,
    durationInFrames: Math.max(6, Math.round(fps * 0.34)),
    config: { damping: 16, stiffness: 185, mass: 0.8 },
  });

  const cardBg = colorNumToCss(theme?.cardFill, '#0f172a');
  const cardBorder = colorNumToCss(theme?.cardBorder, '#38bdf8');
  const cardRadius = theme?.cardRadius ?? 28;
  const titleColor = colorNumToCss(theme?.titleColor, '#f8fafc');
  const labelColor = colorNumToCss(theme?.labelColor, '#cbd5e1');
  const trackColor = colorNumToCss(theme?.trackFill, '#1e293b');
  const seriesColors =
    theme?.seriesColors && theme.seriesColors.length > 0
      ? theme.seriesColors.map((c) => colorNumToCss(c, '#38bdf8'))
      : DEFAULT_BAR_COLORS;
  const accentColor = seriesColors[0] ?? '#38bdf8';
  const fontUi = theme?.fontUi ?? "'Be Vietnam Pro', 'Plus Jakarta Sans', sans-serif";
  const fontMono = theme?.fontMono ?? "'JetBrains Mono', monospace";
  const gridColor = colorNumToCss(theme?.gridColor, '#29abca');

  const topPx = isLandscape ? 56 : hasCharacters ? 260 : 320;
  const maxCardH = isLandscape ? (hasCharacters ? 420 : 560) : hasCharacters ? 540 : 660;
  const sideInsetPx = isLandscape ? 180 : 72;
  const translateY = (1 - cardSpring) * 26;

  return (
    <div
      style={{
        position: 'absolute',
        left: sideInsetPx,
        right: sideInsetPx,
        top: topPx,
        maxHeight: maxCardH,
        transform: `translateY(${translateY.toFixed(2)}px) scale(${(0.94 + 0.06 * cardSpring).toFixed(4)})`,
        opacity: Math.min(1, cardSpring * 1.35),
        backgroundColor: cardBg,
        border: `4px solid ${cardBorder}`,
        borderRadius: cardRadius,
        padding: '28px 34px',
        boxShadow: '0 18px 44px rgba(2, 6, 23, 0.42)',
        fontFamily: fontUi,
        pointerEvents: 'none',
        zIndex: 20,
        overflow: 'hidden',
        backgroundImage: theme?.showGrid
          ? `linear-gradient(to right, ${gridColor}24 1px, transparent 1px), linear-gradient(to bottom, ${gridColor}24 1px, transparent 1px)`
          : undefined,
        backgroundSize: theme?.showGrid ? '46px 46px' : undefined,
      }}
    >
      {/* Tiêu đề thẻ giải thích */}
      <div
        style={{
          fontSize: 34,
          fontWeight: 800,
          color: titleColor,
          lineHeight: 1.25,
          marginBottom: 20,
          textAlign: 'center',
        }}
      >
        {block.title.normalize('NFC')}
      </div>

      {/* 1. BIỂU ĐỒ CỘT NGANG (BAR-CHART) */}
      {block.type === 'bar-chart' && block.items.length > 0 && (() => {
        const maxVal = Math.max(1, ...block.items.map((it) => Math.abs(it.value)));
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {block.items.slice(0, 5).map((item, idx) => {
              const barSpring = spring({
                frame: Math.max(0, localFrame - 4 - idx * 3),
                fps,
                durationInFrames: Math.max(8, Math.round(fps * 0.48)),
                config: { damping: 16, stiffness: 150, mass: 0.85 },
              });
              const pct = Math.max(4, Math.min(100, (Math.abs(item.value) / maxVal) * 100 * barSpring));
              const fill = item.color ?? seriesColors[idx % seriesColors.length]!;
              return (
                <div key={`${idx}-${item.label}`} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 24,
                      fontWeight: 700,
                      color: titleColor,
                    }}
                  >
                    <span>{item.label.normalize('NFC')}</span>
                    <span style={{ color: fill, fontFamily: fontMono }}>
                      {formatNumberVi(item.value * barSpring)}
                      {block.unit ? ` ${block.unit}` : ''}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 22,
                      borderRadius: 11,
                      backgroundColor: trackColor,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${pct.toFixed(2)}%`,
                        height: '100%',
                        borderRadius: 11,
                        backgroundColor: fill,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* 2. SO SÁNH 2 CỘT (COMPARE) */}
      {block.type === 'compare' && block.items.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 20,
          }}
        >
          {block.items.slice(0, 2).map((item, idx) => {
            const sideSpring = spring({
              frame: Math.max(0, localFrame - 4 - idx * 4),
              fps,
              durationInFrames: Math.max(8, Math.round(fps * 0.38)),
              config: { damping: 15, stiffness: 190, mass: 0.75 },
            });
            const col = item.color ?? seriesColors[idx % seriesColors.length]!;
            const slideX = (idx === 0 ? -1 : 1) * (1 - sideSpring) * 28;
            return (
              <div
                key={`${idx}-${item.label}`}
                style={{
                  transform: `translateX(${slideX.toFixed(2)}px)`,
                  opacity: Math.min(1, sideSpring * 1.4),
                  backgroundColor: trackColor,
                  border: `3px solid ${col}`,
                  borderRadius: 20,
                  padding: '22px 20px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: 24, fontWeight: 700, color: labelColor, marginBottom: 10 }}>
                  {item.label.normalize('NFC')}
                </div>
                <div
                  style={{
                    fontSize: 44,
                    fontWeight: 900,
                    color: col,
                    lineHeight: 1.15,
                    fontFamily: fontMono,
                  }}
                >
                  {formatNumberVi(item.value * sideSpring)}
                  {block.unit ? ` ${block.unit}` : ''}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. SƠ ĐỒ QUY TRÌNH CÁC BƯỚC (FLOW-STEPS) */}
      {block.type === 'flow-steps' && block.items.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {block.items.slice(0, 4).map((item, idx) => {
            const stepSpring = spring({
              frame: Math.max(0, localFrame - 3 - idx * 4),
              fps,
              durationInFrames: Math.max(6, Math.round(fps * 0.34)),
              config: { damping: 15, stiffness: 200, mass: 0.72 },
            });
            const col = item.color ?? seriesColors[idx % seriesColors.length]!;
            return (
              <div
                key={`${idx}-${item.label}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  backgroundColor: trackColor,
                  borderLeft: `6px solid ${col}`,
                  borderRadius: 16,
                  padding: '14px 18px',
                  transform: `translateX(${((1 - stepSpring) * 32).toFixed(2)}px)`,
                  opacity: Math.min(1, stepSpring * 1.4),
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: col,
                      color: '#0f172a',
                      fontWeight: 900,
                      fontSize: 22,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      fontFamily: fontMono,
                    }}
                  >
                    {idx + 1}
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: titleColor }}>{item.label.normalize('NFC')}</div>
                </div>
                {item.value > 0 && (
                  <div style={{ fontSize: 22, fontWeight: 700, color: col, fontFamily: fontMono, flexShrink: 0 }}>
                    {formatNumberVi(item.value)}
                    {block.unit ? ` ${block.unit}` : ''}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 4. BỘ ĐẾM SỐ LỚN (COUNTER) */}
      {block.type === 'counter' && (() => {
        const targetItem = block.items[0];
        const toVal = targetItem?.value ?? 100;
        const progress = interpolate(localFrame, [4, Math.max(12, Math.round(fps * 1.1))], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
        const currentVal = toVal * progress;
        return (
          <div style={{ textAlign: 'center', padding: '18px 0' }}>
            <div
              style={{
                fontSize: 78,
                fontWeight: 900,
                color: targetItem?.color ?? accentColor,
                lineHeight: 1.05,
                letterSpacing: '-0.02em',
                fontFamily: fontMono,
              }}
            >
              {formatNumberVi(currentVal)}
              {block.unit ? ` ${block.unit}` : ''}
            </div>
            {targetItem?.label && (
              <div style={{ fontSize: 26, fontWeight: 600, color: labelColor, marginTop: 14 }}>
                {targetItem.label.normalize('NFC')}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
