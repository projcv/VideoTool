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
  writeFrameToExportSession,
} from './src/server/ffmpegService';
import {
  extendScriptWithGemini,
  generateScriptWithGemini,
  synthesizeWithGeminiTts,
} from './src/server/geminiService';
import { computeContentHash, ProjectStore } from './src/server/projectStore';
import { ensureLocalTtsStarted } from './src/server/localTtsService';
import { CharacterSchema, ProjectSchema, ScriptSchema, TimelineSchema } from './src/shared/schemas';
import { normalizeVietnameseForTts } from './src/shared/viNormalizer';

const PORT = Number(process.env.PORT ?? 3000);
const store = new ProjectStore();

function formatError(err: unknown): { message: string; detail: string } {
  if (err instanceof z.ZodError) {
    const first = err.issues[0];
    return {
      message: `Dữ liệu đầu vào không hợp lệ (${first?.path.join('.') || 'body'}): ${first?.message}`,
      detail: JSON.stringify(err.issues),
    };
  }
  if (err instanceof Error) {
    return { message: err.message, detail: err.stack ?? err.message };
  }
  return { message: 'Lỗi không xác định trên máy chủ.', detail: String(err) };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Khởi tạo sẵn dự án mẫu nếu thư mục projects/ còn trống
  store.ensureStarterProject();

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

  // 3. Sinh kịch bản & mở rộng kịch bản qua Gemini API (server-side only)
  app.post('/api/gemini/script', async (req, res) => {
    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const body = z
        .object({
          topic: z.string().min(3, 'Vui lòng nhập chủ đề ít nhất 3 ký tự').max(240),
          shotCount: z.number().int().min(3).max(30),
          characters: z.array(CharacterSchema).min(1),
          targetSeconds: z.number().int().min(30).max(300).default(62),
          model: z.string().optional(),
        })
        .parse(req.body);

      const result = await generateScriptWithGemini({
        topic: body.topic,
        shotCount: body.shotCount,
        characters: body.characters,
        targetSeconds: body.targetSeconds,
        model: body.model,
        signal: controller.signal,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json(formatError(err));
    }
  });

  app.post('/api/gemini/extend', async (req, res) => {
    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const body = z
        .object({
          script: ScriptSchema,
          characters: z.array(CharacterSchema).min(1),
          deficitSeconds: z.number().min(3).max(120),
          model: z.string().optional(),
        })
        .parse(req.body);

      const script = await extendScriptWithGemini({
        script: body.script,
        characters: body.characters,
        deficitSeconds: body.deficitSeconds,
        model: body.model,
        signal: controller.signal,
      });
      res.json({ script });
    } catch (err) {
      res.status(502).json(formatError(err));
    }
  });

  // 4. Lưu WAV từ VieNeu-TTS local (trình duyệt gửi lên sau khi gọi 127.0.0.1) hoặc kiểm tra cache
  app.post('/api/projects/:id/tts/check-cache', (req, res) => {
    try {
      const body = z
        .object({
          text: z.string().min(1),
          voice: z.string().min(1),
          speed: z.number().min(0.5).max(2),
          provider: z.enum(['vieneu-local', 'gemini-tts']),
        })
        .parse(req.body);

      const normalizedText = normalizeVietnameseForTts(body.text);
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
        })
        .parse(req.body);

      const normalizedText = normalizeVietnameseForTts(body.text);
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
        })
        .parse(req.body);

      const normalizedText = normalizeVietnameseForTts(body.text);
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
      res.setHeader('Cache-Control', 'no-cache');
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.status(404).json(formatError(err));
    }
  });

  // 6. Xuất video qua FFmpeg Raw-RGBA pipe (dùng khi môi trường có FFmpeg)
  app.post('/api/projects/:id/export/init', (req, res) => {
    try {
      const body = z
        .object({
          width: z.number().int().min(360).max(2160),
          height: z.number().int().min(640).max(3840),
          fps: z.number().int().min(12).max(60),
          totalFrames: z.number().int().min(1),
          crf: z.number().int().min(14).max(32).default(18),
          encoder: z.string().default('libx264'),
        })
        .parse(req.body);

      const session = initFfmpegExportSession({
        projectId: req.params.id,
        ...body,
      });
      res.json(session);
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.post(
    '/api/projects/:id/export/:jobId/frame',
    express.raw({ type: 'application/octet-stream', limit: '25mb' }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body)) {
          res.status(400).json({ message: 'Khung hình phải gửi ở dạng nhị phân raw RGBA.' });
          return;
        }
        const status = await writeFrameToExportSession(req.params.jobId, req.body);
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
    cancelFfmpegExportSession(req.params.jobId);
    res.json({ ok: true });
  });

  app.get('/api/projects/:id/out/:file', (req, res) => {
    try {
      const filePath = store.resolveOutFile(req.params.id, req.params.file);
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cartoon Studio server đang chạy tại http://localhost:${PORT}`);
    void ensureLocalTtsStarted();
  });
}

createApp().catch((err) => {
  console.error('Không thể khởi động máy chủ Cartoon Studio:', err);
  process.exit(1);
});
