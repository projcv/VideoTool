import { Download, Eye, Layers, Loader2, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DeterministicFrameRenderer } from '../../../render/frameRenderer';
import { getSceneLightingProfile, getSceneReference } from '../../../scene/refs';
import {
  DEFAULT_SETTINGS,
  STARTER_CHARACTERS,
} from '../../../shared/assets';
import { getAllBuiltin3DScenes } from '../../lib/sceneCatalog';
import {
  DEFAULT_PROJECT_STYLE,
  type CameraAngle,
  type Character,
  type SceneQuality,
  type Script,
  type ShotSize,
  type TimeOfDay,
} from '../../../shared/schemas';
import { buildTimeline } from '../../../shared/timeline';
import { defaultStyleRegistry, resolveProjectStyles } from '../../../styles';
import { Button, Dialog, FormField, SegmentedControl, Select, Switch } from '../../ui';

export interface SceneGalleryDialogProps {
  open: boolean;
  onClose: () => void;
  initialBackgroundId?: string;
  initialLookId?: string;
  characters?: readonly Character[];
}

const COMPACT_TIME_LABELS: Record<TimeOfDay, string> = {
  day: 'Ban ngày',
  sunset: 'Hoàng hôn',
  night: 'Ban đêm',
};

const COMPACT_ANGLE_LABELS: Record<CameraAngle, string> = {
  'eye-level': 'Ngang tầm mắt',
  'low-angle': 'Góc thấp (hất lên)',
  'high-angle': 'Góc cao (nhìn xuống)',
  'top-down': 'Từ trên xuống',
};

const COMPACT_SHOT_SIZE_LABELS: Record<ShotSize, string> = {
  establishing: 'Đại cảnh (Establishing)',
  wide: 'Toàn cảnh (Wide)',
  medium: 'Trung cảnh (Medium)',
  'close-up': 'Cận cảnh (Close-up)',
};

const CATEGORY_LABELS: Record<string, string> = {
  indoor: 'Nội thất',
  outdoor: 'Ngoài trời',
  abstract: 'Sân khấu trình chiếu',
};

