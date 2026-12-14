import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  cancelFfmpegExportSession,
  detectCapabilities,
  finishFfmpegExportSession,
  initFfmpegExportSession,
  sweepStaleExportTempFiles,
  writeFramesBatchToExportSession,
  writeFrameToExportSession,
} from './src/server/ffmpegService';
import { ExportBusyError } from './src/server/renderJobManager';
import {
  cancelRemotionExportJob,
  getRemotionExportJobStatus,
  startRemotionExportJob,
} from './src/server/remotionRenderService';
import { synthesizeWithGeminiTts } from './src/server/geminiService';
import { computeContentHash, ProjectStore } from './src/server/projectStore';
import { StudioLibraryStore } from './src/server/libraryStore';
import { ensureLocalTtsStarted } from './src/server/localTtsService';
import { ProjectSchema, StudioLibrarySchema, TimelineSchema } from './src/shared/schemas';
import { normalizeVietnameseForTts } from './src/shared/viNormalizer';

const PORT = Number(process.env.PORT ?? 3000);
// Mặc định chỉ lắng nghe localhost trên máy cá nhân; môi trường container (Cloud Run) dùng 0.0.0.0
const HOST =
  process.env.HOST?.trim() ||
  (process.env.K_SERVICE || process.env.CLOUD_RUN_JOB ? '0.0.0.0' : '127.0.0.1');
const MAX_EXPORT_FRAMES = 54000; // Tối đa 30 phút @ 30fps

const store = new ProjectStore();
const libraryStore = new StudioLibraryStore();

function formatError(err: unknown): { message: string; detail?: string } {
  const isProd = process.env.NODE_ENV === 'production';
  if (err instanceof z.ZodError) {
    const first = err.issues[0];
    return {
      message: `Dữ liệu đầu vào không hợp lệ (${first?.path.join('.') || 'body'}): ${first?.message}`,
      ...(isProd ? {} : { detail: JSON.stringify(err.issues) }),
    };
  }
  if (err instanceof Error) {
    return {
      message: err.message,
      ...(isProd ? {} : { detail: err.stack ?? err.message }),
    };
  }
  return {
    message: 'Lỗi không xác định trên máy chủ.',
    ...(isProd ? {} : { detail: String(err) }),
  };
}

const LARGE_JSON_UPLOAD_ROUTES = [
  /^\/api\/projects\/[^/]+\/tts\/save-local$/,
  /^\/api\/projects\/[^/]+\/backgrounds\/upload$/,
  /^\/api\/library\/upload-asset$/,
];

