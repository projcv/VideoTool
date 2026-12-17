import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Images,
  Keyboard,
  List,
  Pause,
  Pin,
  PinOff,
  Play,
  PlaySquare,
  RefreshCw,
  Repeat,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Player, type PlayerRef } from '@remotion/player';
import type { Texture } from 'pixi.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CartoonVideoComposition,
  type CartoonVideoCompositionProps,
} from '../../../remotion/CartoonVideoComposition';
import { DeterministicFrameRenderer } from '../../../render/frameRenderer';
import { resolveAutoDirectForScript } from '../../../scene/autoDirect';
import {
  CAMERA_ANGLE_LABELS,
  CAPTION_STYLE_LABELS,
  SCENE_QUALITY_LABELS,
  SCENE_TYPE_LABELS,
  SHOT_SIZE_LABELS,
  TIME_OF_DAY_LABELS,
  WEATHER_FX_LABELS,
} from '../../../shared/assets';
import {
  CaptionStyleSchema,
  DEFAULT_PROJECT_STYLE,
  getStageDimensionsForAspectRatio,
  type AspectRatio,
  type CaptionStyle,
  type Project,
  type SceneQuality,
  type Timeline,
} from '../../../shared/schemas';
import { makeLineKey, msToFrame, resolveStateAt } from '../../../shared/timeline';
import {
  defaultStyleRegistry,
  normalizeProjectStyleConfig,
  resolveProjectStyles,
  syncSettingsWithStyle,
  type ResolvedShotStyle,
} from '../../../styles';
import { VI } from '../../i18n/vi';
import { formatTimecodeShort } from '../../lib/formatters';
import { buildMixedPreviewWav } from '../../services/audioMixer';
import { loadExternalBackgroundTextures } from '../../services/externalBgLoader';
import { SceneGalleryDialog } from './SceneGalleryDialog';
import {
  BottomSheet,
  Button,
  Drawer,
  EmptyState,
  FormField,
  IconButton,
  SegmentedControl,
  Select,
  StatusPill,
  Switch,
} from '../../ui';

export interface PreviewViewProps {
  project: Project;
  timeline: Timeline;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenShortcuts: () => void;
  onGoToScript: () => void;
  onSynthesizeAll: () => void;
}

