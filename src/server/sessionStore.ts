import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPackAssetCatalog,
  getDefaultPack,
  getPackById,
  pickNeutralFallbackScene,
  type PackId,
} from '../packs';
import { DEFAULT_SETTINGS, STARTER_CHARACTERS } from '../shared/assets';
import {
  AudioLineMetaSchema,
  DEFAULT_PROJECT_STYLE,
  getStageDimensionsForAspectRatio,
  KEBAB_ID_REGEX,
  ProjectSchema,
  type AspectRatio,
  type AudioLineMeta,
  type Character,
  type Project,
  type Script,
} from '../shared/schemas';
import { computeRmsEnvelope } from '../shared/wav';
import { PROJECTS_ROOT, resolveInside, writeFileAtomic } from './projectStore';

export const SESSIONS_TEMP_ROOT = path.resolve(PROJECTS_ROOT, '_sessions');

export interface EphemeralSessionDirs {
  root: string;
  audioDir: string;
  cacheDir: string;
  outDir: string;
  backgroundsDir: string;
}

export interface CreateFreshSessionOptions {
  title?: string;
  aspectRatio?: AspectRatio;
  characters?: readonly Character[];
}

/**
 * Ephemeral, stateless session store.
 * - Starts completely empty on server boot.
 * - Cleans up stale temp session scratch dirs under `projects/_sessions/` on boot
 *   without ever touching persistent reusable assets (`_studio_library.json`, `_library_assets/`, `local-characters/`, `local-voices/`).
 * - Never writes project history lists or auto-restores prior sessions.
 */
export class EphemeralSessionStore {
  private readonly sessions = new Map<string, Project>();

  constructor(private readonly tempRoot: string = SESSIONS_TEMP_ROOT) {}

  /** Removes all stale temp session directories from previous runs */
  cleanupStaleSessions(): number {
    if (!fs.existsSync(this.tempRoot)) return 0;
    let removed = 0;
    const entries = fs.readdirSync(this.tempRoot, { withFileTypes: true });
    for (const entry of entries) {
      const target = resolveInside(this.tempRoot, entry.name);
      try {
        fs.rmSync(target, { recursive: true, force: true });
        removed += 1;
      } catch {
        // Ignore locked temp entries
      }
    }
    return removed;
  }

  getActiveSessionCount(): number {
    return this.sessions.size;
  }

  hasSession(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }

  getSession(sessionId: string): Project {
    const found = this.sessions.get(sessionId);
    if (!found) {
      throw new Error(`Không tìm thấy phiên làm việc "${sessionId}".`);
    }
    return found;
  }

  ensureSessionDirs(sessionId: string): EphemeralSessionDirs {
    if (!KEBAB_ID_REGEX.test(sessionId)) {
      throw new Error(`Mã phiên làm việc không hợp lệ: "${sessionId}"`);
    }
    const root = resolveInside(this.tempRoot, sessionId);
    const audioDir = resolveInside(root, 'audio');
    const cacheDir = resolveInside(root, 'cache');
    const outDir = resolveInside(root, 'out');
    const backgroundsDir = resolveInside(root, 'backgrounds');
    fs.mkdirSync(audioDir, { recursive: true });
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.mkdirSync(outDir, { recursive: true });
    fs.mkdirSync(backgroundsDir, { recursive: true });
    return { root, audioDir, cacheDir, outDir, backgroundsDir };
  }

