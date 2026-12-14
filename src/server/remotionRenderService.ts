import fs from 'node:fs';
import path from 'node:path';
import type { CartoonVideoCompositionProps } from '../remotion/CartoonVideoComposition';
import { CARTOON_VIDEO_COMPOSITION_ID } from '../remotion/Root';
import { mixProjectAudioPcm48k, SHARED_AUDIO_SAMPLE_RATE, type VoiceClipInput } from '../shared/audio';
import {
  DEFAULT_PROJECT_STYLE,
  type Project,
  type QaReport,
  type Script,
  type Timeline,
} from '../shared/schemas';
import { resolveProjectStyles } from '../styles';
import {
  detectCapabilities,
  detectRemotionBrowserExecutable,
  finalizeVideoWithAudioAndQa,
} from './ffmpegService';
import { ensureProjectDirs, resolveInside, writeFileAtomic } from './projectStore';

export interface RemotionExportJobStatus {
  jobId: string;
  projectId: string;
  status: 'bundling' | 'rendering' | 'muxing' | 'done' | 'error' | 'canceled';
  stageLabel: string;
  renderedFrames: number;
  totalFrames: number;
  percent: number;
  fpsSpeed: number;
  etaSec: number;
  result?: {
    videoFileName: string;
    srtFileName: string;
    qaReport: QaReport;
  };
  error?: string;
}

interface InternalRemotionJob extends RemotionExportJobStatus {
  cancelFn?: () => void;
  canceled: boolean;
  createdAt: number;
}

const activeJobs = new Map<string, InternalRemotionJob>();
let cachedBundleUrl: string | null = null;
let bundleInFlight: Promise<string> | null = null;

function pruneOldJobs(): void {
  const now = Date.now();
  for (const [id, job] of activeJobs.entries()) {
    if (
      (job.status === 'done' || job.status === 'error' || job.status === 'canceled') &&
      now - job.createdAt > 30 * 60 * 1000
    ) {
      activeJobs.delete(id);
    }
  }
}

async function getOrCreateRemotionBundle(
  onBundleProgress?: (pct: number) => void,
): Promise<string> {
  if (cachedBundleUrl && fs.existsSync(cachedBundleUrl)) {
    return cachedBundleUrl;
  }
  if (bundleInFlight) return bundleInFlight;

  bundleInFlight = (async () => {
    const { bundle } = await import('@remotion/bundler');
    const entryPoint = path.resolve(process.cwd(), 'src/remotion/index.ts');
    const publicDir = path.resolve(process.cwd(), 'public');
    const serveUrl = await bundle({
      entryPoint,
      publicDir: fs.existsSync(publicDir) ? publicDir : undefined,
      onProgress: (p) => onBundleProgress?.(Math.round(p)),
    });
    cachedBundleUrl = serveUrl;
    return serveUrl;
  })().finally(() => {
    bundleInFlight = null;
  });

  return bundleInFlight;
}

/** Chuyển đường dẫn ảnh nền ngoài tương đối `/api/...` thành URL tuyệt đối để Chromium headless đọc được */
function absolutizeExternalBgPaths(script: Script, serverBaseUrl: string): Script {
  const hasRelative = script.shots.some((s) => s.externalBackground?.imagePath?.startsWith('/'));
  if (!hasRelative) return script;
  return {
    ...script,
    shots: script.shots.map((shot) => {
      if (!shot.externalBackground?.imagePath?.startsWith('/')) return shot;
      return {
        ...shot,
        externalBackground: {
          ...shot.externalBackground,
          imagePath: `${serverBaseUrl}${shot.externalBackground.imagePath}`,
        },
      };
    }),
  };
}

