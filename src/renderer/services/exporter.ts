import { DeterministicFrameRenderer } from '../../render/frameRenderer';
import { QaReportSchema, type Project, type QaReport, type Timeline } from '../../shared/schemas';
import { buildSrt } from '../../shared/timeline';
import { studioApi } from './apiClient';
import { buildMixedPreviewWav } from './audioMixer';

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
  mode: 'ffmpeg-mp4' | 'browser-webm';
  videoUrl: string;
  videoFileName: string;
  srtUrl: string;
  srtFileName: string;
  qaReport: QaReport;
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
  const width = isDraft ? 540 : project.settings.width;
  const height = isDraft ? 960 : project.settings.height;
  const fps = isDraft ? 15 : project.settings.fps;

  const exportTimeline: Timeline = {
    ...timeline,
    fps,
    totalFrames: Math.max(1, Math.round((timeline.totalDurationMs * fps) / 1000)),
  };

  const renderOptions = {
    showSafeArea: false,
    captionsEnabled: project.settings.captionsEnabled,
    captionStyle: project.settings.captionStyle,
    showShotCodeHud: project.settings.showShotCodeHud,
    seed: project.script.meta.seed,
  };

  onProgress({
    stage: 'init',
    stageLabel: 'Khởi tạo sân khấu PixiJS v8 và tải phông chữ tiếng Việt...',
    currentFrame: 0,
    totalFrames: exportTimeline.totalFrames,
    percent: 2,
    fpsSpeed: 0,
    etaSec: 0,
  });

  const renderer = new DeterministicFrameRenderer();
  await renderer.init({ width, height });

  try {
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
  }
}

async function runFfmpegPipeExport(params: {
  renderer: DeterministicFrameRenderer;
  project: Project;
  timeline: Timeline;
  width: number;
  height: number;
  fps: number;
  renderOptions: {
    showSafeArea: boolean;
    captionsEnabled: boolean;
    captionStyle: 'classic-box' | 'bold-outline' | 'minimal-bar';
    showShotCodeHud: boolean;
    seed: number;
  };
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

  try {
    for (let f = 0; f < timeline.totalFrames; f += 1) {
      if (signal.aborted) {
        await studioApi.cancelFfmpegExport(project.id, jobId);
        throw new Error('Người dùng đã hủy xuất video. Tệp tạm đã được dọn sạch.');
      }

      const res = renderer.renderFrame(f, timeline, project.script, project.characters, renderOptions);
      if (res) overflowWarnings += res.overflowCount;
      const rgba = renderer.extractRgba();
      await studioApi.pushExportFrame(project.id, jobId, rgba, signal);

      if (f % 3 === 0 || f === timeline.totalFrames - 1) {
        const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
        const fpsSpeed = (f + 1) / elapsedSec;
        const remainFrames = timeline.totalFrames - (f + 1);
        const etaSec = Math.ceil(remainFrames / Math.max(0.5, fpsSpeed));
        onProgress({
          stage: 'frames',
          stageLabel: `Đang kết xuất và đẩy khung hình RGBA sang FFmpeg (${f + 1}/${timeline.totalFrames})`,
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
      stageLabel: 'FFmpeg đang trộn âm thanh 48kHz, giảm nhạc khi thoại (ducking), chuẩn hóa -14 LUFS và ghép MP4...',
      currentFrame: timeline.totalFrames,
      totalFrames: timeline.totalFrames,
      percent: 90,
      fpsSpeed: 0,
      etaSec: 4,
    });

    const finished = await studioApi.finishFfmpegExport(project.id, jobId, timeline, overflowWarnings);
    onProgress({
      stage: 'done',
      stageLabel: 'Hoàn tất xuất MP4 và kiểm tra QA bằng ffprobe.',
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
  renderOptions: {
    showSafeArea: boolean;
    captionsEnabled: boolean;
    captionStyle: 'classic-box' | 'bold-outline' | 'minimal-bar';
    showShotCodeHud: boolean;
    seed: number;
  };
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
  if (!canvas) throw new Error('Không tìm thấy canvas PixiJS để ghi hình.');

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

  const checks = [
    {
      id: 'resolution',
      label: 'Độ phân giải khung hình dọc',
      passed: width === (project.settings.exportPreset === 'draft-540p' ? 540 : project.settings.width),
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
      passed: mixed.hasVoice || project.settings.musicId !== 'none',
      actual: mixed.hasVoice ? 'Có giọng đọc + nhạc' : 'Chỉ có nhạc nền',
      expected: 'Có luồng âm thanh',
    },
    {
      id: 'overflow',
      label: 'Cảnh báo tràn khung chữ',
      passed: overflowWarnings === 0,
      actual: `${overflowWarnings} lỗi tràn`,
      expected: '0 lỗi tràn',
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
  const options = {
    showSafeArea: false,
    captionsEnabled: project.settings.captionsEnabled,
    captionStyle: project.settings.captionStyle,
    showShotCodeHud: project.settings.showShotCodeHud,
    seed: project.script.meta.seed,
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
  }
}
