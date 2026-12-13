import {
  AlertTriangle,
  Eye,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  SkipBack,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DeterministicFrameRenderer } from '../../render/frameRenderer';
import { BACKGROUND_MANIFEST } from '../../shared/assets';
import type { Project, Timeline } from '../../shared/schemas';
import { formatTimecode, msToFrame, resolveStateAt } from '../../shared/timeline';
import { buildMixedPreviewWav } from '../services/audioMixer';

interface PreviewTabProps {
  project: Project;
  timeline: Timeline;
  busyAction: string | null;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onExtendWithGemini: (deficitSeconds: number) => Promise<void>;
  onAddBrollPause: () => void;
}

export function PreviewTab({
  project,
  timeline,
  busyAction,
  onUpdateProject,
  onExtendWithGemini,
  onAddBrollPause,
}: PreviewTabProps) {
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSafeArea, setShowSafeArea] = useState(false);
  const [loopShotId, setLoopShotId] = useState<string | null>(null);
  const [mixingAudio, setMixingAudio] = useState(false);
  const [mixedAudioUrl, setMixedAudioUrl] = useState<string | null>(null);
  const [hasRealVoice, setHasRealVoice] = useState(false);

  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<DeterministicFrameRenderer | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastWallRef = useRef<number>(0);

  const shortWarning = timeline.warnings.find((w) => w.code === 'TOO_SHORT_UNDER_60S');

  // Khởi tạo sân khấu PixiJS v8 dọc 9:16 sắc nét (540×960 nội bộ)
  useEffect(() => {
    let alive = true;
    const renderer = new DeterministicFrameRenderer();
    renderer.init({ width: 540, height: 960 }).then((canvas) => {
      if (!alive) {
        renderer.destroy();
        return;
      }
      rendererRef.current = renderer;
      if (stageHostRef.current) {
        stageHostRef.current.innerHTML = '';
        canvas.className = 'w-full h-full object-contain';
        stageHostRef.current.appendChild(canvas);
      }
      renderer.renderAtTime(currentTimeMs, timeline, project.script, project.characters, {
        showSafeArea,
        captionsEnabled: project.settings.captionsEnabled,
        captionStyle: project.settings.captionStyle,
        showShotCodeHud: project.settings.showShotCodeHud,
        seed: project.script.meta.seed,
      });
    });

    return () => {
      alive = false;
      renderer.destroy();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cập nhật khung hình tức thì theo mốc thời gian tuyệt đối (scrub hoàn toàn tất định)
  useEffect(() => {
    rendererRef.current?.renderAtTime(currentTimeMs, timeline, project.script, project.characters, {
      showSafeArea,
      captionsEnabled: project.settings.captionsEnabled,
      captionStyle: project.settings.captionStyle,
      showShotCodeHud: project.settings.showShotCodeHud,
      seed: project.script.meta.seed,
    });
  }, [
    currentTimeMs,
    timeline,
    project.script,
    project.characters,
    showSafeArea,
    project.settings.captionsEnabled,
    project.settings.captionStyle,
    project.settings.showShotCodeHud,
  ]);

  // Dựng track âm thanh trộn đồng bộ cho phần xem trước
  const rebuildPreviewMix = async (): Promise<string | null> => {
    setMixingAudio(true);
    try {
      if (mixedAudioUrl) URL.revokeObjectURL(mixedAudioUrl);
      const mixed = await buildMixedPreviewWav(project, timeline);
      setMixedAudioUrl(mixed.url);
      setHasRealVoice(mixed.hasVoice);
      if (audioElRef.current) {
        audioElRef.current.src = mixed.url;
      }
      return mixed.url;
    } finally {
      setMixingAudio(false);
    }
  };

  useEffect(() => {
    return () => {
      if (mixedAudioUrl) URL.revokeObjectURL(mixedAudioUrl);
    };
  }, [mixedAudioUrl]);

  // Vòng phát xem trước đọc thời gian từ <audio> (khi có track âm thanh) để khớp tuyệt đối khẩu hình
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioElRef.current?.pause();
      return;
    }

    const activeLoopShot = loopShotId ? timeline.shots.find((s) => s.shotId === loopShotId) : null;
    const minMs = activeLoopShot ? activeLoopShot.startMs : 0;
    const maxMs = activeLoopShot ? activeLoopShot.endMs : timeline.totalDurationMs;

    lastWallRef.current = performance.now();

    const audio = audioElRef.current;
    if (audio && mixedAudioUrl) {
      audio.currentTime = Math.max(minMs, Math.min(maxMs - 50, currentTimeMs)) / 1000;
      audio.play().catch(() => {});
    }

    const tick = (now: number) => {
      const dt = now - lastWallRef.current;
      lastWallRef.current = now;

      if (audio && mixedAudioUrl && !audio.paused) {
        let nextMs = Math.round(audio.currentTime * 1000);
        if (nextMs >= maxMs) {
          if (activeLoopShot) {
            nextMs = minMs;
            audio.currentTime = minMs / 1000;
          } else {
            setCurrentTimeMs(maxMs);
            setIsPlaying(false);
            return;
          }
        }
        setCurrentTimeMs(nextMs);
      } else {
        setCurrentTimeMs((prev) => {
          const next = prev + dt;
          if (next >= maxMs) {
            if (activeLoopShot) return minMs;
            setIsPlaying(false);
            return maxMs;
          }
          return next;
        });
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, loopShotId, mixedAudioUrl, timeline.totalDurationMs]);

  const handleTogglePlay = async () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (!mixedAudioUrl) {
      await rebuildPreviewMix();
    }
    if (currentTimeMs >= timeline.totalDurationMs - 80) {
      setCurrentTimeMs(0);
    }
    setIsPlaying(true);
  };

  const handleScrub = (ms: number) => {
    const clamped = Math.max(0, Math.min(timeline.totalDurationMs, ms));
    setCurrentTimeMs(clamped);
    if (audioElRef.current && mixedAudioUrl) {
      audioElRef.current.currentTime = clamped / 1000;
    }
  };

  const activeState = resolveStateAt(timeline, project.script, project.characters, currentTimeMs);
  const currentFrame = msToFrame(currentTimeMs, timeline.fps);

  return (
    <div className="space-y-5">
      <audio ref={audioElRef} className="hidden" />

      {shortWarning && (
        <div className="p-3.5 bg-[#291D0B] border border-[#854D0E] rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2 text-xs text-[#FDE68A] min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5 sm:mt-0" />
            <span>{shortWarning.message}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => onExtendWithGemini(Math.ceil((shortWarning.deficitMs ?? 12000) / 1000))}
              className="px-3 py-1.5 text-xs font-medium bg-[#D97706] hover:bg-[#B45309] text-white rounded whitespace-nowrap"
            >
              Nhờ Gemini mở rộng
            </button>
            <button
              type="button"
              onClick={onAddBrollPause}
              className="px-3 py-1.5 text-xs font-medium bg-[#151A26] hover:bg-[#1E293B] text-[#FDE68A] border border-[#854D0E] rounded whitespace-nowrap"
            >
              Thêm cảnh B-roll / nghỉ
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Khung hình dọc 9:16 tâm điểm (dính mượt khi cuộn danh sách tới 30 cảnh trên desktop) */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col items-center bg-[#0F131C] border border-[#232B3D] rounded-lg p-4 sm:p-5 min-w-0">
          <div className="w-full max-w-[300px] sm:max-w-[330px] aspect-[9/16] bg-black rounded-lg overflow-hidden border border-[#2B354B] shadow-2xl">
            <div ref={stageHostRef} className="w-full h-full" />
          </div>

          <div className="w-full max-w-[300px] sm:max-w-[330px] mt-4 flex items-center justify-between gap-2 text-xs text-[#94A3B8] font-mono tabular-nums">
            <span className="font-semibold text-[#60A5FA]">{activeState?.shot.id ?? 'SH001'}</span>
            <span>
              {formatTimecode(currentTimeMs)} / {formatTimecode(timeline.totalDurationMs)}
            </span>
            <span>
              F {currentFrame}/{timeline.totalFrames}
            </span>
          </div>
        </div>

        {/* Điều khiển phát đồng bộ & Danh sách cảnh */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  disabled={mixingAudio}
                  className="h-9 inline-flex items-center gap-2 px-4 text-xs sm:text-sm font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-md whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                  {isPlaying ? 'Tạm dừng' : 'Phát xem trước'}
                </button>
                <button
                  type="button"
                  onClick={() => handleScrub(0)}
                  title="Về đầu video"
                  className="h-9 w-9 inline-flex items-center justify-center bg-[#0F131C] hover:bg-[#1E293B] border border-[#2B354B] rounded-md text-[#CBD5E1]"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={rebuildPreviewMix}
                  disabled={mixingAudio}
                  className="h-9 inline-flex items-center gap-1.5 px-3 text-xs bg-[#0F131C] hover:bg-[#1E293B] border border-[#2B354B] rounded-md text-[#CBD5E1] whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${mixingAudio ? 'animate-spin' : ''}`} />
                  {mixingAudio ? 'Đang trộn âm...' : 'Đồng bộ lại âm thanh'}
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {hasRealVoice ? 'Đang phát giọng đọc + nhạc' : 'Chưa có WAV (xem khung hình)'}
                </span>
              </div>
            </div>

            {/* Thanh tua tuyệt đối & Dải cảnh cuộn mượt cho kịch bản lên tới 30 cảnh */}
            <div className="space-y-2">
              <input
                type="range"
                min={0}
                max={Math.max(100, timeline.totalDurationMs)}
                step={33}
                value={Math.round(currentTimeMs)}
                onChange={(e) => handleScrub(Number(e.target.value))}
                className="w-full accent-[#3B82F6]"
              />
              <div className="w-full overflow-x-auto pb-1">
                <div className="flex min-w-full h-8 rounded overflow-hidden border border-[#232B3D] bg-[#0F131C]">
                  {timeline.shots.map((s) => {
                    const pct = (s.durationMs / Math.max(1, timeline.totalDurationMs)) * 100;
                    const isCurrent = activeState?.shot.id === s.shotId;
                    return (
                      <button
                        key={s.shotId}
                        type="button"
                        onClick={() => handleScrub(s.startMs + 20)}
                        style={{ flexBasis: `${pct}%` }}
                        title={`${s.shotId} (${(s.durationMs / 1000).toFixed(1)}s)`}
                        className={`flex-1 min-w-[52px] h-full text-[10px] font-mono border-r border-[#232B3D] last:border-r-0 truncate px-1.5 transition-colors ${
                          isCurrent
                            ? 'bg-[#3B82F6]/35 text-white font-semibold'
                            : 'text-[#94A3B8] hover:bg-[#1E293B]'
                        }`}
                      >
                        {s.shotId}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Tùy chọn hiển thị lớp phủ */}
            <div className="pt-3 border-t border-[#232B3D] flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs text-[#CBD5E1]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSafeArea}
                  onChange={(e) => setShowSafeArea(e.target.checked)}
                  className="accent-[#3B82F6]"
                />
                <Eye className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                <span>Hiển thị vùng an toàn 9:16 (12% đỉnh · 20% đáy)</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.settings.captionsEnabled}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      settings: { ...p.settings, captionsEnabled: e.target.checked },
                    }))
                  }
                  className="accent-[#3B82F6]"
                />
                <span>Bật phụ đề</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.settings.showShotCodeHud}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      settings: { ...p.settings, showShotCodeHud: e.target.checked },
                    }))
                  }
                  className="accent-[#3B82F6]"
                />
                <span>Hiện mã cảnh (SH001)</span>
              </label>
            </div>
          </div>

          {/* Danh sách cảnh để nhảy nhanh & lặp từng cảnh */}
          <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Danh sách cảnh trên Timeline</h3>
              <span className="text-xs font-mono text-[#94A3B8] tabular-nums shrink-0">
                {timeline.shots.length} cảnh · {timeline.fps} fps
              </span>
            </div>

            <div className="divide-y divide-[#232B3D] max-h-[420px] overflow-y-auto pr-1">
              {timeline.shots.map((tShot, idx) => {
                const shot = project.script.shots[idx];
                const isCurrent = activeState?.shot.id === tShot.shotId;
                const isLooped = loopShotId === tShot.shotId;
                const bgLabel =
                  BACKGROUND_MANIFEST.find((b) => b.id === shot?.backgroundId)?.label ?? shot?.backgroundId;

                return (
                  <div
                    key={tShot.shotId}
                    className={`py-2.5 px-2.5 flex items-center justify-between gap-3 text-xs rounded ${
                      isCurrent ? 'bg-[#1B2232]' : 'hover:bg-[#1B2232]/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleScrub(tShot.startMs + 20)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#60A5FA] shrink-0">{tShot.shotId}</span>
                        <span className="text-[#F1F5F9] font-medium truncate">
                          {shot?.title || shot?.lines[0]?.text}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#94A3B8] mt-0.5 font-mono tabular-nums truncate">
                        {formatTimecode(tShot.startMs)} → {formatTimecode(tShot.endMs)} · {bgLabel} ·{' '}
                        {tShot.lines.length} câu
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setLoopShotId(isLooped ? null : tShot.shotId)}
                      title="Lặp lại riêng cảnh này"
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded border transition-colors whitespace-nowrap shrink-0 ${
                        isLooped
                          ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#93C5FD]'
                          : 'bg-[#0F131C] border-[#2B354B] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      {isLooped ? 'Đang lặp' : 'Lặp cảnh'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
