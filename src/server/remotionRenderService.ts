import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getPackById } from '../packs';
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
  makeUniqueExportBaseName,
} from './ffmpegService';
import { ensureProjectDirs, resolveInside, writeFileAtomic } from './projectStore';
import { decodeLocalMusicToWav48k, extractLocalMusicFileName } from './localMusicService';
import type { ProductExportArchiveResult } from './productOutputService';
import { acquireExportSlot, releaseExportSlot } from './renderJobManager';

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
    productOutput?: ProductExportArchiveResult;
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
let cachedBundleSignature: string | null = null;
let bundleInFlight: Promise<string> | null = null;

const REMOTION_WATCH_DIRS = [
  'src/remotion',
  'src/scene',
  'src/character',
  'src/styles',
  'src/shared',
  'src/packs',
  'public/fonts',
];

function computeDevSourceSignature(): string {
  if (process.env.NODE_ENV === 'production') {
    return 'prod';
  }
  let maxMtime = 0;
  let fileCount = 0;

  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === '__tests__') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        fileCount += 1;
        try {
          const stat = fs.statSync(fullPath);
          if (stat.mtimeMs > maxMtime) maxMtime = stat.mtimeMs;
        } catch {
          // Bỏ qua tệp bị thay đổi đồng thời
        }
      }
    }
  };

  for (const rel of REMOTION_WATCH_DIRS) {
    walk(path.resolve(process.cwd(), rel));
  }
  return `${fileCount}:${Math.trunc(maxMtime)}`;
}

function cleanupObsoleteBundleDir(oldDir: string | null): void {
  if (!oldDir) return;
  try {
    const resolvedTmp = path.resolve(os.tmpdir());
    const resolvedOld = path.resolve(oldDir);
    if (resolvedOld.startsWith(resolvedTmp + path.sep) && fs.existsSync(resolvedOld)) {
      fs.rmSync(resolvedOld, { recursive: true, force: true });
    }
  } catch {
    // Bỏ qua lỗi dọn thư mục bundle tạm cũ
  }
}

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
  const currentSignature = computeDevSourceSignature();
  if (
    cachedBundleUrl &&
    cachedBundleSignature === currentSignature &&
    fs.existsSync(cachedBundleUrl)
  ) {
    return cachedBundleUrl;
  }
  if (bundleInFlight) return bundleInFlight;

  const previousBundleUrl = cachedBundleUrl;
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
    cachedBundleSignature = currentSignature;
    if (previousBundleUrl && previousBundleUrl !== serveUrl) {
      cleanupObsoleteBundleDir(previousBundleUrl);
    }
    return serveUrl;
  })().finally(() => {
    bundleInFlight = null;
  });

  return bundleInFlight;
}

function absolutizeRelativeUrl(url: string | undefined, serverBaseUrl: string): string | undefined {
  if (!url || !url.startsWith('/')) return url;
  return `${serverBaseUrl}${url}`;
}