export function startRemotionExportJob(params: {
  project: Project;
  timeline: Timeline;
  width: number;
  height: number;
  fps: number;
  crf: number;
  serverBaseUrl: string;
}): { jobId: string; status: RemotionExportJobStatus } {
  pruneOldJobs();
  const jobId = `rm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const totalFrames = Math.max(1, params.timeline.totalFrames);

  const job: InternalRemotionJob = {
    jobId,
    projectId: params.project.id,
    status: 'bundling',
    stageLabel: 'Đang đóng gói dự án Remotion (React/SVG + PixiJS + 3D)...',
    renderedFrames: 0,
    totalFrames,
    percent: 2,
    fpsSpeed: 0,
    etaSec: Math.ceil(totalFrames / 6),
    canceled: false,
    createdAt: Date.now(),
  };
  activeJobs.set(jobId, job);

  void runRemotionJobInBackground(job, params);

  return { jobId, status: toPublicStatus(job) };
}

function toPublicStatus(job: InternalRemotionJob): RemotionExportJobStatus {
  return {
    jobId: job.jobId,
    projectId: job.projectId,
    status: job.status,
    stageLabel: job.stageLabel,
    renderedFrames: job.renderedFrames,
    totalFrames: job.totalFrames,
    percent: job.percent,
    fpsSpeed: job.fpsSpeed,
    etaSec: job.etaSec,
    result: job.result,
    error: job.error,
  };
}

export function getRemotionExportJobStatus(jobId: string): RemotionExportJobStatus | null {
  const job = activeJobs.get(jobId);
  return job ? toPublicStatus(job) : null;
}

export function cancelRemotionExportJob(jobId: string): boolean {
  const job = activeJobs.get(jobId);
  if (!job) return false;
  job.canceled = true;
  job.status = 'canceled';
  job.stageLabel = 'Người dùng đã hủy xuất video Remotion.';
  try {
    job.cancelFn?.();
  } catch {
    // Bỏ qua nếu tiến trình đã kết thúc
  }
  return true;
}

async function runRemotionJobInBackground(
  job: InternalRemotionJob,
  params: {
    project: Project;
    timeline: Timeline;
    width: number;
    height: number;
    fps: number;
    crf: number;
    serverBaseUrl: string;
  },
): Promise<void> {
  const { audioDir, outDir } = ensureProjectDirs(params.project.id);
  const baseName = `${params.project.id}-${params.width}x${params.height}-${params.fps}fps-remotion`;
  const tempVideoPath = resolveInside(outDir, `.tmp-${job.jobId}-remotion.mp4`);
  const tempEmbeddedWavName = `tmp-${job.jobId}-audio.wav`;
  const tempEmbeddedWavPath = resolveInside(outDir, tempEmbeddedWavName);
  const finalVideoPath = resolveInside(outDir, `${baseName}.mp4`);
  const srtPath = resolveInside(outDir, `${baseName}.srt`);

  try {
    const serveUrl = await getOrCreateRemotionBundle((bundlePct) => {
      if (job.canceled) return;
      job.percent = Math.min(12, Math.max(2, Math.round(2 + bundlePct * 0.1)));
      job.stageLabel = `Đang đóng gói Remotion bundle (${bundlePct}%)...`;
    });

    if (job.canceled) return;

    const { makeCancelSignal, renderMedia, selectComposition } = await import('@remotion/renderer');
    const { cancelSignal, cancel } = makeCancelSignal();
    job.cancelFn = cancel;

    const caps = await detectCapabilities();
    const useSystemFfmpegAudioMux = caps.ffmpegAvailable;

    // Nếu máy thiếu FFmpeg hệ thống, trộn trước 48kHz WAV và nhúng trực tiếp qua <Audio> để Remotion tự mã hóa AAC
    let embeddedAudioUrl: string | null = null;
    if (!useSystemFfmpegAudioMux) {
      const voiceClips: VoiceClipInput[] = [];
      for (const shot of params.timeline.shots) {
        for (const line of shot.lines) {
          const meta = params.project.audioMap[line.key];
          if (!meta) continue;
          const p = resolveInside(audioDir, meta.fileName);
          if (fs.existsSync(p)) {
            voiceClips.push({ startMs: line.startMs, wavBytes: new Uint8Array(fs.readFileSync(p)) });
          }
        }
      }
      const projectStyle = params.project.style ?? DEFAULT_PROJECT_STYLE;
      const resolvedStyles = resolveProjectStyles(params.project.script, projectStyle);
      const musicPackId =
        params.project.settings.musicId === 'none'
          ? 'none'
          : (projectStyle.music?.pack ?? params.project.settings.musicId);
      const mixed = mixProjectAudioPcm48k({
        script: params.project.script,
        timeline: params.timeline,
        voiceClips,
        musicPackId,
        musicVolume: params.project.settings.musicVolume,
        musicSeed: projectStyle.music?.seed ?? params.project.script.meta.seed,
        sfxEnabled: Boolean(projectStyle.sfx),
        resolvedShots: resolvedStyles.shots,
        sampleRate: SHARED_AUDIO_SAMPLE_RATE,
      });
      if (mixed.hasVoice || mixed.hasMusic || mixed.sfxEvents.length > 0) {
        writeFileAtomic(tempEmbeddedWavPath, Buffer.from(mixed.wavBytes));
        embeddedAudioUrl = `${params.serverBaseUrl}/api/projects/${encodeURIComponent(params.project.id)}/out/${encodeURIComponent(tempEmbeddedWavName)}`;
      }
    }

    const scriptForRender = absolutizeExternalBgPaths(params.project.script, params.serverBaseUrl);
    const inputProps: CartoonVideoCompositionProps = {
      script: scriptForRender,
      characters: params.project.characters,
      timeline: params.timeline,
      style: params.project.style ?? DEFAULT_PROJECT_STYLE,
      sceneQuality: params.project.style?.sceneQuality ?? 'standard',
      captionsEnabled: params.project.settings.captionsEnabled,
      captionStyle: params.project.settings.captionStyle,
      showSafeArea: false,
      showShotCodeHud: Boolean(params.project.settings.exportShowShotCodeHud),
      quickLookOverride: null,
      stageRenderWidth: params.width,
      stageRenderHeight: params.height,
      audioUrl: embeddedAudioUrl,
      muteEmbeddedAudio: useSystemFfmpegAudioMux,
    };

    const browserExecutable = detectRemotionBrowserExecutable() ?? undefined;
    // Cấu hình an toàn cho GPU 4GB VRAM (GTX 1650): concurrency=1, ANGLE WebGL
    const chromiumOptions = {
      gl: 'angle' as const,
    };

    job.stageLabel = 'Đang khởi chạy trình duyệt headless Remotion...';
    job.percent = 14;

    const composition = await selectComposition({
      serveUrl,
      id: CARTOON_VIDEO_COMPOSITION_ID,
      inputProps,
      browserExecutable,
      chromiumOptions,
    });

    if (job.canceled) return;

    const renderStartedAt = Date.now();
    job.status = 'rendering';
    job.stageLabel = `Remotion đang kết xuất ${params.width}×${params.height} @ ${params.fps}fps...`;

    await renderMedia({
      composition: {
        ...composition,
        width: params.width,
        height: params.height,
        fps: params.fps,
        durationInFrames: job.totalFrames,
      },
      serveUrl,
      codec: 'h264',
      crf: params.crf,
      outputLocation: tempVideoPath,
      inputProps,
      muted: useSystemFfmpegAudioMux,
      concurrency: 1,
      browserExecutable,
      chromiumOptions,
      cancelSignal,
      onProgress: ({ renderedFrames, progress }) => {
        if (job.canceled) return;
        const elapsedSec = Math.max(0.1, (Date.now() - renderStartedAt) / 1000);
        const fpsSpeed = renderedFrames / elapsedSec;
        const remainFrames = Math.max(0, job.totalFrames - renderedFrames);
        job.renderedFrames = renderedFrames;
        job.fpsSpeed = Number(fpsSpeed.toFixed(1));
        job.etaSec = fpsSpeed > 0.05 ? Math.ceil(remainFrames / fpsSpeed) : 0;
        job.percent = Math.min(86, Math.round(14 + progress * 72));
        job.stageLabel = `Remotion đang kết xuất khung hình (${renderedFrames}/${job.totalFrames})`;
      },
    });

    if (job.canceled) return;

    job.status = 'muxing';
    job.percent = 90;
    job.stageLabel = useSystemFfmpegAudioMux
      ? 'Đang trộn âm thanh 48kHz, giảm nhạc khi thoại (ducking), chuẩn hóa -14 LUFS và chạy QA...'
      : 'Đang ghi phụ đề .srt và kiểm tra chất lượng đầu ra (QA)...';

    const finalized = await finalizeVideoWithAudioAndQa({
      jobId: job.jobId,
      project: params.project,
      timeline: params.timeline,
      silentVideoPath: tempVideoPath,
      finalVideoPath,
      srtPath,
      width: params.width,
      height: params.height,
      fps: params.fps,
      overflowWarnings: 0,
      skipAudioMux: !useSystemFfmpegAudioMux,
    });

    job.status = 'done';
    job.renderedFrames = job.totalFrames;
    job.percent = 100;
    job.etaSec = 0;
    job.stageLabel = 'Hoàn tất xuất MP4 bằng Remotion Renderer và kiểm tra QA.';
    job.result = finalized;
  } catch (err) {
    if (job.canceled) return;
    const rawMsg = err instanceof Error ? err.message : String(err);
    const friendlyHint =
      /browser|chrome|chromium|executable|ENOENT/i.test(rawMsg)
        ? ' Không tìm thấy trình duyệt Chrome/Edge để chạy Remotion headless. Bạn có thể cài Google Chrome/Edge, cấu hình biến REMOTION_BROWSER_EXECUTABLE hoặc chuyển động cơ xuất sang "FFmpeg Trực tiếp".'
        : '';
    job.status = 'error';
    job.error = `${rawMsg}${friendlyHint}`;
    job.stageLabel = 'Xuất video bằng Remotion thất bại.';
  } finally {
    if (fs.existsSync(tempEmbeddedWavPath)) {
      fs.rmSync(tempEmbeddedWavPath, { force: true });
    }
    if (job.canceled && fs.existsSync(tempVideoPath)) {
      fs.rmSync(tempVideoPath, { force: true });
    }
  }
}
