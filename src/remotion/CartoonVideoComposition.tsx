import React, { useEffect, useMemo, useState } from 'react';
import type { Texture } from 'pixi.js';
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { resolveAutoDirectForScript } from '../scene/autoDirect';
import { getSafeZoneLayout } from '../layout/safeZones';
import { getPackById } from '../packs';
import { STAGE_H, STAGE_W } from '../scene/composer';
import { canRenderExplainerBoard } from '../scene/explainer';
import {
  DEFAULT_PROJECT_STYLE,
  type CaptionStyle,
  type Character,
  type ProjectStyleConfig,
  type SceneQuality,
  type Script,
  type Timeline,
} from '../shared/schemas';
import { frameToMs, resolveStateAt } from '../shared/timeline';
import { defaultStyleRegistry, resolveProjectStyles, type ResolvedShotStyle } from '../styles';
import { loadExternalBackgroundTextures } from '../renderer/services/externalBgLoader';
import { PixiStageCanvas } from './PixiStageCanvas';
import { RemotionCaptionOverlay } from './RemotionCaptionOverlay';
import { RemotionExplainerOverlay } from './RemotionExplainerOverlay';
import {
  computeRemotionStageTransitionStyle,
  RemotionTransitionOverlay,
} from './RemotionTransitionOverlay';

export type CartoonVideoCompositionProps = {
  script: Script;
  characters: readonly Character[];
  timeline: Timeline;
  style?: ProjectStyleConfig;
  sceneQuality?: SceneQuality;
  captionsEnabled: boolean;
  captionStyle: CaptionStyle;
  showSafeArea?: boolean;
  showShotCodeHud?: boolean;
  quickLookOverride?: string | null;
  /** Độ phân giải nội bộ của sân khấu PixiJS (540×960 cho preview nhanh, 1080×1920 cho xuất chính thức) */
  stageRenderWidth?: number;
  stageRenderHeight?: number;
  /** URL WAV trộn sẵn (nhúng thẻ <Audio> khi xuất headless bằng @remotion/renderer) */
  audioUrl?: string | null;
  /** Cho phép tắt <Audio> trong composition nếu PreviewView tự điều phối audio bên ngoài */
  muteEmbeddedAudio?: boolean;
  /** Texture ảnh nền ngoài truyền sẵn từ PreviewView để tránh tải lại */
  preloadedExternalBgTextures?: ReadonlyMap<string, Texture>;
};

/**
 * Composition chính của Cartoon Studio trên kiến trúc Remotion (Mức 2):
 * - Lớp nền & nhân vật 3D/2D: PixiJS v8 + Three.js 3D đồng bộ từng frame theo `useCurrentFrame()`.
 * - Lớp thẻ giải thích nguyên lý: React/SVG với vật lý lò xo `spring()`.
 * - Lớp phụ đề căn giữa khung hình: React/CSS với karaoke bật từ lò xo (không vẽ bong bóng thoại).
 * - Lớp chuyển cảnh: Remotion spring transition (`fade`, `slide`, `wipe`, `paper-wipe`, `color-flash`, `whip-pan`).
 */
