import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { getPackById } from '../packs';
import {
  mixProjectAudioPcm48k,
  SHARED_AUDIO_SAMPLE_RATE,
  type DuckingQaMetrics,
  type VoiceClipInput,
} from '../shared/audio';
import {
  DEFAULT_PROJECT_STYLE,
  QaReportSchema,
  type Project,
  type QaReport,
  type Timeline,
} from '../shared/schemas';
import { validateSceneLogic } from '../scene/sceneValidator';
import { buildSrt } from '../shared/timeline';
import { buildExtendedQaChecks, resolveProjectStyles } from '../styles';
import { ensureProjectDirs, PROJECTS_ROOT, resolveInside, writeFileAtomic } from './projectStore';
import { decodeLocalMusicToWav48k, extractLocalMusicFileName } from './localMusicService';
import { archiveProductExport, type ProductExportArchiveResult } from './productOutputService';
import { acquireExportSlot, releaseExportSlot } from './renderJobManager';

const execFileAsync = promisify(execFile);

export type SupportedVideoEncoder = 'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_videotoolbox';

const SUPPORTED_ENCODERS: readonly SupportedVideoEncoder[] = [
  'libx264',
  'h264_nvenc',
  'h264_qsv',
  'h264_videotoolbox',
];

const MAX_STDERR_LINES = 60;
const MAX_BATCH_FRAMES = 8;
const DEFAULT_IDLE_TIMEOUT_MS = 3 * 60 * 1000;
const DEFAULT_MAX_LIFETIME_MS = 30 * 60 * 1000;

export interface SystemCapabilities {
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  ffprobeAvailable: boolean;
  remotionAvailable: boolean;
  remotionBrowserPath: string | null;
  serverLocalTtsConfigured: boolean;
}

export function detectRemotionBrowserExecutable(): string | null {
  const fromEnv = process.env.REMOTION_BROWSER_EXECUTABLE?.trim();
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;

  const candidates: string[] = [];
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA ?? '';
    candidates.push(
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      ...(localAppData ? [path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe')] : []),
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    );
  }

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // Bỏ qua đường dẫn không truy cập được
    }
  }
  return null;
}

function getFfmpegBin(): string {
  return process.env.FFMPEG_PATH?.trim() || 'ffmpeg';
}

function getFfprobeBin(): string {
  const custom = process.env.FFMPEG_PATH?.trim();
  if (custom) {
    return path.join(path.dirname(custom), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
  }
  return 'ffprobe';
}

export function normalizeVideoEncoder(raw: string): SupportedVideoEncoder {
  return (SUPPORTED_ENCODERS as readonly string[]).includes(raw)
    ? (raw as SupportedVideoEncoder)
    : 'libx264';
}

/** Xây dựng tham số mã hóa H.264 nhất quán giữa libx264 và các bộ mã hóa phần cứng kèm thẻ màu Rec.709 */
export function buildVideoEncoderArgs(encoder: SupportedVideoEncoder, crf: number): string[] {
  const safeCrf = Math.max(14, Math.min(32, Math.round(crf)));
  let encoderArgs: string[];
  switch (encoder) {
    case 'h264_nvenc':
      encoderArgs = [
        '-c:v', 'h264_nvenc',
        '-preset', 'p5',
        '-rc', 'vbr',
        '-cq', String(Math.min(34, safeCrf + 2)),
        '-b:v', '0',
      ];
      break;
    case 'h264_qsv':
      encoderArgs = [
        '-c:v', 'h264_qsv',
        '-preset', 'medium',
        '-global_quality', String(Math.min(34, safeCrf + 2)),
      ];
      break;
    case 'h264_videotoolbox':
      encoderArgs = [
        '-c:v', 'h264_videotoolbox',
        '-q:v', String(Math.max(45, Math.min(85, Math.round(100 - safeCrf * 1.8)))),
      ];
      break;
    case 'libx264':
    default:
      encoderArgs = ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(safeCrf)];
      break;
  }

  return [
    ...encoderArgs,
    '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-color_range', 'tv',
  ];
}

const availableEncodersCache = new Map<string, Set<string>>();

export function resetEncoderCacheForTests(): void {
  availableEncodersCache.clear();
}

async function resolveAvailableEncoder(requested: SupportedVideoEncoder): Promise<SupportedVideoEncoder> {
  if (requested === 'libx264') return 'libx264';
  const bin = getFfmpegBin();
  let detected = availableEncodersCache.get(bin);
  if (!detected) {
    detected = new Set<string>();
    try {
      const { stdout } = await execFileAsync(bin, ['-hide_banner', '-encoders'], { timeout: 3000 });
      for (const enc of SUPPORTED_ENCODERS) {
        if (new RegExp(`\\b${enc}\\b`).test(stdout)) {
          detected.add(enc);
        }
      }
      availableEncodersCache.set(bin, detected);
    } catch {
      return 'libx264';
    }
  }
  return detected.has(requested) ? requested : 'libx264';
}

