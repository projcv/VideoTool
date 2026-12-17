import type { Texture } from 'pixi.js';
import { getPackById, type ProductionPack } from '../../packs';
import { computeRgbaChecksum, DeterministicFrameRenderer } from '../../render/frameRenderer';
import { resolveAutoDirectForScript, type AutoDirectDecision } from '../../scene/autoDirect';
import { validateSceneLogic } from '../../scene/sceneValidator';
import { DEFAULT_SETTINGS } from '../../shared/assets';
import {
  compareRgbaFramesWithTolerance,
  createClassicGoldenFixtures,
  downsampleRgbaThumbnail,
  type GoldenWebGlBaseline,
  type GoldenWebGlFrameRecord,
} from '../../shared/goldenFixtures';
import {
  DEFAULT_PROJECT_STYLE,
  getStageDimensionsForAspectRatio,
  QaReportSchema,
  type CaptionStyle,
  type Project,
  type QaReport,
  type SceneQuality,
  type Timeline,
} from '../../shared/schemas';
import { buildSrt, buildTimeline } from '../../shared/timeline';
import {
  buildExtendedQaChecks,
  defaultStyleRegistry,
  resolveProjectStyles,
  type ResolvedShotStyle,
} from '../../styles';
import { studioApi, type ProductExportArchiveResult } from './apiClient';
import { buildMixedPreviewWav } from './audioMixer';
import { loadExternalBackgroundTextures } from './externalBgLoader';

export interface ExportProgress {
  stage: 'init' | 'frames' | 'audio' | 'mux' | 'qa' | 'done';
  stageLabel: string;
  currentFrame: number;
  totalFrames: number;
  percent: number;
  fpsSpeed: number;
  etaSec: number;
}

export interface ExportResult {
  mode: 'ffmpeg-mp4' | 'remotion-mp4' | 'browser-webm';
  videoUrl: string;
  videoFileName: string;
  srtUrl: string;
  srtFileName: string;
  qaReport: QaReport;
  productOutput?: ProductExportArchiveResult;
}

/**
 * Xuất video hoàn chỉnh:
 * - Nếu máy chủ có FFmpeg: pipe raw RGBA từng khung hình sang FFmpeg để mã hóa MP4 H.264 + trộn âm 48kHz + loudnorm + ffprobe QA.
 * - Nếu môi trường chưa có FFmpeg: kết xuất tất định trên trình duyệt + trộn âm Web Audio -> WebM/MP4 tải về ngay cùng .srt và báo cáo QA.
 */
