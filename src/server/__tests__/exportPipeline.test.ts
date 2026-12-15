import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    spawn: (cmd: string, args: readonly string[] = [], opts?: Record<string, unknown>) => {
      if (process.platform === 'win32' && typeof cmd === 'string' && cmd.endsWith('.cjs')) {
        return actual.spawn(process.execPath, [cmd, ...args], opts as never);
      }
      return actual.spawn(cmd, [...args], opts as never);
    },
  };
});
import { createStarterProject } from '../../shared/assets';
import { CustomBackgroundSchema, CustomObjectSchema, ScriptSchema } from '../../shared/schemas';
import {
  buildVideoEncoderArgs,
  cancelFfmpegExportSession,
  getActiveFfmpegSessionCountForTests,
  initFfmpegExportSession,
  makeUniqueExportBaseName,
  normalizeVideoEncoder,
  parseLoudnormMeasuredI,
  resetEncoderCacheForTests,
  sweepStaleExportTempFiles,
  writeFramesBatchToExportSession,
  writeFrameToExportSession,
} from '../ffmpegService';
import { ensureProjectDirs, PROJECTS_ROOT, ProjectStore } from '../projectStore';
import { absolutizeExternalBgPaths } from '../remotionRenderService';
import {
  acquireExportSlot,
  ExportBusyError,
  getActiveExportJobs,
  releaseExportSlot,
  resetExportSlotsForTests,
} from '../renderJobManager';

function createExecutableScript(dir: string, name: string, jsBody: string): string {
  const scriptPath = path.join(dir, name);
  const content = `#!/usr/bin/env node\n${jsBody}\n`;
  fs.writeFileSync(scriptPath, content, { mode: 0o755 });
  return scriptPath;
}

