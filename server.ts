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
import { seedBoongAssetsIntoLibrary } from './src/server/boongSeeder';
import {
  deleteLocalCharacter,
  loadLocalCharacters,
  saveLocalCharacter,
} from './src/server/localCharactersService';
import {
  decodeLocalMusicToWav48k,
  listLocalMusicTracks,
  resolveLocalMusicDir,
  saveUploadedLocalMusic,
} from './src/server/localMusicService';
import { getPublishCapabilities, publishExportedVideo } from './src/server/publishService';
import {
  ensureLocalTtsStarted,
  getLocalTtsAuthHeaders,
  getLocalTtsTarget,
} from './src/server/localTtsService';
import { licenseManager } from './src/server/license/licenseManager';
import {
  createLocalApiGuard,
  SERVER_SESSION_TOKEN,
} from './src/server/security/localApiGuard';
import { createRequireLicenseMiddleware } from './src/server/security/requireLicense';
import { CharacterSchema, ProjectSchema, StudioLibrarySchema, TimelineSchema } from './src/shared/schemas';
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
  /^\/api\/local-music\/upload$/,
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
  seedBoongAssetsIntoLibrary(libraryStore);
  const sweptTempCount = sweepStaleExportTempFiles();
  if (sweptTempCount > 0) {
    console.log(`Đã dọn ${sweptTempCount} tệp tạm xuất video bị bỏ rơi.`);
  }

  // Bảo vệ toàn bộ /api bằng khóa phiên cục bộ + cổng bản quyền deny-by-default (mount một lần ở gốc)
  app.use('/api', createLocalApiGuard(), createRequireLicenseMiddleware(licenseManager));

  // 0. Kiểm tra sức khỏe dịch vụ (thuộc danh sách công khai)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'cartoon-studio',
      enforcement: licenseManager.getEnforcementMode(),
    });
  });

  // 0.5. Quản lý bản quyền phía máy chủ (chỉ backend xác minh JWS, renderer chỉ hiển thị)
  app.get('/api/license/status', async (_req, res) => {
    try {
      const snapshot = await licenseManager.getStatusSnapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json(formatError(err));
    }
  });

  app.post('/api/license/activate', async (req, res) => {
    try {
      const body = z
        .object({
          licenseKey: z.string().min(6, 'Vui lòng nhập mã bản quyền hợp lệ.').max(120),
        })
        .parse(req.body);
      const snapshot = await licenseManager.activate(body.licenseKey);
      res.json(snapshot);
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.post('/api/license/validate', async (_req, res) => {
    try {
      const snapshot = await licenseManager.validate('validate');
      res.json(snapshot);
    } catch (err) {
      res.status(403).json(formatError(err));
    }
  });

  app.post('/api/license/heartbeat', async (_req, res) => {
    try {
      const snapshot = await licenseManager.validate('heartbeat');
      res.json(snapshot);
    } catch (err) {
      res.status(403).json(formatError(err));
    }
  });

  app.post('/api/license/deactivate', async (_req, res) => {
    try {
      const snapshot = await licenseManager.deactivate();
      res.json(snapshot);
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  // 0.8. Proxy xác thực tới dịch vụ VieNeu-TTS cục bộ (giữ bí mật VIENEU_API_TOKEN ở phía server)
  app.get('/api/local-tts/health', async (_req, res) => {
    const { baseUrl } = getLocalTtsTarget();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const upstream = await fetch(`${baseUrl}/health`, {
        headers: getLocalTtsAuthHeaders(),
        signal: controller.signal,
      });
      const data = await upstream.json().catch(() => ({}));
      res.status(upstream.status).json(data);
    } catch (err) {
      res.status(503).json({
        status: 'unreachable',
        message: err instanceof Error ? err.message : 'Không kết nối được tới dịch vụ giọng đọc cục bộ.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/local-tts/voices', async (_req, res) => {
    const { baseUrl } = getLocalTtsTarget();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const upstream = await fetch(`${baseUrl}/voices`, {
        headers: getLocalTtsAuthHeaders(),
        signal: controller.signal,
      });
      const data = await upstream.json().catch(() => ({ voices: [] }));
      res.status(upstream.status).json(data);
    } catch (err) {
      res.status(503).json({
        voices: [],
        message: err instanceof Error ? err.message : 'Không tải được danh sách giọng đọc cục bộ.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/local-tts/synthesize', async (req, res) => {
    const { baseUrl } = getLocalTtsTarget();
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const body = z
        .object({
          text: z.string().min(1).max(4000),
          voice: z.string().min(1).max(160).default('default'),
          speed: z.number().min(0.5).max(2).default(1.0),
        })
        .parse(req.body);
      const upstream = await fetch(`${baseUrl}/synthesize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getLocalTtsAuthHeaders(),
        },
        body: JSON.stringify({
          text: body.text,
          voice: body.voice,
          speed: body.speed,
          return_format: 'json',
        }),
        signal: controller.signal,
      });
      const data = await upstream.json().catch(() => ({}));
      res.status(upstream.status).json(data);
    } catch (err) {
      res.status(502).json(formatError(err));
    }
  });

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
    res.on('close', () => {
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

      let wavBuffer: Buffer;
      if (licenseManager.isAiProxyEnabled()) {
        const proxied = await licenseManager.callAiProxy<{ audioBase64: string }>(
          '/api/ai/tts',
          {
            text: normalizedText,
            voiceName: body.voice,
            emotion: body.emotion,
          },
          controller.signal,
        );
        if (!proxied.audioBase64) {
          throw new Error('Máy chủ AI Proxy không trả về dữ liệu âm thanh hợp lệ.');
        }
        wavBuffer = Buffer.from(proxied.audioBase64, 'base64');
      } else {
        wavBuffer = await synthesizeWithGeminiTts({
          text: normalizedText,
          voiceName: body.voice,
          emotion: body.emotion,
          signal: controller.signal,
        });
      }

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
  app.get('/api/local-characters', (_req, res) => {
    try {
      res.json(loadLocalCharacters());
    } catch (err) {
      res.status(500).json(formatError(err));
    }
  });

  app.post('/api/local-characters', (req, res) => {
    try {
      const parsed = CharacterSchema.parse(req.body);
      res.status(201).json(saveLocalCharacter(parsed));
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.delete('/api/local-characters/:id', (req, res) => {
    try {
      res.json(deleteLocalCharacter(req.params.id));
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  app.get('/api/local-music', (_req, res) => {
    try {
      res.json({ ...listLocalMusicTracks(), musicDir: resolveLocalMusicDir() });
    } catch (err) {
      res.status(500).json(formatError(err));
    }
  });

  app.get('/api/local-music/:file/wav48k', async (req, res) => {
    try {
      const wav = await decodeLocalMusicToWav48k(req.params.file);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(Buffer.from(wav));
    } catch (err) {
      res.status(404).json(formatError(err));
    }
  });

  app.post('/api/local-music/upload', (req, res) => {
    try {
      const body = z
        .object({
          fileName: z.string().min(1).max(200),
          dataBase64: z.string().min(32),
        })
        .parse(req.body);
      const track = saveUploadedLocalMusic(body);
      res.status(201).json({ track, ...listLocalMusicTracks(), musicDir: resolveLocalMusicDir() });
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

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
      res.status(404).json({ message: 'Không tìm thấy tác vụ xuất video chất lượng cao đang chạy.' });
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

  app.get('/api/publish/capabilities', (_req, res) => {
    res.json(getPublishCapabilities());
  });

  app.post('/api/projects/:id/publish', async (req, res) => {
    try {
      const PublishPayload = z.object({
        platform: z.enum(['youtube', 'tiktok']),
        videoFileName: z.string().min(1).max(200),
        title: z.string().max(120).optional(),
        description: z.string().max(4000).optional(),
        tags: z.array(z.string().max(60)).max(30).optional(),
        privacyStatus: z.enum(['private', 'unlisted', 'public']).optional(),
      });
      const body = PublishPayload.parse(req.body);
      const videoPath = store.resolveOutFile(req.params.id, body.videoFileName);
      const result = await publishExportedVideo({
        videoPath,
        platform: body.platform,
        title: body.title,
        description: body.description,
        tags: body.tags,
        privacyStatus: body.privacyStatus,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json(formatError(err));
    }
  });

  const injectSessionTokenMeta = (html: string): string => {
    const metaTag = `<meta name="cs-session-token" content="${SERVER_SESSION_TOKEN}" />`;
    if (html.includes('name="cs-session-token"')) return html;
    return html.replace('</head>', `    ${metaTag}\n  </head>`);
  };

  // Mount Vite middleware ở chế độ dev, hoặc tệp tĩnh dist/ ở production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.get(['/', '/index.html'], async (req, res, next) => {
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, injectSessionTokenMeta(rawHtml));
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    const serveIndex = (_req: express.Request, res: express.Response) => {
      const rawHtml = fs.readFileSync(distIndexPath, 'utf8');
      res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(injectSessionTokenMeta(rawHtml));
    };
    app.get(['/', '/index.html'], serveIndex);
    app.use(express.static(distDir, { index: false }));
    app.get('*', serveIndex);
  }

  // Định kỳ làm mới lease khi đến mốc refreshAfter (nếu có cấu hình LICENSE_SERVER_URL)
  const refreshTimer = setInterval(() => {
    void (async () => {
      try {
        const snap = await licenseManager.getStatusSnapshot();
        if (snap.serverConfigured && snap.needsRefresh) {
          await licenseManager.validate('heartbeat');
        }
      } catch {
        // Khi mất mạng vẫn giữ lease ngoại tuyến tới hạn exp
      }
    })();
  }, 15 * 60 * 1000);
  refreshTimer.unref?.();

  app.listen(PORT, HOST, () => {
    console.log(`Cartoon Studio server đang chạy tại http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    void ensureLocalTtsStarted();
  });
}

createApp().catch((err) => {
  console.error('Không thể khởi động máy chủ Cartoon Studio:', err);
  process.exit(1);
});
