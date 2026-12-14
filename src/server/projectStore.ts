import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createStarterProject } from '../shared/assets';
import {
  AudioLineMetaSchema,
  KEBAB_ID_REGEX,
  ProjectSchema,
  ScriptSchema,
  type AudioLineMeta,
  type Project,
} from '../shared/schemas';
import { computeRmsEnvelope } from '../shared/wav';

export const PROJECTS_ROOT = path.resolve(process.cwd(), 'projects');

let atomicCounter = 0;

/** Đảm bảo đường dẫn đích nằm tuyệt đối bên trong thư mục gốc, chặn path traversal */
export function resolveInside(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Đường dẫn không hợp lệ: từ chối truy cập ngoài thư mục dự án.');
  }
  return resolvedTarget;
}

/** Chuẩn hóa và kiểm tra tên/ID dự án, chặn mọi ký tự đặc biệt hoặc path traversal */
export function sanitizeProjectId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) {
    throw new Error('Tên dự án không hợp lệ (không được chứa "..", "/" hoặc "\\").');
  }

  // Chuyển tiếng Việt có dấu sang không dấu kebab-case
  const normalized = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  if (!normalized || !KEBAB_ID_REGEX.test(normalized)) {
    throw new Error('Mã dự án phải là chữ thường không dấu dạng kebab-case.');
  }
  return normalized;
}

/** Ghi tệp nguyên tử (ghi tệp tạm rồi đổi tên) để không làm hỏng JSON khi tắt đột ngột */
export function writeFileAtomic(targetPath: string, data: string | Buffer): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  atomicCounter += 1;
  const tempPath = `${targetPath}.tmp.${process.pid}.${atomicCounter}`;
  fs.writeFileSync(tempPath, data);
  fs.renameSync(tempPath, targetPath);
}

export function computeContentHash(input: unknown): string {
  const payload = typeof input === 'string' ? input : JSON.stringify(input);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function ensureProjectDirs(projectId: string): {
  root: string;
  audioDir: string;
  cacheDir: string;
  outDir: string;
} {
  if (!KEBAB_ID_REGEX.test(projectId)) {
    throw new Error(`Mã dự án không hợp lệ: ${projectId}`);
  }
  const root = resolveInside(PROJECTS_ROOT, projectId);
  const audioDir = resolveInside(root, 'audio');
  const cacheDir = resolveInside(root, 'cache');
  const outDir = resolveInside(root, 'out');
  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });
  return { root, audioDir, cacheDir, outDir };
}

export interface ProjectSummary {
  id: string;
  name: string;
  topic: string;
  shotCount: number;
  characterCount: number;
  updatedAt: string;
  createdAt: string;
}

export class ProjectStore {
  constructor(private readonly rootDir: string = PROJECTS_ROOT) {
    fs.mkdirSync(this.rootDir, { recursive: true });
  }

  private getProjectRoot(projectId: string): string {
    if (!KEBAB_ID_REGEX.test(projectId)) {
      throw new Error(`Mã dự án không hợp lệ: "${projectId}"`);
    }
    return resolveInside(this.rootDir, projectId);
  }

  ensureStarterProject(): Project {
    const existing = this.listProjects();
    if (existing.length > 0) {
      return this.openProject(existing[0]!.id);
    }
    const starter = createStarterProject();
    return this.saveProject(starter);
  }