describe('Export pipeline hardening & reliability', () => {
  const originalFfmpegPath = process.env.FFMPEG_PATH;
  const originalMaxConcurrent = process.env.MAX_CONCURRENT_EXPORTS;
  let tempDir: string;
  const createdProjectIds: string[] = [];

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cartoon-studio-export-test-'));
    resetExportSlotsForTests();
    resetEncoderCacheForTests();
    delete process.env.MAX_CONCURRENT_EXPORTS;
  });

  afterEach(() => {
    if (originalFfmpegPath === undefined) {
      delete process.env.FFMPEG_PATH;
    } else {
      process.env.FFMPEG_PATH = originalFfmpegPath;
    }
    if (originalMaxConcurrent === undefined) {
      delete process.env.MAX_CONCURRENT_EXPORTS;
    } else {
      process.env.MAX_CONCURRENT_EXPORTS = originalMaxConcurrent;
    }
    resetExportSlotsForTests();
    resetEncoderCacheForTests();
    for (const id of createdProjectIds.splice(0)) {
      const pDir = path.join(PROJECTS_ROOT, id);
      if (fs.existsSync(pDir)) {
        fs.rmSync(pDir, { recursive: true, force: true });
      }
    }
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('builds consistent encoder arguments with Rec.709 color tags for CPU and GPU codecs', () => {
    const x264 = buildVideoEncoderArgs('libx264', 18);
    expect(x264).toContain('-crf');
    expect(x264).toContain('18');
    expect(x264).toContain('-colorspace');
    expect(x264).toContain('bt709');
    expect(x264).toContain('-color_range');
    expect(x264).toContain('tv');

    const nvenc = buildVideoEncoderArgs('h264_nvenc', 18);
    expect(nvenc).toContain('h264_nvenc');
    expect(nvenc).toContain('-cq');
    expect(nvenc).toContain('20');
    expect(nvenc).toContain('-rc');
    expect(nvenc).toContain('vbr');

    const qsv = buildVideoEncoderArgs('h264_qsv', 20);
    expect(qsv).toContain('h264_qsv');
    expect(qsv).toContain('-global_quality');
    expect(qsv).toContain('22');

    const vt = buildVideoEncoderArgs('h264_videotoolbox', 18);
    expect(vt).toContain('h264_videotoolbox');
    expect(vt).toContain('-q:v');

    expect(normalizeVideoEncoder('unknown_codec')).toBe('libx264');
    expect(normalizeVideoEncoder('h264_nvenc')).toBe('h264_nvenc');
  });

  it('parses measured LUFS from FFmpeg loudnorm JSON output and never fabricates values', () => {
    const sampleStderr = `
[Parsed_loudnorm_0 @ 0x55a]
{
  "input_i" : "-14.23",
  "input_tp" : "-1.52",
  "input_lra" : "6.40",
  "input_thresh" : "-24.50",
  "target_offset" : "0.23"
}
`;
    expect(parseLoudnormMeasuredI(sampleStderr)).toBe(-14.2);

    const silentStderr = `{ "input_i" : "-inf", "input_tp" : "-inf" }`;
    expect(parseLoudnormMeasuredI(silentStderr)).toBeNull();
    expect(parseLoudnormMeasuredI('no json here')).toBeNull();
  });

  it('generates unique non-overwriting export filenames across repeated runs', () => {
    const now = new Date('2026-12-14T10:15:30Z');
    const a = makeUniqueExportBaseName('demo-proj', 1080, 1920, 30, { jobId: 'exp_aaa11', now });
    const b = makeUniqueExportBaseName('demo-proj', 1080, 1920, 30, { jobId: 'exp_bbb22', now });
    expect(a).not.toBe(b);
    expect(a).toMatch(/^demo-proj-1080x1920-30fps-\d{8}-\d{6}-aaa11$/);
    expect(b).toMatch(/^demo-proj-1080x1920-30fps-\d{8}-\d{6}-bbb22$/);
  });

  it('enforces single-slot export concurrency by default and frees slots on release', () => {
    acquireExportSlot({ jobId: 'job-1', projectId: 'proj-a', kind: 'ffmpeg' });
    expect(getActiveExportJobs()).toHaveLength(1);

    let thrown: unknown = null;
    try {
      acquireExportSlot({ jobId: 'job-2', projectId: 'proj-b', kind: 'remotion' });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(ExportBusyError);
    expect((thrown as ExportBusyError).statusCode).toBe(409);

    releaseExportSlot('job-1');
    expect(getActiveExportJobs()).toHaveLength(0);
    expect(() => acquireExportSlot({ jobId: 'job-2', projectId: 'proj-b', kind: 'remotion' })).not.toThrow();
  });

  it('allows .wav files inside project out/ for Remotion audio while rejecting traversal and unsafe types', () => {
    const store = new ProjectStore(tempDir);
    const project = store.createProject('kiem-thu-out-wav');
    const outDir = path.join(tempDir, project.id, 'out');
    const wavPath = path.join(outDir, 'tmp-rm_123-audio.wav');
    fs.writeFileSync(wavPath, Buffer.from('RIFF0000WAVE'));

    expect(store.resolveOutFile(project.id, 'tmp-rm_123-audio.wav')).toBe(wavPath);
    expect(() => store.resolveOutFile(project.id, '../project.json')).toThrow();
    expect(() => store.resolveOutFile(project.id, 'malware.exe')).toThrow();
    expect(() => store.resolveOutFile(project.id, 'missing.wav')).toThrow();
  });

  it('absolutizes all relative asset paths for Remotion headless rendering', () => {
    const starter = createStarterProject('test-remotion-urls', 'Test Remotion');
    const customBg = CustomBackgroundSchema.parse({
      label: 'Nền tùy biến',
      imagePath: '/api/library/assets/bg-1.png',
    });
    const shotCustomBg = CustomBackgroundSchema.parse({
      label: 'Cảnh 1',
      imagePath: '/api/library/assets/shot-bg.webp',
    });
    const customObj = CustomObjectSchema.parse({
      label: 'Vật thể tùy biến',
      imagePath: '/api/library/assets/obj-1.png',
    });
    const propCustomObj = CustomObjectSchema.parse({
      label: 'Cốc cà phê',
      imagePath: '/api/library/assets/cup.png',
    });

    const script = ScriptSchema.parse({
      ...starter.script,
      customBackgrounds: [{ ...customBg, id: 'bg-1' }],
      customObjects: [{ ...customObj, id: 'obj-1' }],
      shots: starter.script.shots.map((shot, idx) =>
        idx === 0
          ? {
              ...shot,
              externalBackground: {
                imagePath: '/api/projects/test/backgrounds/sky.png',
              },
              customBackground: shotCustomBg,
              props: [
                {
                  propId: 'cup-1',
                  x: 500,
                  y: 1200,
                  scale: 1,
                  customObject: propCustomObj,
                },
              ],
            }
          : shot,
      ),
    });

    const abs = absolutizeExternalBgPaths(script, 'http://127.0.0.1:3000/');
    expect(abs.customBackgrounds[0]?.imagePath).toBe('http://127.0.0.1:3000/api/library/assets/bg-1.png');
    expect(abs.customObjects[0]?.imagePath).toBe('http://127.0.0.1:3000/api/library/assets/obj-1.png');
    expect(abs.shots[0]?.externalBackground?.imagePath).toBe(
      'http://127.0.0.1:3000/api/projects/test/backgrounds/sky.png',
    );
    expect(abs.shots[0]?.customBackground?.imagePath).toBe(
      'http://127.0.0.1:3000/api/library/assets/shot-bg.webp',
    );
    expect(abs.shots[0]?.props[0]?.customObject?.imagePath).toBe(
      'http://127.0.0.1:3000/api/library/assets/cup.png',
    );
  });

  it('sweeps only stale temporary files and keeps fresh temps and final videos intact', () => {
    const projOut = path.join(tempDir, 'proj-sweep', 'out');
    fs.mkdirSync(projOut, { recursive: true });
    const oldTemp = path.join(projOut, '.tmp-old-silent.mp4');
    const freshTemp = path.join(projOut, '.tmp-fresh-silent.mp4');
    const finalVideo = path.join(projOut, 'proj-sweep-1080x1920-30fps.mp4');
    fs.writeFileSync(oldTemp, 'old');
    fs.writeFileSync(freshTemp, 'fresh');
    fs.writeFileSync(finalVideo, 'final');

    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
    fs.utimesSync(oldTemp, threeHoursAgo, threeHoursAgo);

    const removed = sweepStaleExportTempFiles(tempDir, 2 * 60 * 60 * 1000);
    expect(removed).toBe(1);
    expect(fs.existsSync(oldTemp)).toBe(false);
    expect(fs.existsSync(freshTemp)).toBe(true);
    expect(fs.existsSync(finalVideo)).toBe(true);
  });

  it('handles missing FFmpeg binary (ENOENT) gracefully without crashing Node and releases slot', async () => {
    const projectId = `test-enoent-${Date.now().toString(36)}`;
    createdProjectIds.push(projectId);
    process.env.FFMPEG_PATH = path.join(tempDir, 'nonexistent-ffmpeg-binary');

    await expect(
      initFfmpegExportSession({
        projectId,
        width: 360,
        height: 640,
        fps: 15,
        totalFrames: 4,
        crf: 20,
        encoder: 'libx264',
      }),
    ).rejects.toThrow(/Không tìm thấy (?:chương trình FFmpeg|bộ mã hóa MP4)|ENOENT/i);

    expect(getActiveFfmpegSessionCountForTests()).toBe(0);
    expect(getActiveExportJobs()).toHaveLength(0);
  });

  it('supports batched RGBA frame writes, project ownership enforcement, and idempotent cancel', async () => {
    const projectId = `test-batch-${Date.now().toString(36)}`;
    createdProjectIds.push(projectId);
    const fakeFfmpeg = createExecutableScript(
      tempDir,
      'fake-ffmpeg-ok.cjs',
      `
const fs = require('node:fs');
const outPath = process.argv[process.argv.length - 1];
process.stdin.on('data', () => {});
process.stdin.on('end', () => {
  fs.writeFileSync(outPath, 'fake-mp4');
  process.exit(0);
});
`,
    );
    process.env.FFMPEG_PATH = fakeFfmpeg;

    const width = 4;
    const height = 4;
    const frameBytes = width * height * 4;
    const init = await initFfmpegExportSession({
      projectId,
      width,
      height,
      fps: 15,
      totalFrames: 4,
      crf: 18,
      encoder: 'libx264',
    });

    // Chặn sai projectId
    await expect(
      writeFramesBatchToExportSession(init.jobId, 'wrong-project', Buffer.alloc(frameBytes)),
    ).rejects.toThrow(/không thuộc dự án/i);

    // Chặn kích thước gói không phải bội số của frameBytes
    await expect(
      writeFramesBatchToExportSession(init.jobId, projectId, Buffer.alloc(frameBytes + 3)),
    ).rejects.toThrow(/bội số/i);

    // Gửi 3 khung hình trong 1 batch + 1 khung hình lẻ
    const batchRes = await writeFramesBatchToExportSession(init.jobId, projectId, Buffer.alloc(frameBytes * 3));
    expect(batchRes).toEqual({ receivedFrames: 3, framesInBatch: 3 });

    const singleRes = await writeFrameToExportSession(init.jobId, Buffer.alloc(frameBytes), projectId);
    expect(singleRes).toEqual({ receivedFrames: 4 });

    // Vượt tổng khung hình khai báo -> bị từ chối
    await expect(
      writeFrameToExportSession(init.jobId, Buffer.alloc(frameBytes), projectId),
    ).rejects.toThrow(/vượt quá/i);

    // Hủy 2 lần liên tiếp phải an toàn (idempotent) và giải phóng slot
    cancelFfmpegExportSession(init.jobId, projectId);
    cancelFfmpegExportSession(init.jobId, projectId);
    expect(getActiveFfmpegSessionCountForTests()).toBe(0);
    expect(getActiveExportJobs()).toHaveLength(0);
  });

  it('recovers cleanly on early FFmpeg crash (non-zero exit / EPIPE) and cleans temp files', async () => {
    const projectId = `test-crash-${Date.now().toString(36)}`;
    createdProjectIds.push(projectId);
    const { outDir } = ensureProjectDirs(projectId);
    const crashFfmpeg = createExecutableScript(
      tempDir,
      'fake-ffmpeg-crash.cjs',
      `
const fs = require('node:fs');
const outPath = process.argv[process.argv.length - 1];
fs.writeFileSync(outPath, 'partial');
process.stdin.once('data', () => {
  process.stderr.write('Simulated encoder crash\\n');
  process.exit(1);
});
`,
    );
    process.env.FFMPEG_PATH = crashFfmpeg;

    const init = await initFfmpegExportSession({
      projectId,
      width: 4,
      height: 4,
      fps: 15,
      totalFrames: 10,
      crf: 18,
      encoder: 'libx264',
    });

    await writeFrameToExportSession(init.jobId, Buffer.alloc(64), projectId);

    // Đợi tối đa 1.5s cho tiến trình giả thoát và sự kiện close dọn sạch phiên
    const deadline = Date.now() + 1500;
    while (getActiveFfmpegSessionCountForTests() > 0 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }

    await expect(
      writeFrameToExportSession(init.jobId, Buffer.alloc(64), projectId),
    ).rejects.toThrow();

    expect(getActiveFfmpegSessionCountForTests()).toBe(0);
    expect(getActiveExportJobs()).toHaveLength(0);
    const leftovers = fs.readdirSync(outDir).filter((f) => f.includes(init.jobId));
    expect(leftovers).toHaveLength(0);
  });

  it('auto-cancels stalled FFmpeg sessions on idle timeout and frees export slot', async () => {
    const projectId = `test-idle-${Date.now().toString(36)}`;
    createdProjectIds.push(projectId);
    const stallFfmpeg = createExecutableScript(
      tempDir,
      'fake-ffmpeg-stall.cjs',
      `
process.stdin.resume();
setInterval(() => {}, 1000);
`,
    );
    process.env.FFMPEG_PATH = stallFfmpeg;

    const init = await initFfmpegExportSession({
      projectId,
      width: 4,
      height: 4,
      fps: 15,
      totalFrames: 10,
      crf: 18,
      encoder: 'libx264',
      idleTimeoutMs: 80,
    });

    expect(getActiveExportJobs()).toHaveLength(1);
    const deadline = Date.now() + 1500;
    while (getActiveFfmpegSessionCountForTests() > 0 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(getActiveFfmpegSessionCountForTests()).toBe(0);
    expect(getActiveExportJobs()).toHaveLength(0);

    await expect(
      writeFrameToExportSession(init.jobId, Buffer.alloc(64), projectId),
    ).rejects.toThrow();
  });
});