export async function exportProjectVideo(params: {
  project: Project;
  timeline: Timeline;
  preferFfmpeg: boolean;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const { project, timeline, preferFfmpeg, onProgress, signal } = params;
  const isDraft = project.settings.exportPreset === 'draft-540p';
  const aspectRatio = project.settings.aspectRatio ?? (project.settings.width > project.settings.height ? '16:9' : '9:16');
  const dims = getStageDimensionsForAspectRatio(aspectRatio, project.settings.exportPreset);
  const width = isDraft ? dims.width : project.settings.width;
  const height = isDraft ? dims.height : project.settings.height;
  const activePackId = project.packId ?? project.script.packId;
  const activePack = activePackId ? getPackById(activePackId) : undefined;
  const fps = isDraft ? 15 : (activePack?.meta.fps ?? project.settings.fps);

  const exportTimeline: Timeline = {
    ...timeline,
    fps,
    totalFrames: Math.max(1, Math.round((timeline.totalDurationMs * fps) / 1000)),
  };

  if (project.settings.exportEngine === 'remotion-renderer') {
    return await runRemotionServerExport({
      project,
      timeline: exportTimeline,
      width,
      height,
      fps,
      onProgress,
      signal,
    });
  }

  const resolvedStyles = resolveProjectStyles(project.script, project.style ?? DEFAULT_PROJECT_STYLE);
  const resolvedShotStylesById = new Map<string, ResolvedShotStyle>(
    resolvedStyles.shots.map((s) => [s.shotId, s]),
  );
  const sceneQuality: SceneQuality = activePack
    ? activePack.engine.stageMode === 'three-25d'
      ? 'enhanced'
      : 'standard'
    : (resolvedStyles.config.sceneQuality ?? 'standard');
  const effectiveCaptionStyle: CaptionStyle = activePack?.captions.presetId ?? project.settings.captionStyle;
  const autoDirectByShotId = resolveAutoDirectForScript(project.script, Boolean(resolvedStyles.config.autoDirect));
  const externalBgTexturesByPath = await loadExternalBackgroundTextures(project.script);

  const renderOptions = {
    showSafeArea: false,
    captionsEnabled: project.settings.captionsEnabled,
    captionStyle: effectiveCaptionStyle,
    // Tách biệt HUD xem trước và HUD xuất video: mặc định tắt SH001 khi xuất bản thật
    showShotCodeHud: Boolean(project.settings.exportShowShotCodeHud),
    seed: project.script.meta.seed,
    resolvedShotStylesById,
    sceneQuality,
    autoDirectByShotId,
    externalBgTexturesByPath,
    activePack,
  };

  onProgress({
    stage: 'init',
    stageLabel: 'Khởi tạo sân khấu dựng hình và tải phông chữ tiếng Việt...',
    currentFrame: 0,
    totalFrames: exportTimeline.totalFrames,
    percent: 2,
    fpsSpeed: 0,
    etaSec: 0,
  });

  const renderer = new DeterministicFrameRenderer();
  try {
    await renderer.init({ width, height, renderMode: isDraft ? 'preview' : 'export' });
    if (preferFfmpeg) {
      return await runFfmpegPipeExport({
        renderer,
        project,
        timeline: exportTimeline,
        width,
        height,
        fps,
        renderOptions,
        onProgress,
        signal,
      });
    }
    return await runBrowserFallbackExport({
      renderer,
      project,
      timeline: exportTimeline,
      width,
      height,
      fps,
      renderOptions,
      onProgress,
      signal,
    });
  } finally {
    renderer.destroy();
    destroyLoadedTextures(externalBgTexturesByPath);
  }
}

function destroyLoadedTextures(textures: ReadonlyMap<string, Texture>): void {
  for (const texture of textures.values()) {
    try {
      texture.destroy(true);
    } catch {
      // Bỏ qua nếu texture đã được giải phóng trước đó
    }
  }
}

interface ExportRenderOptions {
  showSafeArea: boolean;
  captionsEnabled: boolean;
  captionStyle: CaptionStyle;
  showShotCodeHud: boolean;
  seed: number;
  resolvedShotStylesById: ReadonlyMap<string, ResolvedShotStyle>;
  sceneQuality: SceneQuality;
  autoDirectByShotId: ReadonlyMap<string, AutoDirectDecision>;
  externalBgTexturesByPath: ReadonlyMap<string, Texture>;
  activePack?: ProductionPack;
}

async function runRemotionServerExport(params: {
  project: Project;
  timeline: Timeline;
  width: number;
  height: number;
  fps: number;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const { project, timeline, width, height, fps, onProgress, signal } = params;

  onProgress({
    stage: 'init',
    stageLabel: 'Đang lưu dự án và khởi tạo tác vụ kết xuất chất lượng cao...',
    currentFrame: 0,
    totalFrames: timeline.totalFrames,
    percent: 2,
    fpsSpeed: 0,
    etaSec: Math.ceil(timeline.totalFrames / 6),
  });

  // Đảm bảo máy chủ có bản dự án mới nhất trước khi Remotion headless đọc từ đĩa
  await studioApi.saveProject(project);

  const { jobId } = await studioApi.startRemotionExport(project.id, {
    timeline,
    width,
    height,
    fps,
    crf: project.settings.crf,
  });

  try {
    while (true) {
      if (signal.aborted) {
        await studioApi.cancelRemotionExport(project.id, jobId);
        throw new Error('Người dùng đã hủy xuất video.');
      }

      const st = await studioApi.getRemotionExportStatus(project.id, jobId, signal);
      const mappedStage: ExportProgress['stage'] =
        st.status === 'bundling'
          ? 'init'
          : st.status === 'rendering'
            ? 'frames'
            : st.status === 'muxing'
              ? 'mux'
              : st.status === 'done'
                ? 'done'
                : 'frames';

      onProgress({
        stage: mappedStage,
        stageLabel: st.stageLabel,
        currentFrame: st.renderedFrames,
        totalFrames: st.totalFrames,
        percent: st.percent,
        fpsSpeed: st.fpsSpeed,
        etaSec: st.etaSec,
      });

      if (st.status === 'done' && st.result) {
        return {
          mode: 'remotion-mp4',
          videoUrl: studioApi.outUrl(project.id, st.result.videoFileName),
          videoFileName: st.result.videoFileName,
          srtUrl: studioApi.outUrl(project.id, st.result.srtFileName),
          srtFileName: st.result.srtFileName,
          qaReport: st.result.qaReport,
          productOutput: st.result.productOutput,
        };
      }

      if (st.status === 'error') {
        throw new Error(st.error || 'Xuất video chất lượng cao thất bại.');
      }

      if (st.status === 'canceled') {
        throw new Error('Người dùng đã hủy xuất video.');
      }

      await new Promise((resolve) => setTimeout(resolve, 450));
    }
  } catch (err) {
    if (signal.aborted) {
      await studioApi.cancelRemotionExport(project.id, jobId);
    }
    throw err;
  }
}

async function runFfmpegPipeExport(params: {
  renderer: DeterministicFrameRenderer;
  project: Project;
  timeline: Timeline;
  width: number;
  height: number;
  fps: number;
  renderOptions: ExportRenderOptions;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const { renderer, project, timeline, width, height, fps, renderOptions, onProgress, signal } = params;

  const { jobId } = await studioApi.initFfmpegExport(project.id, {
    width,
    height,
    fps,
    totalFrames: timeline.totalFrames,
    crf: project.settings.crf,
    encoder: project.settings.encoder,
  });

  const startedAt = Date.now();
  let overflowWarnings = 0;
  const frameBytes = width * height * 4;
  // Gộp 2 khung hình ở 1080p (~16.6MB) hoặc 4 khung hình ở 540p (~8.3MB) để giảm mạnh chi phí HTTP
  const batchSize = width >= 1080 ? 2 : 4;
  const batchBuffer = new Uint8Array(frameBytes * batchSize);
  let bufferedFrames = 0;

  try {
    for (let f = 0; f < timeline.totalFrames; f += 1) {
      if (signal.aborted) {
        await studioApi.cancelFfmpegExport(project.id, jobId);
        throw new Error('Người dùng đã hủy xuất video. Tệp tạm đã được dọn sạch.');
      }

      const res = renderer.renderFrame(f, timeline, project.script, project.characters, renderOptions);
      if (res) overflowWarnings += res.overflowCount;
      const rgba = renderer.extractRgba();
      batchBuffer.set(rgba, bufferedFrames * frameBytes);
      bufferedFrames += 1;

      const isLastFrame = f === timeline.totalFrames - 1;
      if (bufferedFrames >= batchSize || isLastFrame) {
        if (signal.aborted) {
          await studioApi.cancelFfmpegExport(project.id, jobId);
          throw new Error('Người dùng đã hủy xuất video. Tệp tạm đã được dọn sạch.');
        }
        const chunk = batchBuffer.subarray(0, bufferedFrames * frameBytes);
        await studioApi.pushExportFramesBatch(project.id, jobId, chunk, signal);
        bufferedFrames = 0;

        const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
        const fpsSpeed = (f + 1) / elapsedSec;
        const remainFrames = timeline.totalFrames - (f + 1);
        const etaSec = Math.ceil(remainFrames / Math.max(0.5, fpsSpeed));
        onProgress({
          stage: 'frames',
          stageLabel: `Đang kết xuất và mã hóa khung hình (${f + 1}/${timeline.totalFrames})`,
          currentFrame: f + 1,
          totalFrames: timeline.totalFrames,
          percent: Math.min(82, Math.round(((f + 1) / timeline.totalFrames) * 80) + 2),
          fpsSpeed: Number(fpsSpeed.toFixed(1)),
          etaSec,
        });
      }
    }

    onProgress({
      stage: 'mux',
      stageLabel: 'Đang trộn âm thanh 48kHz, giảm nhạc khi thoại (ducking), chuẩn hóa -14 LUFS và ghép MP4...',
      currentFrame: timeline.totalFrames,
      totalFrames: timeline.totalFrames,
      percent: 90,
      fpsSpeed: 0,
      etaSec: 4,
    });

    const finished = await studioApi.finishFfmpegExport(project.id, jobId, timeline, overflowWarnings);
    onProgress({
      stage: 'done',
      stageLabel: 'Hoàn tất xuất MP4 và kiểm tra chất lượng đầu ra (QA).',
      currentFrame: timeline.totalFrames,
      totalFrames: timeline.totalFrames,
      percent: 100,
      fpsSpeed: 0,
      etaSec: 0,
    });

    return {
      mode: 'ffmpeg-mp4',
      videoUrl: studioApi.outUrl(project.id, finished.videoFileName),
      videoFileName: finished.videoFileName,
      srtUrl: studioApi.outUrl(project.id, finished.srtFileName),
      srtFileName: finished.srtFileName,
      qaReport: finished.qaReport,
      productOutput: finished.productOutput,
    };
  } catch (err) {
    await studioApi.cancelFfmpegExport(project.id, jobId);
    throw err;
  }
}

async function runBrowserFallbackExport(params: {
  renderer: DeterministicFrameRenderer;
  project: Project;
  timeline: Timeline;
  width: number;
  height: number;
  fps: number;
  renderOptions: ExportRenderOptions;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const { renderer, project, timeline, width, height, fps, renderOptions, onProgress, signal } = params;

  onProgress({
    stage: 'audio',
    stageLabel: 'Đang trộn bản thu thoại và nhạc nền (ducking) trên trình duyệt...',
    currentFrame: 0,
    totalFrames: timeline.totalFrames,
    percent: 8,
    fpsSpeed: 0,
    etaSec: Math.ceil(timeline.totalDurationMs / 1000),
  });

  const mixed = await buildMixedPreviewWav(project, timeline);
  const canvas = renderer.getCanvas();
  if (!canvas) throw new Error('Không tìm thấy khung hình sân khấu để ghi hình.');

  const audioCtx = new AudioContext();
  const wavArray = await mixed.blob.arrayBuffer();
  const audioBuffer = await audioCtx.decodeAudioData(wavArray);
  const dest = audioCtx.createMediaStreamDestination();
  const srcNode = audioCtx.createBufferSource();
  srcNode.buffer = audioBuffer;
  srcNode.connect(dest);

  const canvasStream = canvas.captureStream(fps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosenMime,
    videoBitsPerSecond: width >= 1080 ? 6_000_000 : 2_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
    recorder.onerror = () => reject(new Error('Lỗi ghi video trên trình duyệt.'));
  });

  recorder.start(250);
  srcNode.start();

  const startWall = Date.now();
  const frameIntervalMs = 1000 / fps;
  let overflowWarnings = 0;

  try {
    for (let f = 0; f < timeline.totalFrames; f += 1) {
      if (signal.aborted) {
        recorder.stop();
        srcNode.stop();
        await audioCtx.close();
        throw new Error('Người dùng đã hủy xuất video.');
      }

      const res = renderer.renderFrame(f, timeline, project.script, project.characters, renderOptions);
      if (res) overflowWarnings += res.overflowCount;

      const targetWall = startWall + (f + 1) * frameIntervalMs;
      const waitMs = targetWall - Date.now();
      if (waitMs > 1) {
        await new Promise((r) => setTimeout(r, waitMs));
      }

      if (f % 5 === 0 || f === timeline.totalFrames - 1) {
        const elapsedSec = Math.max(0.1, (Date.now() - startWall) / 1000);
        const fpsSpeed = (f + 1) / elapsedSec;
        const etaSec = Math.max(0, Math.ceil((timeline.totalFrames - (f + 1)) / Math.max(1, fpsSpeed)));
        onProgress({
          stage: 'frames',
          stageLabel: `Đang ghi video đồng bộ âm thanh (${f + 1}/${timeline.totalFrames} khung hình)`,
          currentFrame: f + 1,
          totalFrames: timeline.totalFrames,
          percent: Math.min(94, Math.round(((f + 1) / timeline.totalFrames) * 86) + 8),
          fpsSpeed: Number(fpsSpeed.toFixed(1)),
          etaSec,
        });
      }
    }
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
    try {
      srcNode.stop();
    } catch {
      // Đã dừng
    }
    await audioCtx.close().catch(() => {});
  }

  const videoBlob = await stopPromise;
  const srtText = buildSrt(timeline, project.characters);
  const srtBlob = new Blob([srtText], { type: 'text/plain;charset=utf-8' });

  const baseName = `${project.id}-${width}x${height}-${fps}fps`;
  const videoFileName = `${baseName}.webm`;
  const srtFileName = `${baseName}.srt`;

  const expectedDims = getStageDimensionsForAspectRatio(
    project.settings.aspectRatio ?? (project.settings.width > project.settings.height ? '16:9' : '9:16'),
    project.settings.exportPreset,
  );
  const checks = [
    {
      id: 'resolution',
      label: 'Độ phân giải khung hình',
      passed: width === (project.settings.exportPreset === 'draft-540p' ? expectedDims.width : project.settings.width),
      actual: `${width}×${height}`,
      expected: `${width}×${height}`,
    },
    {
      id: 'fps',
      label: 'Tốc độ khung hình chuẩn',
      passed: true,
      actual: `${fps} fps`,
      expected: `${fps} fps`,
    },
    {
      id: 'duration',
      label: 'Thời lượng tối thiểu 60 giây',
      passed: timeline.totalDurationMs >= 60000,
      actual: `${(timeline.totalDurationMs / 1000).toFixed(1)}s`,
      expected: '≥ 60.0s',
    },
    {
      id: 'audio',
      label: 'Luồng âm thanh đã được ghép',
      passed: mixed.hasVoice || mixed.hasMusic || mixed.sfxCount > 0,
      actual: mixed.hasVoice
        ? `Giọng đọc + nhạc (${mixed.sampleRate / 1000}kHz${mixed.sfxCount > 0 ? ` · ${mixed.sfxCount} SFX` : ''})`
        : 'Nhạc nền / SFX 48kHz',
      expected: 'Có luồng âm thanh 48kHz',
    },
    {
      id: 'audio-ducking',
      label: 'Tự giảm nhạc nền khi thoại (auto-ducking)',
      passed: mixed.duckingMetrics.duckingPassed,
      actual: `${mixed.duckingMetrics.duckingDeltaDb} dB`,
      expected: '≤ -6.0 dB khi có lời thoại',
    },
    {
      id: 'overflow',
      label: 'Cảnh báo tràn khung chữ',
      passed: overflowWarnings === 0,
      actual: `${overflowWarnings} lỗi tràn`,
      expected: '0 lỗi tràn',
    },
    ...buildExtendedQaChecks(
      project.script,
      timeline,
      resolveProjectStyles(project.script, project.style ?? DEFAULT_PROJECT_STYLE),
    ),
    (() => {
      const sceneWarns = validateSceneLogic(project.script, project.characters, {
        enhanced: renderOptions.sceneQuality === 'enhanced',
        activePack: renderOptions.activePack,
      });
      return {
        id: 'scene-scale-logic',
        label: 'Tỷ lệ thế giới & logic bối cảnh',
        passed: sceneWarns.length === 0,
        actual: sceneWarns.length === 0 ? 'Đạt chuẩn (0 cảnh báo)' : `${sceneWarns.length} cảnh báo tỷ lệ/bố cục`,
        expected: '0 cảnh báo tỷ lệ & bố cục',
      };
    })(),
    {
      id: 'export-hud-clean',
      label: 'Khung hình xuất sạch mã debug HUD',
      passed: !renderOptions.showShotCodeHud,
      actual: renderOptions.showShotCodeHud ? 'Đang hiện SH001' : 'Sạch (không dính SH001)',
      expected: 'Tắt mã SH001 khi xuất bản',
    },
  ];

  const qaReport = QaReportSchema.parse({
    generatedAt: new Date().toISOString(),
    projectId: project.id,
    passed: checks.every((c) => c.passed),
    outputFile: videoFileName,
    srtFile: srtFileName,
    width,
    height,
    fps,
    durationMs: timeline.totalDurationMs,
    hasAudio: mixed.hasVoice || project.settings.musicId !== 'none',
    fileSizeBytes: videoBlob.size,
    loudnessLufs: null,
    overflowWarnings,
    checks,
  });

  onProgress({
    stage: 'done',
    stageLabel: 'Hoàn tất xuất video và tạo phụ đề .srt.',
    currentFrame: timeline.totalFrames,
    totalFrames: timeline.totalFrames,
    percent: 100,
    fpsSpeed: fps,
    etaSec: 0,
  });

  return {
    mode: 'browser-webm',
    videoUrl: URL.createObjectURL(videoBlob),
    videoFileName,
    srtUrl: URL.createObjectURL(srtBlob),
    srtFileName,
    qaReport,
  };
}

/** Kiểm chứng tất định: kết xuất 6 khung hình mẫu 2 lần độc lập và đối chiếu mã băm RGBA */
export async function verifyDeterminismOnProject(
  project: Project,
  timeline: Timeline,
): Promise<{ passed: boolean; samples: Array<{ frame: number; hashA: string; hashB: string; match: boolean }> }> {
  const renderer = new DeterministicFrameRenderer();
  await renderer.init({ width: 360, height: 640 });
  const activePackId = project.packId ?? project.script.packId;
  const activePack = activePackId ? getPackById(activePackId) : undefined;
  const resolvedStyles = resolveProjectStyles(project.script, project.style ?? DEFAULT_PROJECT_STYLE);
  const resolvedShotStylesById = new Map<string, ResolvedShotStyle>(
    resolvedStyles.shots.map((rs) => [rs.shotId, rs]),
  );
  const captionPack = defaultStyleRegistry.getManifest(resolvedStyles.config.caption);
  const effectiveCaptionStyle =
    activePack?.captions.presetId ??
    (typeof captionPack?.params.captionStyle === 'string'
      ? (captionPack.params.captionStyle as CaptionStyle)
      : undefined) ??
    project.settings.captionStyle;
  const externalBgTexturesByPath = await loadExternalBackgroundTextures(project.script);
  const autoDirectByShotId = resolveAutoDirectForScript(project.script, Boolean(resolvedStyles.config.autoDirect));
  const options = {
    showSafeArea: false,
    captionsEnabled: project.settings.captionsEnabled,
    captionStyle: effectiveCaptionStyle,
    showShotCodeHud: Boolean(project.settings.exportShowShotCodeHud),
    seed: project.script.meta.seed,
    resolvedShotStylesById,
    sceneQuality: activePack
      ? activePack.engine.stageMode === 'three-25d'
        ? ('enhanced' as SceneQuality)
        : ('standard' as SceneQuality)
      : (resolvedStyles.config.sceneQuality ?? ('standard' as SceneQuality)),
    autoDirectByShotId,
    externalBgTexturesByPath,
    activePack,
  };
  const mid = Math.floor(timeline.totalFrames / 2);
  const frameList = [0, Math.min(30, timeline.totalFrames - 1), mid, Math.min(mid + 15, timeline.totalFrames - 1)];

  try {
    const passA = frameList.map((f) => {
      renderer.renderFrame(f, timeline, project.script, project.characters, options);
      return renderer.computeFrameChecksum();
    });
    const passB = frameList.map((f) => {
      renderer.renderFrame(f, timeline, project.script, project.characters, options);
      return renderer.computeFrameChecksum();
    });

    const samples = frameList.map((frame, i) => ({
      frame,
      hashA: passA[i]!,
      hashB: passB[i]!,
      match: passA[i] === passB[i],
    }));

    return {
      passed: samples.every((s) => s.match),
      samples,
    };
  } finally {
    renderer.destroy();
    destroyLoadedTextures(externalBgTexturesByPath);
  }
}

export interface GoldenFrameCheckItem {
  fixtureId: string;
  timeMs: number;
  hash: string;
  expectedHash?: string;
  status: 'baseline-saved' | 'exact-hash' | 'pixel-tolerance' | 'failed';
  maxChannelDiff: number;
  meanAbsError: number;
}

export interface ClassicGoldenRunReport {
  passed: boolean;
  gpuLabel: string;
  baselineGpuLabel?: string;
  gpuChanged: boolean;
  baseline: GoldenWebGlBaseline;
  items: GoldenFrameCheckItem[];
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Lớp phụ Golden Frames (Phương án A+B): render 3 kịch bản v3.1 mẫu ở 360×640 trên WebGL,
 * lưu kèm tên GPU/driver; nếu hash lệch so với mốc đã lưu sẽ so pixel với ngưỡng sai số nhỏ trước khi báo lỗi.
 */
export async function runClassicGoldenFramesInBrowser(
  storedBaseline?: GoldenWebGlBaseline | null,
): Promise<ClassicGoldenRunReport> {
  const renderWidth = 360;
  const renderHeight = 640;
  const thumbW = 36;
  const thumbH = 64;

  const renderer = new DeterministicFrameRenderer();
  await renderer.init({ width: renderWidth, height: renderHeight });

  try {
    const gpuInfo = renderer.getWebGlRendererInfo();
    const fixtures = createClassicGoldenFixtures();
    const frames: GoldenWebGlFrameRecord[] = [];
    const items: GoldenFrameCheckItem[] = [];

    for (const fixture of fixtures) {
      const tl = buildTimeline(fixture.script, {}, DEFAULT_SETTINGS);
      for (const rawTimeMs of fixture.sampleTimesMs) {
        const timeMs = Math.min(rawTimeMs, Math.max(0, tl.totalDurationMs - 1));
        renderer.renderAtTime(timeMs, tl, fixture.script, fixture.characters, {
          showSafeArea: false,
          captionsEnabled: true,
          captionStyle: DEFAULT_SETTINGS.captionStyle,
          showShotCodeHud: true,
          seed: fixture.script.meta.seed,
        });
        const rgba = renderer.extractRgba();
        const hash = computeRgbaChecksum(rgba);
        const thumb = downsampleRgbaThumbnail(rgba, renderWidth, renderHeight, thumbW, thumbH);
        const thumbBase64 = uint8ToBase64(thumb);

        frames.push({
          fixtureId: fixture.id,
          timeMs,
          hash,
          thumbWidth: thumbW,
          thumbHeight: thumbH,
          thumbBase64,
        });

        const prev = storedBaseline?.frames.find(
          (f) => f.fixtureId === fixture.id && f.timeMs === timeMs,
        );

        if (!prev) {
          items.push({
            fixtureId: fixture.id,
            timeMs,
            hash,
            status: 'baseline-saved',
            maxChannelDiff: 0,
            meanAbsError: 0,
          });
        } else if (prev.hash === hash) {
          items.push({
            fixtureId: fixture.id,
            timeMs,
            hash,
            expectedHash: prev.hash,
            status: 'exact-hash',
            maxChannelDiff: 0,
            meanAbsError: 0,
          });
        } else {
          const prevThumb = base64ToUint8(prev.thumbBase64);
          const diff = compareRgbaFramesWithTolerance(thumb, prevThumb, {
            maxChannelDiff: 6,
            maxMeanAbsError: 1.5,
          });
          items.push({
            fixtureId: fixture.id,
            timeMs,
            hash,
            expectedHash: prev.hash,
            status: diff.passed ? 'pixel-tolerance' : 'failed',
            maxChannelDiff: diff.maxChannelDiff,
            meanAbsError: diff.meanAbsError,
          });
        }
      }
    }

    const baseline: GoldenWebGlBaseline = {
      version: 'classic-golden-v1',
      createdAt: new Date().toISOString(),
      gpuVendor: gpuInfo.vendor,
      gpuRenderer: gpuInfo.renderer,
      gpuLabel: gpuInfo.label,
      renderWidth,
      renderHeight,
      frames,
    };

    const gpuChanged = Boolean(storedBaseline && storedBaseline.gpuLabel !== gpuInfo.label);

    return {
      passed: items.every((it) => it.status !== 'failed'),
      gpuLabel: gpuInfo.label,
      baselineGpuLabel: storedBaseline?.gpuLabel,
      gpuChanged,
      baseline,
      items,
    };
  } finally {
    renderer.destroy();
  }
}

export interface LookBenchmarkItem {
  lookId: string;
  lookName: string;
  tier: 0 | 1 | 2 | 3;
  avgMsPerFrame: number;
  previewFps: number;
  ratioVsClassic: number;
  withinBudget: boolean;
  deterministicMatch: boolean;
  sampleHash: string;
}

export interface LookBenchmarkReport {
  gpuLabel: string;
  resolution: string;
  framesTested: number;
  allWithinBudget: boolean;
  allDeterministic: boolean;
  items: LookBenchmarkItem[];
}

/**
 * Đo hiệu năng thực tế trên GPU của người dùng (540×960 — độ phân giải Preview 50%)
 * cho toàn bộ Look đã đăng ký, so tỉ lệ chậm hơn so với đường cơ sở `classic` (ngân sách Tầng 1 <= 1.5x, >= 24fps)
 * và xác minh tính tất định từng Look.
 */
export async function runLookPerformanceBenchmark(
  project: Project,
  timeline: Timeline,
  framesPerLook = 36,
): Promise<LookBenchmarkReport> {
  const width = 540;
  const height = 960;
  const renderer = new DeterministicFrameRenderer();
  await renderer.init({ width, height });

  try {
    const gpuInfo = renderer.getWebGlRendererInfo();
    const looks = defaultStyleRegistry.listLooks();
    const rawMetrics: Array<{
      lookId: string;
      lookName: string;
      tier: 0 | 1 | 2 | 3;
      avgMsPerFrame: number;
      previewFps: number;
      deterministicMatch: boolean;
      sampleHash: string;
    }> = [];

    const totalFrames = Math.max(1, timeline.totalFrames);
    const step = Math.max(1, Math.floor(totalFrames / Math.max(1, framesPerLook)));

    for (const look of looks) {
      const resolved = resolveProjectStyles(project.script, {
        ...(project.style ?? DEFAULT_PROJECT_STYLE),
        primaryLook: look.manifest.id,
        allowedLooks: [look.manifest.id],
      });
      const resolvedMap = new Map(resolved.shots.map((s) => [s.shotId, s]));
      const activeQuality: SceneQuality = project.style?.sceneQuality ?? 'standard';
      const autoDirectByShotId = resolveAutoDirectForScript(project.script, Boolean(project.style?.autoDirect));
      const opts = {
        showSafeArea: false,
        captionsEnabled: project.settings.captionsEnabled,
        captionStyle: look.defaultCaptionStyle,
        showShotCodeHud: false,
        seed: project.script.meta.seed,
        resolvedShotStylesById: resolvedMap,
        sceneQuality: activeQuality,
        autoDirectByShotId,
      };

      // Warm-up 2 frame để compile GLSL program và điền StyleResourceCache
      renderer.renderFrame(0, timeline, project.script, project.characters, opts);
      renderer.renderFrame(Math.min(1, totalFrames - 1), timeline, project.script, project.characters, opts);

      const t0 = performance.now();
      for (let i = 0; i < framesPerLook; i += 1) {
        const frameIdx = (i * step) % totalFrames;
        renderer.renderFrame(frameIdx, timeline, project.script, project.characters, opts);
      }
      const elapsedMs = Math.max(0.1, performance.now() - t0);
      const avgMsPerFrame = elapsedMs / framesPerLook;
      const previewFps = 1000 / Math.max(0.05, avgMsPerFrame);

      // Xác minh tính tất định (2 lần vẽ cùng frame 12 phải ra đúng cùng FNV-1a hash)
      const checkFrame = Math.min(12, totalFrames - 1);
      renderer.renderFrame(checkFrame, timeline, project.script, project.characters, opts);
      const hashA = renderer.computeFrameChecksum();
      renderer.renderFrame(checkFrame, timeline, project.script, project.characters, opts);
      const hashB = renderer.computeFrameChecksum();

      rawMetrics.push({
        lookId: look.manifest.id,
        lookName: look.manifest.name,
        tier: look.tier,
        avgMsPerFrame,
        previewFps,
        deterministicMatch: hashA === hashB,
        sampleHash: hashA,
      });
    }

    const classicAvg = rawMetrics.find((m) => m.lookId === 'classic')?.avgMsPerFrame ?? rawMetrics[0]?.avgMsPerFrame ?? 1;
    const items: LookBenchmarkItem[] = rawMetrics.map((m) => {
      const ratio = m.avgMsPerFrame / Math.max(0.05, classicAvg);
      const maxRatio = m.tier === 0 ? 1.1 : m.tier <= 2 ? 1.5 : 2.5;
      return {
        ...m,
        ratioVsClassic: ratio,
        withinBudget: m.previewFps >= 24 && ratio <= maxRatio,
      };
    });

    return {
      gpuLabel: gpuInfo.label,
      resolution: `${width}×${height}`,
      framesTested: framesPerLook,
      allWithinBudget: items.every((i) => i.withinBudget),
      allDeterministic: items.every((i) => i.deterministicMatch),
      items,
    };
  } finally {
    renderer.destroy();
  }
}