export function PreviewView({
  project,
  timeline,
  onUpdateProject,
  onOpenShortcuts,
  onGoToScript,
  onSynthesizeAll,
}: PreviewViewProps) {
  const [displayTimeMs, setDisplayTimeMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSafeArea, setShowSafeArea] = useState(false);
  const [showLipSyncDebug, setShowLipSyncDebug] = useState(false);
  const [previewEngine, setPreviewEngine] = useState<'remotion' | 'pixi'>('remotion');
  const [quality, setQuality] = useState<'50' | '100'>('50');
  const [muted, setMuted] = useState(false);
  const [loopShotId, setLoopShotId] = useState<string | null>(null);
  const [quickLookOverride, setQuickLookOverride] = useState<string | null>(null);
  const [quickCaptionOverride, setQuickCaptionOverride] = useState<CaptionStyle | null>(null);
  const [quickSceneQualityOverride, setQuickSceneQualityOverride] = useState<SceneQuality | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [externalBgTextures, setExternalBgTextures] = useState<Map<string, Texture>>(() => new Map());
  const [mixingAudio, setMixingAudio] = useState(false);
  const [mixedAudioUrl, setMixedAudioUrl] = useState<string | null>(null);
  const [hasRealVoice, setHasRealVoice] = useState(false);
  const [pinMobileStage, setPinMobileStage] = useState(true);

  const [tabletLeftOpen, setTabletLeftOpen] = useState(false);
  const [tabletRightOpen, setTabletRightOpen] = useState(false);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  // Refs ổn định cho PixiJS / Remotion Player & vòng phát rAF tách khỏi React state (bảo toàn ≥24 fps trên GTX 1650)
  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<DeterministicFrameRenderer | null>(null);
  const remotionPlayerRef = useRef<PlayerRef | null>(null);
  const lastRemotionFrameRef = useRef<number>(-1);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const playheadMsRef = useRef<number>(0);
  const lastWallRef = useRef<number>(0);
  const lastUiSyncRef = useRef<number>(0);
  const scrubberInputRef = useRef<HTMLInputElement | null>(null);
  const timeLabelRef = useRef<HTMLSpanElement | null>(null);

  const registeredLooks = useMemo(() => defaultStyleRegistry.listLooks(), []);
  const resolvedStyles = useMemo(
    () => resolveProjectStyles(project.script, project.style ?? DEFAULT_PROJECT_STYLE),
    [project.script, project.style],
  );

  const effectiveCaptionStyle: CaptionStyle = quickCaptionOverride ?? project.settings.captionStyle;
  const effectiveSceneQuality: SceneQuality =
    quickSceneQualityOverride ?? project.style?.sceneQuality ?? 'standard';

  const autoDirectByShotId = useMemo(
    () => resolveAutoDirectForScript(project.script, Boolean(project.style?.autoDirect)),
    [project.script, project.style?.autoDirect],
  );

  const externalBgPathsKey = useMemo(
    () => project.script.shots.map((s) => s.externalBackground?.imagePath ?? '').join('|'),
    [project.script.shots],
  );

  useEffect(() => {
    let alive = true;
    loadExternalBackgroundTextures(project.script).then((texMap) => {
      if (alive) setExternalBgTextures(texMap);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalBgPathsKey]);

  const getResolvedShotAt = useCallback(
    (ms: number): ResolvedShotStyle | undefined => {
      const st = resolveStateAt(timeline, project.script, project.characters, ms);
      const base = resolvedStyles.shots.find((s) => s.shotId === st?.shot.id) ?? resolvedStyles.shots[0];
      if (!base) return undefined;
      if (!quickLookOverride) return base;
      const overrideLook = defaultStyleRegistry.getLook(quickLookOverride);
      if (!overrideLook) return base;
      return { ...base, lookId: overrideLook.manifest.id, lookAdapter: overrideLook };
    },
    [timeline, project.script, project.characters, resolvedStyles.shots, quickLookOverride],
  );

  const aspectRatio: AspectRatio =
    project.settings.aspectRatio ?? (project.settings.width > project.settings.height ? '16:9' : '9:16');
  const isLandscape = aspectRatio === '16:9';
  const stageDims = getStageDimensionsForAspectRatio(aspectRatio, quality === '100' ? 'final-1080p' : 'draft-540p');
  const stageWidth = stageDims.width;
  const stageHeight = stageDims.height;

  const remotionInputProps = useMemo<CartoonVideoCompositionProps>(
    () => ({
      script: project.script,
      characters: project.characters,
      timeline,
      style: project.style ?? DEFAULT_PROJECT_STYLE,
      sceneQuality: effectiveSceneQuality,
      captionsEnabled: project.settings.captionsEnabled,
      captionStyle: effectiveCaptionStyle,
      showSafeArea,
      showShotCodeHud: project.settings.showShotCodeHud,
      quickLookOverride,
      stageRenderWidth: stageWidth,
      stageRenderHeight: stageHeight,
      audioUrl: null,
      muteEmbeddedAudio: true,
      preloadedExternalBgTextures: externalBgTextures,
    }),
    [
      project.script,
      project.characters,
      timeline,
      project.style,
      effectiveSceneQuality,
      project.settings.captionsEnabled,
      effectiveCaptionStyle,
      showSafeArea,
      project.settings.showShotCodeHud,
      quickLookOverride,
      stageWidth,
      stageHeight,
      externalBgTextures,
    ],
  );

  const renderSingleFrameAt = useCallback(
    (ms: number) => {
      if (project.script.shots.length === 0) return;
      const clamped = Math.max(0, Math.min(timeline.totalDurationMs, ms));
      const targetFrame = Math.min(
        Math.max(0, timeline.totalFrames - 1),
        msToFrame(clamped, timeline.fps),
      );

      if (previewEngine === 'remotion') {
        if (lastRemotionFrameRef.current !== targetFrame) {
          lastRemotionFrameRef.current = targetFrame;
          remotionPlayerRef.current?.seekTo(targetFrame);
        }
        return;
      }

      const renderer = rendererRef.current;
      if (!renderer) return;
      renderer.renderAtTime(clamped, timeline, project.script, project.characters, {
        showSafeArea,
        captionsEnabled: project.settings.captionsEnabled,
        captionStyle: effectiveCaptionStyle,
        showShotCodeHud: project.settings.showShotCodeHud,
        seed: project.script.meta.seed,
        frameIndex: targetFrame,
        resolvedShotStyle: getResolvedShotAt(clamped),
        sceneQuality: effectiveSceneQuality,
        autoDirectByShotId,
        externalBgTexturesByPath: externalBgTextures,
      });
    },
    [
      previewEngine,
      timeline,
      project.script,
      project.characters,
      showSafeArea,
      project.settings.captionsEnabled,
      effectiveCaptionStyle,
      project.settings.showShotCodeHud,
      getResolvedShotAt,
      effectiveSceneQuality,
      autoDirectByShotId,
      externalBgTextures,
    ],
  );

  // Chỉ khởi tạo Pixi renderer rời khi đang chọn chế độ Pixi trực tiếp (tránh giữ 2 WebGL context cùng lúc trên GPU 4GB VRAM)
  useEffect(() => {
    if (previewEngine === 'remotion' || project.script.shots.length === 0) return;
    let alive = true;
    const renderer = new DeterministicFrameRenderer();
    renderer.init({ width: stageWidth, height: stageHeight, renderMode: 'preview' }).then((canvas) => {
      if (!alive) {
        renderer.destroy();
        return;
      }
      rendererRef.current = renderer;
      if (stageHostRef.current) {
        stageHostRef.current.innerHTML = '';
        stageHostRef.current.appendChild(canvas);
      }
      renderSingleFrameAt(playheadMsRef.current);
    });

    return () => {
      alive = false;
      renderer.destroy();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewEngine, stageWidth, stageHeight, project.script.shots.length > 0]);

  // Đồng bộ lại vị trí khung hình khi chuyển giữa Remotion Player ↔ Pixi hoặc đổi chất lượng sân khấu
  useEffect(() => {
    if (previewEngine === 'remotion') {
      lastRemotionFrameRef.current = -1;
      const targetFrame = Math.min(
        Math.max(0, timeline.totalFrames - 1),
        msToFrame(playheadMsRef.current, timeline.fps),
      );
      lastRemotionFrameRef.current = targetFrame;
      remotionPlayerRef.current?.seekTo(targetFrame);
    }
  }, [previewEngine, stageWidth, stageHeight, timeline.totalFrames, timeline.fps]);

  // Vẽ lại khung hình khi dừng phát và dữ liệu/tùy chọn thay đổi
  useEffect(() => {
    if (!isPlaying) {
      renderSingleFrameAt(playheadMsRef.current);
    }
  }, [isPlaying, displayTimeMs, renderSingleFrameAt]);

  const rebuildPreviewMix = useCallback(async (): Promise<string | null> => {
    if (project.script.shots.length === 0) return null;
    setMixingAudio(true);
    try {
      const mixed = await buildMixedPreviewWav(project, timeline);
      setMixedAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return mixed.url;
      });
      setHasRealVoice(mixed.hasVoice);
      if (audioElRef.current) {
        audioElRef.current.src = mixed.url;
        audioElRef.current.muted = muted;
      }
      return mixed.url;
    } finally {
      setMixingAudio(false);
    }
  }, [project, timeline, muted]);

  // Tự động hủy bản mix âm thanh cũ khi kịch bản, người nói, tệp WAV hoặc nhạc nền thay đổi
  const audioMixSignature = useMemo(() => {
    const linesSig = project.script.shots
      .map((s) =>
        s.lines
          .map((l, idx) => {
            const key = makeLineKey(s.id, idx);
            const meta = project.audioMap[key];
            return `${key}:${l.speaker}:${l.text.length}:${meta?.fileName ?? ''}:${meta?.voice ?? ''}:${meta?.durationMs ?? 0}`;
          })
          .join('|'),
      )
      .join('||');
    return `${timeline.totalDurationMs}|${project.settings.musicId}|${project.settings.musicVolume}|${linesSig}`;
  }, [project.script.shots, project.audioMap, project.settings.musicId, project.settings.musicVolume, timeline.totalDurationMs]);

  const prevAudioSigRef = useRef<string>(audioMixSignature);
  useEffect(() => {
    if (prevAudioSigRef.current === audioMixSignature) return;
    prevAudioSigRef.current = audioMixSignature;
    setIsPlaying(false);
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.removeAttribute('src');
      audioElRef.current.load();
    }
    setMixedAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [audioMixSignature]);

  useEffect(() => {
    return () => {
      if (mixedAudioUrl) URL.revokeObjectURL(mixedAudioUrl);
    };
  }, [mixedAudioUrl]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.muted = muted;
    }
  }, [muted]);

  const seekTo = useCallback(
    (nextMs: number) => {
      const clamped = Math.max(0, Math.min(timeline.totalDurationMs, Math.round(nextMs)));
      playheadMsRef.current = clamped;
      if (scrubberInputRef.current) scrubberInputRef.current.value = String(clamped);
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = `${formatTimecodeShort(clamped, true)} / ${formatTimecodeShort(timeline.totalDurationMs)}`;
      }
      if (audioElRef.current && mixedAudioUrl) {
        audioElRef.current.currentTime = clamped / 1000;
      }
      renderSingleFrameAt(clamped);
      setDisplayTimeMs(clamped);
    },
    [timeline.totalDurationMs, mixedAudioUrl, renderSingleFrameAt],
  );

  const togglePlay = useCallback(async () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (!mixedAudioUrl && !mixingAudio) {
      await rebuildPreviewMix();
    }
    if (playheadMsRef.current >= timeline.totalDurationMs - 40) {
      playheadMsRef.current = 0;
    }
    setIsPlaying(true);
  }, [isPlaying, mixedAudioUrl, mixingAudio, rebuildPreviewMix, timeline.totalDurationMs]);

  // Vòng phát rAF tách biệt khỏi React state (chỉ sync UI ~6 lần/giây)
  const renderFnRef = useRef(renderSingleFrameAt);
  renderFnRef.current = renderSingleFrameAt;

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioElRef.current?.pause();
      setDisplayTimeMs(playheadMsRef.current);
      return;
    }

    const activeLoopShot = loopShotId ? timeline.shots.find((s) => s.shotId === loopShotId) : null;
    const minMs = activeLoopShot ? activeLoopShot.startMs : 0;
    const maxMs = activeLoopShot ? activeLoopShot.endMs : timeline.totalDurationMs;

    if (playheadMsRef.current < minMs || playheadMsRef.current >= maxMs) {
      playheadMsRef.current = minMs;
    }

    lastWallRef.current = performance.now();
    lastUiSyncRef.current = lastWallRef.current;

    const audio = audioElRef.current;
    if (audio && mixedAudioUrl) {
      audio.currentTime = Math.max(minMs, Math.min(maxMs - 40, playheadMsRef.current)) / 1000;
      audio.muted = muted;
      audio.play().catch(() => {});
    }

    const tick = (now: number) => {
      const dt = now - lastWallRef.current;
      lastWallRef.current = now;

      let nextMs: number;
      if (audio && mixedAudioUrl && !audio.paused) {
        nextMs = Math.round(audio.currentTime * 1000);
      } else {
        nextMs = playheadMsRef.current + Math.min(100, dt);
      }

      if (nextMs >= maxMs) {
        if (activeLoopShot) {
          nextMs = minMs;
          if (audio && mixedAudioUrl) audio.currentTime = minMs / 1000;
        } else {
          playheadMsRef.current = maxMs;
          renderFnRef.current(maxMs);
          if (scrubberInputRef.current) scrubberInputRef.current.value = String(maxMs);
          if (timeLabelRef.current) {
            timeLabelRef.current.textContent = `${formatTimecodeShort(maxMs, true)} / ${formatTimecodeShort(timeline.totalDurationMs)}`;
          }
          setDisplayTimeMs(maxMs);
          setIsPlaying(false);
          return;
        }
      }

      playheadMsRef.current = nextMs;
      renderFnRef.current(nextMs);

      if (scrubberInputRef.current) scrubberInputRef.current.value = String(nextMs);
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = `${formatTimecodeShort(nextMs, true)} / ${formatTimecodeShort(timeline.totalDurationMs)}`;
      }

      if (now - lastUiSyncRef.current >= 160) {
        lastUiSyncRef.current = now;
        setDisplayTimeMs(nextMs);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioElRef.current?.pause();
    };
  }, [isPlaying, loopShotId, mixedAudioUrl, muted, timeline.shots, timeline.totalDurationMs]);

  const jumpShot = useCallback(
    (delta: -1 | 1) => {
      if (timeline.shots.length === 0) return;
      const curIdx = timeline.shots.findIndex(
        (s) => playheadMsRef.current >= s.startMs && playheadMsRef.current < s.endMs,
      );
      const safeIdx = curIdx === -1 ? 0 : curIdx;
      const nextIdx = Math.max(0, Math.min(timeline.shots.length - 1, safeIdx + delta));
      seekTo(timeline.shots[nextIdx]!.startMs + 20);
    },
    [timeline.shots, seekTo],
  );

  // Phím tắt màn hình Xem trước: Space, ←/→, [, ]
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? 1000 : Math.round(1000 / timeline.fps);
        seekTo(playheadMsRef.current - step);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 1000 : Math.round(1000 / timeline.fps);
        seekTo(playheadMsRef.current + step);
      } else if (e.key === '[') {
        e.preventDefault();
        jumpShot(-1);
      } else if (e.key === ']') {
        e.preventDefault();
        jumpShot(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekTo, jumpShot, timeline.fps]);

  const activeState = useMemo(
    () => resolveStateAt(timeline, project.script, project.characters, displayTimeMs),
    [timeline, project.script, project.characters, displayTimeMs],
  );

  const activeResolved = useMemo(() => getResolvedShotAt(displayTimeMs), [getResolvedShotAt, displayTimeMs]);

  const missingWavCount = useMemo(() => {
    let missing = 0;
    for (const s of project.script.shots) {
      s.lines.forEach((_, idx) => {
        if (!project.audioMap[makeLineKey(s.id, idx)]) missing += 1;
      });
    }
    return missing;
  }, [project.script.shots, project.audioMap]);

  if (project.script.shots.length === 0) {
    return (
      <EmptyState
        icon={<PlaySquare className="w-5 h-5" />}
        title={VI.emptyStates.noPreviewTitle}
        description={VI.emptyStates.noPreviewDesc}
        action={<Button variant="primary" onClick={onGoToScript}>Đi tới bước Kịch bản</Button>}
      />
    );
  }

  const renderShotList = (onPicked?: () => void) => (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-subtle px-1 pb-1">
        Cảnh ({timeline.shots.length})
      </div>
      {timeline.shots.map((ts, idx) => {
        const active = activeState?.shot.id === ts.shotId;
        const shotData = project.script.shots.find((s) => s.id === ts.shotId);
        return (
          <button
            key={ts.shotId}
            type="button"
            onClick={() => {
              seekTo(ts.startMs + 20);
              onPicked?.();
            }}
            className={[
              'w-full text-left p-2.5 rounded-[var(--radius-md)] border transition-colors space-y-0.5',
              active
                ? 'bg-primary-soft/80 border-primary/50'
                : 'bg-surface border-border hover:border-border-strong hover:bg-surface-subtle/60',
            ].join(' ')}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono font-bold text-text">
                {idx + 1}. {ts.shotId}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-text-muted">
                {(ts.durationMs / 1000).toFixed(1)}s
              </span>
            </div>
            <div className="text-xs text-text-muted truncate">{shotData?.title ?? ts.shotId}</div>
          </button>
        );
      })}
    </div>
  );

  const renderInspector = () => (
    <div className="space-y-4">
      {/* Hiển thị & Gỡ lỗi */}
      <div className="p-3.5 rounded-[var(--radius-md)] bg-surface border border-border space-y-3">
        <div className="text-xs font-semibold text-text">Hiển thị & Gỡ lỗi</div>

        <FormField label="Chế độ xem trước">
          <SegmentedControl<'remotion' | 'pixi'>
            ariaLabel="Chọn chế độ xem trước"
            size="sm"
            fullWidth
            value={previewEngine}
            onChange={setPreviewEngine}
            options={[
              { value: 'remotion', label: 'Đầy đủ (Chất lượng cao)' },
              { value: 'pixi', label: 'Nhanh (Trực tiếp)' },
            ]}
          />
        </FormField>

        <FormField label="Chất lượng sân khấu">
          <SegmentedControl<'50' | '100'>
            ariaLabel="Chất lượng xem trước"
            size="sm"
            fullWidth
            value={quality}
            onChange={setQuality}
            options={[
              { value: '50', label: '50% (Nhanh · 540p)' },
              { value: '100', label: '100% (1080p)' },
            ]}
          />
        </FormField>

        <Switch
          checked={showSafeArea}
          onChange={setShowSafeArea}
          label="Vùng an toàn Shorts / TikTok"
          description="Hiện khung tránh nút bấm bên phải & đáy."
        />
        <Switch
          checked={showLipSyncDebug}
          onChange={setShowLipSyncDebug}
          label="Gỡ lỗi khẩu hình (Lip-sync)"
          description="Hiện trạng thái miệng & mức âm lượng RMS."
        />
      </div>

      {/* So sánh A/B Look, Bối cảnh & Phụ đề nhanh */}
      <div className="p-3.5 rounded-[var(--radius-md)] bg-surface border border-border space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-text">So sánh nhanh A/B</span>
          {(quickLookOverride || quickCaptionOverride || quickSceneQualityOverride) && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs min-h-[26px] px-2"
              onClick={() => {
                setQuickLookOverride(null);
                setQuickCaptionOverride(null);
                setQuickSceneQualityOverride(null);
              }}
            >
              Về mặc định
            </Button>
          )}
        </div>

        <FormField label="Không gian bối cảnh (A/B)">
          <SegmentedControl<SceneQuality>
            ariaLabel="So sánh nhanh bối cảnh 2D và 3D"
            size="sm"
            fullWidth
            value={effectiveSceneQuality}
            onChange={(val) =>
              setQuickSceneQualityOverride(val === (project.style?.sceneQuality ?? 'standard') ? null : val)
            }
            options={[
              { value: 'standard', label: '2D Chuẩn' },
              { value: 'enhanced', label: '3D Chiều sâu' },
            ]}
          />
        </FormField>

        <FormField label="Thử đổi Look tức thì">
          {({ id }) => (
            <Select
              id={id}
              value={quickLookOverride ?? ''}
              onChange={(e) => setQuickLookOverride(e.target.value || null)}
              options={[
                { value: '', label: `Theo dự án (${project.style.primaryLook})` },
                ...registeredLooks.map((l) => ({ value: l.manifest.id, label: l.manifest.name })),
              ]}
            />
          )}
        </FormField>

        <Switch
          checked={project.settings.captionsEnabled}
          onChange={(checked) =>
            onUpdateProject((prev) => ({
              ...prev,
              settings: { ...prev.settings, captionsEnabled: checked },
            }))
          }
          label="Hiển thị phụ đề trên video"
          description={project.settings.captionsEnabled ? 'Đang bật phụ đề nhúng.' : 'Đang tắt — xem và xuất video không phụ đề.'}
        />

        <FormField label="Thử đổi kiểu phụ đề">
          {({ id }) => (
            <Select
              id={id}
              disabled={!project.settings.captionsEnabled}
              value={quickCaptionOverride ?? ''}
              onChange={(e) => setQuickCaptionOverride((e.target.value as CaptionStyle) || null)}
              options={[
                { value: '', label: `Theo dự án (${CAPTION_STYLE_LABELS[project.settings.captionStyle]})` },
                ...CaptionStyleSchema.options.map((c) => ({ value: c, label: CAPTION_STYLE_LABELS[c] ?? c })),
              ]}
            />
          )}
        </FormField>

        {(quickLookOverride || quickCaptionOverride || quickSceneQualityOverride) && (
          <Button
            variant="soft"
            size="sm"
            fullWidth
            onClick={() => {
              onUpdateProject((prev) => {
                const nextStyle = normalizeProjectStyleConfig({
                  ...prev.style,
                  primaryLook: quickLookOverride ?? prev.style.primaryLook,
                  allowedLooks: quickLookOverride
                    ? Array.from(new Set([quickLookOverride, ...prev.style.allowedLooks])).slice(0, prev.style.maxLooks)
                    : prev.style.allowedLooks,
                  caption: quickCaptionOverride ? `caption-${quickCaptionOverride}` : prev.style.caption,
                  sceneQuality: quickSceneQualityOverride ?? prev.style.sceneQuality ?? 'standard',
                });
                return {
                  ...prev,
                  style: nextStyle,
                  settings: syncSettingsWithStyle(prev.settings, nextStyle),
                };
              });
              setQuickLookOverride(null);
              setQuickCaptionOverride(null);
              setQuickSceneQualityOverride(null);
            }}
          >
            Áp dụng lựa chọn A/B vào dự án
          </Button>
        )}

        <Button
          variant="secondary"
          size="sm"
          fullWidth
          leftIcon={<Images className="w-4 h-4" />}
          onClick={() => setGalleryOpen(true)}
        >
          Thư viện bối cảnh (16 mẫu)
        </Button>
      </div>

      {/* Trạng thái khung hình hiện tại */}
      <div className="p-3.5 rounded-[var(--radius-md)] bg-surface border border-border space-y-2 text-xs">
        <div className="font-semibold text-text">Khung hình đang phát</div>
        <div className="text-[11px] text-text-muted truncate" title={project.script.meta.topic}>
          Chủ đề: <span className="text-text font-medium">{project.script.meta.topic}</span>
        </div>
        <div className="grid grid-cols-2 gap-y-1 text-text-muted">
          <span>Cảnh:</span>
          <span className="font-mono text-text text-right">{activeState?.shot.id ?? '—'}</span>
          <span>Bối cảnh:</span>
          <span className="text-text text-right">{SCENE_QUALITY_LABELS[effectiveSceneQuality]}</span>
          <span>Look thực tế:</span>
          <span className="font-mono text-text text-right">{activeResolved?.lookId ?? 'classic'}</span>
          <span>Góc máy / Cỡ cảnh:</span>
          <span className="text-text text-right">
            {CAMERA_ANGLE_LABELS[
              activeState?.shot.cameraAngle ??
                (activeState ? autoDirectByShotId.get(activeState.shot.id)?.cameraAngle : undefined) ??
                'eye-level'
            ]}{' '}
            ·{' '}
            {SHOT_SIZE_LABELS[
              activeState?.shot.shotSize ??
                (activeState ? autoDirectByShotId.get(activeState.shot.id)?.shotSize : undefined) ??
                'medium'
            ]}
          </span>
          <span>Thời điểm:</span>
          <span className="text-text text-right">
            {activeState?.shot.timeOfDay ? TIME_OF_DAY_LABELS[activeState.shot.timeOfDay] : 'Mặc định'}
          </span>
          <span>Loại cảnh:</span>
          <span className="text-text text-right">{SCENE_TYPE_LABELS[activeState?.shot.sceneType ?? 'story']}</span>
          <span>Thời tiết:</span>
          <span className="text-text text-right">{WEATHER_FX_LABELS[activeState?.shot.weather ?? 'none']}</span>
        </div>
        {activeState?.activeLine && (() => {
          const speakerChar = project.characters.find((c) => c.id === activeState.activeLine!.speaker);
          const isOnScreen = activeState.characters.some((c) => c.isSpeaking);
          const audioMeta = project.audioMap[activeState.activeLine!.key];
          return (
            <div className="pt-2 border-t border-border space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-text">
                  Người nói: {speakerChar?.name ?? activeState.activeSpeakerName}
                  {speakerChar ? ` (${speakerChar.gender === 'female' ? 'Nữ' : 'Nam'})` : ''}
                </span>
                <span className="text-text-subtle">
                  {isOnScreen ? 'Trên hình' : 'Thuyết minh'}
                </span>
              </div>
              {audioMeta?.voice && (
                <div className="text-[11px] text-text-muted">
                  Giọng WAV: <span className="font-mono text-text">{audioMeta.voice}</span>
                </div>
              )}
              <p className="text-xs text-text mt-0.5 leading-relaxed">“{activeState.activeLine.text}”</p>
            </div>
          );
        })()}
      </div>
    </div>
  );

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Banner nhắc thiếu WAV nếu có */}
      {missingWavCount > 0 && (
        <div className="shrink-0 p-3 rounded-[var(--radius-md)] bg-warning-soft border border-warning/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-text">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
            <span>{VI.emptyStates.noAudioBanner} (Thiếu {missingWavCount} câu)</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onSynthesizeAll}>
            Tạo giọng đọc còn thiếu
          </Button>
        </div>
      )}

      {/* Tablet/Mobile Quick Drawer Triggers */}
      <div className="shrink-0 flex lg:hidden items-center justify-between gap-2">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<List className="w-4 h-4" />}
          onClick={() => (window.innerWidth < 640 ? setMobileListOpen(true) : setTabletLeftOpen(true))}
        >
          Cảnh ({timeline.shots.length})
        </Button>

        <div className="flex items-center gap-1.5">
          <IconButton
            label={pinMobileStage ? 'Bỏ ghim sân khấu' : 'Ghim sân khấu trên cùng'}
            variant="secondary"
            size="sm"
            className="sm:hidden"
            icon={pinMobileStage ? <Pin className="w-4 h-4 text-primary" /> : <PinOff className="w-4 h-4" />}
            onClick={() => setPinMobileStage((v) => !v)}
          />
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Sliders className="w-4 h-4" />}
            onClick={() => (window.innerWidth < 640 ? setMobileInspectorOpen(true) : setTabletRightOpen(true))}
          >
            Tùy chọn & A/B
          </Button>
        </div>
      </div>

      {/* Bố cục 3 cột Desktop khóa viewport, cuộn độc lập từng vùng */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-y-auto overscroll-contain lg:overflow-hidden">
        {/* Cột trái: Danh sách cảnh (Desktop) */}
        <aside className="hidden lg:flex flex-col w-[224px] xl:w-[244px] shrink-0 min-h-0 overflow-y-auto overscroll-contain pr-1">
          {renderShotList()}
        </aside>

        {/* Cột giữa: Sân khấu 9:16 + Thanh điều khiển phát + Dải timeline */}
        <section className="flex-1 min-w-0 lg:min-h-0 lg:overflow-y-auto overscroll-contain space-y-3 pb-2">
          <div
            className={[
              'rounded-[var(--radius-lg)] bg-surface border border-border p-3 sm:p-4 space-y-3',
              pinMobileStage ? 'sticky top-0 z-20 sm:static' : '',
            ].join(' ')}
          >
            {/* Khung sân khấu giữ tỷ lệ theo project (9:16 hoặc 16:9), scale bằng CSS */}
            <div
              className={`relative mx-auto ${
                isLandscape
                  ? 'aspect-video w-full max-w-[920px]'
                  : 'aspect-[9/16] max-h-[46dvh] sm:max-h-[56dvh] lg:max-h-[60dvh] w-auto'
              } rounded-[var(--radius-md)] overflow-hidden bg-slate-950 border border-border-strong shadow-[var(--shadow-md)]`}
            >
              {previewEngine === 'remotion' ? (
                <Player
                  ref={remotionPlayerRef}
                  component={CartoonVideoComposition}
                  inputProps={remotionInputProps}
                  durationInFrames={Math.max(1, timeline.totalFrames)}
                  fps={timeline.fps}
                  compositionWidth={stageWidth}
                  compositionHeight={stageHeight}
                  initialFrame={Math.min(
                    Math.max(0, timeline.totalFrames - 1),
                    msToFrame(playheadMsRef.current, timeline.fps),
                  )}
                  controls={false}
                  clickToPlay={false}
                  doubleClickToFullscreen={false}
                  spaceKeyToPlayOrPause={false}
                  acknowledgeRemotionLicense
                  style={{ width: '100%', height: '100%' }}
                />
              ) : (
                <div ref={stageHostRef} className="pixi-stage-host w-full h-full" />
              )}

              {/* Lớp phủ gỡ lỗi khẩu hình Lip-sync */}
              {showLipSyncDebug && (
                <div className="absolute top-2 left-2 right-2 p-2 rounded-[var(--radius-sm)] bg-slate-950/80 text-white text-[11px] font-mono tabular-nums flex items-center justify-between gap-2 pointer-events-none">
                  <span>
                    Khẩu hình:{' '}
                    <strong>
                      {activeState?.characters.find((c) => c.isSpeaking)?.mouthShape ?? 'closed'}
                    </strong>
                  </span>
                  <span>F#{msToFrame(displayTimeMs, timeline.fps)}</span>
                </div>
              )}
            </div>

            {/* Scrubber có đánh dấu ranh giới cảnh */}
            <div className="space-y-1.5">
              <div className="relative flex items-center h-6">
                {/* Vạch đánh dấu ranh giới cảnh */}
                <div className="pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  {timeline.shots.map((s) => {
                    const leftPct = timeline.totalDurationMs > 0 ? (s.startMs / timeline.totalDurationMs) * 100 : 0;
                    return (
                      <span
                        key={s.shotId}
                        className="absolute top-0 bottom-0 w-px bg-border-strong"
                        style={{ left: `${leftPct}%` }}
                      />
                    );
                  })}
                </div>
                <input
                  ref={scrubberInputRef}
                  type="range"
                  aria-label="Thanh tua thời gian xem trước"
                  min={0}
                  max={Math.max(1, timeline.totalDurationMs)}
                  step={Math.round(1000 / timeline.fps)}
                  defaultValue={0}
                  onInput={(e) => seekTo(Number((e.target as HTMLInputElement).value))}
                  className="relative z-10 w-full h-2 accent-primary bg-transparent cursor-pointer"
                />
              </div>

              {/* Thanh điều khiển phát (Transport) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <IconButton label="Cảnh trước ([)" variant="secondary" size="sm" icon={<SkipBack className="w-4 h-4" />} onClick={() => jumpShot(-1)} />
                  <IconButton
                    label="Lùi 1 khung (←)"
                    variant="secondary"
                    size="sm"
                    icon={<ChevronLeft className="w-4 h-4" />}
                    onClick={() => seekTo(playheadMsRef.current - Math.round(1000 / timeline.fps))}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    onClick={() => void togglePlay()}
                  >
                    {isPlaying ? 'Dừng' : 'Phát'}
                  </Button>
                  <IconButton
                    label="Tiến 1 khung (→)"
                    variant="secondary"
                    size="sm"
                    icon={<ChevronRight className="w-4 h-4" />}
                    onClick={() => seekTo(playheadMsRef.current + Math.round(1000 / timeline.fps))}
                  />
                  <IconButton label="Cảnh sau (])" variant="secondary" size="sm" icon={<SkipForward className="w-4 h-4" />} onClick={() => jumpShot(1)} />
                </div>

                <span ref={timeLabelRef} className="text-xs font-mono tabular-nums font-semibold text-text">
                  {formatTimecodeShort(displayTimeMs, true)} / {formatTimecodeShort(timeline.totalDurationMs)}
                </span>

                <div className="flex items-center gap-1">
                  <IconButton
                    label={loopShotId ? 'Tắt lặp cảnh' : 'Lặp lại cảnh đang xem'}
                    variant={loopShotId ? 'soft' : 'ghost'}
                    size="sm"
                    icon={<Repeat className="w-4 h-4" />}
                    onClick={() =>
                      setLoopShotId((prev) => (prev ? null : (activeState?.shot.id ?? timeline.shots[0]?.shotId ?? null)))
                    }
                  />
                  <IconButton
                    label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                    variant="ghost"
                    size="sm"
                    icon={muted ? <VolumeX className="w-4 h-4 text-danger" /> : <Volume2 className="w-4 h-4" />}
                    onClick={() => setMuted((v) => !v)}
                  />
                  <IconButton
                    label="Trộn lại âm thanh xem trước"
                    variant="ghost"
                    size="sm"
                    loading={mixingAudio}
                    icon={<RefreshCw className="w-4 h-4" />}
                    onClick={() => void rebuildPreviewMix()}
                  />
                  <IconButton
                    label="Bảng phím tắt (?)"
                    variant="ghost"
                    size="sm"
                    icon={<Keyboard className="w-4 h-4" />}
                    onClick={onOpenShortcuts}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Dải timeline các cảnh (cuộn ngang trong khung riêng) */}
          <div className="p-3 rounded-[var(--radius-lg)] bg-surface border border-border space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-text">Dải timeline các cảnh</span>
              <StatusPill tone={hasRealVoice ? 'success' : 'neutral'} dot>
                {hasRealVoice ? 'Đã đồng bộ WAV 48kHz' : 'Chưa trộn âm (bấm Phát để trộn)'}
              </StatusPill>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {timeline.shots.map((ts) => {
                const active = activeState?.shot.id === ts.shotId;
                const widthPx = Math.max(76, Math.round((ts.durationMs / 1000) * 18));
                return (
                  <button
                    key={ts.shotId}
                    type="button"
                    onClick={() => seekTo(ts.startMs + 20)}
                    style={{ minWidth: `${widthPx}px` }}
                    className={[
                      'px-2.5 py-2 rounded-[var(--radius-sm)] border text-left transition-colors shrink-0',
                      active
                        ? 'bg-primary text-primary-fg border-primary'
                        : 'bg-surface-subtle text-text border-border hover:border-border-strong',
                    ].join(' ')}
                  >
                    <div className="text-[11px] font-mono font-bold leading-none">{ts.shotId}</div>
                    <div className={`text-[10px] font-mono tabular-nums mt-1 ${active ? 'opacity-85' : 'text-text-muted'}`}>
                      {(ts.durationMs / 1000).toFixed(1)}s
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Cột phải: Inspector & A/B Look (Desktop) */}
        <aside className="hidden lg:block w-[292px] xl:w-[320px] shrink-0 min-h-0 overflow-y-auto overscroll-contain pr-1 pb-2">
          {renderInspector()}
        </aside>
      </div>

      {/* Audio element ẩn phục vụ phát đồng bộ */}
      <audio ref={audioElRef} className="hidden" />

      {/* Tablet Drawers & Mobile BottomSheets */}
      <Drawer open={tabletLeftOpen} onClose={() => setTabletLeftOpen(false)} side="left" title="Danh sách cảnh">
        {renderShotList(() => setTabletLeftOpen(false))}
      </Drawer>
      <Drawer open={tabletRightOpen} onClose={() => setTabletRightOpen(false)} side="right" title="Tùy chọn & A/B Look">
        {renderInspector()}
      </Drawer>
      <BottomSheet open={mobileListOpen} onClose={() => setMobileListOpen(false)} title="Danh sách cảnh">
        {renderShotList(() => setMobileListOpen(false))}
      </BottomSheet>
      <BottomSheet open={mobileInspectorOpen} onClose={() => setMobileInspectorOpen(false)} title="Tùy chọn & A/B Look">
        {renderInspector()}
      </BottomSheet>

      <SceneGalleryDialog
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        initialBackgroundId={activeState?.shot.backgroundId}
        initialLookId={activeResolved?.lookId}
        characters={project.characters}
      />
    </div>
  );
}
