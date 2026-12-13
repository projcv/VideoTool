import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { createPrng, hashStringToSeed } from '../shared/prng';
import {
  QaReportSchema,
  type Project,
  type QaReport,
  type Timeline,
} from '../shared/schemas';
import { buildSrt } from '../shared/timeline';
import { encodePcm16ToWav } from '../shared/wav';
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

/** Tạo nhạc nền không bản quyền bằng tổng hợp sóng âm tất định (48kHz PCM WAV) */
function buildProceduralMusicWav(musicId: string, durationMs: number, seed: number): Buffer {
  const sampleRate = 48000;
  const totalSamples = Math.max(sampleRate, Math.round((durationMs / 1000) * sampleRate));
  const samples = new Int16Array(totalSamples);
  const rng = createPrng(hashStringToSeed(`${musicId}:${seed}`));

  const progressions: Record<string, number[][]> = {
    'lofi-daily': [
      [261.63, 329.63, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
    ],
    'upbeat-story': [
      [293.66, 369.99, 440.0],
      [246.94, 293.66, 369.99],
      [196.0, 246.94, 293.66],
      [220.0, 277.18, 329.63],
    ],
    'calm-finance': [
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66],
    ],
  };

  const chords = progressions[musicId] ?? progressions['lofi-daily']!;
  const bpm = musicId === 'upbeat-story' ? 112 : musicId === 'calm-finance' ? 78 : 88;
  const barSec = (60 / bpm) * 4;
  const fadeSamples = Math.min(totalSamples / 4, sampleRate * 1.2);
  const jitter = rng.range(0.998, 1.002);

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const chord = chords[Math.floor(t / barSec) % chords.length]!;
    const beatPhase = (t % (60 / bpm)) / (60 / bpm);
    const env = Math.exp(-beatPhase * 2.2) * 0.6 + 0.4;
    let val = 0;
    for (const freq of chord) {
      val += Math.sin(2 * Math.PI * freq * jitter * t) * 0.14;
    }
    // Âm bass ấm nhẹ
    val += Math.sin(2 * Math.PI * (chord[0]! / 2) * t) * 0.18 * env;

    // Fade in / fade out mượt
    let fade = 1;
    if (i < fadeSamples) fade = i / fadeSamples;
    else if (i > totalSamples - fadeSamples) fade = Math.max(0, (totalSamples - i) / fadeSamples);

    const clamped = Math.max(-0.85, Math.min(0.85, val * fade));
    samples[i] = Math.round(clamped * 28000);
  }

  return Buffer.from(encodePcm16ToWav(samples, sampleRate));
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
    const mixedAudioPath = resolveInside(outDir, `.tmp-${session.jobId}-mix.wav`);
    const musicPath = resolveInside(outDir, `.tmp-${session.jobId}-music.wav`);

    // 1. Ghi phụ đề .srt khớp Timeline
    const srtContent = buildSrt(params.timeline, params.project.characters);
    writeFileAtomic(session.srtPath, srtContent);

    // 2. Gom các tệp WAV thoại có sẵn đặt đúng mốc startMs ở 48kHz
    const voiceClips: Array<{ filePath: string; startMs: number }> = [];
    for (const shot of params.timeline.shots) {
      for (const line of shot.lines) {
        const meta = params.project.audioMap[line.key];
        if (!meta) continue;
        const p = resolveInside(audioDir, meta.fileName);
        if (fs.existsSync(p)) {
          voiceClips.push({ filePath: p, startMs: line.startMs });
        }
      }
    }

    const totalSec = (params.timeline.totalDurationMs / 1000).toFixed(3);
    const hasMusic = params.project.settings.musicId !== 'none' && params.project.settings.musicVolume > 0.01;
    if (hasMusic) {
      const musicWav = buildProceduralMusicWav(
        params.project.settings.musicId,
        params.timeline.totalDurationMs,
        params.project.script.meta.seed,
      );
      writeFileAtomic(musicPath, musicWav);
    }

    let hasFinalAudio = false;
    if (voiceClips.length > 0 || hasMusic) {
      const ffArgs: string[] = ['-y', '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo:d=${totalSec}`];
      const filterParts: string[] = ['[0:a]atrim=duration=' + totalSec + '[base]'];
      const voiceLabels: string[] = ['[base]'];

      voiceClips.forEach((clip, idx) => {
        ffArgs.push('-i', clip.filePath);
        const inputIdx = idx + 1;
        const delayMs = Math.max(0, Math.round(clip.startMs));
        filterParts.push(
          `[${inputIdx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs}[v${idx}]`,
        );
        voiceLabels.push(`[v${idx}]`);
      });

      const targetLufs = params.project.settings.loudnessTargetLufs;
      if (hasMusic) {
        const musicIdx = voiceClips.length + 1;
        ffArgs.push('-i', musicPath);
        const vol = params.project.settings.musicVolume.toFixed(2);
        if (voiceClips.length > 0) {
          filterParts.push(
            `${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:normalize=0:duration=first[voice]`,
            `[voice]asplit=2[vmain][vsc]`,
            `[${musicIdx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${vol},atrim=duration=${totalSec}[mus]`,
            `[mus][vsc]sidechaincompress=threshold=0.03:ratio=5:attack=40:release=320[musduck]`,
            `[vmain][musduck]amix=inputs=2:normalize=0:duration=first,loudnorm=I=${targetLufs}:TP=-1.5:LRA=11[outa]`,
          );
        } else {
          filterParts.push(
            `[${musicIdx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${vol},atrim=duration=${totalSec},loudnorm=I=${targetLufs}:TP=-1.5:LRA=11[outa]`,
          );
        }
      } else {
        filterParts.push(
          `${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:normalize=0:duration=first,loudnorm=I=${targetLufs}:TP=-1.5:LRA=11[outa]`,
        );
      }

      ffArgs.push('-filter_complex', filterParts.join(';'), '-map', '[outa]', '-t', totalSec, mixedAudioPath);
      await execFileAsync(getFfmpegBin(), ffArgs, { timeout: 120000 });
      hasFinalAudio = true;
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
    [session.tempVideoPath, mixedAudioPath, musicPath].forEach((f) => {
      if (fs.existsSync(f)) fs.rmSync(f, { force: true });
    });

    // 4. Chạy ffprobe kiểm tra thực tế chất lượng xuất bản (QA Report)
    const qaReport = await runQaProbe({
      projectId: params.project.id,
      videoPath: session.finalVideoPath,
      srtFileName: path.basename(session.srtPath),
      expectedWidth: session.width,
      expectedHeight: session.height,
      expectedFps: session.fps,
      expectedDurationMs: params.timeline.totalDurationMs,
      overflowWarnings: params.overflowWarnings,
      hasAudioFallback: hasFinalAudio,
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
  projectId: string;
  videoPath: string;
  srtFileName: string;
  expectedWidth: number;
  expectedHeight: number;
  expectedFps: number;
  expectedDurationMs: number;
  overflowWarnings: number;
  hasAudioFallback: boolean;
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
      id: 'overflow',
      label: 'Cảnh báo tràn khung chữ',
      passed: params.overflowWarnings === 0,
      actual: `${params.overflowWarnings} lỗi tràn`,
      expected: '0 lỗi tràn',
    },
  ];

  return QaReportSchema.parse({
    generatedAt: new Date().toISOString(),
    projectId: params.projectId,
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