/** Chuyển toàn bộ đường dẫn ảnh tài nguyên tương đối `/api/...` thành URL tuyệt đối để Chromium headless đọc được */
export function absolutizeExternalBgPaths(script: Script, serverBaseUrl: string): Script {
  const cleanBase = serverBaseUrl.replace(/\/+$/, '');
  return {
    ...script,
    customBackgrounds: (script.customBackgrounds ?? []).map((bg) =>
      bg.imagePath?.startsWith('/')
        ? { ...bg, imagePath: absolutizeRelativeUrl(bg.imagePath, cleanBase) }
        : bg,
    ),
    customObjects: (script.customObjects ?? []).map((obj) =>
      obj.imagePath?.startsWith('/')
        ? { ...obj, imagePath: absolutizeRelativeUrl(obj.imagePath, cleanBase) }
        : obj,
    ),
    shots: script.shots.map((shot) => {
      const nextExtBg = shot.externalBackground?.imagePath?.startsWith('/')
        ? {
            ...shot.externalBackground,
            imagePath: `${cleanBase}${shot.externalBackground.imagePath}`,
          }
        : shot.externalBackground;

      const nextCustomBg = shot.customBackground?.imagePath?.startsWith('/')
        ? {
            ...shot.customBackground,
            imagePath: absolutizeRelativeUrl(shot.customBackground.imagePath, cleanBase),
          }
        : shot.customBackground;

      const nextProps = shot.props.map((prop) =>
        prop.customObject?.imagePath?.startsWith('/')
          ? {
              ...prop,
              customObject: {
                ...prop.customObject,
                imagePath: absolutizeRelativeUrl(prop.customObject.imagePath, cleanBase),
              },
            }
          : prop,
      );

      return {
        ...shot,
        externalBackground: nextExtBg,
        customBackground: nextCustomBg,
        props: nextProps,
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
  dirs?: { audioDir: string; outDir: string };
}): { jobId: string; status: RemotionExportJobStatus } {
  pruneOldJobs();
  const jobId = `rm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  // Bảo vệ giới hạn xuất đồng thời dùng chung với FFmpeg
  acquireExportSlot({ jobId, projectId: params.project.id, kind: 'remotion' });

  const totalFrames = Math.max(1, params.timeline.totalFrames);

  const job: InternalRemotionJob = {
    jobId,
    projectId: params.project.id,
    status: 'bundling',
    stageLabel: 'Đang chuẩn bị gói kết xuất chất lượng cao (2.5D/3D)...',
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

export function cancelRemotionExportJob(jobId: string, projectId?: string): boolean {
  const job = activeJobs.get(jobId);
  if (!job) return false;
  if (projectId && job.projectId !== projectId) {
    return false;
  }
  job.canceled = true;
  job.status = 'canceled';
  job.stageLabel = 'Người dùng đã hủy xuất video.';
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
    dirs?: { audioDir: string; outDir: string };
  },
): Promise<void> {
  const { audioDir, outDir } = params.dirs ?? ensureProjectDirs(params.project.id);
  const baseName = makeUniqueExportBaseName(params.project.id, params.width, params.height, params.fps, {
    suffix: 'remotion',
    jobId: job.jobId,
  });
  const tempVideoPath = resolveInside(outDir, `.tmp-${job.jobId}-remotion.mp4`);
  const tempEmbeddedWavName = `tmp-${job.jobId}-audio.wav`;
  const tempEmbeddedWavPath = resolveInside(outDir, tempEmbeddedWavName);
  const finalVideoPath = resolveInside(outDir, `${baseName}.mp4`);
  const srtPath = resolveInside(outDir, `${baseName}.srt`);

  try {
    const serveUrl = await getOrCreateRemotionBundle((bundlePct) => {
      if (job.canceled) return;
      job.percent = Math.min(12, Math.max(2, Math.round(2 + bundlePct * 0.1)));
      job.stageLabel = `Đang chuẩn bị gói kết xuất (${bundlePct}%)...`;
    });

    if (job.canceled) return;

    const { makeCancelSignal, renderMedia, selectComposition } = await import('@remotion/renderer');
    const { cancelSignal, cancel } = makeCancelSignal();
    job.cancelFn = cancel;

    const caps = await detectCapabilities();
    const useSystemFfmpegAudioMux = caps.ffmpegAvailable;

    const activePackId = params.project.packId ?? params.project.script.packId;
    const activePack = activePackId ? getPackById(activePackId) : undefined;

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
      const localMusicFile = extractLocalMusicFileName(params.project.settings.musicId);
      let customMusicWavBytes: Uint8Array | undefined;
      if (localMusicFile) {
        try {
          customMusicWavBytes = await decodeLocalMusicToWav48k(localMusicFile);
        } catch {
          customMusicWavBytes = undefined;
        }
      }
      const musicPackId =
        params.project.settings.musicId === 'none'
          ? 'none'
          : localMusicFile
            ? params.project.settings.musicId
            : (projectStyle.music?.pack ??
              (params.project.settings.musicId && params.project.settings.musicId !== 'auto'
                ? params.project.settings.musicId
                : activePack?.audio.bgmMood) ??
              params.project.settings.musicId);
      const mixed = mixProjectAudioPcm48k({
        script: params.project.script,
        timeline: params.timeline,
        voiceClips,
        musicPackId,
        musicVolume: params.project.settings.musicVolume,
        musicSeed: projectStyle.music?.seed ?? params.project.script.meta.seed,
        sfxEnabled: Boolean(projectStyle.sfx || activePack?.audio.sfxPackId),
        resolvedShots: resolvedStyles.shots,
        sampleRate: SHARED_AUDIO_SAMPLE_RATE,
        customMusicWavBytes,
        trimSilenceMs: activePack?.audio.trimSilenceMs,
        sfxPackId: activePack?.audio.sfxPackId,
      });
      if (mixed.hasVoice || mixed.hasMusic || mixed.sfxEvents.length > 0) {
        writeFileAtomic(tempEmbeddedWavPath, Buffer.from(mixed.wavBytes));
        embeddedAudioUrl = `${params.serverBaseUrl}/api/projects/${encodeURIComponent(params.project.id)}/out/${encodeURIComponent(tempEmbeddedWavName)}`;
      }
    }

    const scriptForRender = absolutizeExternalBgPaths(params.project.script, params.serverBaseUrl);
    const effectiveSceneQuality = activePack
      ? activePack.engine.stageMode === 'three-25d'
        ? 'enhanced'
        : 'standard'
      : (params.project.style?.sceneQuality ?? 'standard');
    const inputProps: CartoonVideoCompositionProps = {
      script: scriptForRender,
      characters: params.project.characters,
      timeline: params.timeline,
      style: params.project.style ?? DEFAULT_PROJECT_STYLE,
      sceneQuality: effectiveSceneQuality,
      captionsEnabled: params.project.settings.captionsEnabled,
      captionStyle: activePack?.captions.presetId ?? params.project.settings.captionStyle,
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

    job.stageLabel = 'Đang khởi chạy bộ kết xuất chất lượng cao...';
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
    job.stageLabel = `Đang kết xuất chất lượng cao ${params.width}×${params.height} @ ${params.fps}fps...`;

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
        job.stageLabel = `Đang kết xuất khung hình chất lượng cao (${renderedFrames}/${job.totalFrames})`;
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
      dirs: params.dirs,
    });

    job.status = 'done';
    job.renderedFrames = job.totalFrames;
    job.percent = 100;
    job.etaSec = 0;
    job.stageLabel = 'Hoàn tất xuất MP4 chất lượng cao và kiểm tra QA.';
    job.result = finalized;
  } catch (err) {
    if (job.canceled) return;
    const rawMsg = err instanceof Error ? err.message : String(err);
    const friendlyHint =
      /browser|chrome|chromium|executable|ENOENT/i.test(rawMsg)
        ? ' Không tìm thấy trình duyệt cục bộ để chạy chế độ kết xuất chất lượng cao. Bạn có thể chuyển chế độ sang "Xuất MP4 trực tiếp".'
        : '';
    job.status = 'error';
    job.error = `${rawMsg}${friendlyHint}`;
    job.stageLabel = 'Xuất video chất lượng cao thất bại.';
  } finally {
    if (fs.existsSync(tempEmbeddedWavPath)) {
      fs.rmSync(tempEmbeddedWavPath, { force: true });
    }
    if (job.status !== 'done' && fs.existsSync(tempVideoPath)) {
      fs.rmSync(tempVideoPath, { force: true });
    }
    releaseExportSlot(job.jobId);
  }
}