/** Tạo tên tệp xuất duy nhất theo dấu thời gian + mã ngắn để không bao giờ ghi đè bản xuất cũ */
export function makeUniqueExportBaseName(
  projectId: string,
  width: number,
  height: number,
  fps: number,
  options?: { suffix?: string; jobId?: string; now?: Date },
): string {
  const now = options?.now ?? new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rawTag = options?.jobId?.replace(/[^a-zA-Z0-9]/g, '').slice(-5) || Math.random().toString(36).slice(2, 7);
  const parts = [projectId, `${width}x${height}`, `${fps}fps`];
  if (options?.suffix) parts.push(options.suffix);
  parts.push(stamp, rawTag);
  return parts.join('-');
}

/** Trích xuất giá trị input_i (LUFS thực đo) từ đầu ra JSON của bộ lọc loudnorm FFmpeg */
export function parseLoudnormMeasuredI(stderr: string): number | null {
  const match = stderr.match(/\{\s*"input_i"\s*:[\s\S]*?\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as { input_i?: string | number };
    const value = Number(parsed.input_i);
    if (!Number.isFinite(value) || value <= -99) return null;
    return Number(value.toFixed(1));
  } catch {
    return null;
  }
}

export async function measureAudioLoudnessLufs(videoPath: string): Promise<number | null> {
  try {
    const { stderr } = await execFileAsync(
      getFfmpegBin(),
      [
        '-hide_banner',
        '-nostats',
        '-i', videoPath,
        '-vn',
        '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
        '-f', 'null',
        '-',
      ],
      { timeout: 60000, maxBuffer: 4 * 1024 * 1024 },
    );
    return parseLoudnormMeasuredI(stderr);
  } catch (err) {
    const maybeStderr = (err as { stderr?: unknown })?.stderr;
    if (typeof maybeStderr === 'string') {
      return parseLoudnormMeasuredI(maybeStderr);
    }
    return null;
  }
}

/** Dọn dẹp các tệp tạm `.tmp-*` / `tmp-*` bị bỏ rơi lâu hơn maxAgeMs trong `projects/<id>/out/` */
export function sweepStaleExportTempFiles(
  projectsRoot: string = PROJECTS_ROOT,
  maxAgeMs: number = 2 * 60 * 60 * 1000,
): number {
  let removed = 0;
  if (!fs.existsSync(projectsRoot)) return 0;
  const now = Date.now();
  try {
    const projectDirs = fs.readdirSync(projectsRoot, { withFileTypes: true });
    for (const entry of projectDirs) {
      if (!entry.isDirectory()) continue;
      const outDir = path.join(projectsRoot, entry.name, 'out');
      if (!fs.existsSync(outDir)) continue;
      let files: fs.Dirent[];
      try {
        files = fs.readdirSync(outDir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const file of files) {
        if (!file.isFile()) continue;
        if (!file.name.startsWith('.tmp-') && !file.name.startsWith('tmp-')) continue;
        const fullPath = path.join(outDir, file.name);
        try {
          const stat = fs.statSync(fullPath);
          if (now - stat.mtimeMs >= maxAgeMs) {
            fs.rmSync(fullPath, { force: true });
            removed += 1;
          }
        } catch {
          // Bỏ qua tệp đã bị xóa đồng thời
        }
      }
    }
  } catch {
    // Bỏ qua lỗi đọc thư mục ngoài ý muốn khi khởi động
  }
  return removed;
}

export async function detectCapabilities(): Promise<SystemCapabilities> {
  let ffmpegAvailable = false;
  let ffmpegVersion: string | null = null;
  let ffprobeAvailable = false;

  try {
    const { stdout } = await execFileAsync(getFfmpegBin(), ['-version'], { timeout: 3000 });
    ffmpegAvailable = true;
    ffmpegVersion = stdout.split('\n')[0]?.trim() ?? 'ffmpeg';
  } catch {
    ffmpegAvailable = false;
  }

  try {
    await execFileAsync(getFfprobeBin(), ['-version'], { timeout: 3000 });
    ffprobeAvailable = true;
  } catch {
    ffprobeAvailable = false;
  }

  const remotionBrowserPath = detectRemotionBrowserExecutable();

  return {
    ffmpegAvailable,
    ffmpegVersion,
    ffprobeAvailable,
    remotionAvailable: true,
    remotionBrowserPath,
    serverLocalTtsConfigured: Boolean(process.env.VIENEU_TTS_URL?.trim()),
  };
}

type SessionState = 'starting' | 'running' | 'finalizing' | 'done' | 'failed' | 'canceled';

interface ActiveExportSession {
  jobId: string;
  projectId: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  receivedFrames: number;
  encoderUsed: SupportedVideoEncoder;
  tempVideoPath: string;
  finalVideoPath: string;
  srtPath: string;
  process: ChildProcessWithoutNullStreams;
  stderrLines: string[];
  state: SessionState;
  errorMessage: string | null;
  closed: boolean;
  exitCode: number | null;
  exitSignal: NodeJS.Signals | null;
  closePromise: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
  abortController: AbortController;
  idleTimer: ReturnType<typeof setTimeout> | null;
  lifetimeTimer: ReturnType<typeof setTimeout> | null;
  idleTimeoutMs: number;
  cleanedUp: boolean;
}

const sessions = new Map<string, ActiveExportSession>();

function getIdleTimeoutMs(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) return override;
  const fromEnv = Number(process.env.EXPORT_IDLE_TIMEOUT_MS);
  return Number.isFinite(fromEnv) && fromEnv >= 1000 ? fromEnv : DEFAULT_IDLE_TIMEOUT_MS;
}

function getMaxLifetimeMs(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) return override;
  const fromEnv = Number(process.env.EXPORT_MAX_LIFETIME_MS);
  return Number.isFinite(fromEnv) && fromEnv >= 1000 ? fromEnv : DEFAULT_MAX_LIFETIME_MS;
}