export function SceneGalleryDialog({
  open,
  onClose,
  initialBackgroundId,
  initialLookId,
  characters,
}: SceneGalleryDialogProps) {
  const builtinScenes = useMemo(() => getAllBuiltin3DScenes(), []);
  const [backgroundId, setBackgroundId] = useState<string>(initialBackgroundId || getAllBuiltin3DScenes()[0]!.id);
  const [sceneQuality, setSceneQuality] = useState<SceneQuality>('enhanced');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('eye-level');
  const [shotSize, setShotSize] = useState<ShotSize>('medium');
  const [lookId, setLookId] = useState<string>(initialLookId || 'classic');
  const [showSampleCast, setShowSampleCast] = useState<boolean>(true);
  const [showSampleProp, setShowSampleProp] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<DeterministicFrameRenderer | null>(null);
  const [rendererReady, setRendererReady] = useState(false);

  const looks = useMemo(() => defaultStyleRegistry.listLooks(), []);
  const sceneRef = useMemo(() => getSceneReference(backgroundId), [backgroundId]);
  const { profile: lighting } = useMemo(() => getSceneLightingProfile(sceneRef, timeOfDay), [sceneRef, timeOfDay]);

  const sampleCharacters = useMemo<Character[]>(() => {
    if (characters && characters.length >= 2) return [characters[0]!, characters[1]!];
    return STARTER_CHARACTERS.slice(0, 2);
  }, [characters]);

  useEffect(() => {
    if (!open) return;
    if (initialBackgroundId && builtinScenes.some((b) => b.id === initialBackgroundId)) {
      setBackgroundId(initialBackgroundId);
    }
    if (initialLookId) {
      setLookId(initialLookId);
    }
  }, [open, initialBackgroundId, initialLookId]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setRendererReady(false);
    setRenderError(null);
    const renderer = new DeterministicFrameRenderer();
    renderer
      .init({ width: 540, height: 960 })
      .then((canvas) => {
        if (!alive) {
          renderer.destroy();
          return;
        }
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        rendererRef.current = renderer;
        if (stageHostRef.current) {
          stageHostRef.current.innerHTML = '';
          stageHostRef.current.appendChild(canvas);
        }
        setRendererReady(true);
      })
      .catch((err) => {
        if (!alive) return;
        setRenderError(err instanceof Error ? err.message : 'Không thể khởi tạo bộ kết xuất đồ họa sân khấu.');
      });
    return () => {
      alive = false;
      setRendererReady(false);
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [open]);

  const syntheticScript = useMemo<Script>(() => {
    const c1 = sampleCharacters[0]!;
    const c2 = sampleCharacters[1] ?? sampleCharacters[0]!;
    return {
      meta: {
        topic: 'Kiểm định bối cảnh & góc máy',
        language: 'vi',
        targetDurationMs: 60000,
        seed: 202604,
      },
      customBackgrounds: [],
      customObjects: [],
      shots: [
        {
          id: 'GAL01',
          title: sceneRef.name,
          backgroundId,
          timeOfDay,
          cameraAngle,
          shotSize,
          camera: 'static',
          transition: 'cut',
          weather: 'none',
          sceneType: 'story',
          look: lookId,
          showSpeechBubble: false,
          characters: showSampleCast
            ? [
                {
                  characterId: c1.id,
                  slot: 'left',
                  facing: 'right',
                  initialPose: 'talk',
                  initialEmotion: 'happy',
                  scale: 1,
                  motion: 'none',
                  startAtMs: 0,
                  standAt: { x: 0.3, depth: 0.72 },
                },
                {
                  characterId: c2.id,
                  slot: 'right',
                  facing: 'left',
                  initialPose: 'idle',
                  initialEmotion: 'neutral',
                  scale: 1,
                  motion: 'none',
                  startAtMs: 0,
                  standAt: { x: 0.72, depth: 0.56 },
                },
              ]
            : [],
          props: showSampleProp
            ? [
                {
                  propId: 'house-model',
                  layer: 'mid',
                  x: 540,
                  y: 660,
                  scale: 0.9,
                  motion: 'float',
                  startAtMs: 0,
                  scaleMode: 'overlay',
                },
              ]
            : [],
          lines: [
            {
              speaker: c1.id,
              text: 'Xem trước tỷ lệ người, chân trời và ánh sáng của bối cảnh.',
              emotion: 'happy',
              pose: 'talk',
            },
          ],
          sfx: [],
        },
      ],
    };
  }, [backgroundId, timeOfDay, cameraAngle, shotSize, lookId, showSampleCast, showSampleProp, sampleCharacters, sceneRef.name]);

  useEffect(() => {
    if (!open || !rendererReady || !rendererRef.current) return;
    let rafId = 0;
    const drawFrame = () => {
      if (!rendererRef.current) return;
      try {
        setRenderError(null);
        const timeline = buildTimeline(syntheticScript, {}, DEFAULT_SETTINGS);
        const resolved = resolveProjectStyles(syntheticScript, {
          ...DEFAULT_PROJECT_STYLE,
          primaryLook: lookId,
          allowedLooks: [lookId],
          sceneQuality,
        });
        rendererRef.current.renderAtTime(450, timeline, syntheticScript, sampleCharacters, {
          showSafeArea: false,
          captionsEnabled: false,
          captionStyle: 'karaoke',
          showShotCodeHud: false,
          seed: 202604,
          frameIndex: 13,
          resolvedShotStyle: resolved.shots[0],
          sceneQuality,
        });
      } catch (err) {
        setRenderError(err instanceof Error ? err.message : 'Lỗi kết xuất khung hình xem trước.');
      }
    };
    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [open, rendererReady, syntheticScript, sampleCharacters, lookId, sceneQuality]);

  const handleDownloadSnapshot = () => {
    const canvas = rendererRef.current?.getCanvas();
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `scene-${backgroundId}-${sceneQuality}-${timeOfDay}-${cameraAngle}-${shotSize}-${lookId}.png`;
    a.click();
  };

  const sceneCount = builtinScenes.length;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Thư viện bối cảnh 3D & Kiểm định góc máy (${sceneCount} bối cảnh 3D)`}
      description="So sánh trực tiếp chế độ 2D Chuẩn ↔ 3D Chiều sâu, 3 thời điểm ngày/đêm, 4 góc máy, 4 cỡ cảnh và 6 phong cách Look."
      size="xl"
      footer={
        <>
          <Button
            variant="secondary"
            leftIcon={<Download className="w-4 h-4" />}
            onClick={handleDownloadSnapshot}
            disabled={!rendererReady}
          >
            Tải ảnh PNG so sánh
          </Button>
          <Button variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start min-w-0">
        {/* Cột trái: Danh sách bối cảnh */}
        <div className="lg:col-span-3 min-w-0 space-y-1.5 max-h-[60dvh] overflow-y-auto pr-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-text-subtle px-1 pb-1">
            {sceneCount} Bối cảnh 3D dựng sẵn
          </div>
          {builtinScenes.map((bg) => {
            const active = bg.id === backgroundId;
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => setBackgroundId(bg.id)}
                className={[
                  'w-full text-left px-2.5 py-2 rounded-[var(--radius-md)] border text-xs transition-colors flex items-center justify-between gap-2 min-w-0',
                  active
                    ? 'bg-primary-soft/80 border-primary text-text font-semibold'
                    : 'bg-surface border-border text-text-muted hover:text-text hover:border-border-strong',
                ].join(' ')}
              >
                <span className="truncate">{bg.label}</span>
                <span className="text-[10px] font-mono opacity-65 shrink-0">{bg.id}</span>
              </button>
            );
          })}
        </div>

        {/* Cột giữa: Sân khấu 9:16 sạch thoáng, không che khuất */}
        <div className="lg:col-span-4 min-w-0 flex flex-col items-center gap-2.5">
          <div className="relative mx-auto h-[min(58dvh,540px)] aspect-[9/16] max-w-full shrink-0 rounded-[var(--radius-md)] overflow-hidden bg-surface-subtle border border-border-strong shadow-[var(--shadow-md)]">
            <div ref={stageHostRef} className="pixi-stage-host w-full h-full" />
            {!rendererReady && !renderError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-subtle text-text-muted text-xs px-4 text-center">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                <span>Đang dựng khung hình {sceneQuality === 'enhanced' ? '3D' : '2D'}…</span>
              </div>
            )}
            {renderError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-surface-subtle text-danger text-xs px-4 text-center">
                <span className="font-semibold">Không thể hiển thị khung hình</span>
                <span className="text-[11px] text-text-muted">{renderError}</span>
              </div>
            )}
          </div>
          <div className="text-[11px] text-text-muted text-center leading-relaxed px-2">
            <span className="font-semibold text-text">{sceneRef.name}</span>
            {' · '}
            <span>{sceneQuality === 'enhanced' ? '3D Chiều sâu' : '2D Chuẩn'}</span>
            {' · '}
            <span>{COMPACT_TIME_LABELS[timeOfDay]}</span>
            {' · '}
            <span>{COMPACT_ANGLE_LABELS[cameraAngle]}</span>
          </div>
        </div>

        {/* Cột phải: Bộ điều khiển & Hồ sơ tham chiếu */}
        <div className="lg:col-span-5 min-w-0 space-y-3.5">
          <div className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-3 min-w-0">
            <div className="text-xs font-semibold text-text flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>Chế độ kết xuất & So sánh</span>
            </div>

            <SegmentedControl<SceneQuality>
              ariaLabel="So sánh chế độ bối cảnh"
              size="sm"
              fullWidth
              value={sceneQuality}
              onChange={setSceneQuality}
              options={[
                { value: 'standard', label: '2D Chuẩn' },
                { value: 'enhanced', label: '3D Chiều sâu' },
              ]}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <FormField label="Thời điểm">
                {({ id }) => (
                  <Select
                    id={id}
                    value={timeOfDay}
                    onChange={(e) => setTimeOfDay(e.target.value as TimeOfDay)}
                    options={Object.entries(COMPACT_TIME_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                )}
              </FormField>
              <FormField label="Phong cách Look">
                {({ id }) => (
                  <Select
                    id={id}
                    value={lookId}
                    onChange={(e) => setLookId(e.target.value)}
                    options={looks.map((l) => ({ value: l.manifest.id, label: l.manifest.name }))}
                  />
                )}
              </FormField>
              <FormField label="Góc máy">
                {({ id }) => (
                  <Select
                    id={id}
                    value={cameraAngle}
                    onChange={(e) => setCameraAngle(e.target.value as CameraAngle)}
                    options={Object.entries(COMPACT_ANGLE_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                )}
              </FormField>
              <FormField label="Cỡ cảnh">
                {({ id }) => (
                  <Select
                    id={id}
                    value={shotSize}
                    onChange={(e) => setShotSize(e.target.value as ShotSize)}
                    options={Object.entries(COMPACT_SHOT_SIZE_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                )}
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <Switch checked={showSampleCast} onChange={setShowSampleCast} label="Hiện 2 nhân vật mẫu" />
              <Switch checked={showSampleProp} onChange={setShowSampleProp} label="Hiện đạo cụ minh họa" />
            </div>
          </div>

          {/* Hồ sơ tham chiếu bối cảnh (SceneReference) */}
          <div className="p-3.5 rounded-[var(--radius-md)] bg-surface border border-border space-y-2.5 text-xs min-w-0">
            <div className="font-semibold text-text flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>Hồ sơ tham chiếu vật lý</span>
            </div>
            <div className="grid grid-cols-2 gap-y-1.5 text-text-muted">
              <span>Phân loại:</span>
              <span className="font-medium text-text text-right">{CATEGORY_LABELS[sceneRef.category] ?? sceneRef.category}</span>
              <span>Đường chân trời (ngang mắt):</span>
              <span className="font-mono tabular-nums text-text text-right">
                {Math.round((sceneRef.horizonByAngle['eye-level'] / 1920) * 100)}% ({sceneRef.horizonByAngle['eye-level']}px)
              </span>
              <span>Vùng mặt đất chuẩn:</span>
              <span className="font-mono tabular-nums text-text text-right">
                Y {sceneRef.standZones[0]?.minY ?? 1220}–{sceneRef.standZones[0]?.maxY ?? 1540}px
              </span>
              <span>Ánh sáng ({COMPACT_TIME_LABELS[timeOfDay]}):</span>
              <span className="font-mono tabular-nums text-text text-right">
                {lighting.sunAzimuthDeg}° · Bóng {Math.round(lighting.shadowAlpha * 100)}%
              </span>
            </div>

            <div className="pt-2 border-t border-border space-y-1.5">
              <div className="text-[11px] font-semibold text-text-subtle flex items-center gap-1">
                <Eye className="w-3 h-3 shrink-0" />
                <span>Mốc tỷ lệ chuẩn (Scale Anchors)</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                {sceneRef.scaleAnchors.map((a) => (
                  <div key={a.label} className="flex items-baseline justify-between gap-2 border-b border-border/50 pb-0.5">
                    <dt className="text-text-muted truncate">{a.label}</dt>
                    <dd className="font-mono tabular-nums text-text shrink-0">{a.realHeightM}m</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