  listProjects(): ProjectSummary[] {
    if (!fs.existsSync(this.rootDir)) return [];
    const entries = fs.readdirSync(this.rootDir, { withFileTypes: true });
    const summaries: ProjectSummary[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory() || !KEBAB_ID_REGEX.test(entry.name)) continue;
      const projectJsonPath = resolveInside(this.rootDir, entry.name, 'project.json');
      if (!fs.existsSync(projectJsonPath)) continue;
      try {
        const raw = JSON.parse(fs.readFileSync(projectJsonPath, 'utf8'));
        const parsed = ProjectSchema.safeParse(raw);
        if (!parsed.success) continue;
        const p = parsed.data;
        summaries.push({
          id: p.id,
          name: p.name,
          topic: p.script.meta.topic,
          shotCount: p.script.shots.length,
          characterCount: p.characters.length,
          updatedAt: p.updatedAt,
          createdAt: p.createdAt,
        });
      } catch {
        // Bỏ qua thư mục hỏng khi liệt kê, sẽ báo lỗi rõ khi người dùng mở trực tiếp
      }
    }

    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  openProject(projectId: string): Project {
    const root = this.getProjectRoot(projectId);
    const projectFile = resolveInside(root, 'project.json');
    const scriptFile = resolveInside(root, 'script.json');
    if (!fs.existsSync(projectFile)) {
      throw new Error(`Không tìm thấy dự án "${projectId}".`);
    }

    let rawProject: unknown;
    try {
      rawProject = JSON.parse(fs.readFileSync(projectFile, 'utf8'));
    } catch (err) {
      throw new Error(`Tệp project.json của "${projectId}" bị hỏng JSON: ${(err as Error).message}`);
    }

    const parsedProject = ProjectSchema.safeParse(rawProject);
    if (!parsedProject.success) {
      const firstIssue = parsedProject.error.issues[0];
      throw new Error(
        `Dữ liệu dự án "${projectId}" không khớp schema tại ${firstIssue?.path.join('.')}: ${firstIssue?.message}`,
      );
    }

    // Nếu người dùng chỉnh sửa script.json độc lập trên đĩa thì đồng bộ và kiểm chứng Zod
    if (fs.existsSync(scriptFile)) {
      let rawScript: unknown;
      try {
        rawScript = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));
      } catch (err) {
        throw new Error(`Tệp script.json bị hỏng JSON: ${(err as Error).message}`);
      }
      const parsedScript = ScriptSchema.safeParse(rawScript);
      if (!parsedScript.success) {
        const firstIssue = parsedScript.error.issues[0];
        throw new Error(
          `Tệp script.json sai định dạng tại ${firstIssue?.path.join('.')}: ${firstIssue?.message}`,
        );
      }
      parsedProject.data.script = parsedScript.data;
    }

    return parsedProject.data;
  }

  createProject(name: string, topic?: string): Project {
    const id = sanitizeProjectId(name);
    const root = this.getProjectRoot(id);
    if (fs.existsSync(resolveInside(root, 'project.json'))) {
      throw new Error(`Dự án với mã "${id}" đã tồn tại. Vui lòng chọn tên khác.`);
    }
    const project = createStarterProject(id, name.trim());
    if (topic && topic.trim()) {
      project.script.meta.topic = topic.trim();
    }
    return this.saveProject(project);
  }

  saveProject(project: Project): Project {
    const validated = ProjectSchema.parse({
      ...project,
      updatedAt: new Date().toISOString(),
    });
    const root = this.getProjectRoot(validated.id);
    fs.mkdirSync(resolveInside(root, 'audio'), { recursive: true });
    fs.mkdirSync(resolveInside(root, 'cache'), { recursive: true });
    fs.mkdirSync(resolveInside(root, 'out'), { recursive: true });

    writeFileAtomic(resolveInside(root, 'project.json'), JSON.stringify(validated, null, 2));
    writeFileAtomic(resolveInside(root, 'script.json'), JSON.stringify(validated.script, null, 2));
    return validated;
  }

  duplicateProject(sourceId: string, newName: string): Project {
    const source = this.openProject(sourceId);
    const newId = sanitizeProjectId(newName);
    const destRoot = this.getProjectRoot(newId);
    if (fs.existsSync(resolveInside(destRoot, 'project.json'))) {
      throw new Error(`Dự án "${newId}" đã tồn tại.`);
    }
    const now = new Date().toISOString();
    const copy: Project = {
      ...source,
      id: newId,
      name: newName.trim(),
      createdAt: now,
      updatedAt: now,
      audioMap: {},
    };
    return this.saveProject(copy);
  }

  deleteProject(projectId: string): void {
    const root = this.getProjectRoot(projectId);
    if (!fs.existsSync(root)) {
      throw new Error(`Không tìm thấy dự án "${projectId}" để xóa.`);
    }
    fs.rmSync(root, { recursive: true, force: true });
  }

  /** Kiểm tra cache âm thanh theo mã băm nội dung SHA-256 */
  getCachedAudio(projectId: string, cacheHash: string): { meta: AudioLineMeta; wavBuffer: Buffer } | null {
    if (!/^[a-f0-9]{16,64}$/.test(cacheHash)) return null;
    const root = this.getProjectRoot(projectId);
    const metaPath = resolveInside(root, 'cache', `${cacheHash}.json`);
    const wavPath = resolveInside(root, 'cache', `${cacheHash}.wav`);
    if (!fs.existsSync(metaPath) || !fs.existsSync(wavPath)) return null;
    try {
      const meta = AudioLineMetaSchema.parse(JSON.parse(fs.readFileSync(metaPath, 'utf8')));
      const wavBuffer = fs.readFileSync(wavPath);
      return { meta, wavBuffer };
    } catch {
      return null;
    }
  }

  /** Lưu WAV + tính chính xác thời lượng từ header WAV + đường bao RMS + lưu cache */
  saveLineAudio(
    projectId: string,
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
    const root = this.getProjectRoot(projectId);
    const { info, envelope } = computeRmsEnvelope(new Uint8Array(params.wavBuffer), 33);
    const safeShot = params.shotId.replace(/[^A-Z0-9]/g, '');
    const fileName = `${safeShot}-${params.lineIndex}.wav`;
    const key = `${params.shotId}-${params.lineIndex}`;

    const audioPath = resolveInside(root, 'audio', fileName);
    const cacheWavPath = resolveInside(root, 'cache', `${params.cacheHash}.wav`);
    const cacheMetaPath = resolveInside(root, 'cache', `${params.cacheHash}.json`);

    writeFileAtomic(audioPath, params.wavBuffer);
    writeFileAtomic(cacheWavPath, params.wavBuffer);

    const meta: AudioLineMeta = AudioLineMetaSchema.parse({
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

    writeFileAtomic(cacheMetaPath, JSON.stringify(meta, null, 2));

    // Cập nhật ngay vào project.json
    const project = this.openProject(projectId);
    project.audioMap[key] = meta;
    this.saveProject(project);

    return meta;
  }

  resolveAudioFile(projectId: string, fileName: string): string {
    if (!/^[A-Za-z0-9._-]+\.wav$/i.test(fileName)) {
      throw new Error('Tên tệp âm thanh không hợp lệ.');
    }
    const root = this.getProjectRoot(projectId);
    const filePath = resolveInside(root, 'audio', fileName);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy tệp âm thanh ${fileName}`);
    }
    return filePath;
  }

  resolveOutFile(projectId: string, fileName: string): string {
    if (!/^[A-Za-z0-9._-]+\.(mp4|webm|srt|json|wav)$/i.test(fileName)) {
      throw new Error('Tên tệp xuất không hợp lệ.');
    }
    const root = this.getProjectRoot(projectId);
    const filePath = resolveInside(root, 'out', fileName);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy tệp đầu ra ${fileName}`);
    }
    return filePath;
  }

  /** Lưu ảnh nền ngoài (PNG/JPEG/WEBP) an toàn trong projects/<id>/backgrounds/ với kiểm tra magic-bytes & giới hạn 10MB */
  saveExternalBackground(
    projectId: string,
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
    if (buffer.length < 16 || buffer.length > 10 * 1024 * 1024) {
      throw new Error('Dung lượng ảnh nền không hợp lệ (tối đa 10 MB).');
    }
    if (!spec.check(buffer)) {
      throw new Error('Nội dung tệp ảnh không khớp định dạng PNG/JPEG/WEBP hợp lệ.');
    }

    const stem = params.fileName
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

    const root = this.getProjectRoot(projectId);
    const bgPath = resolveInside(root, 'backgrounds', safeFileName);
    writeFileAtomic(bgPath, buffer);

    return {
      fileName: safeFileName,
      imagePath: `/api/projects/${encodeURIComponent(projectId)}/backgrounds/${encodeURIComponent(safeFileName)}`,
      sizeBytes: buffer.length,
    };
  }

  resolveBackgroundFile(projectId: string, fileName: string): { filePath: string; contentType: string } {
    if (!/^[a-z0-9][a-z0-9._-]{0,120}\.(png|jpg|jpeg|webp)$/i.test(fileName)) {
      throw new Error('Tên tệp ảnh nền không hợp lệ.');
    }
    const root = this.getProjectRoot(projectId);
    const filePath = resolveInside(root, 'backgrounds', fileName);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy ảnh nền ${fileName}`);
    }
    const ext = path.extname(fileName).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { filePath, contentType };
  }
}