async function createApp() {
  const app = express();
  const defaultJsonParser = express.json({ limit: '4mb' });
  const largeJsonParser = express.json({ limit: '18mb' });

  app.use((req, res, next) => {
    if (LARGE_JSON_UPLOAD_ROUTES.some((rx) => rx.test(req.path))) {
      largeJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });

  // Khởi tạo sẵn dự án mẫu nếu thư mục projects/ còn trống và dọn tệp tạm cũ quá 2 giờ
  store.ensureStarterProject();
  const sweptTempCount = sweepStaleExportTempFiles();
  if (sweptTempCount > 0) {
    console.log(`Đã dọn ${sweptTempCount} tệp tạm xuất video bị bỏ rơi.`);
  }

  // 1. Kiểm tra năng lực hệ thống (FFmpeg, FFprobe, Gemini, TTS env)
  app.get('/api/system/capabilities', async (_req, res) => {
    try {
      const caps = await detectCapabilities();
      res.json(caps);
    } catch (err) {
      const e = formatError(err);
      res.status(500).json(e);
    }
  });

  // 2. Quản lý dự án (CRUD + ghi nguyên tử + kiểm chứng Zod)
  app.get('/api/projects', (_req, res) => {
    try {
      res.json({ projects: store.listProjects() });
    } catch (err) {
      res.status(500).json(formatError(err));
    }
  });

  app.post('/api/projects', (req, res) => {
    try {
      const body = z
        .object({
          name: z.string().min(1, 'Tên dự án không được để trống').max(80),
          topic: z.string().max(240).optional(),
        })
        .parse(req.body);
      const project = store.createProject(body.name, body.topic);
      res.status(201).json({ project });
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.get('/api/projects/:id', (req, res) => {
    try {
      const project = store.openProject(req.params.id);
      res.json({ project });
    } catch (err) {
      res.status(404).json(formatError(err));
    }
  });

  app.put('/api/projects/:id', (req, res) => {
    try {
      const incoming = ProjectSchema.parse({ ...req.body, id: req.params.id });
      const saved = store.saveProject(incoming);
      res.json({ project: saved });
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.post('/api/projects/:id/duplicate', (req, res) => {
    try {
      const body = z.object({ name: z.string().min(1).max(80) }).parse(req.body);
      const copy = store.duplicateProject(req.params.id, body.name);
      res.status(201).json({ project: copy });
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.delete('/api/projects/:id', (req, res) => {
    try {
      store.deleteProject(req.params.id);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  // 3. Lưu WAV từ VieNeu-TTS local (trình duyệt gửi lên sau khi gọi 127.0.0.1) hoặc kiểm tra cache
  app.post('/api/projects/:id/tts/check-cache', (req, res) => {
    try {
      const body = z
        .object({
          text: z.string().min(1),
          voice: z.string().min(1),
          speed: z.number().min(0.5).max(2),
          provider: z.enum(['vieneu-local', 'gemini-tts']),
          pronunciationMap: z.record(z.string(), z.string()).optional(),
        })
        .parse(req.body);

      const normalizedText = normalizeVietnameseForTts(body.text, body.pronunciationMap);
      const cacheHash = computeContentHash({
        v: 'tts-v2',
        provider: body.provider,
        normalizedText,
        voice: body.voice,
        speed: Number(body.speed.toFixed(2)),
      });
      const cached = store.getCachedAudio(req.params.id, cacheHash);
      res.json({
        hit: Boolean(cached),
        cacheHash,
        normalizedText,
        meta: cached?.meta ?? null,
      });
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.post('/api/projects/:id/tts/save-local', (req, res) => {
    try {
      const body = z
        .object({
          shotId: z.string().regex(/^SH\d{3}$/),
          lineIndex: z.number().int().min(0),
          text: z.string().min(1),
          voice: z.string().min(1),
          speed: z.number().min(0.5).max(2),
          wavBase64: z.string().min(44),
          pronunciationMap: z.record(z.string(), z.string()).optional(),
        })
        .parse(req.body);

      const normalizedText = normalizeVietnameseForTts(body.text, body.pronunciationMap);
      const cacheHash = computeContentHash({
        v: 'tts-v2',
        provider: 'vieneu-local',
        normalizedText,
        voice: body.voice,
        speed: Number(body.speed.toFixed(2)),
      });

      const wavBuffer = Buffer.from(body.wavBase64, 'base64');
      const meta = store.saveLineAudio(req.params.id, {
        shotId: body.shotId,
        lineIndex: body.lineIndex,
        normalizedText,
        voice: body.voice,
        speed: body.speed,
        provider: 'vieneu-local',
        cacheHash,
        wavBuffer,
      });
      res.json({ meta, cacheHit: false });
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  // 5. Gemini TTS dự phòng (server-side) có cache theo SHA-256
  app.post('/api/projects/:id/tts/gemini', async (req, res) => {
    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const body = z
        .object({
          shotId: z.string().regex(/^SH\d{3}$/),
          lineIndex: z.number().int().min(0),
          text: z.string().min(1),
          voice: z.string().default('Kore'),
          speed: z.number().min(0.5).max(2).default(1.0),
          emotion: z.string().optional(),
          pronunciationMap: z.record(z.string(), z.string()).optional(),
        })
        .parse(req.body);

      const normalizedText = normalizeVietnameseForTts(body.text, body.pronunciationMap);
      const cacheHash = computeContentHash({
        v: 'tts-v2',
        provider: 'gemini-tts',
        normalizedText,
        voice: body.voice,
        speed: Number(body.speed.toFixed(2)),
      });

      const cached = store.getCachedAudio(req.params.id, cacheHash);
      if (cached) {
        const meta = store.saveLineAudio(req.params.id, {
          shotId: body.shotId,
          lineIndex: body.lineIndex,
          normalizedText,
          voice: body.voice,
          speed: body.speed,
          provider: 'gemini-tts',
          cacheHash,
          wavBuffer: cached.wavBuffer,
        });
        res.json({ meta, cacheHit: true });
        return;
      }

      const wavBuffer = await synthesizeWithGeminiTts({
        text: normalizedText,
        voiceName: body.voice,
        emotion: body.emotion,
        signal: controller.signal,
      });

      const meta = store.saveLineAudio(req.params.id, {
        shotId: body.shotId,
        lineIndex: body.lineIndex,
        normalizedText,
        voice: body.voice,
        speed: body.speed,
        provider: 'gemini-tts',
        cacheHash,
        wavBuffer,
      });
      res.json({ meta, cacheHit: false });
    } catch (err) {
      res.status(502).json(formatError(err));
    }
  });

  // Phục vụ tệp WAV đã tổng hợp an toàn (path-confined)
  app.get('/api/projects/:id/audio/:file', (req, res) => {
    try {
      const filePath = store.resolveAudioFile(req.params.id, req.params.file);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-cache');
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.status(404).json(formatError(err));
    }
  });

  // 5.5. Tải lên & phục vụ ảnh nền ngoài an toàn (PNG/JPG/WEBP, lưu cục bộ trong thư mục dự án)
  app.post('/api/projects/:id/backgrounds/upload', (req, res) => {
    try {
      const body = z
        .object({
          fileName: z.string().min(1).max(160),
          mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
          dataBase64: z.string().min(32),
        })
        .parse(req.body);
      const saved = store.saveExternalBackground(req.params.id, body);
      res.status(201).json(saved);
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.get('/api/projects/:id/backgrounds/:file', (req, res) => {
    try {
      const { filePath, contentType } = store.resolveBackgroundFile(req.params.id, req.params.file);
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.status(404).json(formatError(err));
    }
  });

  // 5.6. Kho tài nguyên dùng chung (Nhân vật, Bối cảnh, Vật thể tái sử dụng giữa các dự án)
  app.get('/api/library', (_req, res) => {
    try {
      const library = libraryStore.loadLibrary();
      res.json({ library });
    } catch (err) {
      res.status(500).json(formatError(err));
    }
  });

  app.put('/api/library', (req, res) => {
    try {
      const incoming = StudioLibrarySchema.parse(req.body);
      const library = libraryStore.saveLibrary(incoming);
      res.json({ library });
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.post('/api/library/upload-asset', (req, res) => {
    try {
      const body = z
        .object({
          kind: z.enum(['background', 'prop']),
          fileName: z.string().min(1).max(160),
          mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
          dataBase64: z.string().min(32),
        })
        .parse(req.body);
      const saved = libraryStore.saveLibraryAssetImage(body);
      res.status(201).json(saved);
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.get('/api/library/assets/:file', (req, res) => {
    try {
      const { filePath, contentType } = libraryStore.resolveLibraryAssetFile(req.params.file);
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.status(404).json(formatError(err));
    }
  });

  // 6. Xuất video qua FFmpeg Raw-RGBA pipe (dùng khi môi trường có FFmpeg)
  app.post('/api/projects/:id/export/init', async (req, res) => {
    try {
      const body = z
        .object({
          width: z.number().int().min(360).max(2160),
          height: z.number().int().min(640).max(3840),
          fps: z.number().int().min(12).max(60),
          totalFrames: z.number().int().min(1).max(MAX_EXPORT_FRAMES),
          crf: z.number().int().min(14).max(32).default(18),
          encoder: z.string().default('libx264'),
        })
        .parse(req.body);

      const session = await initFfmpegExportSession({
        projectId: req.params.id,
        ...body,
      });
      res.json(session);
    } catch (err) {
      if (err instanceof ExportBusyError) {
        res.status(409).json(formatError(err));
        return;
      }
      res.status(400).json(formatError(err));
    }
  });

  app.post(
    '/api/projects/:id/export/:jobId/frame',
    express.raw({ type: 'application/octet-stream', limit: '20mb' }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body)) {
          res.status(400).json({ message: 'Khung hình phải gửi ở dạng nhị phân raw RGBA.' });
          return;
        }
        const status = await writeFrameToExportSession(req.params.jobId, req.body, req.params.id);
        res.json(status);
      } catch (err) {
        res.status(400).json(formatError(err));
      }
    },
  );

  // Gửi gộp nhiều khung hình RGBA trong 1 request để giảm mạnh chi phí HTTP khi xuất 1080p
  app.post(
    '/api/projects/:id/export/:jobId/frames',
    express.raw({ type: 'application/octet-stream', limit: '36mb' }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body)) {
          res.status(400).json({ message: 'Gói khung hình phải gửi ở dạng nhị phân raw RGBA.' });
          return;
        }
        const status = await writeFramesBatchToExportSession(req.params.jobId, req.params.id, req.body);
        res.json(status);
      } catch (err) {
        res.status(400).json(formatError(err));
      }
    },
  );

  app.post('/api/projects/:id/export/:jobId/finish', async (req, res) => {
    try {
      const body = z
        .object({
          timeline: TimelineSchema,
          overflowWarnings: z.number().int().min(0).default(0),
        })
        .parse(req.body);
      const project = store.openProject(req.params.id);
      const result = await finishFfmpegExportSession({
        jobId: req.params.jobId,
        project,
        timeline: body.timeline,
        overflowWarnings: body.overflowWarnings,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json(formatError(err));
    }
  });

  app.post('/api/projects/:id/export/:jobId/cancel', (req, res) => {
    try {
      cancelFfmpegExportSession(req.params.jobId, req.params.id);
      res.json({ ok: true });
    } catch (err) {
      res.status(403).json(formatError(err));
    }
  });

  // 6.5. Xuất video bằng Remotion Renderer (@remotion/bundler + @remotion/renderer, React/SVG + PixiJS + 3D)
  app.post('/api/projects/:id/export/remotion/start', (req, res) => {
    try {
      const body = z
        .object({
          timeline: TimelineSchema,
          width: z.number().int().min(360).max(2160),
          height: z.number().int().min(640).max(3840),
          fps: z.number().int().min(12).max(60),
          crf: z.number().int().min(14).max(32).default(18),
        })
        .parse(req.body);
      if (body.timeline.totalFrames > MAX_EXPORT_FRAMES) {
        res.status(400).json({
          message: `Tổng số khung hình (${body.timeline.totalFrames}) vượt quá giới hạn tối đa ${MAX_EXPORT_FRAMES}.`,
        });
        return;
      }
      const project = store.openProject(req.params.id);
      const started = startRemotionExportJob({
        project,
        timeline: body.timeline,
        width: body.width,
        height: body.height,
        fps: body.fps,
        crf: body.crf,
        serverBaseUrl: `http://127.0.0.1:${PORT}`,
      });
      res.status(202).json(started);
    } catch (err) {
      if (err instanceof ExportBusyError) {
        res.status(409).json(formatError(err));
        return;
      }
      res.status(400).json(formatError(err));
    }
  });

  app.get('/api/projects/:id/export/remotion/:jobId/status', (req, res) => {
    const status = getRemotionExportJobStatus(req.params.jobId);
    if (!status || status.projectId !== req.params.id) {
      res.status(404).json({ message: 'Không tìm thấy tác vụ xuất Remotion đang chạy.' });
      return;
    }
    res.json(status);
  });

  app.post('/api/projects/:id/export/remotion/:jobId/cancel', (req, res) => {
    cancelRemotionExportJob(req.params.jobId, req.params.id);
    res.json({ ok: true });
  });

  app.get('/api/projects/:id/out/:file', (req, res) => {
    try {
      const filePath = store.resolveOutFile(req.params.id, req.params.file);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (filePath.toLowerCase().endsWith('.wav')) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'no-store');
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      res.download(filePath);
    } catch (err) {
      res.status(404).json(formatError(err));
    }
  });

  // Mount Vite middleware ở chế độ dev, hoặc tệp tĩnh dist/ ở production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Cartoon Studio server đang chạy tại http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    void ensureLocalTtsStarted();
  });
}

createApp().catch((err) => {
  console.error('Không thể khởi động máy chủ Cartoon Studio:', err);
  process.exit(1);
});