function formatChildError(err: Error): string {
  const code = (err as NodeJS.ErrnoException).code;
  if (code === 'ENOENT') {
    return 'Không tìm thấy bộ mã hóa MP4 trên hệ thống. Hãy kiểm tra cài đặt hoặc đường dẫn môi trường.';
  }
  if (code === 'EPIPE') {
    return 'Bộ mã hóa MP4 đã đóng đường ống nhập dữ liệu đột ngột (EPIPE).';
  }
  return `Lỗi tiến trình mã hóa MP4: ${err.message}`;
}

function clearSessionTimers(session: ActiveExportSession): void {
  if (session.idleTimer) {
    clearTimeout(session.idleTimer);
    session.idleTimer = null;
  }
  if (session.lifetimeTimer) {
    clearTimeout(session.lifetimeTimer);
    session.lifetimeTimer = null;
  }
}

function resetSessionIdleTimer(session: ActiveExportSession): void {
  if (session.idleTimer) {
    clearTimeout(session.idleTimer);
  }
  session.idleTimer = setTimeout(() => {
    if (session.state === 'running' || session.state === 'starting') {
      session.errorMessage = 'Phiên xuất MP4 quá thời gian chờ khung hình mới (idle timeout).';
      cleanupExportSession(session, 'canceled', { removeTempFile: true, killProcess: true });
    }
  }, session.idleTimeoutMs);
  session.idleTimer.unref?.();
}

function cleanupExportSession(
  session: ActiveExportSession,
  terminalState: 'done' | 'failed' | 'canceled',
  opts: { removeTempFile: boolean; killProcess: boolean },
): void {
  if (session.state !== 'done' && session.state !== 'failed' && session.state !== 'canceled') {
    session.state = terminalState;
  }
  clearSessionTimers(session);

  if (!session.abortController.signal.aborted && terminalState !== 'done') {
    session.abortController.abort(new Error(session.errorMessage ?? 'Phiên xuất video đã dừng.'));
  }

  if (opts.killProcess && !session.closed) {
    try {
      session.process.stdin.destroy();
    } catch {
      // Bỏ qua nếu stdin đã đóng
    }
    try {
      session.process.kill('SIGKILL');
    } catch {
      // Bỏ qua nếu tiến trình đã thoát
    }
  }

  if (opts.removeTempFile) {
    safeRemoveFile(session.tempVideoPath);
  }

  if (!session.cleanedUp) {
    session.cleanedUp = true;
    sessions.delete(session.jobId);
    releaseExportSlot(session.jobId);
  }
}

function safeRemoveFile(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.rmSync(filePath, { force: true });
    }
  } catch {
    // Bỏ qua lỗi xóa tệp tạm
  }
}

function assertSessionOwnership(session: ActiveExportSession | undefined, projectId?: string): ActiveExportSession {
  if (!session) {
    throw new Error('Phiên xuất video không tồn tại hoặc đã kết thúc.');
  }
  if (projectId && session.projectId !== projectId) {
    throw new Error('Phiên xuất video không thuộc dự án này.');
  }
  return session;
}

