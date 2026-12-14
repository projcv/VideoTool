import React from 'react';
import { Composition } from 'remotion';
import { DEFAULT_SETTINGS, STARTER_CHARACTERS, STARTER_SCRIPT } from '../shared/assets';
import { DEFAULT_PROJECT_STYLE } from '../shared/schemas';
import { buildTimeline } from '../shared/timeline';
import {
  CartoonVideoComposition,
  type CartoonVideoCompositionProps,
} from './CartoonVideoComposition';

export const CARTOON_VIDEO_COMPOSITION_ID = 'CartoonStudioVideo';

const DEFAULT_TIMELINE = buildTimeline(STARTER_SCRIPT, {}, DEFAULT_SETTINGS);

export const DEFAULT_COMPOSITION_PROPS: CartoonVideoCompositionProps = {
  script: STARTER_SCRIPT,
  characters: STARTER_CHARACTERS,
  timeline: DEFAULT_TIMELINE,
  style: DEFAULT_PROJECT_STYLE,
  sceneQuality: DEFAULT_PROJECT_STYLE.sceneQuality,
  captionsEnabled: true,
  captionStyle: DEFAULT_SETTINGS.captionStyle,
  showSafeArea: false,
  showShotCodeHud: false,
  stageRenderWidth: 1080,
  stageRenderHeight: 1920,
  audioUrl: null,
  muteEmbeddedAudio: false,
};

/**
 * Root đăng ký Composition cho Remotion Studio & @remotion/renderer (server-side MP4 render).
 */
export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id={CARTOON_VIDEO_COMPOSITION_ID}
      component={CartoonVideoComposition as unknown as React.ComponentType<Record<string, unknown>>}
      durationInFrames={Math.max(1, DEFAULT_TIMELINE.totalFrames)}
      fps={DEFAULT_TIMELINE.fps}
      width={1080}
      height={1920}
      defaultProps={DEFAULT_COMPOSITION_PROPS as unknown as Record<string, unknown>}
      calculateMetadata={({ props }) => {
        const typed = props as unknown as CartoonVideoCompositionProps;
        const fps = typed.timeline?.fps || 30;
        const durationInFrames = Math.max(
          1,
          typed.timeline?.totalFrames || Math.round(((typed.timeline?.totalDurationMs ?? 3000) * fps) / 1000),
        );
        const width = typed.stageRenderWidth ?? 1080;
        const height = typed.stageRenderHeight ?? 1920;
        return {
          durationInFrames,
          fps,
          width,
          height,
        };
      }}
    />
  );
};