  /**
   * Creates a clean, isolated ephemeral session locked to `packId`.
   * Reuses persisted characters if provided, adapting their rigStyle/stickerOutline to the pack.
   */
  createFreshSession(packId: PackId, options: CreateFreshSessionOptions = {}): Project {
    const pack = getPackById(packId) ?? getDefaultPack();
    const aspectRatio: AspectRatio =
      options.aspectRatio && pack.meta.supportedAspectRatios.includes(options.aspectRatio)
        ? options.aspectRatio
        : pack.meta.defaultAspectRatio;
    const dims = getStageDimensionsForAspectRatio(aspectRatio, 'final-1080p');
    const now = new Date().toISOString();
    const rand = crypto.randomBytes(3).toString('hex');
    const sessionId = `session-${Date.now().toString(36)}-${rand}`;
    const title = options.title?.trim() || `Phiên mới (${pack.meta.shortName})`;

    const seedChars =
      options.characters && options.characters.length > 0
        ? options.characters.slice(0, 6)
        : [STARTER_CHARACTERS[0]!];

    const adaptedCharacters: Character[] = seedChars.map((c) => ({
      ...c,
      rigStyle: pack.character.rigStyle,
      stickerOutline: pack.character.stickerOutlinePx > 0,
      parts: { ...c.parts },
      palette: { ...c.palette },
      proportions: { ...c.proportions },
    }));

    const primaryChar = adaptedCharacters[0]!;
    const packCatalog = buildPackAssetCatalog(pack.id);
    const defaultScene = pickNeutralFallbackScene(packCatalog, pack);

    const freshStyle = {
      ...DEFAULT_PROJECT_STYLE,
      primaryLook: pack.engine.lookId,
      allowedLooks: [pack.engine.lookId],
      camera: pack.engine.cameraDefaults.cameraPackId,
      caption: `caption-${pack.captions.presetId}`,
      music: {
        pack: pack.audio.bgmMood === 'none' ? 'music-none' : `music-${pack.audio.bgmMood === 'calm-finance' ? 'warm-ambient' : pack.audio.bgmMood}`,
        volume: DEFAULT_PROJECT_STYLE.music.volume,
        seed: 1024,
      },
      sceneQuality: (pack.engine.stageMode === 'three-25d' ? 'enhanced' : 'standard') as 'enhanced' | 'standard',
      autoDirect: pack.engine.cameraDefaults.autoDirectEnabled,
    };

    const freshScript: Script = {
      version: '3.2',
      packId: pack.id,
      packVersion: pack.version,
      meta: {
        topic: title,
        language: 'vi',
        targetDurationMs: 60000,
        seed: 2026,
      },
      style: freshStyle,
      customBackgrounds: [],
      customObjects: [],
      shots: [
        {
          id: 'SH001',
          title: 'Cảnh mở đầu',
          backgroundId: defaultScene,
          characters: [
            {
              characterId: primaryChar.id,
              slot: 'center',
              facing: 'right',
              initialPose: pack.character.allowedPoses[0] ?? 'idle',
              initialEmotion: pack.character.allowedExpressions[0] ?? 'neutral',
              scale: 1,
              motion: 'none',
              startAtMs: 0,
            },
          ],
          props: [],
          lines: [
            {
              speaker: primaryChar.id,
              text: 'Dán kịch bản .vscript.md hoặc JSON vào để bắt đầu dựng video.',
              emotion: 'happy',
              pose: 'talk',
            },
          ],
          camera: pack.engine.cameraDefaults.defaultMove,
          transition: pack.assets.allowedTransitions[0] ?? 'cut',
          look: pack.engine.lookId,
          shotSize: pack.engine.cameraDefaults.defaultShotSize,
          cameraAngle: pack.engine.cameraDefaults.defaultAngle,
        },
      ],
    };

    const project: Project = ProjectSchema.parse({
      id: sessionId,
      name: title,
      packId: pack.id,
      packVersion: pack.version,
      createdAt: now,
      updatedAt: now,
      settings: {
        ...DEFAULT_SETTINGS,
        aspectRatio,
        width: dims.width,
        height: dims.height,
        fps: pack.meta.fps,
        musicId: pack.audio.bgmMood,
        loudnessTargetLufs: pack.audio.targetLufs,
        captionStyle: pack.captions.presetId,
      },
      style: freshStyle,
      characters: adaptedCharacters,
      script: freshScript,
      audioMap: {},
    });

    this.ensureSessionDirs(sessionId);
    this.sessions.set(sessionId, project);
    return project;
  }

  saveSession(project: Project): Project {
    const validated = ProjectSchema.parse({
      ...project,
      updatedAt: new Date().toISOString(),
    });
    this.ensureSessionDirs(validated.id);
    this.sessions.set(validated.id, validated);
    return validated;
  }