export const CartoonVideoComposition: React.FC<CartoonVideoCompositionProps> = ({
  script,
  characters,
  timeline,
  style,
  sceneQuality,
  captionsEnabled,
  captionStyle,
  showSafeArea = false,
  showShotCodeHud = false,
  quickLookOverride = null,
  stageRenderWidth = 540,
  stageRenderHeight = 960,
  audioUrl = null,
  muteEmbeddedAudio = false,
  preloadedExternalBgTextures,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const activePack = useMemo(
    () => (script.packId ? getPackById(script.packId) : undefined),
    [script.packId],
  );
  const isLandscape = stageRenderWidth > stageRenderHeight || width > height;
  const stageW = isLandscape ? STAGE_H : STAGE_W;
  const stageH = isLandscape ? STAGE_W : STAGE_H;
  const safeLayout = useMemo(
    () =>
      getSafeZoneLayout(stageW, stageH, {
        safeZoneBottomPct: activePack?.captions.safeZoneBottomPct,
      }),
    [stageW, stageH, activePack?.captions.safeZoneBottomPct],
  );
  const safeTop = safeLayout.safeTop;
  const safeBottom = safeLayout.safeBottom;

  const [loadedExtTextures, setLoadedExtTextures] = useState<Map<string, Texture> | null>(null);
  const hasExternalBgs = useMemo(
    () => script.shots.some((s) => Boolean(s.externalBackground?.imagePath)),
    [script.shots],
  );

  // Đảm bảo nạp đủ phông Be Vietnam Pro & JetBrains Mono trước khi Remotion chụp khung hình đầu tiên
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let alive = true;
    const handle = delayRender('Nạp phông chữ tiếng Việt cho Remotion');

    const ensureFonts = async () => {
      try {
        const hasFontsLink = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).some((el) =>
          (el.getAttribute('href') ?? '').includes('fonts/fonts.css'),
        );
        if (!hasFontsLink) {
          await new Promise<void>((resolve) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = staticFile('fonts/fonts.css');
            link.onload = () => resolve();
            link.onerror = () => resolve();
            document.head.appendChild(link);
          });
        }
        if (document.fonts) {
          await Promise.allSettled([
            document.fonts.load('400 28px "Be Vietnam Pro"', 'Tiếng Việt đầy đủ dấu ế ắ ố ữ'),
            document.fonts.load('600 28px "Be Vietnam Pro"', 'Tiếng Việt đầy đủ dấu ế ắ ố ữ'),
            document.fonts.load('700 32px "Be Vietnam Pro"', 'Tiếng Việt đầy đủ dấu ế ắ ố ữ'),
            document.fonts.load('800 38px "Be Vietnam Pro"', 'Tiếng Việt đầy đủ dấu ế ắ ố ữ'),
            document.fonts.load('700 28px "JetBrains Mono"', '0123456789%'),
          ]);
          await document.fonts.ready;
        }
      } finally {
        if (alive) {
          continueRender(handle);
        }
      }
    };

    void ensureFonts();
    return () => {
      alive = false;
      continueRender(handle);
    };
  }, []);

  // Khi chạy headless trong @remotion/renderer, tải ảnh nền ngoài và giữ delayRender cho tới khi xong
  useEffect(() => {
    if (preloadedExternalBgTextures || !hasExternalBgs) return;
    let alive = true;
    const handle = delayRender('Tải ảnh nền ngoài cho Remotion');
    loadExternalBackgroundTextures(script)
      .then((map) => {
        if (alive) setLoadedExtTextures(map);
      })
      .finally(() => {
        continueRender(handle);
      });
    return () => {
      alive = false;
    };
  }, [script, preloadedExternalBgTextures, hasExternalBgs]);

  const effectiveExternalBgTextures = preloadedExternalBgTextures ?? loadedExtTextures ?? undefined;

  const normalizedStyle = style ?? DEFAULT_PROJECT_STYLE;
  const effectiveSceneQuality: SceneQuality =
    activePack?.engine.stageMode === 'three-25d'
      ? 'enhanced'
      : activePack?.engine.stageMode === 'pixi-2d' || activePack?.engine.stageMode === 'remotion-diagram'
        ? 'standard'
        : (sceneQuality ?? normalizedStyle.sceneQuality ?? 'standard');

  const resolvedStyles = useMemo(
    () => resolveProjectStyles(script, normalizedStyle),
    [script, normalizedStyle],
  );

  const resolvedShotStylesById = useMemo(() => {
    const map = new Map<string, ResolvedShotStyle>();
    const overrideLook = quickLookOverride ? defaultStyleRegistry.getLook(quickLookOverride) : undefined;
    for (const item of resolvedStyles.shots) {
      map.set(
        item.shotId,
        overrideLook
          ? { ...item, lookId: overrideLook.manifest.id, lookAdapter: overrideLook }
          : item,
      );
    }
    return map;
  }, [resolvedStyles.shots, quickLookOverride]);

  const autoDirectByShotId = useMemo(
    () => resolveAutoDirectForScript(script, Boolean(normalizedStyle.autoDirect)),
    [script, normalizedStyle.autoDirect],
  );

  const timeMs = Math.min(Math.max(0, timeline.totalDurationMs - 1), frameToMs(frame, fps));
  const state = useMemo(
    () => resolveStateAt(timeline, script, characters, timeMs, stageW),
    [timeline, script, characters, timeMs, stageW],
  );

  const resolvedShot = state ? resolvedShotStylesById.get(state.shot.id) : undefined;
  const effectiveTransition = resolvedShot?.effectiveTransition ?? state?.transition ?? 'cut';
  const stageTransitionStyle = state
    ? computeRemotionStageTransitionStyle({
        transition: effectiveTransition,
        shotIndex: state.timelineShot.index,
        shotLocalTimeMs: state.shotLocalTimeMs,
        seed: script.meta.seed,
        shotId: state.shot.id,
        accentHex: resolvedShot?.transitionAccentHex,
        fps,
        stageWidth: width,
      })
    : {};

  // Co giãn toàn bộ lớp overlay React/SVG theo tỷ lệ sân khấu chuẩn
  const uiScale = width / stageW;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0b0e14', overflow: 'hidden' }}>
      {audioUrl && !muteEmbeddedAudio && <Audio src={audioUrl} />}

      {/* Nhóm sân khấu PixiJS + Three.js 3D chịu biến đổi chuyển cảnh lò xo của Remotion */}
      <AbsoluteFill style={stageTransitionStyle}>
        <PixiStageCanvas
          timeline={timeline}
          script={script}
          characters={characters}
          activePack={activePack}
          sceneQuality={effectiveSceneQuality}
          captionStyle={activePack?.captions.presetId ?? captionStyle}
          showSafeArea={showSafeArea}
          showShotCodeHud={showShotCodeHud}
          resolvedShotStylesById={resolvedShotStylesById}
          autoDirectByShotId={autoDirectByShotId}
          externalBgTexturesByPath={effectiveExternalBgTextures}
          renderWidth={stageRenderWidth}
          renderHeight={stageRenderHeight}
          useRemotionOverlays
        />
      </AbsoluteFill>

      {/* Lớp Overlay chuẩn (co giãn mượt cho mọi độ phân giải 9:16 hoặc 16:9) */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: stageW,
          height: stageH,
          transform: `scale(${uiScale})`,
          transformOrigin: 'top left',
          pointerEvents: 'none',
        }}
      >
        {/* Lớp thanh tiến độ & nhãn bước tối giản cho pack stageMode='remotion-diagram' */}
        {activePack?.engine.stageMode === 'remotion-diagram' && state && (
          <div
            style={{
              position: 'absolute',
              left: 64,
              right: 64,
              top: safeTop + 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              zIndex: 22,
            }}
          >
            <div
              style={{
                padding: '6px 14px',
                borderRadius: 8,
                backgroundColor: 'rgba(14, 22, 38, 0.86)',
                border: '2px solid rgba(41, 171, 202, 0.72)',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 20,
                fontWeight: 700,
                color: '#7dd3fc',
                letterSpacing: '0.04em',
              }}
            >
              {String(state.timelineShot.index + 1).padStart(2, '0')} / {String(timeline.shots.length).padStart(2, '0')}
            </div>
            <div
              style={{
                flex: 1,
                height: 6,
                borderRadius: 999,
                backgroundColor: 'rgba(51, 65, 85, 0.7)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.round(((state.timelineShot.index + state.shotProgress) / Math.max(1, timeline.shots.length)) * 100)}%`,
                  height: '100%',
                  backgroundColor: '#29abca',
                }}
              />
            </div>
          </div>
        )}

        {/* Lớp thẻ giải thích nguyên lý dựng bằng React/SVG + Remotion spring (chỉ khi pack cho phép & có nội dung) */}
        {(() => {
          const effectiveAllowExplainer =
            activePack?.engine.allowExplainerBoard ?? resolvedShot?.allowExplainerBoard ?? true;
          const showExplainer = canRenderExplainerBoard(state?.shot.explainer, effectiveAllowExplainer);
          return (
            <>
              {showExplainer && state?.shot.explainer && (
                <RemotionExplainerOverlay
                  block={state.shot.explainer}
                  shotLocalTimeMs={state.shotLocalTimeMs}
                  hasCharacters={state.characters.length > 0}
                  theme={resolvedShot?.lookAdapter.explainerTheme}
                  stageWidth={stageW}
                  stageHeight={stageH}
                  allowExplainerBoard={effectiveAllowExplainer}
                />
              )}

              {/* Lớp phụ đề tiếng Việt căn chính giữa khung hình (tắt hoàn toàn bong bóng thoại nhân vật) */}
              {captionsEnabled && state?.activeLine && (
                <RemotionCaptionOverlay
                  activeLine={state.activeLine}
                  timeMs={timeMs}
                  stylePreset={activePack?.captions.presetId ?? captionStyle}
                  packCaption={activePack?.captions}
                  hasExplainer={showExplainer}
                  stageWidth={stageW}
                  stageHeight={stageH}
                />
              )}
            </>
          );
        })()}

        {/* Lớp phủ chuyển cảnh Remotion (paper-wipe, color-flash, whip-pan, wipe) */}
        {state && (
          <RemotionTransitionOverlay
            transition={effectiveTransition}
            shotIndex={state.timelineShot.index}
            shotLocalTimeMs={state.shotLocalTimeMs}
            seed={script.meta.seed}
            shotId={state.shot.id}
            accentHex={resolvedShot?.transitionAccentHex}
          />
        )}

        {/* HUD mã cảnh SH001 nếu bật */}
        {showShotCodeHud && state && (
          <div
            style={{
              position: 'absolute',
              left: 42,
              top: safeTop + 24,
              width: 152,
              height: 54,
              borderRadius: 12,
              backgroundColor: 'rgba(11, 14, 20, 0.8)',
              border: '2px solid rgba(56, 189, 248, 0.7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 24,
              fontWeight: 800,
              color: '#f8fafc',
              zIndex: 50,
            }}
          >
            {state.shot.id}
          </div>
        )}

        {/* Lưới vùng an toàn 9:16 (12% đỉnh, 20% đáy, 16% cạnh phải) nếu bật */}
        {showSafeArea && (
          <div style={{ position: 'absolute', inset: 0, zIndex: 55 }}>
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                height: safeTop,
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                borderBottom: '2px dashed rgba(248, 113, 113, 0.8)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: safeBottom,
                bottom: 0,
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                borderTop: '2px dashed rgba(248, 113, 113, 0.8)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                right: 0,
                top: safeTop,
                bottom: stageH - safeBottom,
                width: '16%',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                borderLeft: '2px dashed rgba(251, 191, 36, 0.75)',
              }}
            />
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