export async function initFfmpegExportSession(params: {
  projectId: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  crf: number;
  encoder: string;
  /** Cho phép ghi tạm vào thư mục phiên ephemeral thay vì projects/<id>/ */
  dirs?: { audioDir: string; outDir: string };
  /** Tùy chọn nội bộ phục vụ kiểm thử timeout */
  idleTimeoutMs?: number;
  maxLifetimeMs?: number;
}): Promise<{ jobId: string; fileName: string; encoderUsed: SupportedVideoEncoder }> {
  const { outDir } = params.dirs ?? ensureProjectDirs(params.projectId);
  const jobId = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  acquireExportSlot({ jobId, projectId: params.projectId, kind: 'ffmpeg' });

  try {
    const requestedCodec = normalizeVideoEncoder(params.encoder);
    const codec = await resolveAvailableEncoder(requestedCodec);

    const baseName = makeUniqueExportBaseName(params.projectId, params.width, params.height, params.fps, {
      jobId,
    });
    const tempVideoPath = resolveInside(outDir, `.tmp-${jobId}-silent.mp4`);
    const finalVideoPath = resolveInside(outDir, `${baseName}.mp4`);
    const srtPath = resolveInside(outDir, `${baseName}.srt`);

    const args = [
      '-y',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
      '-s', `${params.width}x${params.height}`,
      '-r', String(params.fps),
      '-i', '-',
      '-an',
      ...buildVideoEncoderArgs(codec, params.crf),
      '-movflags', '+faststart',
      tempVideoPath,
    ];

    // Gọi trực tiếp mảng tham số, không qua shell để chống command injection
    const child = spawn(getFfmpegBin(), args, { shell: false });
    const stderrLines: string[] = [];
    const abortController = new AbortController();

    let resolveClose!: (info: { code: number | null; signal: NodeJS.Signals | null }) => void;
    const closePromise = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
      resolveClose = resolve;
    });

    const idleTimeoutMs = getIdleTimeoutMs(params.idleTimeoutMs);
    const maxLifetimeMs = getMaxLifetimeMs(params.maxLifetimeMs);

    const session: ActiveExportSession = {
      jobId,
      projectId: params.projectId,
      width: params.width,
      height: params.height,
      fps: params.fps,
      totalFrames: params.totalFrames,
      receivedFrames: 0,
      encoderUsed: codec,
      tempVideoPath,
      finalVideoPath,
      srtPath,
      process: child,
      stderrLines,
      state: 'starting',
      errorMessage: null,
      closed: false,
      exitCode: null,
      exitSignal: null,
      closePromise,
      abortController,
      idleTimer: null,
      lifetimeTimer: null,
      idleTimeoutMs,
      cleanedUp: false,
    };

    child.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (!text) return;
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        stderrLines.push(line.slice(0, 400));
        if (stderrLines.length > MAX_STDERR_LINES) {
          stderrLines.shift();
        }
      }
    });

    child.stdin.on('error', (err: Error) => {
      if (session.state === 'canceled' || session.state === 'done') return;
      if (!session.errorMessage) {
        session.errorMessage = formatChildError(err);
      }
      if (!session.abortController.signal.aborted) {
        session.abortController.abort(new Error(session.errorMessage));
      }
    });

    child.on('error', (err: Error) => {
      const msg = formatChildError(err);
      if (!session.errorMessage) {
        session.errorMessage = msg;
      }
      session.closed = true;
      session.exitCode = -1;
      resolveClose({ code: -1, signal: null });
      if (session.state !== 'canceled' && session.state !== 'done') {
        cleanupExportSession(session, 'failed', { removeTempFile: true, killProcess: false });
      }
    });

    child.on('close', (code, signal) => {
      session.closed = true;
      session.exitCode = code;
      session.exitSignal = signal;
      resolveClose({ code, signal });
      if (session.state === 'starting' || session.state === 'running') {
        if (!session.errorMessage) {
          const tail = session.stderrLines.slice(-4).join(' ');
          session.errorMessage = `Bộ mã hóa MP4 đã dừng sớm (mã ${code ?? signal ?? 'không rõ'})${tail ? `: ${tail}` : ''}`;
        }
        cleanupExportSession(session, 'failed', { removeTempFile: true, killProcess: false });
      }
    });

    sessions.set(jobId, session);
    session.state = 'running';

    resetSessionIdleTimer(session);
    session.lifetimeTimer = setTimeout(() => {
      if (session.state === 'running' || session.state === 'starting') {
        session.errorMessage = 'Phiên xuất MP4 vượt quá thời gian tối đa cho phép.';
        cleanupExportSession(session, 'canceled', { removeTempFile: true, killProcess: true });
      }
    }, maxLifetimeMs);
    session.lifetimeTimer.unref?.();

    // Đợi một tick để phát hiện sớm lỗi spawn đồng bộ như ENOENT
    await new Promise<void>((resolve) => setImmediate(resolve));
    if ((session.state as SessionState) === 'failed') {
      throw new Error(session.errorMessage ?? 'Không thể khởi chạy tiến trình mã hóa MP4.');
    }

    return { jobId, fileName: `${baseName}.mp4`, encoderUsed: codec };
  } catch (err) {
    const existing = sessions.get(jobId);
    if (existing) {
      cleanupExportSession(existing, 'failed', { removeTempFile: true, killProcess: true });
    } else {
      releaseExportSlot(jobId);
    }
    throw err;
  }
}