  disposeSession(sessionId: string): void {
    this.sessions.delete(sessionId);
    if (KEBAB_ID_REGEX.test(sessionId)) {
      const root = resolveInside(this.tempRoot, sessionId);
      if (fs.existsSync(root)) {
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  }

  getCachedAudio(sessionId: string, cacheHash: string): { meta: AudioLineMeta; wavBuffer: Buffer } | null {
    if (!/^[a-f0-9]{16,64}$/.test(cacheHash)) return null;
    const { cacheDir } = this.ensureSessionDirs(sessionId);
    const metaPath = resolveInside(cacheDir, `${cacheHash}.json`);
    const wavPath = resolveInside(cacheDir, `${cacheHash}.wav`);
    if (!fs.existsSync(metaPath) || !fs.existsSync(wavPath)) return null;
    try {
      const meta = AudioLineMetaSchema.parse(JSON.parse(fs.readFileSync(metaPath, 'utf8')));
      const wavBuffer = fs.readFileSync(wavPath);
      return { meta, wavBuffer };
    } catch {
      return null;
    }
  }

  saveLineAudio(
    sessionId: string,
    params: {
      shotId: string;
      lineIndex: number;
      normalizedText: string;
      voice: string;
      speed: number;
      provider: 'vieneu-local' | 'gemini-tts' | 'synthetic';
      cacheHash: string;
      wavBuffer: Buffer;
    },
  ): AudioLineMeta {
    const { audioDir, cacheDir } = this.ensureSessionDirs(sessionId);
    const { info, envelope } = computeRmsEnvelope(new Uint8Array(params.wavBuffer), 33);
    const safeShot = params.shotId.replace(/[^A-Z0-9]/g, '');
    const fileName = `${safeShot}-${params.lineIndex}.wav`;
    const key = `${params.shotId}-${params.lineIndex}`;

    writeFileAtomic(resolveInside(audioDir, fileName), params.wavBuffer);
    writeFileAtomic(resolveInside(cacheDir, `${params.cacheHash}.wav`), params.wavBuffer);

    const meta = AudioLineMetaSchema.parse({
      key,
      shotId: params.shotId,
      lineIndex: params.lineIndex,
      normalizedText: params.normalizedText,
      voice: params.voice,
      speed: params.speed,
      provider: params.provider,
      cacheHash: params.cacheHash,
      fileName,
      durationMs: info.durationMs,
      sampleRate: info.sampleRate,
      envelope,
      envelopeWindowMs: 33,
    });

    writeFileAtomic(resolveInside(cacheDir, `${params.cacheHash}.json`), JSON.stringify(meta, null, 2));

    const project = this.getSession(sessionId);
    project.audioMap[key] = meta;
    this.saveSession(project);
    return meta;
  }

  resolveAudioFile(sessionId: string, fileName: string): string {
    if (!/^[A-Za-z0-9._-]+\.wav$/i.test(fileName)) {
      throw new Error('Tên tệp âm thanh không hợp lệ.');
    }
    const { audioDir } = this.ensureSessionDirs(sessionId);
    const filePath = resolveInside(audioDir, fileName);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy tệp âm thanh ${fileName}`);
    }
    return filePath;
  }

  resolveOutFile(sessionId: string, fileName: string): string {
    if (!/^[A-Za-z0-9._-]+\.(mp4|webm|srt|json|wav)$/i.test(fileName)) {
      throw new Error('Tên tệp xuất không hợp lệ.');
    }
    const { outDir } = this.ensureSessionDirs(sessionId);
    const filePath = resolveInside(outDir, fileName);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy tệp đầu ra ${fileName}`);
    }
    return filePath;
  }

  saveExternalBackground(
    sessionId: string,
    params: { fileName: string; dataBase64: string; mimeType: string },
  ): { fileName: string; imagePath: string; sizeBytes: number } {
    const allowedMimes: Record<string, { ext: string; check: (b: Buffer) => boolean }> = {
      'image/png': {
        ext: 'png',
        check: (b) => b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
      },
      'image/jpeg': {
        ext: 'jpg',
        check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
      },
      'image/webp': {
        ext: 'webp',
        check: (b) =>
          b.length >= 12 &&
          b.subarray(0, 4).toString('ascii') === 'RIFF' &&
          b.subarray(8, 12).toString('ascii') === 'WEBP',
      },
    };
    const spec = allowedMimes[params.mimeType.toLowerCase()];
    if (!spec) {
      throw new Error('Chỉ hỗ trợ ảnh nền định dạng PNG, JPG/JPEG hoặc WEBP.');
    }
    const buffer = Buffer.from(params.dataBase64, 'base64');
    if (buffer.length < 16 || buffer.length > 10 * 1024 * 1024 || !spec.check(buffer)) {
      throw new Error('Nội dung hoặc dung lượng ảnh nền không hợp lệ.');
    }
    const stem =
      params.fileName
        .replace(/\.[^.]+$/, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/gi, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'bg';
    const shortHash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 10);
    const safeFileName = `${stem}-${shortHash}.${spec.ext}`;
    const { backgroundsDir } = this.ensureSessionDirs(sessionId);
    writeFileAtomic(resolveInside(backgroundsDir, safeFileName), buffer);
    return {
      fileName: safeFileName,
      imagePath: `/api/projects/${encodeURIComponent(sessionId)}/backgrounds/${encodeURIComponent(safeFileName)}`,
      sizeBytes: buffer.length,
    };
  }

  resolveBackgroundFile(sessionId: string, fileName: string): { filePath: string; contentType: string } {
    if (!/^[a-z0-9][a-z0-9._-]{0,120}\.(png|jpg|jpeg|webp)$/i.test(fileName)) {
      throw new Error('Tên tệp ảnh nền không hợp lệ.');
    }
    const { backgroundsDir } = this.ensureSessionDirs(sessionId);
    const filePath = resolveInside(backgroundsDir, fileName);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy ảnh nền ${fileName}`);
    }
    const ext = path.extname(fileName).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { filePath, contentType };
  }
}
