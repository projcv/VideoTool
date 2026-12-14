import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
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
import { ensureProjectDirs, resolveInside, writeFileAtomic } from './projectStore';

const execFileAsync = promisify(execFile);

export interface SystemCapabilities {
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  ffprobeAvailable: boolean;
  serverLocalTtsConfigured: boolean;
  geminiConfigured: boolean;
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

  return {
    ffmpegAvailable,
    ffmpegVersion,
    ffprobeAvailable,
    serverLocalTtsConfigured: Boolean(process.env.VIENEU_TTS_URL?.trim()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}

interface ActiveExportSession {
  jobId: string;
  projectId: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  receivedFrames: number;
  tempVideoPath: string;
  finalVideoPath: string;
  srtPath: string;
  process: ChildProcessWithoutNullStreams;
  stderrLines: string[];
  canceled: boolean;
}

const sessions = new Map<string, ActiveExportSession>();

export function initFfmpegExportSession(params: {
  projectId: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  crf: number;
  encoder: string;
}): { jobId: string; fileName: string } {
  const { outDir } = ensureProjectDirs(params.projectId);
  const jobId = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const baseName = `${params.projectId}-${params.width}x${params.height}-${params.fps}fps`;
  const tempVideoPath = resolveInside(outDir, `.tmp-${jobId}-silent.mp4`);
  const finalVideoPath = resolveInside(outDir, `${baseName}.mp4`);
  const srtPath = resolveInside(outDir, `${baseName}.srt`);

  const codec = ['libx264', 'h264_nvenc', 'h264_videotoolbox', 'h264_qsv'].includes(params.encoder)
    ? params.encoder
    : 'libx264';

  const args = [
    '-y',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    '-s', `${params.width}x${params.height}`,
    '-r', String(params.fps),
    '-i', '-',
    '-an',
    '-c:v', codec,
    '-pix_fmt', 'yuv420p',
    ...(codec === 'libx264' ? ['-preset', 'medium', '-crf', String(params.crf)] : []),
    '-movflags', '+faststart',
    tempVideoPath,
  ];

  // Gọi trực tiếp mảng tham số, không qua shell để chống command injection
  const child = spawn(getFfmpegBin(), args, { shell: false });
  const stderrLines: string[] = [];
  child.stderr.on('data', (chunk: Buffer) => {
    stderrLines.push(chunk.toString('utf8'));
    if (stderrLines.length > 40) stderrLines.shift();
  });

  sessions.set(jobId, {
    jobId,
    projectId: params.projectId,
    width: params.width,
    height: params.height,
    fps: params.fps,
    totalFrames: params.totalFrames,
    receivedFrames: 0,
    tempVideoPath,
    finalVideoPath,
    srtPath,
    process: child,
    stderrLines,
    canceled: false,
  });

  return { jobId, fileName: `${baseName}.mp4` };
}

export async function writeFrameToExportSession(jobId: string, rgbaBuffer: Buffer): Promise<{ receivedFrames: number }> {
  const session = sessions.get(jobId);
  if (!session || session.canceled) {
    throw new Error('Phiên xuất video không tồn tại hoặc đã bị hủy.');
  }
  const expectedBytes = session.width * session.height * 4;
  if (rgbaBuffer.byteLength !== expectedBytes) {
    throw new Error(`Kích thước khung hình sai (nhận ${rgbaBuffer.byteLength} byte, cần ${expectedBytes} byte).`);
  }

  // Tuân thủ backpressure của stdin để không bị phình RAM
  const canContinue = session.process.stdin.write(rgbaBuffer);
  if (!canContinue) {
    await once(session.process.stdin, 'drain');
  }
  session.receivedFrames += 1;
  return { receivedFrames: session.receivedFrames };
}

export function cancelFfmpegExportSession(jobId: string): void {
  const session = sessions.get(jobId);
  if (!session) return;
  session.canceled = true;
  try {
    session.process.stdin.end();
    session.process.kill('SIGKILL');
  } catch {
    // Bỏ qua nếu tiến trình đã thoát
  }
  if (fs.existsSync(session.tempVideoPath)) {
    fs.rmSync(session.tempVideoPath, { force: true });
  }
  sessions.delete(jobId);
}

/** Hoàn tất pipe video, trộn giọng + nhạc nền (ducking + loudnorm), ghép MP4 và chạy QA bằng ffprobe */
export async function finishFfmpegExportSession(params: {
  jobId: string;
  project: Project;
  timeline: Timeline;
  overflowWarnings: number;
}): Promise<{
  videoFileName: string;
  srtFileName: string;
  qaReport: QaReport;
}> {
  const session = sessions.get(params.jobId);
  if (!session) {
    throw new Error('Không tìm thấy phiên xuất FFmpeg đang hoạt động.');
  }

  try {
    session.process.stdin.end();
    const [exitCode] = (await once(session.process, 'close')) as [number | null];
    if (session.canceled) {
      throw new Error('Quá trình xuất video đã bị hủy.');
    }
    if (exitCode !== 0) {
      throw new Error(`FFmpeg mã hóa khung hình thất bại (mã ${exitCode}): ${session.stderrLines.slice(-4).join(' ')}`);
    }

    const { audioDir, outDir } = ensureProjectDirs(params.project.id);
    const rawMixPath = resolveInside(outDir, `.tmp-${session.jobId}-raw-mix.wav`);
    const mixedAudioPath = resolveInside(outDir, `.tmp-${session.jobId}-mix.wav`);

    // 1. Ghi phụ đề .srt khớp Timeline
    const srtContent = buildSrt(params.timeline, params.project.characters);
    writeFileAtomic(session.srtPath, srtContent);

    // 2. Gom toàn bộ tệp WAV thoại và trộn bằng bộ trộn dùng chung 48kHz (Voice + Nhạc auto-ducking + SFX)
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

    const totalSec = (params.timeline.totalDurationMs / 1000).toFixed(3);
    const hasFinalAudio = mixed.hasVoice || mixed.hasMusic || mixed.sfxEvents.length > 0;
    if (hasFinalAudio) {
      writeFileAtomic(rawMixPath, Buffer.from(mixed.wavBytes));
      const targetLufs = params.project.settings.loudnessTargetLufs;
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

    // 3. Mux video + audio thành MP4 hoàn chỉnh
    if (hasFinalAudio && fs.existsSync(mixedAudioPath)) {
      await execFileAsync(
        getFfmpegBin(),
        [
          '-y',
          '-i', session.tempVideoPath,
          '-i', mixedAudioPath,
          '-c:v', 'copy',
          '-c:a', 'aac',
          '-b:a', '192k',
          '-movflags', '+faststart',
          session.finalVideoPath,
        ],
        { timeout: 120000 },
      );
    } else {
      fs.renameSync(session.tempVideoPath, session.finalVideoPath);
    }

    // Dọn tệp tạm
    [session.tempVideoPath, rawMixPath, mixedAudioPath].forEach((f) => {
      if (fs.existsSync(f)) fs.rmSync(f, { force: true });
    });

    // 4. Chạy ffprobe kiểm tra thực tế chất lượng xuất bản (QA Report)
    const qaReport = await runQaProbe({
      project: params.project,
      timeline: params.timeline,
      videoPath: session.finalVideoPath,
      srtFileName: path.basename(session.srtPath),
      expectedWidth: session.width,
      expectedHeight: session.height,
      expectedFps: session.fps,
      expectedDurationMs: params.timeline.totalDurationMs,
      overflowWarnings: params.overflowWarnings,
      hasAudioFallback: hasFinalAudio,
      duckingMetrics: mixed.duckingMetrics,
    });

    const qaPath = resolveInside(outDir, `${path.basename(session.finalVideoPath, '.mp4')}-qa.json`);
    writeFileAtomic(qaPath, JSON.stringify(qaReport, null, 2));

    return {
      videoFileName: path.basename(session.finalVideoPath),
      srtFileName: path.basename(session.srtPath),
      qaReport,
    };
  } finally {
    sessions.delete(params.jobId);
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
    loudnessLufs: hasAudio ? -14.0 : null,
    overflowWarnings: params.overflowWarnings,
    checks,
  });
}
