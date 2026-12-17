import React, { useEffect, useRef, useState } from 'react';
import type { Texture } from 'pixi.js';
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import type { ProductionPack } from '../packs/types';
import { DeterministicFrameRenderer } from '../render/frameRenderer';
import type { AutoDirectDecision } from '../scene/autoDirect';
import type { CaptionStyle, Character, SceneQuality, Script, Timeline } from '../shared/schemas';
import { frameToMs, resolveStateAt } from '../shared/timeline';
import type { ResolvedShotStyle } from '../styles';

export interface PixiStageCanvasProps {
  timeline: Timeline;
  script: Script;
  characters: readonly Character[];
  activePack?: ProductionPack;
  sceneQuality: SceneQuality;
  captionStyle: CaptionStyle;
  showSafeArea: boolean;
  showShotCodeHud: boolean;
  resolvedShotStylesById: ReadonlyMap<string, ResolvedShotStyle>;
  autoDirectByShotId: ReadonlyMap<string, AutoDirectDecision>;
  externalBgTexturesByPath?: ReadonlyMap<string, Texture>;
  /** Độ phân giải nội bộ của canvas Pixi (vd 540×960 cho preview 50%, 1080×1920 cho export) */
  renderWidth: number;
  renderHeight: number;
  /** Bỏ qua lớp phụ đề/explainer/chuyển cảnh trong Pixi vì Remotion React/SVG vẽ lớp phía trên */
  useRemotionOverlays: boolean;
}

/**
 * Cầu nối đồng bộ từng khung hình tuyệt đối giữa Remotion (`useCurrentFrame`) và sân khấu PixiJS v8 + Three.js 3D.
 * - Tắt hoàn toàn Pixi ticker, dựng đồng bộ theo đúng chỉ số `frame` hiện tại.
 * - Dùng `delayRender`/`continueRender` để bộ kết xuất Remotion headless không bao giờ chụp khung trống.
 * - Tự giải phóng ngữ cảnh WebGL sạch khi unmount để bảo vệ VRAM 4GB.
 */
export const PixiStageCanvas: React.FC<PixiStageCanvasProps> = ({
  timeline,
  script,
  characters,
  activePack,
  sceneQuality,
  captionStyle,
  showSafeArea,
  showShotCodeHud,
  resolvedShotStylesById,
  autoDirectByShotId,
  externalBgTexturesByPath,
  renderWidth,
  renderHeight,
  useRemotionOverlays,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<DeterministicFrameRenderer | null>(null);
  const [ready, setReady] = useState(false);

  // Giữ handle delayRender cho đến khi sân khấu PixiJS + phông tiếng Việt sẵn sàng
  const [initHandle] = useState(() => delayRender('Khởi tạo sân khấu PixiJS + 3D cho Remotion'));
  const handleReleasedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    const renderer = new DeterministicFrameRenderer();
    setReady(false);

    const renderMode = Math.min(renderWidth, renderHeight) >= 1080 ? 'export' : 'preview';
    renderer
      .init({ width: renderWidth, height: renderHeight, renderMode })
      .then((canvas) => {
        if (!alive) {
          renderer.destroy();
          return;
        }
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        rendererRef.current = renderer;
        if (hostRef.current) {
          hostRef.current.innerHTML = '';
          hostRef.current.appendChild(canvas);
        }
        setReady(true);
        if (!handleReleasedRef.current) {
          handleReleasedRef.current = true;
          continueRender(initHandle);
        }
      })
      .catch(() => {
        if (!handleReleasedRef.current) {
          handleReleasedRef.current = true;
          continueRender(initHandle);
        }
      });

    return () => {
      alive = false;
      setReady(false);
      renderer.destroy();
      rendererRef.current = null;
      if (!handleReleasedRef.current) {
        handleReleasedRef.current = true;
        continueRender(initHandle);
      }
    };
  }, [renderWidth, renderHeight, initHandle]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!ready || !renderer || script.shots.length === 0) return;

    const timeMs = Math.min(Math.max(0, timeline.totalDurationMs - 1), frameToMs(frame, fps));
    const canonicalStageW = renderWidth > renderHeight ? 1920 : 1080;
    const activeState = resolveStateAt(timeline, script, characters, timeMs, canonicalStageW);
    const resolvedShotStyle = activeState ? resolvedShotStylesById.get(activeState.shot.id) : undefined;
    renderer.renderAtTime(timeMs, timeline, script, characters, {
      showSafeArea: useRemotionOverlays ? false : showSafeArea,
      captionsEnabled: false,
      captionStyle,
      showShotCodeHud: useRemotionOverlays ? false : showShotCodeHud,
      seed: script.meta.seed,
      frameIndex: frame,
      activePack,
      resolvedShotStyle,
      sceneQuality,
      autoDirectByShotId,
      externalBgTexturesByPath,
      skipExplainer: useRemotionOverlays,
      skipTransition: useRemotionOverlays,
    });
  }, [
    ready,
    frame,
    fps,
    timeline,
    script,
    characters,
    activePack,
    sceneQuality,
    captionStyle,
    showSafeArea,
    showShotCodeHud,
    resolvedShotStylesById,
    autoDirectByShotId,
    externalBgTexturesByPath,
    useRemotionOverlays,
  ]);

  return (
    <div
      ref={hostRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
      }}
    />
  );
};
