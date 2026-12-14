import React from 'react';
import { useVideoConfig } from 'remotion';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { TransitionType } from '../shared/schemas';
import { computeRemotionTransitionProgress } from './motionPhysics';

export interface RemotionTransitionOverlayProps {
  transition: TransitionType;
  shotIndex: number;
  shotLocalTimeMs: number;
  seed: number;
  shotId: string;
  accentHex?: string;
}

/**
 * Tính biến đổi CSS cho phần sân khấu chính khi đang chuyển cảnh bằng Remotion spring.
 */
export function computeRemotionStageTransitionStyle(
  params: RemotionTransitionOverlayProps & { fps: number; stageWidth: number },
): React.CSSProperties {
  const p = computeRemotionTransitionProgress(params);
  if (p >= 0.999) return {};
  const remain = 1 - p;

  switch (params.transition) {
    case 'fade':
      return { opacity: Math.max(0, Math.min(1, p)) };
    case 'slide':
      return { transform: `translateX(${(remain * 140).toFixed(2)}px)` };
    case 'whip-pan':
      return { transform: `translateX(${(remain * 180).toFixed(2)}px)` };
    case 'paper-wipe':
      return { transform: `scale(${(0.99 + 0.01 * p).toFixed(4)})` };
    default:
      return {};
  }
}

/**
 * Lớp phủ chuyển cảnh vector/SVG sắc nét dựng bằng Remotion (paper-wipe, color-flash, whip-pan, wipe).
 */
export const RemotionTransitionOverlay: React.FC<RemotionTransitionOverlayProps> = ({
  transition,
  shotIndex,
  shotLocalTimeMs,
  seed,
  shotId,
  accentHex = '#38bdf8',
}) => {
  const { fps, width, height } = useVideoConfig();
  const p = computeRemotionTransitionProgress({ transition, shotIndex, shotLocalTimeMs, fps });

  if (p >= 0.995 || transition === 'cut' || transition === 'fade' || transition === 'slide') {
    return null;
  }

  const remain = 1 - p;

  if (transition === 'wipe') {
    const coverW = Math.max(0, width * remain);
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 45,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: coverW,
            height: '100%',
            backgroundColor: '#0b0e14',
            opacity: 0.92,
            borderRight: `10px solid ${accentHex}`,
          }}
        />
      </div>
    );
  }

  if (transition === 'paper-wipe') {
    const edgeX = width * remain;
    const rng = createPrng(hashStringToSeed(`${seed}:${shotId}:remotion-paper`));
    const segments = 16;
    const pts: string[] = [`-60,0`, `${edgeX.toFixed(1)},0`];
    for (let i = 1; i < segments; i += 1) {
      const py = (height / segments) * i;
      const jag = rng.range(-26, 26);
      pts.push(`${(edgeX + jag).toFixed(1)},${py.toFixed(1)}`);
    }
    pts.push(`${edgeX.toFixed(1)},${height}`, `-60,${height}`);

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 45,
        }}
      >
        <polygon points={pts.join(' ')} fill="rgba(15, 23, 42, 0.32)" transform="translate(16, 10)" />
        <polygon points={pts.join(' ')} fill="#faf3e0" />
        <rect x={Math.max(-100, edgeX - 30)} y={0} width={12} height={height} fill={accentHex} opacity={0.3} />
      </svg>
    );
  }

  if (transition === 'color-flash') {
    const peak = 0.24;
    const intensity = p < peak ? p / peak : Math.max(0, 1 - (p - peak) / (1 - peak));
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: accentHex,
          opacity: Math.min(0.8, intensity * 0.8),
          pointerEvents: 'none',
          zIndex: 45,
        }}
      />
    );
  }

  if (transition === 'whip-pan') {
    const rng = createPrng(hashStringToSeed(`${seed}:${shotId}:remotion-whip`));
    const streaks = Array.from({ length: 10 }, (_, idx) => ({
      sy: rng.range(60, height - 60),
      sh: rng.range(8, 26),
      sw: rng.range(260, width * 0.8),
      sx: rng.range(-100, width * 0.35) - (1 - remain) * 240,
      color: idx % 3 === 0 ? accentHex : '#f8fafc',
    }));

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 45,
        }}
      >
        {streaks.map((s, idx) => (
          <rect
            key={idx}
            x={s.sx}
            y={s.sy}
            width={s.sw}
            height={s.sh}
            rx={s.sh / 2}
            fill={s.color}
            opacity={remain * 0.24}
          />
        ))}
      </svg>
    );
  }

  return null;
};