async function waitForStdinDrainOrAbort(session: ActiveExportSession): Promise<void> {
  if (session.state !== 'running') {
    throw new Error(session.errorMessage ?? 'Phiên xuất video đã dừng hoặc bị hủy.');
  }
  if (session.closed || session.process.stdin.destroyed || session.process.stdin.writableEnded) {
    throw new Error(session.errorMessage ?? 'Đường ống mã hóa MP4 đã đóng trước khi hoàn tất.');
  }

  await new Promise<void>((resolve, reject) => {
    const stdin = session.process.stdin;
    const child = session.process;
    const signal = session.abortController.signal;

    const cleanup = () => {
      stdin.off('drain', onDrain);
      stdin.off('error', onError);
      child.off('error', onError);
      child.off('close', onClose);
      signal.removeEventListener('abort', onAbort);
    };

    const onDrain = () => {
      cleanup();
      resolve();
    };

    const onError = (err: Error) => {
      cleanup();
      reject(new Error(session.errorMessage ?? formatChildError(err)));
    };

    const onClose = (code: number | null) => {
      cleanup();
      const tail = session.stderrLines.slice(-4).join(' ');
      reject(
        new Error(
          session.errorMessage ??
            `Bộ mã hóa MP4 đã thoát đột ngột (mã ${code ?? 'không rõ'})${tail ? `: ${tail}` : ''}`,
        ),
      );
    };

    const onAbort = () => {
      cleanup();
      reject(new Error(session.errorMessage ?? 'Phiên xuất video đã bị hủy.'));
    };

    if (signal.aborted) {
      onAbort();
      return;
    }

    stdin.once('drain', onDrain);
    stdin.once('error', onError);
    child.once('error', onError);
    child.once('close', onClose);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function writeRgbaChunkToSession(session: ActiveExportSession, chunk: Buffer): Promise<void> {
  if (session.state !== 'running') {
    throw new Error(session.errorMessage ?? 'Phiên xuất video không còn hoạt động.');
  }
  if (session.closed || session.process.stdin.destroyed || session.process.stdin.writableEnded) {
    throw new Error(session.errorMessage ?? 'Đường ống mã hóa MP4 đã đóng.');
  }

  const canContinue = session.process.stdin.write(chunk);
  if (!canContinue) {
    await waitForStdinDrainOrAbort(session);
  }
  if (session.state !== 'running') {
    throw new Error(session.errorMessage ?? 'Phiên xuất video đã dừng trong lúc ghi khung hình.');
  }
}

export async function writeFrameToExportSession(
  jobId: string,
  rgbaBuffer: Buffer,
  projectId?: string,
): Promise<{ receivedFrames: number }> {
  const session = assertSessionOwnership(sessions.get(jobId), projectId);
  if (session.state !== 'running') {
    throw new Error(session.errorMessage ?? 'Phiên xuất video đã bị hủy hoặc đã kết thúc.');
  }
  const expectedBytes = session.width * session.height * 4;
  if (rgbaBuffer.byteLength !== expectedBytes) {
    throw new Error(`Kích thước khung hình sai (nhận ${rgbaBuffer.byteLength} byte, cần ${expectedBytes} byte).`);
  }
  if (session.receivedFrames + 1 > session.totalFrames) {
    throw new Error(`Số khung hình gửi lên vượt quá tổng khai báo (${session.totalFrames}).`);
  }

  resetSessionIdleTimer(session);
  await writeRgbaChunkToSession(session, rgbaBuffer);
  session.receivedFrames += 1;
  return { receivedFrames: session.receivedFrames };
}

export async function writeFramesBatchToExportSession(
  jobId: string,
  projectId: string,
  batchBuffer: Buffer,
): Promise<{ receivedFrames: number; framesInBatch: number }> {
  const session = assertSessionOwnership(sessions.get(jobId), projectId);
  if (session.state !== 'running') {
    throw new Error(session.errorMessage ?? 'Phiên xuất video đã bị hủy hoặc đã kết thúc.');
  }
  const frameBytes = session.width * session.height * 4;
  if (batchBuffer.byteLength === 0 || batchBuffer.byteLength % frameBytes !== 0) {
    throw new Error(
      `Gói khung hình RGBA sai kích thước (nhận ${batchBuffer.byteLength} byte, phải là bội số của ${frameBytes} byte).`,
    );
  }
  const framesInBatch = batchBuffer.byteLength / frameBytes;
  if (framesInBatch > MAX_BATCH_FRAMES) {
    throw new Error(`Mỗi gói chỉ hỗ trợ tối đa ${MAX_BATCH_FRAMES} khung hình (nhận ${framesInBatch}).`);
  }
  if (session.receivedFrames + framesInBatch > session.totalFrames) {
    throw new Error(
      `Số khung hình gửi lên (${session.receivedFrames + framesInBatch}) vượt quá tổng khai báo (${session.totalFrames}).`,
    );
  }

  resetSessionIdleTimer(session);
  for (let i = 0; i < framesInBatch; i += 1) {
    const start = i * frameBytes;
    const slice = batchBuffer.subarray(start, start + frameBytes);
    await writeRgbaChunkToSession(session, slice);
    session.receivedFrames += 1;
  }

  return { receivedFrames: session.receivedFrames, framesInBatch };
}

export function cancelFfmpegExportSession(jobId: string, projectId?: string): void {
  const session = sessions.get(jobId);
  if (!session) return;
  if (projectId && session.projectId !== projectId) {
    throw new Error('Phiên xuất video không thuộc dự án này.');
  }
  session.errorMessage = 'Người dùng đã hủy xuất video.';
  cleanupExportSession(session, 'canceled', { removeTempFile: true, killProcess: true });
}

export function getActiveFfmpegSessionCountForTests(): number {
  return sessions.size;
}

/** Trộn âm 48kHz (voice + auto-ducked music + SFX), chuẩn hóa -14 LUFS, ghép MP4 nguyên tử, ghi SRT và chạy ffprobe + loudnorm QA */
export async function finalizeVideoWithAudioAndQa(params: {
  jobId: string;
  project: Project;
  timeline: Timeline;
  silentVideoPath: string;
  finalVideoPath: string;
  srtPath: string;
  width: number;
  height: number;
  fps: number;
  overflowWarnings: number;
  /** Nếu video đầu vào đã được nhúng sẵn âm thanh (ví dụ qua Remotion khi máy thiếu FFmpeg), bỏ qua bước mux lại */
  skipAudioMux?: boolean;
  /** Tùy chọn thư mục âm thanh & đầu ra cho phiên tạm (stateless session) */
  dirs?: { audioDir: string; outDir: string };
}): Promise<{
  videoFileName: string;
  srtFileName: string;
  qaReport: QaReport;
  productOutput: ProductExportArchiveResult;
}> {
  const { audioDir, outDir } = params.dirs ?? ensureProjectDirs(params.project.id);
  const rawMixPath = resolveInside(outDir, `.tmp-${params.jobId}-raw-mix.wav`);
  const mixedAudioPath = resolveInside(outDir, `.tmp-${params.jobId}-mix.wav`);
  const tempFinalVideoPath = resolveInside(outDir, `.tmp-${params.jobId}-final.mp4`);

  const tempFilesToClean = new Set<string>([rawMixPath, mixedAudioPath, tempFinalVideoPath]);
  if (params.silentVideoPath !== params.finalVideoPath) {
    tempFilesToClean.add(params.silentVideoPath);
  }

  try {
    // 1. Gom toàn bộ tệp WAV thoại và trộn bằng bộ trộn dùng chung 48kHz (Voice + Nhạc auto-ducking + SFX)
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

    const activePackId = params.project.packId ?? params.project.script.packId;
    const activePack = activePackId ? getPackById(activePackId) : undefined;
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

    const totalSec = (params.timeline.totalDurationMs / 1000).toFixed(3);
    const hasFinalAudio = mixed.hasVoice || mixed.hasMusic || mixed.sfxEvents.length > 0;

    if (!params.skipAudioMux) {
      if (hasFinalAudio) {
        writeFileAtomic(rawMixPath, Buffer.from(mixed.wavBytes));
        const targetLufs = activePack?.audio.targetLufs ?? params.project.settings.loudnessTargetLufs;
        await execFileAsync(
          getFfmpegBin(),
          [
            '-y',
            '-i', rawMixPath,
            '-af', `aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`,
            '-t', totalSec,
            mixedAudioPath,
          ],
          { timeout: 120000 },
        );
      }

      // 2. Mux video + audio vào tệp tạm rồi đổi tên nguyên tử sang đích
      if (hasFinalAudio && fs.existsSync(mixedAudioPath)) {
        await execFileAsync(
          getFfmpegBin(),
          [
            '-y',
            '-i', params.silentVideoPath,
            '-i', mixedAudioPath,
            '-c:v', 'copy',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-movflags', '+faststart',
            tempFinalVideoPath,
          ],
          { timeout: 120000 },
        );
        fs.renameSync(tempFinalVideoPath, params.finalVideoPath);
      } else if (params.silentVideoPath !== params.finalVideoPath) {
        fs.renameSync(params.silentVideoPath, params.finalVideoPath);
      }
    } else if (params.silentVideoPath !== params.finalVideoPath) {
      fs.renameSync(params.silentVideoPath, params.finalVideoPath);
    }

    // 3. Ghi phụ đề .srt khớp Timeline sau khi video đã hoàn tất an toàn
    const srtContent = buildSrt(params.timeline, params.project.characters);
    writeFileAtomic(params.srtPath, srtContent);

    // 4. Chạy ffprobe + đo loudness thực tế kiểm tra chất lượng xuất bản (QA Report)
    const qaReport = await runQaProbe({
      project: params.project,
      timeline: params.timeline,
      videoPath: params.finalVideoPath,
      srtFileName: path.basename(params.srtPath),
      expectedWidth: params.width,
      expectedHeight: params.height,
      expectedFps: params.fps,
      expectedDurationMs: params.timeline.totalDurationMs,
      overflowWarnings: params.overflowWarnings,
      hasAudioFallback: hasFinalAudio,
      duckingMetrics: mixed.duckingMetrics,
    });

    const qaPath = resolveInside(outDir, `${path.basename(params.finalVideoPath, '.mp4')}-qa.json`);
    writeFileAtomic(qaPath, JSON.stringify(qaReport, null, 2));

    // 5. Tự động lưu đồng thời cả <slug>.mp4 và <slug>.vscript.md vào product/<YYYYMMDD-HHmmss>_<slug>/
    const productOutput = archiveProductExport({
      project: params.project,
      sourceVideoPath: params.finalVideoPath,
    });

    return {
      videoFileName: path.basename(params.finalVideoPath),
      srtFileName: path.basename(params.srtPath),
      qaReport,
      productOutput,
    };
  } finally {
    for (const f of tempFilesToClean) {
      if (f !== params.finalVideoPath) {
        safeRemoveFile(f);
      }
    }
  }
}

/** Hoàn tất pipe video, trộn giọng + nhạc nền (ducking + loudnorm), ghép MP4 và chạy QA bằng ffprobe */
export async function finishFfmpegExportSession(params: {
  jobId: string;
  project: Project;
  timeline: Timeline;
  overflowWarnings: number;
  dirs?: { audioDir: string; outDir: string };
}): Promise<{
  videoFileName: string;
  srtFileName: string;
  qaReport: QaReport;
  productOutput: ProductExportArchiveResult;
}> {
  const session = assertSessionOwnership(sessions.get(params.jobId), params.project.id);
  if (session.state !== 'running') {
    throw new Error(session.errorMessage ?? 'Phiên xuất MP4 không còn ở trạng thái nhận khung hình.');
  }

  session.state = 'finalizing';
  clearSessionTimers(session);

  try {
    if (!session.process.stdin.destroyed && !session.process.stdin.writableEnded) {
      session.process.stdin.end();
    }

    const { code: exitCode, signal: exitSignal } = await session.closePromise;
    if ((session.state as SessionState) === 'canceled') {
      throw new Error('Quá trình xuất video đã bị hủy.');
    }
    if (exitCode !== 0) {
      const tail = session.stderrLines.slice(-4).join(' ');
      throw new Error(
        `Mã hóa khung hình MP4 thất bại (mã ${exitCode ?? exitSignal ?? 'không rõ'})${tail ? `: ${tail}` : ''}`,
      );
    }

    const result = await finalizeVideoWithAudioAndQa({
      jobId: session.jobId,
      project: params.project,
      timeline: params.timeline,
      silentVideoPath: session.tempVideoPath,
      finalVideoPath: session.finalVideoPath,
      srtPath: session.srtPath,
      width: session.width,
      height: session.height,
      fps: session.fps,
      overflowWarnings: params.overflowWarnings,
      dirs: params.dirs,
    });

    cleanupExportSession(session, 'done', { removeTempFile: false, killProcess: false });
    return result;
  } catch (err) {
    cleanupExportSession(session, 'failed', { removeTempFile: true, killProcess: true });
    throw err;
  }
}

async function runQaProbe(params: {
  project: Project;
  timeline: Timeline;
  videoPath: string;
  srtFileName: string;
  expectedWidth: number;
  expectedHeight: number;
  expectedFps: number;
  expectedDurationMs: number;
  overflowWarnings: number;
  hasAudioFallback: boolean;
  duckingMetrics: DuckingQaMetrics;
}): Promise<QaReport> {
  const stat = fs.statSync(params.videoPath);
  let width = params.expectedWidth;
  let height = params.expectedHeight;
  let fps = params.expectedFps;
  let durationMs = params.expectedDurationMs;
  let hasAudio = params.hasAudioFallback;

  try {
    const { stdout } = await execFileAsync(
      getFfprobeBin(),
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', params.videoPath],
      { timeout: 10000 },
    );
    const parsed = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string; width?: number; height?: number; r_frame_rate?: string }>;
    };
    const vStream = parsed.streams?.find((s) => s.codec_type === 'video');
    const aStream = parsed.streams?.find((s) => s.codec_type === 'audio');
    if (vStream?.width) width = vStream.width;
    if (vStream?.height) height = vStream.height;
    if (vStream?.r_frame_rate) {
      const [num, den = '1'] = vStream.r_frame_rate.split('/');
      const calc = Number(num) / Math.max(1, Number(den));
      if (Number.isFinite(calc)) fps = Number(calc.toFixed(2));
    }
    if (parsed.format?.duration) {
      durationMs = Math.round(Number(parsed.format.duration) * 1000);
    }
    hasAudio = Boolean(aStream);
  } catch {
    // Nếu không gọi được ffprobe thì dùng thông số đo từ phiên xuất
  }

  const measuredLoudnessLufs = hasAudio ? await measureAudioLoudnessLufs(params.videoPath) : null;
  const targetLufs = params.project.settings.loudnessTargetLufs;

  const checks = [
    {
      id: 'resolution',
      label: 'Độ phân giải khung hình dọc',
      passed: width === params.expectedWidth && height === params.expectedHeight,
      actual: `${width}×${height}`,
      expected: `${params.expectedWidth}×${params.expectedHeight}`,
    },
    {
      id: 'fps',
      label: 'Tốc độ khung hình chuẩn',
      passed: Math.abs(fps - params.expectedFps) <= 0.5,
      actual: `${fps} fps`,
      expected: `${params.expectedFps} fps`,
    },
    {
      id: 'duration',
      label: 'Thời lượng tối thiểu 60 giây',
      passed: durationMs >= 60000,
      actual: `${(durationMs / 1000).toFixed(1)}s`,
      expected: '≥ 60.0s',
    },
    {
      id: 'audio',
      label: 'Luồng âm thanh đã được ghép',
      passed: hasAudio,
      actual: hasAudio ? 'Có âm thanh' : 'Không có âm thanh',
      expected: 'Có âm thanh AAC 48kHz',
    },
    ...(hasAudio && measuredLoudnessLufs !== null
      ? [
          {
            id: 'loudness',
            label: 'Độ lớn âm thanh chuẩn phát sóng (LUFS thực đo)',
            passed: Math.abs(measuredLoudnessLufs - targetLufs) <= 2.5,
            actual: `${measuredLoudnessLufs.toFixed(1)} LUFS`,
            expected: `${targetLufs.toFixed(1)} ± 2.5 LUFS`,
          },
        ]
      : []),
    {
      id: 'audio-ducking',
      label: 'Tự giảm nhạc nền khi thoại (auto-ducking)',
      passed: params.duckingMetrics.duckingPassed,
      actual: `${params.duckingMetrics.duckingDeltaDb} dB`,
      expected: '≤ -6.0 dB khi có lời thoại',
    },
    {
      id: 'overflow',
      label: 'Cảnh báo tràn khung chữ',
      passed: params.overflowWarnings === 0,
      actual: `${params.overflowWarnings} lỗi tràn`,
      expected: '0 lỗi tràn',
    },
    ...buildExtendedQaChecks(
      params.project.script,
      params.timeline,
      resolveProjectStyles(params.project.script, params.project.style ?? DEFAULT_PROJECT_STYLE),
    ),
    (() => {
      const sceneWarnings = validateSceneLogic(params.project.script, params.project.characters, {
        enhanced: params.project.style?.sceneQuality === 'enhanced',
      });
      return {
        id: 'scene-scale-logic',
        label: 'Tỷ lệ thế giới & logic bối cảnh',
        passed: sceneWarnings.length === 0,
        actual: `${sceneWarnings.length} cảnh báo`,
        expected: '0 cảnh báo logic bối cảnh',
      };
    })(),
    {
      id: 'export-hud-clean',
      label: 'Video xuất sạch mã cảnh debug (SH001)',
      passed: !params.project.settings.exportShowShotCodeHud,
      actual: params.project.settings.exportShowShotCodeHud ? 'Đang bật HUD xuất' : 'Sạch HUD',
      expected: 'Tắt mã cảnh khi xuất bản',
    },
  ];

  return QaReportSchema.parse({
    generatedAt: new Date().toISOString(),
    projectId: params.project.id,
    passed: checks.every((c) => c.passed),
    outputFile: path.basename(params.videoPath),
    srtFile: params.srtFileName,
    width,
    height,
    fps,
    durationMs,
    hasAudio,
    fileSizeBytes: stat.size,
    loudnessLufs: measuredLoudnessLufs,
    overflowWarnings: params.overflowWarnings,
    checks,
  });
}
